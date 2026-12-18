import { beforeAll, describe, expect, it } from "vitest";
import { checkAccess } from "../src/access";

const TEAM = "https://minha-equipe.cloudflareaccess.com";
const AUD = "aud-123";
let keys: CryptoKeyPair;
let jwk: JsonWebKey;

const b64url = (b: Uint8Array | string) =>
  Buffer.from(typeof b === "string" ? b : b).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

async function token(claims: Record<string, unknown>, kid = "k1") {
  const h = b64url(JSON.stringify({ alg: "RS256", kid }));
  const p = b64url(JSON.stringify(claims));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", keys.privateKey, new TextEncoder().encode(`${h}.${p}`)));
  return `${h}.${p}.${b64url(sig)}`;
}
const certs = (async () => new Response(JSON.stringify({ keys: [{ ...jwk, kid: "k1" }] }))) as unknown as typeof fetch;
const env = { ACCESS_TEAM_DOMAIN: TEAM, ACCESS_AUD: AUD };
const req = (t?: string) => new Request("https://radar.test/", { headers: t ? { "cf-access-jwt-assertion": t } : {} });
const exp = () => Math.floor(Date.now() / 1000) + 600;

beforeAll(async () => {
  keys = (await crypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true, ["sign", "verify"],
  )) as CryptoKeyPair;
  jwk = (await crypto.subtle.exportKey("jwk", keys.publicKey)) as JsonWebKey;
});

describe("checkAccess", () => {
  it("aceita token válido", async () => {
    const r = await checkAccess(req(await token({ aud: [AUD], iss: TEAM, exp: exp(), email: "eu@x.com" })), env, certs);
    expect(r).toEqual({ ok: true, email: "eu@x.com" });
  });
  it("recusa sem token, com aud errado, expirado ou assinatura de outra chave", async () => {
    expect((await checkAccess(req(), env, certs)).ok).toBe(false);
    expect((await checkAccess(req(await token({ aud: ["outro"], iss: TEAM, exp: exp() })), env, certs)).ok).toBe(false);
    expect((await checkAccess(req(await token({ aud: [AUD], iss: TEAM, exp: 1 })), env, certs)).ok).toBe(false);
    const forged = (await token({ aud: [AUD], iss: TEAM, exp: exp() })).replace(/\.[^.]+$/, ".AAAA");
    expect((await checkAccess(req(forged), env, certs)).ok).toBe(false);
  });
  it("sem configuração, fecha em vez de abrir", async () => {
    expect(await checkAccess(req(), {}, certs)).toMatchObject({ ok: false, status: 503 });
  });
});
