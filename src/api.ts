import { createSource, InputError, loadCatalog, removeSource, updateSource, type Catalog } from "./catalog";
import { purgeTrash, runIngest, type FetchFn } from "./ingest";

export interface Env {
  DB: D1Database;
}

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const SORT = "COALESCE(a.published_at, a.fetched_at)";
const TAG_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._+-]{0,39}$/u;

export function normalizeTag(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const t = raw.trim().toLowerCase().replace(/\s+/g, "-");
  return TAG_RE.test(t) ? t : null;
}

interface Filters {
  status: string;
  category: string | null;
  source: string | null;
  tag: string | null;
  q: string | null;
}

function readFilters(p: URLSearchParams): Filters {
  return {
    status: p.get("status") ?? "unread",
    category: p.get("category") || null,
    source: p.get("source") || null,
    tag: p.get("tag") || null,
    q: p.get("q")?.trim() || null,
  };
}

/** `catalog` só é necessário quando há filtro de categoria. */
function whereClause(f: Filters, catalog?: Catalog): { sql: string; args: unknown[] } {
  const parts: string[] = [];
  const args: unknown[] = [];
  parts.push(f.status === "trash" ? "a.trashed_at IS NOT NULL" : "a.trashed_at IS NULL");
  if (f.status === "unread") parts.push("a.read_at IS NULL");
  else if (f.status === "read") parts.push("a.read_at IS NOT NULL");
  else if (f.status === "starred") parts.push("a.starred = 1");
  if (f.category) {
    const ids = (catalog?.sources ?? []).filter((s) => s.category === f.category).map((s) => s.id);
    parts.push(`a.source_id IN (${ids.map(() => "?").join(",") || "''"})`);
    args.push(...ids);
  }
  if (f.source) {
    parts.push("a.source_id = ?");
    args.push(f.source);
  }
  if (f.tag) {
    parts.push("EXISTS (SELECT 1 FROM article_tags t WHERE t.article_id = a.id AND t.tag = ?)");
    args.push(f.tag);
  }
  if (f.q) {
    parts.push("(a.title LIKE ? OR a.summary LIKE ? OR a.note LIKE ?)");
    args.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
  }
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", args };
}

async function listArticles(env: Env, p: URLSearchParams) {
  const f = readFilters(p);
  const limit = Math.min(Math.max(Number(p.get("limit")) || 30, 1), 100);
  const where = whereClause(f, f.category ? await loadCatalog(env.DB) : undefined);
  const cursor = p.get("cursor");
  let sql = where.sql;
  const args = [...where.args];
  if (cursor) {
    const [key, id] = cursor.split("|");
    sql += `${sql ? " AND" : "WHERE"} (${SORT} < ? OR (${SORT} = ? AND a.id < ?))`;
    args.push(key, key, Number(id));
  }
  const { results } = await env.DB.prepare(
    `SELECT a.id, a.source_id, a.url, a.title, a.summary, a.published_at, a.fetched_at, a.read_at, a.starred, a.note, a.trashed_at,
            ${SORT} AS sort_key,
            (SELECT json_group_array(json_object('tag', t.tag, 'auto', t.auto)) FROM article_tags t WHERE t.article_id = a.id) AS tags
       FROM articles a ${sql}
      ORDER BY ${SORT} DESC, a.id DESC
      LIMIT ?`,
  )
    .bind(...args, limit + 1)
    .all<Record<string, unknown>>();

  const page = results.slice(0, limit);
  const last = page[page.length - 1];
  return {
    items: page.map((r) => ({ ...r, tags: JSON.parse(String(r.tags ?? "[]")), sort_key: undefined })),
    nextCursor: results.length > limit && last ? `${last.sort_key}|${last.id}` : null,
  };
}

async function meta(env: Env) {
  const [catalog, unreadBySource, status, tags, totals] = await Promise.all([
    loadCatalog(env.DB),
    env.DB.prepare("SELECT source_id, COUNT(*) AS n FROM articles WHERE read_at IS NULL AND trashed_at IS NULL GROUP BY source_id").all<{ source_id: string; n: number }>(),
    env.DB.prepare("SELECT * FROM source_status").all<Record<string, unknown>>(),
    env.DB.prepare(
      `SELECT t.tag, COUNT(*) AS total, SUM(a.read_at IS NULL) AS unread
         FROM article_tags t JOIN articles a ON a.id = t.article_id AND a.trashed_at IS NULL
        GROUP BY t.tag ORDER BY unread DESC, total DESC`,
    ).all<{ tag: string; total: number; unread: number }>(),
    env.DB.prepare("SELECT COUNT(*) AS total, SUM(read_at IS NULL AND trashed_at IS NULL) AS unread, SUM(starred) AS starred, SUM(trashed_at IS NOT NULL) AS trashed FROM articles").first(),
  ]);
  const unread = new Map(unreadBySource.results.map((r) => [r.source_id, r.n]));
  const st = new Map(status.results.map((r) => [r.source_id as string, r]));
  return {
    sources: catalog.sources.map((s) => ({
      id: s.id, name: s.name, category: s.category, url: s.url, custom: s.custom, enabled: s.enabled,
      unread: unread.get(s.id) ?? 0, status: st.get(s.id) ?? null,
    })),
    categories: catalog.categories,
    tags: tags.results,
    totals,
  };
}

