// Confere o token que o Cloudflare Access coloca em cada requisição.
// Assim, mesmo que alguém chegue ao Worker por outro caminho, sem login não passa.

export interface AccessEnv {
  ACCESS_TEAM_DOMAIN?: string; // ex.: https://minha-equipe.cloudflareaccess.com
  ACCESS_AUD?: string; // "Application Audience (AUD) Tag" da aplicação no Access
  ALLOW_NO_AUTH?: string; // "true" só no desenvolvimento local
}

let jwksCache: { team: string; keys: (JsonWebKey & { kid?: string })[]; at: number } | null = null;

function b64urlDecode(s: string): Uint8Array {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

async function getKeys(team: string, fetchFn: typeof fetch) {
  if (jwksCache && jwksCache.team === team && Date.now() - jwksCache.at < 3_600_000) return jwksCache.keys;
  const res = await fetchFn(`${team}/cdn-cgi/access/certs`);
  if (!res.ok) throw new Error(`certs HTTP ${res.status}`);
  const { keys } = (await res.json()) as { keys: (JsonWebKey & { kid?: string })[] };
  jwksCache = { team, keys, at: Date.now() };
  return keys;
}

export type AccessResult = { ok: true; email?: string } | { ok: false; status: number; message: string };

export async function checkAccess(req: Request, env: AccessEnv, fetchFn: typeof fetch = fetch): Promise<AccessResult> {
  if (env.ALLOW_NO_AUTH === "true") return { ok: true };
  const team = env.ACCESS_TEAM_DOMAIN?.replace(/\/$/, "");
  if (!team || !env.ACCESS_AUD) {
    return {
      ok: false,
      status: 503,
      message: "Cloudflare Access ainda não foi configurado (ACCESS_TEAM_DOMAIN e ACCESS_AUD). Veja o README.",
    };
  }
  const token = req.headers.get("cf-access-jwt-assertion");
  if (!token) return { ok: false, status: 403, message: "Acesso negado: faça login pelo Cloudflare Access." };

  try {
    const [h, p, sig] = token.split(".");
    const header = JSON.parse(new TextDecoder().decode(b64urlDecode(h))) as { kid?: string; alg?: string };
    const payload = JSON.parse(new TextDecoder().decode(b64urlDecode(p))) as {
      aud?: string | string[]; exp?: number; iss?: string; email?: string;
    };
    if (header.alg !== "RS256") throw new Error("alg");
    const jwk = (await getKeys(team, fetchFn)).find((k) => k.kid === header.kid);
    if (!jwk) throw new Error("kid");
    const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, b64urlDecode(sig), new TextEncoder().encode(`${h}.${p}`));
    const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
    if (!valid || !aud.includes(env.ACCESS_AUD) || !payload.exp || payload.exp * 1000 < Date.now() || payload.iss !== team) {
      throw new Error("claims");
    }
    return { ok: true, email: payload.email };
  } catch {
    return { ok: false, status: 403, message: "Acesso negado: token do Cloudflare Access inválido." };
  }
}
