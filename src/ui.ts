export const PAGE = /* html */ `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#0f1720" media="(prefers-color-scheme: dark)">
<meta name="theme-color" content="#f6f4ef" media="(prefers-color-scheme: light)">
<title>Radar · IA e Embarcados</title>
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'><circle cx='16' cy='16' r='14' fill='%23d9822b'/><circle cx='16' cy='16' r='5' fill='white'/></svg>">
<style>
  :root {
    --bg: #f6f4ef; --card: #ffffff; --ink: #1d232a; --muted: #69717b; --line: #e3dfd6;
    --accent: #c46a1b; --accent-soft: #f6e6d6; --ia: #4b5fc1; --emb: #2f8a6b; --danger: #b3402e;
    --radius: 12px; --shadow: 0 1px 2px rgb(0 0 0 / .05);
  }
  @media (prefers-color-scheme: dark) {
    :root { --bg: #0f1720; --card: #17212c; --ink: #e6e9ed; --muted: #95a0ad; --line: #26323f;
      --accent: #f0a050; --accent-soft: #3a2a1a; --ia: #8c9cf0; --emb: #5cc39e; --danger: #f08a78; }
  }
  * { box-sizing: border-box; }
  [hidden] { display: none !important; }
  html { -webkit-text-size-adjust: 100%; }
  body { margin: 0; background: var(--bg); color: var(--ink);
    font: 16px/1.45 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  button, input, select { font: inherit; color: inherit; }
  .wrap { max-width: 760px; margin: 0 auto; padding: 0 14px 80px; }
  header { background: var(--bg); padding: max(10px, env(safe-area-inset-top)) 0 8px;
    border-bottom: 1px solid var(--line); }
  .top { display: flex; align-items: center; gap: 10px; }
  h1 { font-size: 20px; margin: 0; letter-spacing: -.01em; }
  h1 span { color: var(--accent); }
  .count { color: var(--muted); font-size: 14px; }
  .spacer { flex: 1; }
  .btn { border: 1px solid var(--line); background: var(--card); border-radius: 999px; padding: 6px 12px; cursor: pointer;
    min-height: 36px; display: inline-flex; align-items: center; gap: 6px; }
  .btn { white-space: nowrap; }
  .btn:hover { border-color: var(--accent); }
  .btn[disabled] { opacity: .5; cursor: wait; }
  .tabs, .chips { display: flex; gap: 6px; overflow-x: auto; padding: 8px 0 2px; scrollbar-width: none; }
  .tabs::-webkit-scrollbar, .chips::-webkit-scrollbar { display: none; }
  .tab { border: 0; background: transparent; padding: 6px 10px; border-radius: 999px; cursor: pointer; white-space: nowrap; color: var(--muted); }
  .tab[aria-pressed="true"] { background: var(--ink); color: var(--bg); }
  .filters { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding-top: 6px; }
  .filters input { grid-column: 1 / -1; }
  select, input[type=search] { width: 100%; min-height: 38px; border: 1px solid var(--line); background: var(--card); border-radius: 10px; padding: 6px 10px; }
  .bar { display: flex; align-items: center; gap: 8px; padding: 10px 0 4px; font-size: 14px; color: var(--muted); }
  .list { display: grid; gap: 10px; padding-top: 6px; }
  .card { background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); padding: 12px 14px; box-shadow: var(--shadow); }
  .card.read { opacity: .62; }
  .meta { display: flex; gap: 8px; align-items: center; font-size: 13px; color: var(--muted); flex-wrap: wrap; }
  .dot { width: 8px; height: 8px; border-radius: 50%; flex: none; }
  .title { display: block; font-size: 17px; font-weight: 600; color: var(--ink); text-decoration: none; margin: 4px 0; line-height: 1.3; }
  .title:visited { color: var(--ink); }
  .title:hover { color: var(--accent); }
  .summary { margin: 0; color: var(--muted); font-size: 14.5px; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 10px; }
  .tag { display: inline-flex; align-items: center; gap: 2px; font-size: 12.5px; background: var(--accent-soft); color: var(--ink);
    border-radius: 999px; padding: 2px 4px 2px 9px; border: 0; }
  .tag.auto { background: transparent; border: 1px dashed var(--line); }
  .tag button { border: 0; background: none; cursor: pointer; padding: 0 5px; color: var(--muted); font-size: 14px; line-height: 1; }
  .tag .name { cursor: pointer; }
  .actions { margin-left: auto; display: flex; gap: 4px; }
  .icon { border: 1px solid var(--line); background: transparent; border-radius: 999px; min-width: 36px; height: 36px; cursor: pointer; font-size: 15px; }
  .icon[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: #fff; }
  .addtag { width: 120px; min-height: 30px; font-size: 13px; padding: 2px 8px; border-radius: 999px; border: 1px dashed var(--line); background: transparent; }
  .empty { text-align: center; color: var(--muted); padding: 40px 0; }
  .more { display: block; margin: 16px auto; }
  details.sources { margin-top: 24px; font-size: 14px; }
  details.sources summary { cursor: pointer; color: var(--muted); }
  .srcs { display: grid; gap: 2px; margin-top: 8px; }
  .src { display: grid; grid-template-columns: 8px 1fr auto; gap: 0 10px; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--line); }
  .src .info { display: grid; min-width: 0; }
  .src a { color: var(--ink); overflow-wrap: anywhere; }
  .src .count { font-size: 12.5px; }
  .src .err { grid-column: 2 / -1; }
  .src .err { color: var(--danger); font-size: 12.5px; }
  .src.off { opacity: .55; }
  .src .acts { display: flex; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
  .mini { border: 1px solid var(--line); background: transparent; border-radius: 999px; padding: 2px 10px; min-height: 30px; cursor: pointer; font-size: 13px; }
  .mini.danger { color: var(--danger); }
  .srchead { display: flex; margin: 10px 0 4px; }
  .srcform { display: grid; gap: 10px; margin: 8px 0 12px; padding: 12px; background: var(--card); border: 1px solid var(--line); border-radius: var(--radius); }
  .srcform h2 { font-size: 16px; margin: 0; }
  .srcform label { display: grid; gap: 4px; font-size: 13.5px; color: var(--muted); }
  .srcform input, .srcform select { width: 100%; min-height: 40px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); border-radius: 10px; padding: 6px 10px; font-size: 16px; }
  .srcform input:disabled { opacity: .7; }
  .srcform .hint { font-size: 12.5px; color: var(--muted); margin: 0; }
  .note { margin: 8px 0 0; padding: 8px 10px; border-left: 3px solid var(--accent); background: var(--accent-soft); border-radius: 6px; font-size: 14.5px; white-space: pre-wrap; overflow-wrap: anywhere; cursor: pointer; }
  .note-edit { margin-top: 8px; display: grid; gap: 6px; }
  .note-input { width: 100%; border: 1px solid var(--line); background: var(--card); border-radius: 10px; padding: 8px 10px; font: inherit; font-size: 15px; color: inherit; resize: vertical; }
  .note-btns { display: flex; gap: 6px; align-items: center; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: #fff; }
  .toast { position: fixed; left: 50%; bottom: max(16px, env(safe-area-inset-bottom)); transform: translateX(-50%);
    background: var(--ink); color: var(--bg); padding: 8px 14px; border-radius: 10px; font-size: 14px; opacity: 0; transition: opacity .2s; pointer-events: none; }
  .toast.show { opacity: 1; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <div class="top">
      <h1>Radar <span>·</span></h1>
      <span class="count" id="count"></span>
      <span class="spacer"></span>
      <button class="btn" id="refresh" title="Buscar novidades agora">↻ Atualizar</button>
    </div>
    <div class="tabs" role="group" aria-label="Situação">
      <button class="tab" data-status="unread">Não lidos</button>
      <button class="tab" data-status="starred">Favoritos</button>
      <button class="tab" data-status="read">Lidos</button>
      <button class="tab" data-status="all">Todos</button>
      <button class="tab" data-status="trash">Lixeira</button>
    </div>
    <div class="chips" id="cats" role="group" aria-label="Assunto"></div>
    <div class="filters">
      <select id="source" aria-label="Fonte"><option value="">Todas as fontes</option></select>
      <select id="tag" aria-label="Tag"><option value="">Todas as tags</option></select>
      <input id="q" type="search" placeholder="Buscar no título, resumo ou comentário" enterkeyhint="search">
    </div>
  </header>

  <div class="bar">
    <span id="status"></span><span class="spacer"></span>
    <button class="btn" id="markall">✓ Marcar estes como lidos</button>
  </div>
  <div class="bar" id="trashbar" hidden>
    <span>Artigos na lixeira são apagados de vez depois de 14 dias.</span><span class="spacer"></span>
    <button class="btn" id="emptytrash">Esvaziar agora</button>
  </div>
  <div class="list" id="list"></div>
  <button class="btn more" id="more" hidden>Carregar mais</button>

  <details class="sources" id="srcbox">
    <summary>Fontes e última coleta</summary>
    <div class="srchead"><button class="btn" id="addsrc">+ Cadastrar fonte</button></div>
    <form class="srcform" id="srcform" hidden novalidate>
      <h2 id="sf-title">Cadastrar fonte</h2>
      <label>Endereço do site ou do feed
        <input id="sf-url" type="text" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="https://exemplo.com/blog">
      </label>
      <p class="hint" id="sf-urlhint">Só sites com RSS ou Atom. Se colar o endereço do site, o Radar procura o feed sozinho.</p>
      <label>Nome <input id="sf-name" maxlength="60" placeholder="Opcional: usa o título do feed"></label>
      <label>Categoria <select id="sf-cat"></select></label>
      <label id="sf-newcat-l" hidden>Nome da nova categoria <input id="sf-newcat" maxlength="40" placeholder="Ex.: Segurança"></label>
      <div class="note-btns">
        <span class="spacer"></span>
        <button type="button" class="btn" id="sf-cancel">Cancelar</button>
        <button type="submit" class="btn primary" id="sf-save">Cadastrar</button>
      </div>
    </form>
    <div class="srcs" id="srcs"></div>
  </details>
</div>
<div class="toast" id="toast" role="status"></div>

<script>
const state = { status: "unread", category: "", source: "", tag: "", q: "", cursor: null, meta: null };
const $ = (id) => document.getElementById(id);
const sourceInfo = (id) => state.meta?.sources.find((s) => s.id === id);
const PALETTE = ["#c0563f", "#8a5cc2", "#2f7fb8", "#b08a1e", "#c2477f", "#4f8f3a", "#d07a2a", "#5b7d99"];
function catColor(id) {
  if (id === "ia") return "var(--ia)";
  if (id === "embarcados") return "var(--emb)";
  let h = 0; for (const c of String(id || "")) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return id ? PALETTE[h % PALETTE.length] : "var(--line)";
}
const dot = (cat) => el("span", { class: "dot", style: "background:" + catColor(cat) });
const usedCategories = () => (state.meta?.categories || []).filter((c) => state.meta.sources.some((s) => s.category === c.id));

function toast(msg) { const t = $("toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove("show"), 2500); }

async function api(path, opts = {}) {
  const res = await fetch(path, { headers: { "content-type": "application/json" }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Erro " + res.status);
  return data;
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k.startsWith("aria-")) e.setAttribute(k, String(v));
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? "" : v);
  }
  for (const k of kids.flat()) if (k != null) e.append(k);
  return e;
}

const rtf = new Intl.RelativeTimeFormat("pt-BR", { numeric: "auto" });
function when(iso) {
  if (!iso) return "";
  const d = new Date(iso), s = (d - Date.now()) / 1000, a = Math.abs(s);
  if (a < 60) return "agora";
  if (a < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (a < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (a < 30 * 86400) return rtf.format(Math.round(s / 86400), "day");
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "short", year: "numeric" });
}

function syncControls() {
  document.querySelectorAll("[data-status]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.status === state.status));
  document.querySelectorAll("[data-category]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.category === state.category));
  $("source").value = state.source; $("tag").value = state.tag; $("q").value = state.q;
  $("markall").hidden = state.status !== "unread";
  $("trashbar").hidden = state.status !== "trash";
  const p = new URLSearchParams();
  for (const k of ["status", "category", "source", "tag", "q"]) if (state[k] && !(k === "status" && state[k] === "unread")) p.set(k, state[k]);
  history.replaceState(null, "", p.toString() ? "?" + p : location.pathname);
}

function query(extra = {}) {
  const p = new URLSearchParams();
  for (const k of ["status", "category", "source", "tag", "q"]) if (state[k]) p.set(k, state[k]);
  for (const [k, v] of Object.entries(extra)) if (v) p.set(k, v);
  return p.toString();
}

async function loadMeta() {
  state.meta = await api("/api/meta");
  const m = state.meta;
  $("count").textContent = (m.totals?.unread ?? 0) + " não lidos";
  const src = $("source"), cur = state.source;
  src.replaceChildren(el("option", { value: "" }, "Todas as fontes"));
  const cats = usedCategories();
  for (const cat of cats) {
    const g = el("optgroup", { label: cat.name });
    for (const s of m.sources.filter((s) => s.category === cat.id)) g.append(el("option", { value: s.id }, s.name + (s.unread ? " (" + s.unread + ")" : "") + (s.enabled ? "" : " · desativada")));
    src.append(g);
  }
  src.value = cur;
  $("cats").replaceChildren(...[{ id: "", name: "Tudo" }, ...cats].map((c) =>
    el("button", { class: "tab", "data-category": c.id, "aria-pressed": c.id === state.category, onclick: () => { state.category = c.id; reload(); } }, c.name)));
  const tg = $("tag"), curT = state.tag;
  tg.replaceChildren(el("option", { value: "" }, "Todas as tags"), ...m.tags.map((t) => el("option", { value: t.tag }, t.tag + (t.unread ? " (" + t.unread + ")" : ""))));
  tg.value = curT;
  $("srcs").replaceChildren(...m.sources.map((s) => el("div", { class: "src" + (s.enabled ? "" : " off") },
    dot(s.category),
    el("span", { class: "info" },
      el("a", { href: s.url, target: "_blank", rel: "noopener" }, s.name),
      el("span", { class: "count" }, (s.custom ? "cadastrada · " : "") + (!s.enabled ? "desativada" : s.status?.last_ok ? "ok " + when(s.status.last_ok) : "ainda não coletada"))),
    el("span", { class: "acts" },
      s.custom ? el("button", { class: "mini", onclick: () => openSourceForm(s) }, "Editar") : null,
      s.custom ? el("button", { class: "mini danger", onclick: () => removeSource(s) }, "Remover") : null,
      el("button", { class: "mini", title: s.enabled ? "Parar de coletar esta fonte" : "Voltar a coletar esta fonte", onclick: () => toggleSource(s) }, s.enabled ? "Desativar" : "Ativar")),
    s.enabled && s.status?.last_error ? el("span", { class: "err" }, "⚠ " + s.status.last_error) : null)));
}

// ---------- Cadastro de fontes ----------
let editingSource = null;
function fillCategorySelect(selected) {
  const sel = $("sf-cat");
  sel.replaceChildren(...(state.meta?.categories || []).map((c) => el("option", { value: c.id }, c.name)), el("option", { value: "__new" }, "+ Nova categoria…"));
  sel.value = selected || sel.options[0].value;
  $("sf-newcat-l").hidden = sel.value !== "__new";
}
function openSourceForm(s) {
  editingSource = s || null;
  $("srcbox").open = true;
  $("sf-title").textContent = s ? "Editar fonte" : "Cadastrar fonte";
  $("sf-save").textContent = s ? "Salvar" : "Cadastrar";
  $("sf-url").value = s ? s.url : ""; $("sf-url").disabled = !!s;
  $("sf-urlhint").hidden = !!s;
  $("sf-name").value = s ? s.name : ""; $("sf-newcat").value = "";
  fillCategorySelect(s ? s.category : (state.category || ""));
  $("srcform").hidden = false; $("addsrc").hidden = true;
  setTimeout(() => (s ? $("sf-name") : $("sf-url")).focus(), 0);
}
function closeSourceForm() { $("srcform").hidden = true; $("addsrc").hidden = false; editingSource = null; }
async function saveSource(e) {
  e.preventDefault();
  const b = { name: $("sf-name").value.trim() };
  if ($("sf-cat").value === "__new") b.newCategory = $("sf-newcat").value.trim(); else b.category = $("sf-cat").value;
  if (b.category === undefined && !b.newCategory) return toast("Informe o nome da nova categoria");
  const btn = $("sf-save"); btn.disabled = true;
  try {
    if (editingSource) {
      if (!b.name) return toast("Informe um nome");
      await api("/api/sources/" + editingSource.id, { method: "PATCH", body: JSON.stringify(b) });
      toast("Fonte atualizada");
    } else {
      b.url = $("sf-url").value.trim();
      if (!b.url) return toast("Informe o endereço do site ou do feed");
      btn.textContent = "Procurando o feed…";
      const r = await api("/api/sources", { method: "POST", body: JSON.stringify(b) });
      const n = r.result?.inserted || 0;
      toast("“" + r.source.name + "” cadastrada" + (r.result?.error ? " · erro na coleta: " + r.result.error : " · " + n + " artigo" + (n === 1 ? "" : "s")));
    }
    closeSourceForm(); await loadMeta(); reload();
  } catch (err) { toast(err.message); }
  finally { btn.disabled = false; btn.textContent = editingSource ? "Salvar" : "Cadastrar"; }
}
async function toggleSource(s) {
  try {
    await api("/api/sources/" + s.id, { method: "PATCH", body: JSON.stringify({ enabled: !s.enabled }) });
    toast(s.enabled ? "“" + s.name + "” desativada: não entra mais na coleta" : "“" + s.name + "” ativada");
    await loadMeta();
  } catch (e) { toast(e.message); }
}
async function removeSource(s) {
  if (!confirm("Remover a fonte “" + s.name + "”? Os artigos dela vão para a lixeira, menos os favoritos e os comentados.")) return;
  try {
    const r = await api("/api/sources/" + s.id, { method: "DELETE" });
    toast("Fonte removida · " + r.trashed + " artigo" + (r.trashed === 1 ? "" : "s") + " na lixeira");
    if (state.source === s.id) state.source = "";
    await loadMeta(); reload();
  } catch (e) { toast(e.message); }
}

function tagChip(article, t) {
  return el("span", { class: "tag" + (t.auto ? " auto" : ""), title: t.auto ? "tag automática" : "tag manual" },
    el("span", { class: "name", onclick: () => { state.tag = t.tag; reload(); } }, t.tag),
    el("button", { "aria-label": "remover tag " + t.tag, onclick: async () => {
      await api("/api/articles/" + article.id + "/tags/" + encodeURIComponent(t.tag), { method: "DELETE" });
      article.tags = article.tags.filter((x) => x.tag !== t.tag); render(article);
    } }, "×"));
}

async function setTrash(a, trashed) {
  try {
    await api("/api/articles/" + a.id, { method: "PATCH", body: JSON.stringify({ trashed }) });
    const card = cards.get(a.id); cards.delete(a.id); if (card) card.remove();
    toast(trashed ? "Movido para a lixeira" : "Restaurado");
    loadMeta();
  } catch (e) { toast(e.message); }
}

const editingNotes = new Set();
function noteView(a) {
  if (editingNotes.has(a.id)) {
    const ta = el("textarea", { class: "note-input", rows: "3", maxlength: "2000", placeholder: "Seu comentário…", "aria-label": "Comentário" });
    ta.value = a.note || "";
    const close = () => { editingNotes.delete(a.id); render(a); };
    const save = async () => {
      const note = ta.value.trim();
      try { await api("/api/articles/" + a.id, { method: "PATCH", body: JSON.stringify({ note }) }); a.note = note || null; close(); }
      catch (e) { toast(e.message); }
    };
    ta.addEventListener("keydown", (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) save(); if (e.key === "Escape") close(); });
    setTimeout(() => ta.focus(), 0);
    return el("div", { class: "note-edit" }, ta, el("div", { class: "note-btns" },
      a.note ? el("button", { class: "btn", onclick: () => { ta.value = ""; save(); } }, "Apagar") : null,
      el("span", { class: "spacer" }),
      el("button", { class: "btn", onclick: close }, "Cancelar"),
      el("button", { class: "btn primary", onclick: save }, "Salvar")));
  }
  return a.note ? el("p", { class: "note", title: "Editar comentário", onclick: () => { editingNotes.add(a.id); render(a); } }, a.note) : null;
}

const cards = new Map();
function render(a) {
  const s = sourceInfo(a.source_id);
  const setRead = async (read) => {
    if (!!a.read_at === read) return;
    a.read_at = read ? new Date().toISOString() : null; render(a);
    try { await api("/api/articles/" + a.id, { method: "PATCH", body: JSON.stringify({ read }) }); loadMeta(); }
    catch (e) { toast(e.message); }
  };
  const input = el("input", { class: "addtag", placeholder: "+ tag", "aria-label": "Adicionar tag", enterkeyhint: "done" });
  input.addEventListener("keydown", async (e) => {
    if (e.key !== "Enter" || !input.value.trim()) return;
    try {
      const r = await api("/api/articles/" + a.id + "/tags", { method: "POST", body: JSON.stringify({ tag: input.value }) });
      a.tags = a.tags.filter((x) => x.tag !== r.tag).concat([{ tag: r.tag, auto: 0 }]); render(a); loadMeta();
    } catch (err) { toast(err.message); }
  });
  const card = el("article", { class: "card" + (a.read_at ? " read" : "") },
    el("div", { class: "meta" }, dot(s?.category), s?.name || a.source_id,
      el("time", { datetime: a.published_at || a.fetched_at, title: new Date(a.published_at || a.fetched_at).toLocaleString("pt-BR") },
        when(a.published_at || a.fetched_at) + (a.published_at ? "" : " (visto)"))),
    el("a", { class: "title", href: a.url, target: "_blank", rel: "noopener", onclick: () => setRead(true), onauxclick: () => setRead(true) }, a.title),
    a.summary ? el("p", { class: "summary" }, a.summary) : null,
    noteView(a),
    el("div", { class: "row" }, ...a.tags.filter((t) => !(t.auto && t.tag === s?.category)).map((t) => tagChip(a, t)), input,
      el("span", { class: "actions" },
        el("button", { class: "icon", title: a.trashed_at ? "Restaurar" : "Mover para a lixeira", "aria-label": a.trashed_at ? "Restaurar" : "Mover para a lixeira", onclick: () => setTrash(a, !a.trashed_at) }, a.trashed_at ? "↩" : "🗑"),
        el("button", { class: "icon", "aria-pressed": !!a.note, title: a.note ? "Editar comentário" : "Comentar", onclick: () => { editingNotes.has(a.id) ? editingNotes.delete(a.id) : editingNotes.add(a.id); render(a); } }, "💬"),
        el("button", { class: "icon", "aria-pressed": !!a.starred, title: "Favorito", onclick: async () => {
          a.starred = a.starred ? 0 : 1; render(a);
          await api("/api/articles/" + a.id, { method: "PATCH", body: JSON.stringify({ starred: !!a.starred }) });
        } }, "★"),
        el("button", { class: "icon", "aria-pressed": !!a.read_at, title: a.read_at ? "Marcar como não lido" : "Marcar como lido", onclick: () => setRead(!a.read_at) }, "✓"))));
  const old = cards.get(a.id); cards.set(a.id, card);
  if (old) old.replaceWith(card); else $("list").append(card);
}

async function load(append) {
  if (!append) { state.cursor = null; cards.clear(); $("list").replaceChildren(); }
  $("status").textContent = "Carregando…";
  try {
    const r = await api("/api/articles?" + query({ cursor: state.cursor }));
    r.items.forEach(render);
    state.cursor = r.nextCursor;
    $("more").hidden = !r.nextCursor;
    const n = cards.size;
    $("status").textContent = n ? n + (r.nextCursor ? "+" : "") + " artigo" + (n > 1 ? "s" : "") : "";
    if (!n) $("list").append(el("p", { class: "empty" }, state.status === "unread" ? "Nada novo por aqui. 🎉" : "Nenhum artigo com esses filtros."));
  } catch (e) { $("status").textContent = e.message; }
}
function reload() { syncControls(); load(false); }

document.querySelectorAll("[data-status]").forEach((b) => b.onclick = () => { state.status = b.dataset.status; reload(); });
$("addsrc").onclick = () => openSourceForm(null);
$("sf-cancel").onclick = closeSourceForm;
$("sf-cat").onchange = (e) => { $("sf-newcat-l").hidden = e.target.value !== "__new"; if (e.target.value === "__new") $("sf-newcat").focus(); };
$("srcform").onsubmit = saveSource;
$("source").onchange = (e) => { state.source = e.target.value; reload(); };
$("tag").onchange = (e) => { state.tag = e.target.value; reload(); };
let qTimer; $("q").oninput = (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value.trim(); reload(); }, 350); };
$("more").onclick = () => load(true);
$("emptytrash").onclick = async () => {
  if (!confirm("Apagar de vez todos os artigos da lixeira? Isso não pode ser desfeito.")) return;
  try {
    const r = await api("/api/trash/empty", { method: "POST" });
    toast(r.purged + " apagado" + (r.purged === 1 ? "" : "s")); await loadMeta(); reload();
  } catch (e) { toast(e.message); }
};
$("markall").onclick = async () => {
  if (!confirm("Marcar como lidos todos os artigos não lidos com os filtros atuais?")) return;
  const r = await api("/api/mark-read", { method: "POST", body: JSON.stringify({ category: state.category, source: state.source, tag: state.tag, q: state.q }) });
  toast(r.updated + " marcados como lidos"); await loadMeta(); reload();
};
$("refresh").onclick = async () => {
  const b = $("refresh"); b.disabled = true; b.textContent = "↻ Buscando…";
  try {
    const r = await api("/api/refresh", { method: "POST" });
    const n = r.results.reduce((s, x) => s + x.inserted, 0), errs = r.results.filter((x) => x.error).length;
    toast(n + " novo" + (n === 1 ? "" : "s") + (errs ? " · " + errs + " fonte(s) com erro" : ""));
    await loadMeta(); reload();
  } catch (e) { toast(e.message); }
  finally { b.disabled = false; b.textContent = "↻ Atualizar"; }
};

const p = new URLSearchParams(location.search);
for (const k of ["status", "category", "source", "tag", "q"]) if (p.get(k)) state[k] = p.get(k);
loadMeta().then(reload).catch((e) => { $("status").textContent = e.message; });
</script>
</body>
</html>`;
