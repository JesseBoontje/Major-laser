// De koppeling waarmee Claude de app bedient (MCP over HTTP, zonder sessies).
// Claude kan alles wat in de opslag staat lezen, maken en wissen. Starten kan niet: dat gaat via de
// USB-kabel op de laptop, en daar komt deze koppeling niet bij.
//
// Krijgt de app er iets bij? Dan hier: een soort erbij in SOORTEN, een gereedschap in GEREEDSCHAP,
// en de uitleg in UITLEG bijwerken. VERSIE ophogen.
import { wie } from "./mcp-toegang.js";
import { uploadLink } from "./bestand.js";

export const VERSIE = "1.1.0";
const SOORTEN = ["materialen", "proefkaarten", "machines", "frezen"];
// Gelijk aan STANDAARD_FREZEN in public/app.js (tests/mcp.mjs controleert dat).
export const STANDAARD_FREZEN = [
  { id: "f3", naam: "Vlakke frees 3,175 mm", d: 3.175, toeren: 12000, voeding: 600, insteek: 200, gang: 1, lengte: 15 },
  { id: "f2", naam: "Vlakke frees 2 mm", d: 2, toeren: 12000, voeding: 400, insteek: 150, gang: 0.5, lengte: 8 },
  { id: "f6", naam: "Vlakke frees 6 mm", d: 6, toeren: 12000, voeding: 800, insteek: 200, gang: 1, lengte: 20 },
  { id: "b6", naam: "Bolfrees 6 mm", d: 6, bol: true, toeren: 12000, voeding: 1000, insteek: 250, gang: 2, lengte: 22 },
  { id: "v60", naam: "V-frees 60°", d: 6.35, punt: 60, toeren: 12000, voeding: 500, insteek: 150, gang: 1, lengte: 5.5 },
];

const UITLEG = `Major Laser: laser (diode, GRBL) en kleine CNC-frees. Gebruiker: Jesse. Antwoord Nederlands en kort.
Jij kunt ontwerpen klaarzetten; Jesse kijkt ze na in de app (Ontwerpen) en drukt zelf op START op de laptop. Zeg nooit dat er iets gefreesd of gelaserd is.
Maten in mm, X naar rechts, Y omhoog, nulpunt linksonder; bij de frees is Z0 de bovenkant van het hout.
Vraag welke frees erin zit als Jesse dat niet zegt, en gebruik dat id (lijst frezen). Na een wijziging ziet de app hem pas als het ontwerp opnieuw geopend wordt.

ontwerp_maak voor nieuw werk. Vormen: {vorm:"rechthoek",x,y,w,h}, {vorm:"cirkel",x,y,d} (x,y = linksonder), {vorm:"lijn",punten:[[x,y],...],dicht}.
Frezen, bewerkingen (volgorde = freesvolgorde; uitsnijden als laatste): {soort:"contour"|"kamer"|"boren"|"vlakken"|"vgroef"|"afschuinen", vormen:[volgnummers vanaf 0], frees, diepte, door, kant:"buiten"|"binnen"|"op", lipjes, breedte}.
Bolle vorm (alleen bolfrees, id b6): veld bol = {x, y, basis, fijnheid:"snel"|"normaal"|"fijn", vormpjes:[...]}. De vorm is het hoogste van alle vormpjes:
 ellips {soort:"ellips",cx,cy,rx,ry,hoogte,draai} = bolle koepel; staaf {soort:"staaf",x1,y1,r1,h1,x2,y2,r2,h2} = ronde balk die van dikte verloopt.
 basis = hoogte van een recht randje onder de bolling (bv. 2). Vormpje-maten zijn vanaf x,y. Neem hout zo dik als de hoogste bolling (dikker geeft extra dikte aan de achterkant).\n Zet als bewerking {soort:"contour",kant:"buiten",door:true,lipjes:true,frees:"f3",vormen:[]} erbij om uit te snijden: de app koppelt die aan de bolle vorm.

3D-bestand (STEP of STL, ook bolle vormen): roep model_upload aan en stuur het bestand zelf naar de link (curl -T). Nooit de inhoud overtypen. Dit maakt een nieuw ontwerp; de app rekent het freeswerk uit bij het openen, met het model zoals het in het bestand staat (vlakke kant op Z=0, hoogte langs Z).
 Kun je geen commando's uitvoeren of het adres niet bereiken, zeg dat dan: Jesse kan het bestand zelf inladen bij Frezen, Inladen.
Laser, lagen: {naam, modus:"lijn"|"vullen"|"beide", vermogen (%), snelheid (mm/min), passes, interval}; elke vorm heeft laag = volgnummer.
Machines, materialen en freesjes aanpassen met lijst / bewaar / wis. Lees eerst wat er staat en neem alle velden over.`;

const obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const tekst = (description) => ({ type: "string", description });
const soortVeld = { type: "string", enum: SOORTEN };
const GEREEDSCHAP = [
  { name: "uitleg", title: "Uitleg van de app", description: "Lees dit eerst: wat de app kan en hoe de gegevens eruitzien.", inputSchema: obj({}), annotations: { readOnlyHint: true } },
  { name: "ontwerp_lijst", title: "Ontwerpen", description: "Alle bewaarde ontwerpen (laser en frees).", inputSchema: obj({}), annotations: { readOnlyHint: true } },
  { name: "ontwerp_lees", title: "Ontwerp lezen", description: "Eén ontwerp. Grote velden (foto, model) zijn ingekort tot <ongewijzigd:n>; laat die zo bij bewaren.", inputSchema: obj({ id: tekst("id uit ontwerp_lijst") }, ["id"]), annotations: { readOnlyHint: true } },
  { name: "ontwerp_maak", title: "Nieuw ontwerp", description: "Maak een nieuw laser- of freesontwerp. Zie uitleg voor de velden. Start niets.", inputSchema: obj({ naam: tekst("naam"), soort: { type: "string", enum: ["laser", "frees"] }, hout: { type: "object", description: "frees: {w,h,dikte,soort,klem}" }, vormen: { type: "array", items: { type: "object" } }, bewerkingen: { type: "array", items: { type: "object" } }, lagen: { type: "array", items: { type: "object" } }, bol: { type: "object" } }, ["naam", "soort"]), annotations: { destructiveHint: false } },
  { name: "model_upload", title: "3D-bestand inladen", description: "Eenmalige link om een STEP- of STL-bestand naartoe te sturen; er komt een nieuw freesontwerp van. Start niets.", inputSchema: obj({ bestandsnaam: tekst("bv. gans.stl"), naam: tekst("naam van het ontwerp") }, ["bestandsnaam"]), annotations: { destructiveHint: false } },
  { name: "ontwerp_bewaar", title: "Ontwerp wijzigen", description: "Overschrijf een bestaand ontwerp met de hele aangepaste inhoud uit ontwerp_lees.", inputSchema: obj({ ontwerp: { type: "object" } }, ["ontwerp"]), annotations: { destructiveHint: true } },
  { name: "ontwerp_wis", title: "Ontwerp wissen", description: "Wis een ontwerp voorgoed. Alleen als Jesse erom vraagt.", inputSchema: obj({ id: tekst("id") }, ["id"]), annotations: { destructiveHint: true } },
  { name: "lijst", title: "Lijst", description: "Materialen, proefkaarten, machines of freesjes.", inputSchema: obj({ soort: soortVeld }, ["soort"]), annotations: { readOnlyHint: true } },
  { name: "bewaar", title: "Bewaren", description: "Nieuw of aangepast materiaal, proefkaart, machine of freesje. Zonder id komt er een nieuwe bij.", inputSchema: obj({ soort: soortVeld, item: { type: "object" } }, ["soort", "item"]), annotations: { destructiveHint: true } },
  { name: "wis", title: "Wissen", description: "Wis er één. Alleen als Jesse erom vraagt.", inputSchema: obj({ soort: soortVeld, id: tekst("id") }, ["soort", "id"]), annotations: { destructiveHint: true } },
  { name: "logboek", title: "Logboek", description: "Wat er gedraaid heeft.", inputSchema: obj({}), annotations: { readOnlyHint: true } },
];

const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10);
const getal = (v, naam, min = -10000, max = 10000) => { const n = Number(v); if (v === null || v === "" || !(n >= min && n <= max)) throw new Error(`Controleer ${naam}: ${min} tot ${max}.`); return n; };

