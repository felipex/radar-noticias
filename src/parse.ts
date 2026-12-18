// Parsers sem dependências: rodam no Worker e no Node (testes).

export interface ParsedItem {
  url: string;
  title: string;
  summary: string;
  publishedAt: string | null; // ISO 8601
}

const ENTITIES: Record<string, string> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ",
  hellip: "…", mdash: "—", ndash: "–", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1] === "x" || e[1] === "X" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

function stripCdata(s: string): string {
  return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
}

/** Remove tags HTML, decodifica entidades e normaliza espaços. */
export function toText(html: string): string {
  return decodeEntities(
    stripCdata(html)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/<[^>]+>/g, " ") // tags que estavam escapadas dentro do CDATA
    .replace(/\s+/g, " ")
    .trim();
}

function tagContent(block: string, names: string[]): string | null {
  for (const name of names) {
    const re = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, "i");
    const m = block.match(re);
    if (m) return stripCdata(m[1]).trim();
  }
  return null;
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, "i"));
  return m ? decodeEntities(m[2] ?? m[3] ?? "") : null;
}

export function toIsoDate(s: string | null | undefined): string | null {
  if (!s) return null;
  const d = new Date(s.trim());
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

export function truncate(s: string, max = 400): string {
  return s.length <= max ? s : s.slice(0, max - 1).trimEnd() + "…";
}

/** Normaliza a URL para servir de chave única (sem fragmento, sem utm_*). */
export function normalizeUrl(raw: string, base?: string): string | null {
  try {
    const u = new URL(decodeEntities(raw.trim()), base);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    u.hash = "";
    for (const k of [...u.searchParams.keys()]) if (k.startsWith("utm_")) u.searchParams.delete(k);
    return u.toString();
  } catch {
    return null;
  }
}

/** Lê RSS 2.0 ou Atom. */
export function parseFeed(xml: string, feedUrl: string): ParsedItem[] {
  const items: ParsedItem[] = [];
  const isAtom = /<feed[\s>]/i.test(xml) && !/<rss[\s>]/i.test(xml);
  const blockRe = isAtom ? /<entry[\s>][\s\S]*?<\/entry>/gi : /<item[\s>][\s\S]*?<\/item>/gi;

  for (const block of xml.match(blockRe) ?? []) {
    let link: string | null = null;
    if (isAtom) {
      const links = block.match(/<link\b[^>]*>/gi) ?? [];
      const alt = links.find((l) => !/\srel=/i.test(l) || /\srel=["']alternate["']/i.test(l)) ?? links[0];
      link = alt ? attr(alt, "href") : null;
    } else {
      link = tagContent(block, ["link"]);
      if (!link) {
        const guid = block.match(/<guid[^>]*isPermaLink=["']true["'][^>]*>([\s\S]*?)<\/guid>/i);
        link = guid ? stripCdata(guid[1]) : null;
      }
    }
    const url = link ? normalizeUrl(link, feedUrl) : null;
    if (!url) continue;

    const title = toText(tagContent(block, ["title"]) ?? "") || url;
    const summary = truncate(toText(tagContent(block, ["description", "summary", "content:encoded", "content"]) ?? ""));
    const publishedAt = toIsoDate(tagContent(block, ["pubDate", "published", "updated", "dc:date"]));
    items.push({ url, title, summary, publishedAt });
  }
  return items;
}

/** Extrai links de uma página de listagem, mantendo só os que casam com o padrão. */
export function parseLinkList(html: string, pageUrl: string, pattern: RegExp): ParsedItem[] {
  const seen = new Map<string, ParsedItem>();
  const anchorRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  for (const m of html.matchAll(anchorRe)) {
    const href = attr(`<a ${m[1]}>`, "href");
    if (!href) continue;
    const url = normalizeUrl(href, pageUrl);
    if (!url || !pattern.test(url)) continue;
    if (url.replace(/\/$/, "") === pageUrl.replace(/\/$/, "")) continue;
    const text = toText(m[2]);
    const prev = seen.get(url);
    // O mesmo artigo costuma aparecer em mais de um link (imagem + título); fica o texto mais útil.
    if (!prev || (text.length > prev.title.length && text.length < 300) || prev.title === url) {
      seen.set(url, { url, title: text || prev?.title || url, summary: "", publishedAt: null });
    }
  }
  return [...seen.values()];
}

/** Lê título, descrição e data das meta tags de um artigo. */
export function parseArticleMeta(html: string): { title: string | null; summary: string | null; publishedAt: string | null } {
  const head = html.slice(0, 200_000);
  const meta = (names: string[]): string | null => {
    for (const tag of head.match(/<meta\b[^>]*>/gi) ?? []) {
      const key = (attr(tag, "property") ?? attr(tag, "name") ?? attr(tag, "itemprop") ?? "").toLowerCase();
      if (names.includes(key)) {
        const c = attr(tag, "content");
        if (c) return c.trim();
      }
    }
    return null;
  };
  const titleTag = head.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  let publishedAt = toIsoDate(meta(["article:published_time", "datepublished", "publish_date", "date", "og:published_time"]));
  if (!publishedAt) {
    const t = head.match(/<time\b[^>]*datetime=["']([^"']+)["']/i);
    publishedAt = toIsoDate(t?.[1]);
  }
  if (!publishedAt) {
    const j = head.match(/"datePublished"\s*:\s*"([^"]+)"/);
    publishedAt = toIsoDate(j?.[1]);
  }
  return {
    title: meta(["og:title", "twitter:title"]) ?? (titleTag ? toText(titleTag[1]) : null),
    summary: meta(["og:description", "description", "twitter:description"]),
    publishedAt,
  };
}

/** Datas no formato das URLs da DeepSeek: /news/news261214 → 2026-12-14. */
export function dateFromUrl(url: string): string | null {
  const m = url.match(/\/news(\d{2})(\d{2})(\d{2})\/?$/);
  if (!m) return null;
  return toIsoDate(`20${m[1]}-${m[2]}-${m[3]}T00:00:00Z`);
}

/** Indica se o texto parece um feed RSS/Atom (e não uma página HTML). */
export function looksLikeFeed(body: string): boolean {
  const head = body.slice(0, 2000).replace(/<\?xml[^>]*>|<!--[\s\S]*?-->/g, "").trimStart();
  return /^<(rss|feed|rdf:RDF)[\s>]/i.test(head);
}

/** Título do feed (o do canal, não o de um item). */
export function parseFeedTitle(xml: string): string | null {
  const head = xml.split(/<(item|entry)[\s>]/i)[0];
  const t = tagContent(head, ["title"]);
  return t ? toText(t) || null : null;
}

/** Endereços de feeds anunciados numa página HTML (<link rel="alternate" type="application/rss+xml">). */
export function findFeedLinks(html: string, pageUrl: string): string[] {
  const out: string[] = [];
  for (const tag of html.slice(0, 300_000).match(/<link\b[^>]*>/gi) ?? []) {
    const rel = (attr(tag, "rel") ?? "").toLowerCase().split(/\s+/);
    const type = (attr(tag, "type") ?? "").toLowerCase();
    if (!rel.includes("alternate") || !/^application\/(rss|atom)\+xml/.test(type)) continue;
    const href = attr(tag, "href");
    const url = href ? normalizeUrl(href, pageUrl) : null;
    if (url && !out.includes(url)) out.push(url);
  }
  return out;
}
