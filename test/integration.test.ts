// Testa coleta + API contra um D1 local real (miniflare), com a internet simulada.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPlatformProxy } from "wrangler";
import { readFileSync, readdirSync, rmSync } from "node:fs";
import { purgeTrash, runIngest, type FetchFn } from "../src/ingest";
import { handleApi } from "../src/api";
import { SOURCES } from "../src/sources";
import worker from "../src/index";
import { ANTHROPIC_ARTICLE, ANTHROPIC_LIST, ATOM, DEEPSEEK_LIST, RSS } from "./fixtures";

const PERSIST = "/tmp/radar-test-d1";
let proxy: Awaited<ReturnType<typeof getPlatformProxy<{ DB: D1Database }>>>;
let db: D1Database;

const pages: Record<string, string> = {
  "https://hackaday.com/blog/feed/": RSS,
  "https://www.zephyrproject.org/feed/": ATOM,
  "https://www.anthropic.com/news": ANTHROPIC_LIST,
  "https://www.anthropic.com/news/model-hardware-standard-arm": ANTHROPIC_ARTICLE,
  "https://api-docs.deepseek.com/news/news1226": DEEPSEEK_LIST,
};
const fakeFetch: FetchFn = async (url) =>
  url in pages ? new Response(pages[url]) : new Response("not found", { status: 404 });
const used = SOURCES.filter((s) => ["hackaday", "zephyr", "anthropic-news", "deepseek", "openai"].includes(s.id));

const call = async (method: string, path: string, body?: unknown) => {
  const url = new URL("https://radar.test" + path);
  const req = new Request(url, { method, body: body ? JSON.stringify(body) : undefined, headers: { origin: "https://radar.test" } });
  const res = await handleApi(req, { DB: db }, url, fakeFetch);
  return { status: res.status, data: (await res.json()) as any };
};

beforeAll(async () => {
  rmSync(PERSIST, { recursive: true, force: true });
  proxy = await getPlatformProxy({ persist: { path: PERSIST } });
  db = proxy.env.DB;
  for (const file of readdirSync("migrations").sort()) {
    const sql = readFileSync(`migrations/${file}`, "utf8").replace(/^--.*$/gm, "");
    for (const stmt of sql.split(";").map((s) => s.trim()).filter(Boolean)) await db.prepare(stmt).run();
  }
});
afterAll(async () => proxy?.dispose());

describe("coleta", () => {
  it("importa as fontes e registra o erro da que falhou", async () => {
    const results = await runIngest(db, fakeFetch, used);
    const by = Object.fromEntries(results.map((r) => [r.source, r]));
    expect(by.hackaday.inserted).toBe(2);
    expect(by.zephyr.inserted).toBe(1);
    expect(by["anthropic-news"].inserted).toBe(2);
    expect(by.deepseek.inserted).toBe(2);
    expect(by.openai.error).toMatch(/HTTP 404/);

    const art = await db.prepare("SELECT * FROM articles WHERE url LIKE '%model-hardware%'").first<any>();
    expect(art.title).toBe("Advancing the Model Hardware Standard with Arm");
    expect(art.published_at).toBe("2026-12-16T15:00:00.000Z");

    // Na primeira importação, artigos com mais de 14 dias já entram como lidos.
    const old = await db.prepare("SELECT read_at FROM articles WHERE url LIKE '%/old/'").first<any>();
    expect(old.read_at).not.toBeNull();
    const ds = await db.prepare("SELECT read_at, published_at FROM articles WHERE url LIKE '%news260424%'").first<any>();
    expect(ds.published_at).toBe("2026-04-24T00:00:00.000Z");
    expect(ds.read_at).not.toBeNull();

    const status = await db.prepare("SELECT * FROM source_status WHERE source_id = 'openai'").first<any>();
    expect(status.last_error).toMatch(/404/);
  });

  it("feed grande: grava no máximo 60 por vez e antigos entram como lidos mesmo fora da 1ª coleta", async () => {
    const now = Date.now();
    const items = Array.from({ length: 150 }, (_, i) =>
      `<item><title>Post ${i}</title><link>https://big.test/p/${i}</link><pubDate>${new Date(now - i * 86_400_000).toUTCString()}</pubDate></item>`,
    ).join("");
    const big = { id: "big", name: "Big", category: "ia" as const, kind: "feed" as const, url: "https://big.test/feed" };
    const f: FetchFn = async () => new Response(`<rss version="2.0"><channel>${items}</channel></rss>`);
    const [r1] = await runIngest(db, f, [big]);
    expect(r1.inserted).toBe(60);
    const [r2] = await runIngest(db, f, [big]);
    expect(r2.inserted).toBe(60);
    const unread = await db.prepare("SELECT COUNT(*) n FROM articles WHERE source_id = 'big' AND read_at IS NULL").first<any>();
    expect(unread.n).toBe(14); // publicados nos últimos 14 dias
    const tags = await db.prepare("SELECT COUNT(*) n FROM article_tags t JOIN articles a ON a.id = t.article_id WHERE a.source_id = 'big'").first<any>();
    expect(tags.n).toBe(120);
    await db.prepare("DELETE FROM article_tags WHERE article_id IN (SELECT id FROM articles WHERE source_id = 'big')").run();
    await db.prepare("DELETE FROM articles WHERE source_id = 'big'").run();
  });

  it("página sem feed: artigo sem data entra como não lido, mesmo na 1ª coleta e fora da ordem", async () => {
    const links = Array.from({ length: 9 }, (_, i) => `<a href="/blog/post-${i}">Post ${i}</a>`).join("");
    const f: FetchFn = async (url) =>
      new Response(url === "https://semdata.test/blog" ? `<html><body>${links}</body></html>` : "<html><head><title>x</title></head></html>");
    const src = { id: "semdata", name: "Sem data", category: "ia", kind: "html" as const, url: "https://semdata.test/blog", linkPattern: /\/blog\/post-\d+$/ };
    const [r] = await runIngest(db, f, [src]);
    expect(r.inserted).toBe(9);
    const unread = await db.prepare("SELECT COUNT(*) n FROM articles WHERE source_id = 'semdata' AND read_at IS NULL").first<any>();
    expect(unread.n).toBe(9);
    await db.prepare("DELETE FROM article_tags WHERE article_id IN (SELECT id FROM articles WHERE source_id = 'semdata')").run();
    await db.prepare("DELETE FROM articles WHERE source_id = 'semdata'").run();
  });

  it("não duplica na segunda execução", async () => {
    const results = await runIngest(db, fakeFetch, used);
    expect(results.reduce((s, r) => s + r.inserted, 0)).toBe(0);
  });
});