function maakVorm(v, laag) {
  const basis = { id: uid(), laag, rot: 0 };
  if (v?.vorm === "rechthoek") return { ...basis, type: "rect", x: getal(v.x, "x"), y: getal(v.y, "y"), w: getal(v.w, "w", 0.1), h: getal(v.h, "h", 0.1) };
  if (v?.vorm === "cirkel") { const d = getal(v.d, "d", 0.1); return { ...basis, type: "ellipse", x: getal(v.x, "x"), y: getal(v.y, "y"), w: d, h: d }; }
  if (v?.vorm === "lijn" && Array.isArray(v.punten) && v.punten.length >= 2 && v.punten.length <= 5000) {
    const p = v.punten.map((q) => [getal(q?.[0], "punt x"), getal(q?.[1], "punt y")]);
    const dicht = v.dicht !== false && p.length > 2;
    if (dicht && (p[0][0] !== p.at(-1)[0] || p[0][1] !== p.at(-1)[1])) p.push([...p[0]]);
    const x = Math.min(...p.map((q) => q[0])), y = Math.min(...p.map((q) => q[1]));
    const w = Math.max(Math.max(...p.map((q) => q[0])) - x, 0.001), h = Math.max(Math.max(...p.map((q) => q[1])) - y, 0.001);
    return { ...basis, type: "pad", naam: "Lijn", x, y, w, h, ow: w, oh: h, lijnen: [{ dicht, p: p.map(([a, b]) => [a - x, b - y]) }] };
  }
  throw new Error('Onbekende vorm. Gebruik "rechthoek", "cirkel" of "lijn".');
}

const OPS = ["contour", "kamer", "boren", "vlakken", "vgroef", "afschuinen"];
function maakOntwerp(a) {
  const naam = String(a.naam || "Naamloos").slice(0, 80), vormenIn = a.vormen || [];
  if (a.soort === "laser") {
    const lagen = (a.lagen?.length ? a.lagen : [{ naam: "Snijden", modus: "lijn", vermogen: 100, snelheid: 300, passes: 2 }]).slice(0, 12).map((l, i) => ({
      id: "l" + (i + 1), naam: String(l.naam || "Laag " + (i + 1)).slice(0, 40), kleur: ["#23272D", "#1F5FC4", "#1E7A32", "#B84A0B"][i % 4], modus: ["lijn", "vullen", "beide"].includes(l.modus) ? l.modus : "lijn",
      vermogen: getal(l.vermogen ?? 50, "vermogen", 0, 100), snelheid: getal(l.snelheid ?? 1000, "snelheid", 10, 20000), passes: getal(l.passes ?? 1, "passes", 1, 50), interval: getal(l.interval ?? 0.1, "interval", 0.02, 5), aan: true }));
    const vormen = vormenIn.map((v) => maakVorm(v, (lagen[v.laag | 0] || lagen[0]).id));
    return { id: uid(), naam, lagen, vormen, werkgebied: { w: 400, h: 400 }, bijgewerkt: Date.now() };
  }
  if (a.soort !== "frees") throw new Error('soort is "laser" of "frees".');
  const h = a.hout || {};
  const hout = { w: getal(h.w, "hout w", 10, 3000), h: getal(h.h, "hout h", 10, 3000), dikte: getal(h.dikte, "hout dikte", 0.5, 200), klem: getal(h.klem ?? 0, "klem", 0, 100), soort: String(h.soort || "").slice(0, 40) };
  const vormen = vormenIn.map((v) => maakVorm(v, "t"));
  const bewerkingen = (a.bewerkingen || []).map((b) => {
    if (!OPS.includes(b.soort)) throw new Error("Onbekende bewerking: " + b.soort);
    const ids = (b.vormen || []).map((i) => { const v = vormen[i]; if (!v) throw new Error(`Bewerking verwijst naar vorm ${i}, die er niet is.`); return v.id; });
    return { id: uid(), soort: b.soort, vormen: ids, frees: String(b.frees || "f3"), aan: true, gang: null, door: !!b.door, lipjes: !!b.lipjes, hoeken: !!b.hoeken, kant: b.soort === "contour" ? (["buiten", "binnen", "op"].includes(b.kant) ? b.kant : "buiten") : undefined, diepte: getal(b.diepte ?? 1, "diepte", 0.05, 200), breedte: getal(b.breedte ?? 1, "breedte", 0.1, 50) };
  });
  if (a.bol) {
    const b = a.bol, x = getal(b.x ?? 10, "bol x", 0), y = getal(b.y ?? 10, "bol y", 0), basis = getal(b.basis ?? 0, "basis", 0, 50);
    if (!Array.isArray(b.vormpjes) || !b.vormpjes.length || b.vormpjes.length > 200) throw new Error("bol.vormpjes: 1 tot 200 stuks.");
    const vormpjes = b.vormpjes.map((s) => {
      const n = (k, min = -2000, max = 2000) => getal(s[k], k, min, max);
      if (s.soort === "ellips") return { soort: "ellips", cx: n("cx"), cy: n("cy"), rx: n("rx", 0.5), ry: n("ry", 0.5), hoogte: n("hoogte", 0.2, 200), draai: getal(s.draai ?? 0, "draai", -360, 360) };
      if (s.soort === "staaf") return { soort: "staaf", x1: n("x1"), y1: n("y1"), r1: n("r1", 0.5), h1: n("h1", 0.2, 200), x2: n("x2"), y2: n("y2"), r2: n("r2", 0.5), h2: n("h2", 0.2, 200) };
      throw new Error('Vormpje: soort "ellips" of "staaf".');
    });
    // De app rekent het model uit bij het openen. Tot dan staat de omtrek als rechthoek op de goede plek.
    const vorm = { id: uid(), laag: "t", type: "rect", x, y, w: 1, h: 1, rot: 0 };
    vormen.push(vorm);
    // Een contour zonder vormen hoort bij de bolle vorm: uitsnijden.
    for (const op of bewerkingen) if (op.soort === "contour" && !op.vormen.length) op.vormen = [vorm.id];
    bewerkingen.unshift({ id: uid(), soort: "bol", vormen: [vorm.id], frees: "b6", aan: true, fijnheid: ["snel", "normaal", "fijn"].includes(b.fijnheid) ? b.fijnheid : "normaal", bouw: { x, y, basis, vormpjes } });
  }
  return { id: uid(), soort: "frees", naam, hout, werkgebied: { w: hout.w, h: hout.h }, vormen, bewerkingen, lagen: [{ id: "t", naam: "Tekening", kleur: "#23272D", modus: "lijn", vermogen: 0, snelheid: 1000, passes: 1, interval: 0.1, aan: true }], bijgewerkt: Date.now() };
}

