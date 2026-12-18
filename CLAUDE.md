# Radar · contexto para o Claude Code

Agregador pessoal de notícias de IA e sistemas embarcados. Um Worker do Cloudflare busca as fontes,
guarda tudo num banco D1 e serve uma página para ler, marcar, comentar e descartar artigos.
O dono lê principalmente pelo celular: toda mudança na página precisa funcionar bem em ~390 px de largura.
Responda e escreva textos da interface em português do Brasil.

## Produção

| Item | Valor |
|---|---|
| URL | https://radar-noticias.felipexcavalcante819.workers.dev |
| Worker | `radar-noticias` |
| Banco D1 | `radar-noticias`, id `d6a7ca96-b672-4963-8247-be6d8bc3658e` |
| Cloudflare Access | equipe `autumn-dew-5034` (`https://autumn-dew-5034.cloudflareaccess.com`), aplicação "Radar de notícias" |
| Login | código por e-mail, só `felipexcavalcante@gmail.com`; sessão de 1 mês (global e da aplicação) |
| Cron | **nenhum** — a coleta roda só pelo botão ↻ Atualizar (`POST /api/refresh`). Não religar sem o dono pedir. |

`ACCESS_TEAM_DOMAIN` e `ACCESS_AUD` estão em `wrangler.jsonc`. Sem eles, o Worker responde 503 de propósito (falha fechado).
Nunca adicione `ALLOW_NO_AUTH` em produção; ele existe só no `.dev.vars` local.

## Publicar

```bash
npm install
npm test && npm run typecheck
npx wrangler d1 migrations apply radar-noticias --remote   # só se houver migração nova
npm run deploy
```

Requer `CLOUDFLARE_API_TOKEN` (Workers Scripts e D1, escrita) e acesso de rede a `api.cloudflare.com`.
Antes de publicar ou rodar migração remota, confirme com o dono.

Migrações já aplicadas em produção: `0001_init.sql`, `0002_notes.sql`, `0003_trash.sql` (registradas na tabela `d1_migrations`).
A partir de 18/12/2026 o Worker é publicado com `npm run deploy` (wrangler), a partir do código do repositório.
Nesta nuvem, o token fica salvo como segredo de rede do ambiente `radar-noticias` (o proxy injeta no `api.cloudflare.com`):
rode o wrangler com `CLOUDFLARE_API_TOKEN=proxy-injected` e `WRANGLER_SEND_METRICS=false`.

## Como o código está organizado

- `src/sources.ts` — fontes (`feed` = RSS/Atom; `html` = página de listagem + regex de links) e `TAG_RULES` (tags automáticas).
- `src/parse.ts` — parsers sem dependências (rodam no Worker e no Node).
- `src/ingest.ts` — coleta. Regras importantes:
  - deduplicação por URL, consultando `articles` **e** `deleted_urls` (lotes de 45: o D1 aceita no máximo 100 parâmetros);
  - no máximo 60 artigos novos por fonte por coleta (`MAX_NEW_PER_RUN`), gravados com `db.batch`;
  - artigos publicados há mais de 14 dias entram como lidos (`OLD_AFTER_DAYS`);
  - fontes `html` buscam título/resumo/data nas meta tags do artigo, até 5 por fonte e 24 no total por execução (limite de 50 subrequisições do plano gratuito);
  - `purgeTrash`: apaga o que está na lixeira há mais de 14 dias e guarda só a URL em `deleted_urls`, para o artigo não voltar.
- `src/api.ts` — rotas `/api/*` (ver README). Escritas exigem `Origin` igual ao da página.
- `src/access.ts` — valida o JWT do Cloudflare Access (RS256, `aud`, `iss`, `exp`).
- `src/ui.ts` — a página inteira (HTML/CSS/JS sem build). Monta o DOM com `el()` e `textContent`; não use `innerHTML` com dados.
- `migrations/` — schema do D1. Mudança de schema = nova migração numerada; nunca edite uma já aplicada.
- `test/` — vitest; `integration.test.ts` usa um D1 local real (`getPlatformProxy`) com a internet simulada.

## Decisões já tomadas

- CNX Software e Nordic DevZone foram removidas (respondiam HTTP 403 ao Worker por bloqueio de robôs). Nunca contornar bloqueio de robôs fingindo ser navegador; fonte bloqueada = trocar ou remover, perguntando ao dono.
- Plano gratuito do Cloudflare em tudo (Workers, D1, Access).
- Artigos lidos não são apagados automaticamente; só os da lixeira, após 14 dias ou com "Esvaziar agora".
- Comentário por artigo: até 2.000 caracteres; texto vazio apaga; entra na busca.
- Tags automáticas só são aplicadas quando o artigo entra; tag removida pelo dono não volta.

## Pendências

- Fontes `html` (Anthropic, DeepSeek, Kimi) podem quebrar se o site mudar de layout; o erro aparece em
  "Fontes e última coleta", no fim da página.

## Testar a página localmente

```bash
printf 'ALLOW_NO_AUTH=true\n' > .dev.vars
npm run db:migrate:local
npm run dev    # http://localhost:8787
```