describe("API", () => {
  it("lista não lidos com tags, filtra e pagina", async () => {
    const { data } = await call("GET", "/api/articles");
    expect(data.items.every((i: any) => i.read_at === null)).toBe(true);
    const had = data.items.find((i: any) => i.source_id === "hackaday");
    expect(had.tags.map((t: any) => t.tag)).toEqual(expect.arrayContaining(["embarcados", "esp32", "zephyr", "rtos"]));

    const ia = await call("GET", "/api/articles?category=ia&status=all");
    expect(ia.data.items.every((i: any) => ["anthropic-news", "deepseek"].includes(i.source_id))).toBe(true);

    const p1 = await call("GET", "/api/articles?status=all&limit=2");
    expect(p1.data.items).toHaveLength(2);
    const p2 = await call("GET", `/api/articles?status=all&limit=2&cursor=${encodeURIComponent(p1.data.nextCursor)}`);
    const ids = [...p1.data.items, ...p2.data.items].map((i: any) => i.id);
    expect(new Set(ids).size).toBe(ids.length);

    const q = await call("GET", "/api/articles?status=all&q=hardware");
    expect(q.data.items).toHaveLength(1);
  });

  it("marca lido, favorito e edita tags", async () => {
    const { data } = await call("GET", "/api/articles?source=hackaday");
    const id = data.items[0].id;
    expect((await call("PATCH", `/api/articles/${id}`, { read: true, starred: true })).status).toBe(200);
    expect((await call("POST", `/api/articles/${id}/tags`, { tag: "  Ler Depois " })).data.tag).toBe("ler-depois");
    expect((await call("POST", `/api/articles/${id}/tags`, { tag: "<script>" })).status).toBe(400);
    await call("DELETE", `/api/articles/${id}/tags/rtos`);

    const fav = await call("GET", "/api/articles?status=starred&tag=ler-depois");
    expect(fav.data.items).toHaveLength(1);
    const tags = fav.data.items[0].tags.map((t: any) => t.tag);
    expect(tags).toContain("ler-depois");
    expect(tags).not.toContain("rtos");
    expect(fav.data.items[0].read_at).not.toBeNull();
  });

  it("salva, busca e apaga comentário", async () => {
    const { data } = await call("GET", "/api/articles?status=all&source=zephyr");
    const id = data.items[0].id;
    expect(data.items[0].note).toBeNull();
    await call("PATCH", `/api/articles/${id}`, { note: "  Testar no nRF54L15 da bancada \n segunda linha " });
    const found = await call("GET", "/api/articles?status=all&q=bancada");
    expect(found.data.items.map((i: any) => i.id)).toEqual([id]);
    expect(found.data.items[0].note).toBe("Testar no nRF54L15 da bancada \n segunda linha");
    await call("PATCH", `/api/articles/${id}`, { note: "x".repeat(5000) });
    expect((await call("GET", "/api/articles?status=all&source=zephyr")).data.items[0].note).toHaveLength(2000);
    await call("PATCH", `/api/articles/${id}`, { note: "   " });
    expect((await call("GET", "/api/articles?status=all&source=zephyr")).data.items[0].note).toBeNull();
  });

  it("lixeira: some das listas, aparece na aba, é apagada depois de 14 dias e não volta", async () => {
    const { data } = await call("GET", "/api/articles?status=all&source=hackaday");
    const art = data.items.find((i: any) => !i.tags.some((t: any) => t.tag === "ler-depois"));
    const id = art.id, url = art.url;
    await call("PATCH", `/api/articles/${id}`, { trashed: true });
    expect((await call("GET", "/api/articles?status=all&source=hackaday")).data.items.some((i: any) => i.id === id)).toBe(false);
    const trash = await call("GET", "/api/articles?status=trash");
    expect(trash.data.items.map((i: any) => i.id)).toEqual([id]);
    expect((await call("GET", "/api/meta")).data.totals.trashed).toBe(1);

    // restaurar e mandar de novo
    await call("PATCH", `/api/articles/${id}`, { trashed: false });
    expect((await call("GET", "/api/articles?status=trash")).data.items).toHaveLength(0);
    await call("PATCH", `/api/articles/${id}`, { trashed: true });

    // com menos de 14 dias, a atualização não apaga
    expect(await purgeTrash(db)).toBe(0);
    // simula 15 dias na lixeira
    await db.prepare("UPDATE articles SET trashed_at = ? WHERE id = ?").bind(new Date(Date.now() - 15 * 86_400_000).toISOString(), id).run();
    expect(await purgeTrash(db)).toBe(1);
    expect(await db.prepare("SELECT COUNT(*) n FROM article_tags WHERE article_id = ?").bind(id).first<any>()).toEqual({ n: 0 });
    expect(await db.prepare("SELECT url FROM deleted_urls").all<any>()).toMatchObject({ results: [{ url }] });

    // a próxima coleta não traz de volta
    const [r] = await runIngest(db, fakeFetch, used.filter((s) => s.id === "hackaday"));
    expect(r.inserted).toBe(0);
    expect(await db.prepare("SELECT COUNT(*) n FROM articles WHERE url = ?").bind(url).first<any>()).toEqual({ n: 0 });
  });

  it("esvaziar a lixeira apaga tudo que está nela", async () => {
    const { data } = await call("GET", "/api/articles?status=all&source=deepseek");
    for (const i of data.items) await call("PATCH", `/api/articles/${i.id}`, { trashed: true });
    const r = await call("POST", "/api/trash/empty");
    expect(r.data.purged).toBe(data.items.length);
    expect((await call("GET", "/api/articles?status=trash")).data.items).toHaveLength(0);
  });

  it("marca todos os filtrados como lidos e informa os totais", async () => {
    const r = await call("POST", "/api/mark-read", { category: "ia" });
    expect(r.data.updated).toBeGreaterThan(0);
    const left = await call("GET", "/api/articles?category=ia");
    expect(left.data.items).toHaveLength(0);
    const meta = await call("GET", "/api/meta");
    expect(meta.data.sources).toHaveLength(SOURCES.length);
    expect(meta.data.tags.find((t: any) => t.tag === "ler-depois").total).toBe(1);
  });

  it("recusa escrita vinda de outra origem", async () => {
    const url = new URL("https://radar.test/api/mark-read");
    const res = await handleApi(new Request(url, { method: "POST", headers: { origin: "https://evil.test" } }), { DB: db }, url);
    expect(res.status).toBe(403);
  });
});