// Grote teksten (foto, model) niet heen en weer sturen.
const kort = (d) => JSON.parse(JSON.stringify(d, (k, v) => (typeof v === "string" && v.length > 2000 ? `<ongewijzigd:${v.length}>` : v)));
function terugzetten(nieuw, oud) {
  if (typeof nieuw === "string" && /^<ongewijzigd:\d+>$/.test(nieuw)) {
    if (typeof oud !== "string") throw new Error("Een ingekort veld kan niet worden teruggevonden. Lees het ontwerp opnieuw.");
    return oud;
  }
  if (!nieuw || typeof nieuw !== "object") return nieuw;
  // Dingen met een id (vormen, lagen, bewerkingen) horen bij elkaar, ook als de volgorde veranderd is.
  const zoek = (v, i) => (Array.isArray(oud) ? (v?.id ? oud.find((o) => o?.id === v.id) : oud[i]) : oud?.[i]);
  if (Array.isArray(nieuw)) return nieuw.map((v, i) => terugzetten(v, zoek(v, i)));
  return Object.fromEntries(Object.entries(nieuw).map(([k, v]) => [k, terugzetten(v, oud?.[k])]));
}

async function doe(naam, a, env, api, origin) {
  // Dezelfde weg als de app zelf, dus dezelfde controles.
  const vraag = async (pad, method = "GET", body) => {
    const r = await api(new Request("https://app/api/" + pad, { method, body: body && JSON.stringify(body) }), env, pad);
    const d = await r.json();
    if (!r.ok) throw new Error(d.fout || "Dat lukte niet.");
    return d;
  };
  const id = (v) => { if (!/^[\w-]{1,40}$/.test(v || "")) throw new Error("Ongeldig id."); return v; };
  const soort = (v) => { if (!SOORTEN.includes(v)) throw new Error("Onbekende soort."); return v; };
  if (naam === "uitleg") return `${UITLEG}\n\nKoppeling versie ${VERSIE}.`;
  if (naam === "ontwerp_lijst") return vraag("ontwerpen");
  if (naam === "ontwerp_lees") return kort(await vraag("ontwerpen/" + id(a.id)));
  if (naam === "ontwerp_maak") { const o = maakOntwerp(a); await vraag("ontwerpen/" + o.id, "PUT", o); return { id: o.id, naam: o.naam, klaar: "Staat bij Ontwerpen. Open het in de app om de freesbanen en de tijd te controleren." }; }
  if (naam === "model_upload") return uploadLink(env, origin, a);
  if (naam === "ontwerp_bewaar") {
    const o = a.ontwerp; if (!o || !Array.isArray(o.vormen) || !Array.isArray(o.lagen)) throw new Error("Geef het hele ontwerp met vormen en lagen.");
    const oud = await vraag("ontwerpen/" + id(o.id));
    const nieuw = { ...terugzetten(o, oud), bijgewerkt: Date.now() };
    await vraag("ontwerpen/" + o.id, "PUT", nieuw); return { id: o.id, bewaard: true };
  }
  if (naam === "ontwerp_wis") { await vraag("ontwerpen/" + id(a.id)); await vraag("ontwerpen/" + a.id, "DELETE"); return { gewist: a.id }; }
  if (naam === "lijst") {
    const eigen = await vraag(soort(a.soort));
    if (a.soort !== "frezen") return kort(eigen);
    return [...STANDAARD_FREZEN.filter((s) => !eigen.some((e) => e.id === s.id)), ...eigen].filter((x) => !x.weg);
  }
  if (naam === "bewaar") {
    const item = a.item; if (!item || typeof item !== "object" || Array.isArray(item)) throw new Error("Geef het item.");
    const d = { ...item, id: item.id ? id(item.id) : uid(), bijgewerkt: Date.now() };
    await vraag(`${soort(a.soort)}/${d.id}`, "PUT", d); return { id: d.id, bewaard: true };
  }
  if (naam === "wis") {
    const s = soort(a.soort), i = id(a.id), standaard = s === "frezen" && STANDAARD_FREZEN.find((x) => x.id === i);
    // Een standaardfrees verdwijnt alleen als hij als gewist bewaard wordt.
    if (standaard) await vraag(`frezen/${i}`, "PUT", { ...standaard, weg: true, bijgewerkt: Date.now() }); else await vraag(`${s}/${i}`, "DELETE");
    return { gewist: i };
  }
  if (naam === "logboek") return vraag("logboek");
  throw new Error("Onbekend gereedschap.");
}

