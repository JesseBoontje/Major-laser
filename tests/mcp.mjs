// De koppeling met Claude: node tests/mcp.mjs (lokale server met GEEN_INLOG=1, zie README).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash, randomBytes } from "node:crypto";
import { STANDAARD_FREZEN } from "../src/mcp.js";
const B = process.env.BASIS || "http://localhost:8788";

// Dezelfde standaardfrezen als de app.
const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const lijst = app.slice(app.indexOf("const STANDAARD_FREZEN = "), app.indexOf("];", app.indexOf("const STANDAARD_FREZEN = ")) + 1);
assert.deepEqual(STANDAARD_FREZEN, new Function(`return ${lijst.slice(lijst.indexOf("["))}`)());

const post = (pad, body, kop = {}) => fetch(B + pad, { method: "POST", headers: { "content-type": "application/json", ...kop }, body: typeof body === "string" ? body : JSON.stringify(body), redirect: "manual" });
// Zonder sleutel niets.
let r = await post("/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" });
assert.equal(r.status, 401); assert.match(r.headers.get("www-authenticate"), /oauth-protected-resource/);
assert.equal((await post("/mcp", {}, { authorization: "Bearer " + "0".repeat(64) })).status, 401);
assert.equal((await (await fetch(B + "/.well-known/oauth-authorization-server")).json()).registration_endpoint, B + "/oauth/register");
// Een vreemd adres mag niet aanmelden.
assert.equal((await post("/oauth/register", { redirect_uris: ["https://kwaad.example/cb"] })).status, 400);
const terug = "https://claude.ai/api/mcp/auth_callback";
const { client_id } = await (await post("/oauth/register", { redirect_uris: [terug] })).json();
const geheim = randomBytes(32).toString("base64url"), uitdaging = createHash("sha256").update(geheim).digest("base64url");
const q = new URLSearchParams({ response_type: "code", client_id, redirect_uri: terug, code_challenge: uitdaging, code_challenge_method: "S256", state: "abc" });
assert.match(await (await fetch(B + "/oauth/authorize?" + q)).text(), /Toestaan/);
// Toestaan vanaf een andere site werkt niet.
r = await post("/oauth/authorize?" + q, "", { origin: "https://kwaad.example", "content-type": "application/x-www-form-urlencoded" }); assert.equal(r.status, 200);
r = await post("/oauth/authorize?" + q, "", { origin: B, "content-type": "application/x-www-form-urlencoded" }); assert.equal(r.status, 302);
const naar = new URL(r.headers.get("location")); assert.equal(naar.origin, "https://claude.ai"); assert.equal(naar.searchParams.get("state"), "abc");
const wissel = (extra) => post("/oauth/token", new URLSearchParams({ client_id, ...extra }).toString(), { "content-type": "application/x-www-form-urlencoded" });
const code = naar.searchParams.get("code");
const t = await (await wissel({ grant_type: "authorization_code", code, redirect_uri: terug, code_verifier: geheim })).json();
assert.ok(t.access_token && t.refresh_token);
assert.equal((await wissel({ grant_type: "authorization_code", code, redirect_uri: terug, code_verifier: geheim })).status, 400, "code maar één keer");
assert.equal((await wissel({ grant_type: "refresh_token", refresh_token: t.refresh_token })).status, 200);
assert.equal((await wissel({ grant_type: "refresh_token", refresh_token: t.refresh_token })).status, 400, "verversen maar één keer");

let nr = 0;
const vraag = async (method, params) => (await (await post("/mcp", { jsonrpc: "2.0", id: ++nr, method, params }, { authorization: "Bearer " + t.access_token })).json()).result;
const doe = async (name, args = {}) => { const u = await vraag("tools/call", { name, arguments: args }); const s = u.content[0].text; if (u.isError) throw new Error(s); try { return JSON.parse(s); } catch { return s; } };
assert.equal((await vraag("initialize", { protocolVersion: "2025-06-18" })).serverInfo.name, "major-laser");
const namen = (await vraag("tools/list")).tools.map((x) => x.name);
assert.ok(!namen.some((n) => /start/i.test(n)), "starten mag niet kunnen");
assert.match(await doe("uitleg"), /START/);