describe("cadastro de fontes", () => {
  const day = (d: number) => new Date(Date.now() - d * 86_400_000).toUTCString();
  pages["https://blog.exemplo.com/"] = `<html><head><title>Blog</title>
    <link rel="alternate" type="application/rss+xml" title="Feed" href="/feed.xml">
    <link rel="alternate" type="application/rss+xml" title="Comentários" href="/comments/feed.xml"></head><body>oi</body></html>`;
  pages["https://blog.exemplo.com/feed.xml"] = `<?xml version="1.0"?><rss version="2.0"><channel><title>Blog &amp; Exemplo</title>
    <item><title>Novo ataque a firmware</title><link>https://blog.exemplo.com/a1</link><pubDate>${day(1)}</pubDate></item>
    <item><title>Outro post</title><link>https://blog.exemplo.com/a2</link><pubDate>${day(2)}</pubDate></item>
    <item><title>Post antigo</title><link>https://blog.exemplo.com/a3</link><pubDate>${day(40)}</pubDate></item>
  </channel></rss>`;
  pages["https://sem-feed.exemplo.com/"] = "<html><head><title>Sem feed</title></head></html>";

  it("acha o feed pela página, cria a categoria nova e já coleta", async () => {
    const r = await call("POST", "/api/sources", { url: "blog.exemplo.com", newCategory: "Segurança" });
    expect(r.status).toBe(201);
    expect(r.data.source).toMatchObject({ id: "blog-exemplo", name: "Blog & Exemplo", category: "seguranca", url: "https://blog.exemplo.com/feed.xml", custom: true });
    expect(r.data.result).toMatchObject({ inserted: 3 });

    const meta = (await call("GET", "/api/meta")).data;
    expect(meta.categories).toContainEqual({ id: "seguranca", name: "Segurança" });
    expect(meta.sources.find((s: any) => s.id === "blog-exemplo")).toMatchObject({ custom: true, enabled: true, unread: 2 });

    const list = await call("GET", "/api/articles?category=seguranca");
    expect(list.data.items).toHaveLength(2);
    expect(list.data.items[0].tags.map((t: any) => t.tag)).toContain("seguranca");
  });

  it("recusa feed repetido, página sem feed e categoria inexistente", async () => {
    const dup = await call("POST", "/api/sources", { url: "https://blog.exemplo.com/feed.xml", category: "ia" });
    expect(dup.status).toBe(400);
    expect(dup.data.error).toMatch(/já está cadastrado/);
    const none = await call("POST", "/api/sources", { url: "https://sem-feed.exemplo.com/", category: "ia" });
    expect(none.data.error).toMatch(/não encontrei um feed/);
    expect((await call("POST", "/api/sources", { url: "https://x.exemplo.com/", category: "nada" })).data.error).toMatch(/categoria/);
    expect((await call("POST", "/api/sources", { url: "javascript:alert(1)", category: "ia" })).status).toBe(400);
  });

  it("edita a cadastrada; a fixa só pode ser desativada, e desativada não entra na coleta", async () => {
    expect((await call("PATCH", "/api/sources/blog-exemplo", { name: "Exemplo", category: "embarcados" })).status).toBe(200);
    expect((await call("GET", "/api/meta")).data.sources.find((s: any) => s.id === "blog-exemplo")).toMatchObject({ name: "Exemplo", category: "embarcados" });
    expect((await call("PATCH", "/api/sources/hackaday", { name: "x" })).status).toBe(400);
    expect((await call("DELETE", "/api/sources/hackaday")).status).toBe(400);

    expect((await call("PATCH", "/api/sources/hackaday", { enabled: false })).status).toBe(200);
    const ids = (await runIngest(db, fakeFetch)).map((r) => r.source);
    expect(ids).not.toContain("hackaday");
    expect(ids).toContain("blog-exemplo");
    await call("PATCH", "/api/sources/hackaday", { enabled: true });
    expect((await runIngest(db, fakeFetch)).map((r) => r.source)).toContain("hackaday");
  });

  it("remover manda os artigos para a lixeira, menos os favoritos", async () => {
    const { data } = await call("GET", "/api/articles?status=all&source=blog-exemplo");
    await call("PATCH", `/api/articles/${data.items[0].id}`, { starred: true });
    const r = await call("DELETE", "/api/sources/blog-exemplo");
    expect(r.data.trashed).toBe(data.items.length - 1);
    expect((await call("GET", "/api/articles?status=all&source=blog-exemplo")).data.items.map((i: any) => i.id)).toEqual([data.items[0].id]);
    expect((await call("GET", "/api/meta")).data.sources.some((s: any) => s.id === "blog-exemplo")).toBe(false);
  });
});

describe("Worker", () => {
  it("bloqueia tudo quando o Access não está configurado", async () => {
    const res = await worker.fetch(new Request("https://radar.test/"), { DB: db } as any);
    expect(res.status).toBe(503);
  });
  it("serve a página quando liberado em desenvolvimento", async () => {
    const res = await worker.fetch(new Request("https://radar.test/"), { DB: db, ALLOW_NO_AUTH: "true" } as any);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("<title>Radar");
  });
});
