# Radar · IA e Embarcados

Agregador pessoal de notícias que roda no Cloudflare (plano gratuito):

- **Worker** busca as fontes quando você toca em **↻ Atualizar** (não há coleta automática; para ligar, configure um cron em `wrangler.jsonc`).
- **D1** guarda os artigos, o que já foi lido, os favoritos e as tags.
- **Página web** (no próprio Worker) para ler pelo celular ou computador: filtros por assunto, fonte, tag e busca; marcar como lido; favoritar; adicionar e remover tags; escrever um comentário (💬) em qualquer artigo; mandar para a lixeira (🗑).
- **Cloudflare Access** deixa a página só para você (login com código enviado ao seu e-mail).

## Fontes

| IA | Embarcados |
|---|---|
| Anthropic News e Engineering¹ | Hackaday |
| OpenAI News | Interrupt (Memfault/Nordic) |
| Google AI Blog | Espressif Developer |
| Google DeepMind | Zephyr Project |
| DeepSeek (notas de lançamento)¹ | Raspberry Pi |
| Kimi / Moonshot AI¹ | Embedded.com |
| | Embarcados (embarcados.com.br) |

¹ Sem RSS oficial: o Worker lê a página de listagem e, para cada artigo novo, busca título, resumo e data nas meta tags do próprio artigo. Se o site mudar de layout, a fonte aparece com erro em **Fontes e última coleta**, no fim da página.

### Cadastrar, editar e desativar fontes pela página

Em **Fontes e última coleta**, no fim da página:

- **+ Cadastrar fonte**: cole o endereço do site ou do feed. Só entram sites com **RSS ou Atom**. Se você colar o endereço do site, o Worker procura o feed anunciado na página (`<link rel="alternate">`). O nome é opcional: sem ele, a fonte usa o título do feed. A categoria pode ser uma das existentes ou uma **nova** (vira também uma aba de assunto e uma tag automática). Os artigos da fonte nova são buscados na hora.
- **Editar** e **Remover**: só para as fontes cadastradas pela página. Ao remover uma fonte, os artigos dela vão para a lixeira, menos os favoritos e os comentados.
- **Desativar / Ativar**: vale para qualquer fonte, inclusive as fixas. Uma fonte desativada não entra na coleta, mas os artigos dela continuam na lista.
- Limite de 22 fontes ativas, por causa dos limites do plano gratuito em cada coleta (50 requisições externas e 50 consultas ao D1).

Fontes sem feed (lidas pela página HTML, como as marcadas com ¹) só podem ser adicionadas no código, em `src/sources.ts`. As regras de tags automáticas ficam no mesmo arquivo (`TAG_RULES`).

### Comportamento da coleta

- Artigos publicados há mais de 14 dias já entram como lidos, para você não começar com centenas de pendências. Artigos sem data (comuns nas fontes sem feed) entram como não lidos. Cada fonte grava no máximo 60 artigos novos por coleta; o restante entra nas seguintes.
- **Lixeira:** artigos mandados para a lixeira somem das listas e ficam na aba **Lixeira**, de onde podem ser restaurados (↩). Os que estão lá há mais de 14 dias são apagados de vez a cada **Atualizar**; **Esvaziar agora** apaga todos na hora. Do artigo apagado fica só o endereço (tabela `deleted_urls`), para ele não voltar na próxima atualização.
- Tags automáticas são aplicadas só quando o artigo entra. Se você remover uma, ela não volta.

## Publicar

### Pelo Claude (conector do Cloudflare)

Com o conector do Cloudflare ligado, peça ao Claude para publicar este repositório. Ele cria o banco D1, aplica a migração, publica o Worker e configura o Access.

### Pelo terminal

```bash
npm install
npx wrangler login

# 1. Banco de dados
npx wrangler d1 create radar-noticias
#    → copie o database_id para wrangler.jsonc
npm run db:migrate

# 2. Worker
npm run deploy
```

### Proteger com Cloudflare Access (obrigatório)

Sem esta etapa a página responde **503** de propósito: o Worker não abre sem login.

1. No painel do Cloudflare, abra **Workers & Pages → radar-noticias → Access**, escolha **All traffic** e uma política que permita só o seu e-mail. (Em painéis mais antigos o botão fica em **Settings → Domains & Routes → workers.dev → Enable Cloudflare Access**.)
2. Em **Zero Trust → Access → Applications**, confira que a aplicação criada só permite o seu e-mail.
3. Copie a **Application Audience (AUD) Tag** e o domínio da sua equipe (`https://<equipe>.cloudflareaccess.com`).
4. Preencha `ACCESS_AUD` e `ACCESS_TEAM_DOMAIN` em `wrangler.jsonc` e rode `npm run deploy` de novo.

O Worker confere a assinatura do token do Access em toda requisição, então nem um acesso direto passa sem login.

## Desenvolvimento

```bash
npm install
npm run db:migrate:local
npm run dev          # http://localhost:8787 (o .dev.vars libera o acesso sem login localmente)
npm test             # parsers, coleta + API num D1 local, verificação do token do Access
npm run typecheck
```

Para disparar a coleta agendada localmente: `curl "http://localhost:8787/__scheduled?cron=*/10+*+*+*+*"`.

## Estrutura

```
src/
  sources.ts   fontes fixas, categorias fixas e regras de tags
  catalog.ts   fontes cadastradas pela página, categorias novas, ativar/desativar
  parse.ts     RSS/Atom, listas de links, meta tags
  ingest.ts    coleta e gravação no D1
  api.ts       rotas /api/*
  access.ts    verificação do Cloudflare Access
  ui.ts        página web
  index.ts     fetch + scheduled
migrations/    schema do D1
test/          testes (vitest)
```

## API

| Método | Rota | O que faz |
|---|---|---|
| GET | `/api/articles?status=unread\|read\|starred\|all\|trash&category=&source=&tag=&q=&cursor=&limit=` | lista artigos |
| GET | `/api/meta` | fontes (com status da coleta, `custom` e `enabled`), categorias, tags e totais |
| PATCH | `/api/articles/:id` `{read?, starred?, note?, trashed?}` | marca lido/favorito, grava o comentário (vazio apaga), manda para a lixeira ou restaura |
| POST | `/api/articles/:id/tags` `{tag}` | adiciona tag |
| DELETE | `/api/articles/:id/tags/:tag` | remove tag |
| POST | `/api/mark-read` `{category?, source?, tag?, q?}` | marca como lidos os não lidos do filtro |
| POST | `/api/refresh` | apaga o que está há mais de 14 dias na lixeira e roda a coleta |
| POST | `/api/trash/empty` | apaga de vez tudo que está na lixeira |
| POST | `/api/sources` `{url, name?, category? \| newCategory?}` | cadastra uma fonte RSS/Atom (acha o feed pela página) e já coleta |
| PATCH | `/api/sources/:id` `{enabled?, name?, category? \| newCategory?}` | ativa/desativa qualquer fonte; nome e categoria só das cadastradas |
| DELETE | `/api/sources/:id` | remove uma fonte cadastrada; os artigos vão para a lixeira (menos favoritos e comentados) |
