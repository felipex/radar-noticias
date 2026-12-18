// Catálogo de fontes: as fixas (src/sources.ts) + as cadastradas pela página (D1), com o estado ativo/desativado.
import { BUILTIN_CATEGORIES, SOURCES, type CategoryInfo, type Source } from "./sources";
import { findFeedLinks, looksLikeFeed, normalizeUrl, parseFeed, parseFeedTitle, truncate } from "./parse";
import { get, type FetchFn } from "./ingest";

export interface CatalogSource extends Source {
  custom: boolean;
  enabled: boolean;
}

export interface Catalog {
  sources: CatalogSource[];
  categories: CategoryInfo[];
}

/**
 * Limite de fontes ativas. No plano gratuito cada coleta pode fazer 50 requisições externas
 * (uma por fonte + as páginas de artigos das fontes sem feed) e 50 consultas ao D1 (cerca de duas por fonte).
 */
export const MAX_ENABLED_SOURCES = 22;
const NAME_MAX = 60;

export class InputError extends Error {}

/** "Segurança da Informação" → "seguranca-da-informacao". */
export function slugify(raw: string, max = 30): string {
  return raw
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/, "");
}

export async function loadCatalog(db: D1Database): Promise<Catalog> {
  const [custom, cats, disabled] = await db.batch([
    db.prepare("SELECT id, name, category, url FROM custom_sources ORDER BY created_at"),
    db.prepare("SELECT id, name FROM categories ORDER BY created_at"),
    db.prepare("SELECT source_id FROM disabled_sources"),
  ]);
  const off = new Set((disabled.results as { source_id: string }[]).map((r) => r.source_id));
  const sources: CatalogSource[] = [
    ...SOURCES.map((s) => ({ ...s, custom: false, enabled: !off.has(s.id) })),
    ...(custom.results as { id: string; name: string; category: string; url: string }[]).map((r) => ({
      id: r.id,
      name: r.name,
      category: r.category,
      kind: "feed" as const,
      url: r.url,
      custom: true,
      enabled: !off.has(r.id),
    })),
  ];
  return { sources, categories: [...BUILTIN_CATEGORIES, ...(cats.results as unknown as CategoryInfo[])] };
}

export interface DiscoveredFeed {
  url: string;
  title: string | null;
}

/** Aceita o endereço do feed ou de uma página que anuncie o feed; confere que o feed tem artigos. */
export async function discoverFeed(fetchFn: FetchFn, raw: string): Promise<DiscoveredFeed> {
  const input = raw.trim();
  const url = normalizeUrl(/^[a-z][a-z0-9+.-]*:/i.test(input) ? input : "https://" + input);
  if (!url || input.length > 500) throw new InputError("endereço inválido");

  const tryFeed = async (feedUrl: string, body?: string): Promise<DiscoveredFeed | null> => {
    const xml = body ?? (await get(fetchFn, feedUrl));
    if (!looksLikeFeed(xml)) return null;
    if (parseFeed(xml, feedUrl).length === 0) throw new InputError("o feed não tem nenhum artigo");
    return { url: feedUrl, title: parseFeedTitle(xml) };
  };

  let body: string;
  try {
    body = await get(fetchFn, url);
  } catch (e) {
    throw new InputError("não consegui abrir o endereço (" + (e instanceof Error ? e.message : String(e)) + ")");
  }
  const direct = await tryFeed(url, body);
  if (direct) return direct;
  for (const link of findFeedLinks(body, url).slice(0, 2)) {
    try {
      const found = await tryFeed(link);
      if (found) return found;
    } catch (e) {
      if (e instanceof InputError) throw e;
    }
  }
  throw new InputError("não encontrei um feed RSS/Atom nesse endereço; tente colar o endereço do próprio feed");
}

function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const n = raw.replace(/\s+/g, " ").trim();
  return n ? truncate(n, NAME_MAX) : null;
}

/**
 * Resolve a categoria escolhida: uma existente (`category`) ou uma nova (`newCategory`, pelo nome).
 * Devolve o id e, se for nova, o comando que a cria.
 */
function resolveCategory(db: D1Database, cat: Catalog, b: Record<string, unknown>, now: string) {
  if (typeof b.newCategory === "string" && b.newCategory.trim()) {
    const name = cleanName(b.newCategory)!.slice(0, 40);
    const id = slugify(name);
    if (!id) throw new InputError("nome de categoria inválido");
    const existing = cat.categories.find((c) => c.id === id);
    if (existing) return { id, stmt: null };
    return { id, stmt: db.prepare("INSERT OR IGNORE INTO categories (id, name, created_at) VALUES (?, ?, ?)").bind(id, name, now) };
  }
  if (typeof b.category === "string" && cat.categories.some((c) => c.id === b.category)) return { id: b.category, stmt: null };
  throw new InputError("escolha uma categoria");
}

