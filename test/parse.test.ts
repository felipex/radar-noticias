import { describe, expect, it } from "vitest";
import { dateFromUrl, findFeedLinks, looksLikeFeed, parseArticleMeta, parseFeed, parseFeedTitle, parseLinkList } from "../src/parse";
import { slugify } from "../src/catalog";
import { SOURCES } from "../src/sources";
import { autoTags } from "../src/ingest";
import { ANTHROPIC_ARTICLE, ANTHROPIC_LIST, ATOM, DEEPSEEK_LIST, RSS } from "./fixtures";

const src = (id: string) => SOURCES.find((s) => s.id === id)!;

describe("parseFeed", () => {
  it("lê RSS com CDATA, entidades e utm", () => {
    const items = parseFeed(RSS, "https://www.cnx-software.com/feed/");
    expect(items).toHaveLength(2);
    expect(items[0]).toEqual({
      url: "https://www.cnx-software.com/2026/12/18/arduino-uwb/",
      title: "$36 Arduino UNO UWB Shield adds indoor positioning – ESP32 inside",
      summary: "The shield uses a Qorvo module & Zephyr RTOS.",
      publishedAt: "2026-12-18T04:22:45.000Z",
    });
  });

  it("lê Atom com link alternate e resumo escapado", () => {
    const [item] = parseFeed(ATOM, "https://devzone.nordicsemi.com/feed");
    expect(item.url).toBe("https://devzone.nordicsemi.com/nordic/nordic-blog/b/blog/posts/meet-the-axon-npu");
    expect(item.summary).toBe("Edge AI on nRF54");
    expect(item.publishedAt).toBe("2026-12-11T08:00:00.000Z");
  });
});

describe("parseLinkList", () => {
  it("pega só links de artigos, sem duplicar, com o melhor texto", () => {
    const s = src("anthropic-news");
    const items = parseLinkList(ANTHROPIC_LIST, s.url, s.linkPattern!);
    expect(items.map((i) => i.url)).toEqual([
      "https://www.anthropic.com/news/model-hardware-standard-arm",
      "https://www.anthropic.com/research/components-of-agent-memory",
    ]);
    expect(items[0].title).toContain("Advancing the Model Hardware Standard with Arm");
  });

  it("DeepSeek: links relativos e data pela URL", () => {
    const s = src("deepseek");
    const items = parseLinkList(DEEPSEEK_LIST, s.url, s.linkPattern!);
    expect(items).toHaveLength(2);
    expect(dateFromUrl(items[0].url)).toBe("2026-12-14T00:00:00.000Z");
  });
});

describe("parseArticleMeta", () => {
  it("usa og:title, description e datePublished", () => {
    expect(parseArticleMeta(ANTHROPIC_ARTICLE)).toEqual({
      title: "Advancing the Model Hardware Standard with Arm",
      summary: "Anthropic and Arm extend the standard & more.",
      publishedAt: "2026-12-16T15:00:00.000Z",
    });
  });
});

describe("autoTags", () => {
  it("combina categoria, tags da fonte e regras", () => {
    const tags = autoTags(src("hackaday"), "ESP32-C5 runs Zephyr RTOS", "with Rust drivers");
    expect(tags).toEqual(expect.arrayContaining(["embarcados", "esp32", "zephyr", "rtos", "rust"]));
    expect(autoTags(src("openai"), "Introducing a new coding agent", "")).toEqual(
      expect.arrayContaining(["ia", "openai", "agentes", "código"]),
    );
  });
});

describe("descoberta de feed", () => {
  it("reconhece feed, lê o título do canal e acha os links da página", () => {
    expect(looksLikeFeed(RSS)).toBe(true);
    expect(looksLikeFeed(ATOM)).toBe(true);
    expect(looksLikeFeed("<!doctype html><html><head></head></html>")).toBe(false);
    expect(parseFeedTitle(RSS)).toBe("CNX Software");
    const html = `<link rel="stylesheet" href="/a.css"><link type="application/atom+xml" rel="alternate" href="atom.xml">
      <link rel='alternate' type='application/rss+xml' href='https://x.com/rss'>`;
    expect(findFeedLinks(html, "https://x.com/blog/")).toEqual(["https://x.com/blog/atom.xml", "https://x.com/rss"]);
  });
  it("slugify tira acentos e símbolos", () => {
    expect(slugify("Segurança da Informação!")).toBe("seguranca-da-informacao");
    expect(slugify("  ")).toBe("");
  });
});