async function body(req: Request): Promise<Record<string, unknown>> {
  try {
    return (await req.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export async function handleApi(req: Request, env: Env, url: URL, fetchFn: FetchFn = fetch): Promise<Response> {
  try {
    return await route(req, env, url, fetchFn);
  } catch (e) {
    if (e instanceof InputError) return json({ error: e.message }, 400);
    throw e;
  }
}

async function route(req: Request, env: Env, url: URL, fetchFn: FetchFn): Promise<Response> {
  const path = url.pathname;
  const method = req.method;

  if (method !== "GET") {
    // Proteção simples contra CSRF: só aceita escrita vinda da própria página.
    const origin = req.headers.get("origin");
    if (origin && origin !== url.origin) return json({ error: "origem não permitida" }, 403);
  }

  if (method === "GET" && path === "/api/articles") return json(await listArticles(env, url.searchParams));
  if (method === "GET" && path === "/api/meta") return json(await meta(env));

  if (method === "POST" && path === "/api/refresh") {
    const purged = await purgeTrash(env.DB);
    return json({ results: await runIngest(env.DB, fetchFn), purged });
  }
  if (method === "POST" && path === "/api/trash/empty") return json({ purged: await purgeTrash(env.DB, 0) });

  if (method === "POST" && path === "/api/mark-read") {
    const b = await body(req);
    const f = readFilters(new URLSearchParams(Object.entries(b).filter(([, v]) => typeof v === "string") as [string, string][]));
    f.status = "unread";
    const where = whereClause(f, f.category ? await loadCatalog(env.DB) : undefined);
    const r = await env.DB.prepare(`UPDATE articles AS a SET read_at = ? ${where.sql}`).bind(new Date().toISOString(), ...where.args).run();
    return json({ updated: r.meta.changes });
  }

  if (method === "POST" && path === "/api/sources") {
    const source = await createSource(env.DB, fetchFn, await body(req));
    // Já traz os artigos da fonte nova, sem esperar a próxima atualização.
    const [result] = await runIngest(env.DB, fetchFn, [source]);
    return json({ source, result }, 201);
  }
  const sm = path.match(/^\/api\/sources\/([a-z0-9-]{1,40})$/);
  if (sm && method === "PATCH") {
    await updateSource(env.DB, sm[1], await body(req));
    return json({ ok: true });
  }
  if (sm && method === "DELETE") return json({ ok: true, trashed: await removeSource(env.DB, sm[1]) });

  const m = path.match(/^\/api\/articles\/(\d+)(?:\/tags(?:\/([^/]+))?)?$/);
  if (m) {
    const id = Number(m[1]);
    const exists = await env.DB.prepare("SELECT id FROM articles WHERE id = ?").bind(id).first();
    if (!exists) return json({ error: "artigo não encontrado" }, 404);
    const isTags = path.includes("/tags");

    if (!isTags && method === "PATCH") {
      const b = await body(req);
      const stmts: D1PreparedStatement[] = [];
      if (typeof b.read === "boolean")
        stmts.push(env.DB.prepare("UPDATE articles SET read_at = ? WHERE id = ?").bind(b.read ? new Date().toISOString() : null, id));
      if (typeof b.starred === "boolean") stmts.push(env.DB.prepare("UPDATE articles SET starred = ? WHERE id = ?").bind(b.starred ? 1 : 0, id));
      if (typeof b.note === "string")
        stmts.push(env.DB.prepare("UPDATE articles SET note = ? WHERE id = ?").bind(b.note.trim().slice(0, 2000) || null, id));
      if (typeof b.trashed === "boolean")
        stmts.push(env.DB.prepare("UPDATE articles SET trashed_at = ? WHERE id = ?").bind(b.trashed ? new Date().toISOString() : null, id));
      if (!stmts.length) return json({ error: "envie read, starred, note e/ou trashed" }, 400);
      await env.DB.batch(stmts);
      return json({ ok: true });
    }
    if (isTags && method === "POST" && !m[2]) {
      const tag = normalizeTag((await body(req)).tag);
      if (!tag) return json({ error: "tag inválida (até 40 caracteres: letras, números, - . _ +)" }, 400);
      await env.DB.prepare(
        "INSERT INTO article_tags (article_id, tag, auto) VALUES (?, ?, 0) ON CONFLICT(article_id, tag) DO UPDATE SET auto = 0",
      ).bind(id, tag).run();
      return json({ ok: true, tag });
    }
    if (isTags && method === "DELETE" && m[2]) {
      await env.DB.prepare("DELETE FROM article_tags WHERE article_id = ? AND tag = ?").bind(id, decodeURIComponent(m[2])).run();
      return json({ ok: true });
    }
  }
  return json({ error: "rota não encontrada" }, 404);
}