const f = await doe("ontwerp_maak", { naam: "Proef bol", soort: "frees", hout: { w: 140, h: 100, dikte: 18 }, vormen: [{ vorm: "cirkel", x: 110, y: 10, d: 10 }], bewerkingen: [{ soort: "boren", vormen: [0], door: true }], bol: { x: 10, y: 10, basis: 2, vormpjes: [{ soort: "ellips", cx: 40, cy: 30, rx: 35, ry: 22, hoogte: 9 }, { soort: "staaf", x1: 60, y1: 35, r1: 8, h1: 7, x2: 72, y2: 65, r2: 7, h2: 6 }] } });
const o = await doe("ontwerp_lees", { id: f.id });
assert.equal(o.bewerkingen[0].soort, "bol"); assert.equal(o.bewerkingen[0].frees, "b6");
await assert.rejects(doe("ontwerp_maak", { naam: "x", soort: "frees", hout: { w: 5, h: 5, dikte: 1 } }), /hout w/);
const l = await doe("ontwerp_maak", { naam: "Proef laser", soort: "laser", vormen: [{ vorm: "rechthoek", x: 10, y: 10, w: 50, h: 30 }, { vorm: "lijn", punten: [[0, 0], [10, 0], [5, 8]] }] });
// Grote velden blijven staan bij een wijziging.
const groot = await doe("ontwerp_lees", { id: l.id });
groot.vormen.push({ id: "foto1", type: "foto", laag: "l1", x: 0, y: 0, w: 10, h: 10, rot: 0, beeld: "A".repeat(5000) });
await doe("ontwerp_bewaar", { ontwerp: groot });
const ingekort = await doe("ontwerp_lees", { id: l.id }); assert.equal(ingekort.vormen[2].beeld, "<ongewijzigd:5000>");
ingekort.vormen.reverse(); ingekort.naam = "Hernoemd"; await doe("ontwerp_bewaar", { ontwerp: ingekort });
assert.equal((await (await fetch(B + "/api/ontwerpen/" + l.id)).json()).vormen[0].beeld.length, 5000);
assert.ok((await doe("ontwerp_lijst")).some((x) => x.naam === "Hernoemd"));
assert.ok((await doe("lijst", { soort: "frezen" })).some((x) => x.id === "b6"));
const m = await doe("bewaar", { soort: "materialen", item: { naam: "Proefhout" } });
assert.ok((await doe("lijst", { soort: "materialen" })).some((x) => x.id === m.id));
await doe("wis", { soort: "materialen", id: m.id }); await doe("ontwerp_wis", { id: l.id });
assert.ok(!(await doe("ontwerp_lijst")).some((x) => x.id === l.id));
// Een 3D-bestand: eenmalige link, alleen STEP en STL.
await assert.rejects(doe("model_upload", { bestandsnaam: "virus.exe" }), /eindigen op/);
const hoek = [[0, 0, 0], [40, 0, 0], [40, 30, 0], [0, 30, 0]], top = [20, 15, 9];
const stl = "solid dak\n" + hoek.map((p, i) => `facet normal 0 0 1\nouter loop\n${[p, hoek[(i + 1) % 4], top].map((v) => "vertex " + v.join(" ")).join("\n")}\nendloop\nendfacet`).join("\n") + "\nendsolid";
const stuur = (url, body) => fetch(url, { method: "PUT", body });
let link = await doe("model_upload", { bestandsnaam: "dak.stl", naam: "Dak" });
assert.equal((await stuur(link.url, "geen model ".repeat(20))).status, 400);
assert.equal((await stuur(link.url, stl)).status, 403, "link maar één keer");
link = await doe("model_upload", { bestandsnaam: "dak.stl", naam: "Dak" });
const up = await (await stuur(link.url, stl)).json(); assert.ok(up.ok, JSON.stringify(up));
const dak = await doe("ontwerp_lees", { id: up.ontwerp }); assert.equal(dak.bestand.naam, "dak.stl");
assert.equal(await (await fetch(`${B}/api/ontwerp-bestand/${up.ontwerp}/0`)).text(), stl);
assert.equal((await fetch(`${B}/api/ontwerp-bestand/${up.ontwerp}/1`)).status, 404);
assert.equal((await stuur(B + "/upload/" + "0".repeat(64), stl)).status, 403);
console.log("mcp: goed. Bol-ontwerp:", f.id);
