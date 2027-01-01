// Toegang voor de koppeling met Claude (OAuth 2.1 met PKCE). Inloggen gaat met dezelfde mailcode als de app,
// en Jesse drukt zelf op Toestaan. Alleen adressen uit TOEGESTAAN.
import { ingelogd } from "./inloggen.js";

const TOEGANG_UREN = 24, VERVERS_DAGEN = 180, CODE_MINUTEN = 5, MAX_KLANTEN = 50;
const hex = async (t) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const toeval = (n = 32) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const b64url = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version", "access-control-allow-methods": "GET, POST, OPTIONS" };
const json = (d, status = 200, extra) => Response.json(d, { status, headers: { ...CORS, "cache-control": "no-store", ...extra } });
const fout = (code, uitleg, status = 400) => json({ error: code, error_description: uitleg }, status);
// Alleen Claude zelf (of een programma op je eigen computer) mag de sleutel terugkrijgen.
export function magTerug(adres) {
  try {
    const u = new URL(adres);
    if (u.hash || u.username) return false;
    if (u.protocol === "https:") return u.hostname === "claude.ai" || u.hostname === "claude.com";
    return u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1");
  } catch { return false; }
}
const zet = (env, waarde, soort, email, data, duur) => hex(waarde).then((h) =>
  env.DB.prepare("INSERT INTO mcp_sleutels (hash, soort, email, data, verloopt) VALUES (?, ?, ?, ?, ?)").bind(h, soort, email, JSON.stringify(data), Date.now() + duur).run());
async function haal(env, waarde, soort) {
  const r = await env.DB.prepare("SELECT email, data FROM mcp_sleutels WHERE hash = ? AND soort = ? AND verloopt > ?").bind(await hex(waarde), soort, Date.now()).first();
  return r ? { email: r.email, ...JSON.parse(r.data) } : null;
}
// Eén keer te gebruiken: wie hem als eerste weghaalt, krijgt hem.
async function neem(env, waarde, soort) {
  const r = await env.DB.prepare("DELETE FROM mcp_sleutels WHERE hash = ? AND soort = ? AND verloopt > ? RETURNING email, data").bind(await hex(waarde), soort, Date.now()).first();
  return r ? { email: r.email, ...JSON.parse(r.data) } : null;
}
const mag = (env, email) => String(env.TOEGESTAAN || "").split(",").map((a) => a.trim().toLowerCase()).includes(email);

// Eenmalige uploadlink (alleen de hash wordt bewaard).
export async function maakLink(env, data, minuten) {
  const sleutel = toeval();
  await zet(env, sleutel, "upload", "", data, minuten * 6e4);
  return sleutel;
}
export const neemLink = (env, sleutel) => neem(env, sleutel, "upload");

// Wie belt er? null als de sleutel ontbreekt, verlopen is of het adres niet meer mag.
export async function wie(request, env) {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(request.headers.get("authorization") || "");
  const r = m && (await haal(env, m[1], "toegang"));
  return r && (mag(env, r.email) || (env.GEEN_INLOG === "1" && r.email === "test")) ? r : null;
}

async function geefSleutels(env, email, klant) {
  const toegang = toeval(), ververs = toeval();
  await env.DB.prepare("DELETE FROM mcp_sleutels WHERE verloopt < ?").bind(Date.now()).run();
  await zet(env, toegang, "toegang", email, { klant }, TOEGANG_UREN * 36e5);
  await zet(env, ververs, "ververs", email, { klant }, VERVERS_DAGEN * 864e5);
  return json({ access_token: toegang, token_type: "Bearer", expires_in: TOEGANG_UREN * 3600, refresh_token: ververs, scope: "app" });
}

// De koppeling is alleen voor de eigenaar, niet voor mensen die hij erbij zet.
const alsEigenaar = async (request, env) => { const w = await ingelogd(request, env); return w?.eigenaar ? w : null; };

const pagina = (titel, inhoud, script = "") => {
  const nonce = toeval(16);
  return new Response(`<!doctype html><html lang="nl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titel}</title>
<style>body{font-family:system-ui,sans-serif;background:#F3F2EE;color:#23272D;margin:0;padding:24px 16px}main{max-width:380px;margin:0 auto;background:#fff;border-radius:14px;padding:22px}h1{font-size:22px;margin:0 0 12px}input,button{box-sizing:border-box;width:100%;height:52px;font-size:18px;border-radius:10px;margin-top:10px}input{border:1px solid #ccc;padding:0 12px}button{border:0;background:#23272D;color:#fff}.fout{color:#C0141B}[hidden]{display:none}</style>
<main><h1>${titel}</h1>${inhoud}</main><script nonce="${nonce}">${script}</script></html>`, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-frame-options": "DENY", "content-security-policy": `default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self' https://claude.ai https://claude.com http://localhost:* http://127.0.0.1:*; frame-ancestors 'none'; base-uri 'none'` },
  });
};

async function controleerAanvraag(env, p) {
  const klant = await haal(env, String(p.get("client_id") || ""), "klant");
  const terug = p.get("redirect_uri") || "";
  if (!klant || !klant.adressen.includes(terug) || !magTerug(terug)) return null;
  if (p.get("response_type") !== "code" || p.get("code_challenge_method") !== "S256" || !/^[\w-]{43,128}$/.test(p.get("code_challenge") || "")) return null;
  return { klant: p.get("client_id"), terug, uitdaging: p.get("code_challenge"), staat: p.get("state") };
}