export async function createSource(db: D1Database, fetchFn: FetchFn, b: Record<string, unknown>): Promise<CatalogSource> {
  if (typeof b.url !== "string" || !b.url.trim()) throw new InputError("informe o endereço do site ou do feed");
  const cat = await loadCatalog(db);
  if (cat.sources.filter((s) => s.enabled).length >= MAX_ENABLED_SOURCES)
    throw new InputError(`limite de ${MAX_ENABLED_SOURCES} fontes ativas; desative ou remova alguma antes`);
  const now = new Date().toISOString();
  const category = resolveCategory(db, cat, b, now);

  const feed = await discoverFeed(fetchFn, b.url);
  const dup = cat.sources.find((s) => s.url.replace(/\/$/, "") === feed.url.replace(/\/$/, ""));
  if (dup) throw new InputError(`esse feed já está cadastrado como "${dup.name}"`);

  const name = cleanName(b.name) ?? cleanName(feed.title) ?? new URL(feed.url).hostname.replace(/^www\./, "");
  const base = slugify(name) || "fonte";
  let id = base;
  for (let i = 2; cat.sources.some((s) => s.id === id); i++) id = `${base}-${i}`;

  await db.batch([
    ...(category.stmt ? [category.stmt] : []),
    db.prepare("INSERT INTO custom_sources (id, name, category, url, created_at) VALUES (?, ?, ?, ?, ?)").bind(id, name, category.id, feed.url, now),
  ]);
  return { id, name, category: category.id, kind: "feed", url: feed.url, custom: true, enabled: true };
}

export async function updateSource(db: D1Database, id: string, b: Record<string, unknown>): Promise<void> {
  const cat = await loadCatalog(db);
  const src = cat.sources.find((s) => s.id === id);
  if (!src) throw new InputError("fonte não encontrada");
  const now = new Date().toISOString();
  const stmts: D1PreparedStatement[] = [];

  if (typeof b.enabled === "boolean") {
    if (b.enabled && !src.enabled && cat.sources.filter((s) => s.enabled).length >= MAX_ENABLED_SOURCES)
      throw new InputError(`limite de ${MAX_ENABLED_SOURCES} fontes ativas; desative outra antes`);
    stmts.push(
      b.enabled
        ? db.prepare("DELETE FROM disabled_sources WHERE source_id = ?").bind(id)
        : db.prepare("INSERT OR IGNORE INTO disabled_sources (source_id, disabled_at) VALUES (?, ?)").bind(id, now),
    );
  }
  const wantsEdit = "name" in b || "category" in b || "newCategory" in b;
  if (wantsEdit) {
    if (!src.custom) throw new InputError("fontes fixas não podem ser editadas, só desativadas");
    const name = "name" in b ? cleanName(b.name) : src.name;
    if (!name) throw new InputError("informe um nome");
    const category = "category" in b || "newCategory" in b ? resolveCategory(db, cat, b, now) : { id: src.category, stmt: null };
    if (category.stmt) stmts.push(category.stmt);
    stmts.push(db.prepare("UPDATE custom_sources SET name = ?, category = ? WHERE id = ?").bind(name, category.id, id));
  }
  if (!stmts.length) throw new InputError("envie enabled, name e/ou category");
  await db.batch(stmts);
}

/**
 * Remove uma fonte cadastrada. Os artigos dela vão para a lixeira, menos os favoritos e os comentados,
 * que continuam na lista. Devolve quantos foram para a lixeira.
 */
export async function removeSource(db: D1Database, id: string): Promise<number> {
  const cat = await loadCatalog(db);
  const src = cat.sources.find((s) => s.id === id);
  if (!src) throw new InputError("fonte não encontrada");
  if (!src.custom) throw new InputError("fontes fixas não podem ser removidas, só desativadas");
  const [trashed] = await db.batch([
    db
      .prepare("UPDATE articles SET trashed_at = ? WHERE source_id = ? AND trashed_at IS NULL AND starred = 0 AND note IS NULL")
      .bind(new Date().toISOString(), id),
    db.prepare("DELETE FROM custom_sources WHERE id = ?").bind(id),
    db.prepare("DELETE FROM disabled_sources WHERE source_id = ?").bind(id),
    db.prepare("DELETE FROM source_status WHERE source_id = ?").bind(id),
  ]);
  return trashed.meta.changes ?? 0;
}
