import { SOURCES, TAG_RULES, type Source } from "./sources";
import { dateFromUrl, parseArticleMeta, parseFeed, parseLinkList, toText, truncate, type ParsedItem } from "./parse";

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

const USER_AGENT = "Mozilla/5.0 (compatible; RadarNoticias/1.0; leitor pessoal de RSS)";
/** No plano gratuito um Worker pode fazer 50 requisições por execução; deixamos folga. */
const ARTICLE_FETCH_BUDGET = 24;
const PER_SOURCE_ARTICLE_FETCHES = 5;
/** Na primeira importação, artigos mais antigos que isto já entram como lidos. */
const FIRST_IMPORT_UNREAD_DAYS = 14;

export interface SourceResult {
  source: string;
  found: number;
  inserted: number;
  error?: string;
}

export function autoTags(source: Source, title: string, summary: string): string[] {
  const text = `${title} ${summary}`;
  const tags = new Set<string>([source.category, ...(source.tags ?? [])]);
  for (const r of TAG_RULES) if (r.pattern.test(text)) tags.add(r.tag);
  return [...tags];
}

async function get(fetchFn: FetchFn, url: string): Promise<string> {
  const res = await fetchFn(url, {
    headers: { "user-agent": USER_AGENT, accept: "application/rss+xml, application/atom+xml, text/html;q=0.9, */*;q=0.8" },
    signal: AbortSignal.timeout(15_000),
    redirect: "follow",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} em ${url}`);
  return res.text();
}

async function existingUrls(db: D1Database, urls: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (let i = 0; i < urls.length; i += 90) {
    const chunk = urls.slice(i, i + 90);
    const { results } = await db
      .prepare(`SELECT url FROM articles WHERE url IN (${chunk.map(() => "?").join(",")})`)
      .bind(...chunk)
      .all<{ url: string }>();
    for (const r of results) found.add(r.url);
  }
  return found;
}

export async function ingestSource(
  db: D1Database,
  source: Source,
  fetchFn: FetchFn,
  budget: { left: number },
  now = new Date(),
): Promise<SourceResult> {
  const body = await get(fetchFn, source.url);
  let items: ParsedItem[] =
    source.kind === "feed" ? parseFeed(body, source.url) : parseLinkList(body, source.url, source.linkPattern!);

  if (items.length === 0) throw new Error("nenhum artigo encontrado (o site pode ter mudado de formato)");

  const known = await existingUrls(db, items.map((i) => i.url));
  const fresh = items.filter((i) => !known.has(i.url));
  const count = await db.prepare("SELECT COUNT(*) AS n FROM articles WHERE source_id = ?").bind(source.id).first<{ n: number }>();
  const firstImport = (count?.n ?? 0) === 0;

  // Páginas sem feed: busca título, resumo e data no próprio artigo (com limite de requisições).
  if (source.kind === "html") {
    let used = 0;
    for (const item of fresh) {
      item.publishedAt ??= dateFromUrl(item.url);
      if (used >= PER_SOURCE_ARTICLE_FETCHES || budget.left <= 0) continue;
      used++;
      budget.left--;
      try {
        const meta = parseArticleMeta(await get(fetchFn, item.url));
        if (meta.title) item.title = toText(meta.title).replace(/\s*[|\\-–—]\s*(Anthropic|Kimi|DeepSeek.*)$/i, "");
        if (meta.summary) item.summary = truncate(toText(meta.summary));
        item.publishedAt = meta.publishedAt ?? item.publishedAt;
      } catch {
        /* mantém o texto do link */
      }
    }
  }

  const nowIso = now.toISOString();
  const cutoff = now.getTime() - FIRST_IMPORT_UNREAD_DAYS * 86_400_000;
  let inserted = 0;

  for (const [index, item] of fresh.entries()) {
    let readAt: string | null = null;
    if (firstImport) {
      const old = item.publishedAt ? Date.parse(item.publishedAt) < cutoff : index >= PER_SOURCE_ARTICLE_FETCHES;
      if (old) readAt = nowIso;
    }
    const row = await db
      .prepare(
        `INSERT OR IGNORE INTO articles (source_id, url, title, summary, published_at, fetched_at, read_at)
         VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      )
      .bind(source.id, item.url, truncate(item.title, 300), item.summary, item.publishedAt, nowIso, readAt)
      .first<{ id: number }>();
    if (!row) continue;
    inserted++;
    const tags = autoTags(source, item.title, item.summary);
    await db.batch(
      tags.map((t) => db.prepare("INSERT OR IGNORE INTO article_tags (article_id, tag, auto) VALUES (?, ?, 1)").bind(row.id, t)),
    );
  }
  return { source: source.id, found: items.length, inserted };
}

export async function runIngest(db: D1Database, fetchFn: FetchFn = fetch, sources: Source[] = SOURCES): Promise<SourceResult[]> {
  const budget = { left: ARTICLE_FETCH_BUDGET };
  const results = await Promise.all(
    sources.map(async (s): Promise<SourceResult> => {
      try {
        return await ingestSource(db, s, fetchFn, budget);
      } catch (e) {
        return { source: s.id, found: 0, inserted: 0, error: e instanceof Error ? e.message : String(e) };
      }
    }),
  );
  const now = new Date().toISOString();
  await db.batch(
    results.map((r) =>
      db
        .prepare(
          `INSERT INTO source_status (source_id, last_run, last_ok, last_error, last_found, last_inserted)
           VALUES (?1, ?2, CASE WHEN ?3 IS NULL THEN ?2 END, ?3, ?4, ?5)
           ON CONFLICT(source_id) DO UPDATE SET
             last_run = ?2,
             last_ok = CASE WHEN ?3 IS NULL THEN ?2 ELSE source_status.last_ok END,
             last_error = ?3, last_found = ?4, last_inserted = ?5`,
        )
        .bind(r.source, now, r.error ?? null, r.found, r.inserted),
    ),
  );
  return results;
}
