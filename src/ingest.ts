import { SOURCES, TAG_RULES, type Source } from "./sources";
import { dateFromUrl, parseArticleMeta, parseFeed, parseLinkList, toText, truncate, type ParsedItem } from "./parse";

export type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

const USER_AGENT = "Mozilla/5.0 (compatible; RadarNoticias/1.0; leitor pessoal de RSS)";
/** No plano gratuito um Worker pode fazer 50 requisições por execução; deixamos folga. */
const ARTICLE_FETCH_BUDGET = 24;
const PER_SOURCE_ARTICLE_FETCHES = 5;
/** Artigos publicados há mais que isto já entram como lidos. */
const OLD_AFTER_DAYS = 14;
/** Limite de artigos novos gravados por fonte em cada execução (o resto entra nas próximas). */
const MAX_NEW_PER_RUN = 60;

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
  // Inclui os endereços apagados, para que um artigo removido não volte. (D1 aceita até 100 parâmetros.)
  for (let i = 0; i < urls.length; i += 45) {
    const chunk = urls.slice(i, i + 45);
    const marks = chunk.map(() => "?").join(",");
    const { results } = await db
      .prepare(`SELECT url FROM articles WHERE url IN (${marks}) UNION SELECT url FROM deleted_urls WHERE url IN (${marks})`)
      .bind(...chunk, ...chunk)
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
  const cutoff = now.getTime() - OLD_AFTER_DAYS * 86_400_000;

  // Cada artigo vira um INSERT + os INSERTs das tags, tudo em lotes (poucas chamadas ao D1).
  const toInsert = fresh.slice(0, MAX_NEW_PER_RUN);
  const groups = toInsert.map((item, index) => {
    // Artigo antigo que só agora apareceu não é novidade: já entra como lido.
    const old = item.publishedAt ? Date.parse(item.publishedAt) < cutoff : firstImport && index >= PER_SOURCE_ARTICLE_FETCHES;
    const stmts = [
      db
        .prepare(
          `INSERT OR IGNORE INTO articles (source_id, url, title, summary, published_at, fetched_at, read_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(source.id, item.url, truncate(item.title, 300), item.summary, item.publishedAt, nowIso, old ? nowIso : null),
      ...autoTags(source, item.title, item.summary).map((t) =>
        db.prepare("INSERT OR IGNORE INTO article_tags (article_id, tag, auto) SELECT id, ?, 1 FROM articles WHERE url = ?").bind(t, item.url),
      ),
    ];
    return stmts;
  });

  let inserted = 0;
  let batch: D1PreparedStatement[] = [];
  const firsts = new Set<D1PreparedStatement>(groups.map((g) => g[0]));
  const flush = async () => {
    if (!batch.length) return;
    const results = await db.batch(batch);
    results.forEach((r, i) => {
      if (firsts.has(batch[i])) inserted += r.meta.changes ?? 0;
    });
    batch = [];
  };
  for (const g of groups) {
    if (batch.length + g.length > 90) await flush();
    batch.push(...g);
  }
  await flush();
  return { source: source.id, found: items.length, inserted };
}

/** Dias que um artigo fica na lixeira antes de ser apagado. */
export const TRASH_DAYS = 14;

/**
 * Apaga de vez os artigos que estão na lixeira há mais de `days` dias (0 = todos).
 * Guarda só o endereço em deleted_urls, para o artigo não ser importado de novo.
 */
export async function purgeTrash(db: D1Database, days = TRASH_DAYS, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - days * 86_400_000).toISOString();
  const where = "trashed_at IS NOT NULL AND trashed_at <= ?";
  const results = await db.batch([
    db.prepare(`INSERT OR IGNORE INTO deleted_urls (url, deleted_at) SELECT url, ? FROM articles WHERE ${where}`).bind(now.toISOString(), cutoff),
    db.prepare(`DELETE FROM article_tags WHERE article_id IN (SELECT id FROM articles WHERE ${where})`).bind(cutoff),
    db.prepare(`DELETE FROM articles WHERE ${where}`).bind(cutoff),
  ]);
  return results[2].meta.changes ?? 0;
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