export async function mcp(request, env, api) {
  const url = new URL(request.url);
  const kop = { "access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type, mcp-protocol-version, mcp-session-id", "access-control-expose-headers": "www-authenticate", "cache-control": "no-store" };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: { ...kop, "access-control-allow-methods": "POST, OPTIONS" } });
  if (!(await wie(request, env))) return new Response(null, { status: 401, headers: { ...kop, "www-authenticate": `Bearer resource_metadata="${url.origin}/.well-known/oauth-protected-resource/mcp"` } });
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { ...kop, allow: "POST" } });
  const json = (d, status = 200) => Response.json(d, { status, headers: kop });
  const ruw = await request.text();
  if (ruw.length > 2_000_000) return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Te groot" } }, 413);
  let v; try { v = JSON.parse(ruw); } catch { return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Ongeldige JSON" } }, 400); }
  if (!v || Array.isArray(v) || typeof v.method !== "string") return json({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Ongeldig verzoek" } }, 400);
  if (v.id === undefined) return new Response(null, { status: 202, headers: kop });
  const goed = (result) => json({ jsonrpc: "2.0", id: v.id, result });
  if (v.method === "initialize") return goed({ protocolVersion: ["2025-03-26", "2025-06-18", "2025-11-25"].includes(v.params?.protocolVersion) ? v.params.protocolVersion : "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "major-laser", title: "Major Laser", version: VERSIE }, instructions: "Bediening van Jesse's laser- en freesapp. Roep eerst uitleg aan. Starten van de machine kan niet." });
  if (v.method === "ping") return goed({});
  if (v.method === "tools/list") return goed({ tools: GEREEDSCHAP });
  if (v.method === "tools/call") {
    try {
      const uit = await doe(v.params?.name, v.params?.arguments || {}, env, api, url.origin);
      return goed({ content: [{ type: "text", text: typeof uit === "string" ? uit : JSON.stringify(uit) }] });
    } catch (e) { return goed({ isError: true, content: [{ type: "text", text: e.message || "Er ging iets mis." }] }); }
  }
  return json({ jsonrpc: "2.0", id: v.id, error: { code: -32601, message: "Onbekende methode" } });
}