async function toestemming(request, env, url) {
  if (request.method === "GET") {
    if (!(await controleerAanvraag(env, url.searchParams))) return pagina("Koppelen lukt niet", "<p>Deze aanvraag klopt niet. Begin opnieuw in Claude.</p>");
    const binnen = await alsEigenaar(request, env);
    const waarheen = new URL(url.searchParams.get("redirect_uri")).hostname;
    if (binnen) return pagina("Claude koppelen", `<p>Claude (${waarheen}) mag dan ontwerpen, materialen en freesjes lezen, maken en wissen. De machine starten kan Claude niet.</p>
<form method="post"><button>Toestaan</button></form><p>Niet zelf gevraagd? Sluit dit scherm.</p>`);
    return pagina("Inloggen", `<form id="m"><input id="e" type="email" placeholder="Je mailadres" required autocomplete="email"><button>Stuur code</button></form>
<form id="c" hidden><input id="k" inputmode="numeric" autocomplete="one-time-code" placeholder="Code uit de mail" required><button>Inloggen</button></form><p class="fout" id="f"></p>`,
    `const $=(i)=>document.getElementById(i);let email="";
async function stuur(pad,d){$("f").textContent="";const r=await fetch("/api/"+pad,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(d)});if(r.ok)return true;$("f").textContent=(await r.json().catch(()=>({}))).fout||"Dat lukte niet.";return false}
$("m").onsubmit=async(e)=>{e.preventDefault();email=$("e").value.trim();if(await stuur("inloggen/code",{email})){$("m").hidden=true;$("c").hidden=false}};
$("c").onsubmit=async(e)=>{e.preventDefault();if(await stuur("inloggen",{email,code:$("k").value}))location.reload()};`);
  }
  // Toestaan: alleen vanaf deze pagina zelf.
  if (request.headers.get("origin") !== url.origin) return pagina("Koppelen lukt niet", "<p>Niet toegestaan.</p>");
  const a = await controleerAanvraag(env, url.searchParams), binnen = await alsEigenaar(request, env);
  if (!a || !binnen) return pagina("Koppelen lukt niet", "<p>Deze aanvraag klopt niet. Begin opnieuw in Claude.</p>");
  const code = toeval();
  await zet(env, code, "code", binnen.email, a, CODE_MINUTEN * 6e4);
  const naar = new URL(a.terug);
  naar.searchParams.set("code", code); if (a.staat) naar.searchParams.set("state", a.staat);
  return new Response(null, { status: 302, headers: { location: naar.href, "cache-control": "no-store" } });
}

// Geeft een antwoord voor de adressen die bij het koppelen horen, anders null.
export async function toegang(request, env) {
  const url = new URL(request.url), pad = url.pathname, m = request.method;
  if (!pad.startsWith("/.well-known/oauth-") && !pad.startsWith("/oauth/")) return null;
  if (m === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const basis = url.origin;
  if (pad.startsWith("/.well-known/oauth-protected-resource")) return json({ resource: basis + "/mcp", authorization_servers: [basis], bearer_methods_supported: ["header"] });
  if (pad.startsWith("/.well-known/oauth-authorization-server")) return json({ issuer: basis, authorization_endpoint: basis + "/oauth/authorize", token_endpoint: basis + "/oauth/token", registration_endpoint: basis + "/oauth/register", response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"], token_endpoint_auth_methods_supported: ["none"] });
  if (pad === "/oauth/authorize" && (m === "GET" || m === "POST")) return toestemming(request, env, url);
  if (pad === "/oauth/register" && m === "POST") {
    const d = await request.json().catch(() => null);
    const adressen = Array.isArray(d?.redirect_uris) ? d.redirect_uris.map(String).slice(0, 5) : [];
    if (!adressen.length || !adressen.every(magTerug)) return fout("invalid_redirect_uri", "Alleen Claude kan koppelen.");
    // Aanmelden kan zonder inlog; daarom een grens, de oudste valt weg.
    await env.DB.prepare("DELETE FROM mcp_sleutels WHERE soort = 'klant' AND hash NOT IN (SELECT hash FROM mcp_sleutels WHERE soort = 'klant' ORDER BY verloopt DESC LIMIT ?)").bind(MAX_KLANTEN - 1).run();
    const id = toeval(16);
    await zet(env, id, "klant", "", { adressen }, 365 * 864e5);
    return json({ client_id: id, redirect_uris: adressen, token_endpoint_auth_method: "none", grant_types: ["authorization_code", "refresh_token"], response_types: ["code"] }, 201);
  }
  if (pad === "/oauth/token" && m === "POST") {
    const f = new URLSearchParams(await request.text()), klant = f.get("client_id") || "";
    if (f.get("grant_type") === "authorization_code") {
      const r = await neem(env, f.get("code") || "", "code");
      const som = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(f.get("code_verifier") || "")));
      if (!r || r.klant !== klant || r.terug !== f.get("redirect_uri") || r.uitdaging !== som) return fout("invalid_grant", "Code klopt niet.");
      return geefSleutels(env, r.email, klant);
    }
    if (f.get("grant_type") === "refresh_token") {
      const r = await neem(env, f.get("refresh_token") || "", "ververs");
      if (!r || r.klant !== klant || !(mag(env, r.email) || (env.GEEN_INLOG === "1" && r.email === "test"))) return fout("invalid_grant", "Log opnieuw in.");
      return geefSleutels(env, r.email, klant);
    }
    return fout("unsupported_grant_type", "Onbekend.");
  }
  return json({ error: "not_found" }, 404);
}
