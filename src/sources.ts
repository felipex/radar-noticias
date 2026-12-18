// Fontes acompanhadas pelo Radar.
// kind "feed": RSS ou Atom.
// kind "html": página de listagem sem feed; o Worker extrai os links que casam com `linkPattern`.

/** Identificador da categoria: "ia", "embarcados" ou uma criada pela página. Vira também tag automática. */
export type Category = string;

export interface CategoryInfo {
  id: string;
  name: string;
}

/** Categorias fixas. As criadas pela página ficam na tabela `categories`. */
export const BUILTIN_CATEGORIES: CategoryInfo[] = [
  { id: "ia", name: "IA" },
  { id: "embarcados", name: "Embarcados" },
];

export interface Source {
  id: string;
  name: string;
  category: Category;
  kind: "feed" | "html";
  url: string;
  /** Só para kind "html": regex aplicada ao href (já absoluto) dos links da página. */
  linkPattern?: RegExp;
  /** Tags fixas aplicadas a todo artigo da fonte. */
  tags?: string[];
}

export const SOURCES: Source[] = [
  // ---------- IA ----------
  {
    id: "anthropic-news",
    name: "Anthropic News",
    category: "ia",
    kind: "html",
    url: "https://www.anthropic.com/news",
    linkPattern: /^https:\/\/www\.anthropic\.com\/(news|research)\/[a-z0-9]+(-[a-z0-9]+)+\/?$/, // exige hífen: exclui categorias como /news/features
    tags: ["anthropic"],
  },
  {
    id: "anthropic-engineering",
    name: "Anthropic Engineering",
    category: "ia",
    kind: "html",
    url: "https://www.anthropic.com/engineering",
    linkPattern: /^https:\/\/www\.anthropic\.com\/(engineering|research)\/[a-z0-9]+(-[a-z0-9]+)+\/?$/,
    tags: ["anthropic"],
  },
  {
    id: "openai",
    name: "OpenAI News",
    category: "ia",
    kind: "feed",
    url: "https://openai.com/news/rss.xml",
    tags: ["openai"],
  },
  {
    id: "google-ai",
    name: "Google AI Blog",
    category: "ia",
    kind: "feed",
    url: "https://blog.google/technology/ai/rss/",
    tags: ["google"],
  },
  {
    id: "deepmind",
    name: "Google DeepMind",
    category: "ia",
    kind: "feed",
    url: "https://deepmind.google/blog/rss.xml",
    tags: ["google"],
  },
  {
    id: "deepseek",
    name: "DeepSeek News",
    category: "ia",
    kind: "html",
    url: "https://api-docs.deepseek.com/news/news1226",
    linkPattern: /^https:\/\/api-docs\.deepseek\.com\/news\/news\d+\/?$/,
    tags: ["deepseek"],
  },
  {
    id: "kimi",
    name: "Kimi (Moonshot AI)",
    category: "ia",
    kind: "html",
    url: "https://www.kimi.com/en/blog/",
    linkPattern: /^https:\/\/www\.kimi\.com\/en\/blog\/[a-z0-9-]+\/?$/,
    tags: ["kimi"],
  },

  // ---------- Embarcados ----------
  { id: "hackaday", name: "Hackaday", category: "embarcados", kind: "feed", url: "https://hackaday.com/blog/feed/" },
  {
    id: "interrupt",
    name: "Interrupt (Memfault/Nordic)",
    category: "embarcados",
    kind: "feed",
    url: "https://interrupt.nordicsemi.com/feed.xml",
  },
  {
    id: "espressif",
    name: "Espressif Developer",
    category: "embarcados",
    kind: "feed",
    url: "https://developer.espressif.com/blog/index.xml",
    tags: ["esp32"],
  },
  {
    id: "zephyr",
    name: "Zephyr Project",
    category: "embarcados",
    kind: "feed",
    url: "https://www.zephyrproject.org/feed/",
    tags: ["zephyr"],
  },
  {
    id: "raspberrypi",
    name: "Raspberry Pi",
    category: "embarcados",
    kind: "feed",
    url: "https://www.raspberrypi.com/news/feed/",
    tags: ["raspberry-pi"],
  },
  { id: "embedded-com", name: "Embedded.com", category: "embarcados", kind: "feed", url: "https://www.embedded.com/feed/" },
  { id: "embarcados", name: "Embarcados", category: "embarcados", kind: "feed", url: "https://embarcados.com.br/feed/" },
];

/**
 * Tags automáticas: se o título ou o resumo casar com a regex, a tag é aplicada.
 * Edite à vontade; as tags manuais que você colocar pela página nunca são removidas por estas regras.
 */
export const TAG_RULES: { tag: string; pattern: RegExp }[] = [
  { tag: "esp32", pattern: /\besp32|\bespressif|\besp-idf/i },
  { tag: "raspberry-pi", pattern: /raspberry\s*pi|\brp2040|\brp2350/i },
  { tag: "stm32", pattern: /\bstm32|stmicro/i },
  { tag: "nordic", pattern: /\bnrf\d|nordic semi/i },
  { tag: "zephyr", pattern: /\bzephyr\b/i },
  { tag: "rtos", pattern: /\brtos\b|freertos|threadx|nuttx/i },
  { tag: "rust", pattern: /\brust\b|embassy/i },
  { tag: "risc-v", pattern: /risc-?v/i },
  { tag: "arm", pattern: /\bcortex-[amr]\d|\barm\b/i },
  { tag: "linux-embarcado", pattern: /embedded linux|linux embarcado|yocto|buildroot|u-boot/i },
  { tag: "edge-ai", pattern: /tinyml|edge ai|ia na borda|\bnpu\b|on-device|tensorflow lite|litert/i },
  { tag: "bluetooth", pattern: /bluetooth|\bble\b|le audio/i },
  { tag: "matter-thread", pattern: /\bmatter\b|\bthread\b(?! of)|zigbee/i },
  { tag: "pcb", pattern: /\bpcbs?\b|kicad|placa de circuito/i },
  { tag: "modelo", pattern: /\b(release|launch|introducing|lançamento)\b.*\b(model|modelo)\b|\bgpt-\d|\bgemini \d|\bclaude (opus|sonnet|haiku|fable)|\bkimi k\d|deepseek-v\d/i },
  { tag: "agentes", pattern: /\bagent(s|ic)?\b|\bagente(s)?\b/i },
  { tag: "código", pattern: /\bcoding\b|\bcode\b|programação|\bcli\b|\bsdk\b/i },
  { tag: "segurança", pattern: /\bsecurity|safety|segurança|vulnerab/i },
  { tag: "pesquisa", pattern: /\bresearch|paper|benchmark|pesquisa/i },
];
