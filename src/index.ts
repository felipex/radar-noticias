import { checkAccess, type AccessEnv } from "./access";
import { handleApi, type Env as ApiEnv } from "./api";
import { purgeTrash, runIngest } from "./ingest";
import { PAGE } from "./ui";

type Env = ApiEnv & AccessEnv;

const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "x-frame-options": "DENY",
};

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const access = await checkAccess(req, env);
    if (!access.ok) return new Response(access.message, { status: access.status, headers: { "content-type": "text/plain; charset=utf-8" } });

    let res: Response;
    if (url.pathname.startsWith("/api/")) res = await handleApi(req, env, url);
    else if (url.pathname === "/" && req.method === "GET")
      res = new Response(PAGE, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
    else res = new Response("Não encontrado", { status: 404 });

    const out = new Response(res.body, res);
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.headers.set(k, v);
    return out;
  },

  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      purgeTrash(env.DB).then(() => runIngest(env.DB)).then((results) => {
        for (const r of results) console.log(r.error ? `✗ ${r.source}: ${r.error}` : `✓ ${r.source}: ${r.inserted} novos de ${r.found}`);
      }),
    );
  },
} satisfies ExportedHandler<Env>;
