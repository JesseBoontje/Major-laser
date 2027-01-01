// Eigen inlog van Major Laser: code per mail, daarna een sessie-cookie.
// TOEGESTAAN (geheim): mailadressen van de eigenaar, gescheiden door komma's.
// Tabel 'mensen': wie de eigenaar er zelf bij zet. Zij zien alleen hun eigen spullen.
const CODE_MINUTEN = 10, MAX_POGINGEN = 5, MAX_PER_KWARTIER = 3, MAX_PER_DAG = 10, SESSIE_DAGEN = 180;
const COOKIE = "ml_sessie";

const json = (d, status = 200, headers) => Response.json(d, { status, headers });
const hex = async (tekst) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tekst)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const toeval = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");
const adres = (v) => (typeof v === "string" ? v.trim().toLowerCase().slice(0, 254) : "");
const vanEigenaar = (env, email) => String(env.TOEGESTAAN || "").split(",").map(adres).filter(Boolean).includes(email);
async function mag(env, email) {
  if (vanEigenaar(env, email)) return true;
  try { return !!(await env.DB.prepare("SELECT 1 AS ja FROM mensen WHERE email = ?").bind(email).first()); } catch { return false; }
}
const wieIs = (env, email) => ({ email, eigenaar: vanEigenaar(env, email) });
const lokaal = (url) => url.hostname === "localhost" || url.hostname === "127.0.0.1";
const cookie = (waarde, seconden) => `${COOKIE}=${waarde}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconden}`;
const sessieUit = (request) => new RegExp(`(?:^|;\\s*)${COOKIE}=([0-9a-f]{64})`).exec(request.headers.get("cookie") || "")?.[1];

function zesCijfers() {
  const g = new Uint32Array(1);
  do crypto.getRandomValues(g); while (g[0] >= 4294000000);
  return String(g[0] % 1000000).padStart(6, "0");
}

export async function ingelogd(request, env) {
  // Alleen bij het testen op de eigen computer (.dev.vars); online heeft dit geen effect.
  if (env.GEEN_INLOG === "1" && lokaal(new URL(request.url))) return { email: "test", eigenaar: true };
  const s = sessieUit(request);
  if (!s) return null;
  const r = await env.DB.prepare("SELECT email FROM sessies WHERE hash = ? AND verloopt > ?").bind(await hex(s), Date.now()).first();
  // Een adres dat van de lijst is gehaald, mag er meteen niet meer in.
  return r && (await mag(env, r.email)) ? wieIs(env, r.email) : null;
}

async function codeAanvragen(request, env) {
  const { email: ruw } = await request.json().catch(() => ({}));
  const email = adres(ruw), nu = Date.now();
  if (!email.includes("@")) return json({ fout: "Vul je mailadres in." }, 400);
  // Zelfde antwoord voor een onbekend adres: zo lekt de lijst niet uit.
  if (!(await mag(env, email))) return json({ ok: true });
  await env.DB.prepare("DELETE FROM inlogcodes WHERE gemaakt < ?").bind(nu - 864e5).run();
  const n = await env.DB.prepare("SELECT count(*) AS dag, coalesce(sum(gemaakt > ?2), 0) AS kwartier FROM inlogcodes WHERE email = ?1").bind(email, nu - 9e5).first();
  if (n.kwartier >= MAX_PER_KWARTIER) return json({ fout: "Te vaak een code gevraagd. Wacht een kwartier." }, 429);
  if (n.dag >= MAX_PER_DAG) return json({ fout: "Te vaak een code gevraagd. Probeer het morgen weer." }, 429);
  const code = zesCijfers(), id = toeval(16);
  await env.DB.prepare("INSERT INTO inlogcodes (id, email, hash, gemaakt, verloopt) VALUES (?, ?, ?, ?, ?)").bind(id, email, await hex(`${id}:${code}`), nu, nu + CODE_MINUTEN * 6e4).run();
  try {
    await env.MAIL.send({
      from: { name: "Major Laser", email: env.MAIL_VAN }, to: email,
      subject: `${code} is je inlogcode voor Major Laser`,
      text: `Je code om in te loggen bij Major Laser is:\n\n${code}\n\nDe code werkt ${CODE_MINUTEN} minuten en maar één keer.\nHeb je niet om een code gevraagd? Dan hoef je niets te doen.`,
    });
  } catch (e) {
    console.warn("Mail versturen mislukt:", e && e.message);
    await env.DB.prepare("DELETE FROM inlogcodes WHERE id = ?").bind(id).run();
    return json({ fout: "De mail kon niet verstuurd worden. Probeer het zo nog eens." }, 502);
  }
  return json({ ok: true });
}

async function inloggen(request, env) {
  const d = await request.json().catch(() => ({}));
  const email = adres(d.email), code = String(d.code || "").replace(/\D/g, ""), nu = Date.now();
  const fout = () => json({ fout: "Die code klopt niet of is verlopen." }, 401);
  if (!(await mag(env, email)) || code.length !== 6) return fout();
  // Elke poging telt bij alle openstaande codes van dit adres; na 5 keer is een code op.
  const r = await env.DB.prepare("UPDATE inlogcodes SET pogingen = pogingen + 1 WHERE email = ? AND verloopt > ? AND pogingen < ? RETURNING id, hash").bind(email, nu, MAX_POGINGEN).all();
  for (const c of r.results) {
    if ((await hex(`${c.id}:${code}`)) !== c.hash) continue;
    const eenmaal = await env.DB.prepare("UPDATE inlogcodes SET verloopt = 0 WHERE id = ? AND verloopt > 0 RETURNING id").bind(c.id).first();
    if (!eenmaal) return fout();
    const sessie = toeval(32);
    await env.DB.batch([
      env.DB.prepare("DELETE FROM sessies WHERE verloopt < ?").bind(nu),
      env.DB.prepare("INSERT INTO sessies (hash, email, verloopt) VALUES (?, ?, ?)").bind(await hex(sessie), email, nu + SESSIE_DAGEN * 864e5),
    ]);
    return json({ ok: true, ...wieIs(env, email) }, 200, { "set-cookie": cookie(sessie, SESSIE_DAGEN * 86400) });
  }
  return fout();
}

// Geeft een antwoord als het verzoek over inloggen gaat of niet mag; anders null.
export async function poort(request, env, pad, ik = {}) {
  const url = new URL(request.url), m = request.method;
  const herkomst = request.headers.get("origin");
  if (m !== "GET" && herkomst && herkomst !== url.origin) return json({ fout: "Niet toegestaan" }, 403);
  if (pad === "status") return null;
  if (pad === "inloggen/code" && m === "POST") return codeAanvragen(request, env);
  if (pad === "inloggen" && m === "POST") return inloggen(request, env);
  if (pad === "uitloggen" && m === "POST") {
    const s = sessieUit(request);
    if (s) await env.DB.prepare("DELETE FROM sessies WHERE hash = ?").bind(await hex(s)).run();
    return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });
  }
  const wie = await ingelogd(request, env);
  if (!wie) return json({ fout: "Niet ingelogd" }, 401);
  Object.assign(ik, wie);
  return pad === "wie" ? json({ ok: true, ...wie }) : null;
}
