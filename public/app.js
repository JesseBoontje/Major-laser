// Major Laser – fase 4: tekenen, lagen, laser bedienen.
import { zetInlog } from "./js/inlog.js";
import { uid, nieuweRechthoek, nieuweCirkel, nieuwPad, wereldLijnen, kaderVan, kaderVanVormen, vastpunt, leesSvg, naarWereld } from "./js/geo.js";
import { LETTERTYPES, tekstNaarLijnen } from "./js/tekst.js";
import { zoekOmtrekken } from "./js/omtrek.js";
import { FOTO_MODI, STANDAARD_FOTO, laadFotoBestand, laadBeeld, rasterVan, voorbeeldUrl, rasterMaat } from "./js/foto.js";
import { maakTaak, maakProefloop, tijdTekst, buitenBed } from "./js/gcode.js";
import { Grbl } from "./js/grbl.js";
import * as opslag from "./js/opslag.js";
import { maakNepPoort } from "./js/nep-laser.js";
import { maakFreesplan, simuleer, SOORTEN, diepteVan, aantalStappen, metVFrees, vDiepte, bolMaat } from "./js/frees.js";
import { uitpak, FIJNHEID, uitVormpjes } from "./js/bol.js";
import { maakKijker } from "./js/kijk3d.js";
import { tekenMachine, zetBrug, tekenMiniatuur } from "./js/dashboard.js";
import { maakProefkaart, reeks, verkleinFoto } from "./js/proefkaart.js";
import { Geschiedenis } from "./js/geschiedenis.js";
import { leesDxf } from "./js/dxf.js";
import { openStepVenster, freeswerk, bolwerk, silhouet, leesModel } from "./js/step-venster.js";
import { openSpeelVenster } from "./js/speel-venster.js";
import { openCodeVenster } from "./js/code-venster.js";
import { legOpPlaat } from "./js/nest.js";
import { openStapVenster } from "./js/stap-venster.js";

const $ = (id) => document.getElementById(id);
const SVGNS = "http://www.w3.org/2000/svg";
const KLEUREN = ["#1F5FC4", "#C8302A", "#2E9E44", "#8A3FB8", "#C77700", "#127C8A"];
const kanUsb = "serial" in navigator;

// ---------- Melding ----------
let meldTimer;
function meld(tekst, soort = "info") {
  const m = $("melding"); m.textContent = tekst; m.className = "melding " + soort; m.hidden = false;
  clearTimeout(meldTimer); meldTimer = setTimeout(() => (m.hidden = true), soort === "fout" ? 7000 : 3500);
}

// ---------- Ontwerp ----------
function standaardLagen() {
  return [
    { id: "l1", naam: "Graveren", kleur: KLEUREN[0], modus: "vullen", vermogen: 40, snelheid: 3000, passes: 1, interval: 0.1, aan: true },
    { id: "l2", naam: "Snijden", kleur: KLEUREN[1], modus: "lijn", vermogen: 100, snelheid: 300, passes: 2, interval: 0.1, aan: true },
  ];
}
function nieuwOntwerp() {
  return { id: uid(), naam: "Naamloos", nieuw: true, lagen: standaardLagen(), vormen: [], werkgebied: bed(), bijgewerkt: Date.now() };
}
// Machines: het werkgebied hoort bij de machine, niet bij het ontwerp.
const machines = opslag.verzameling("machines");
const MACHINES = { laser: { id: "laser", naam: "Laser", w: 400, h: 400 }, frees: { id: "frees", naam: "Frees", w: 400, h: 400, z: 60, vmax: 1200, smax: 12000 } };
let modus = "laser"; // welk tabblad: laser of frees. Elk heeft zijn eigen ontwerp.
const isFrees = () => modus === "frees";
const machine = (id = modus) => ({ ...MACHINES[id], ...machines.lokaal().find((m) => m.id === id) });
const bed = (id) => { const { w, h } = machine(id); return { w, h }; };
let ontwerp = opslag.lokaalLees("huidig", null) || nieuwOntwerp();
const huidigSleutel = (o) => (o.soort === "frees" ? "huidigFrees" : "huidig");
let vuil = false;
let actieveLaag = ontwerp.lagen[0].id;
let selectie = new Set();
let slot = true, vastpuntSel = 6, vastpuntTaak = opslag.lokaalLees("vastpuntTaak", 6), stap = 10;

let bewaarTimer, syncTimer;
const laagSamenvatting = (laag, n) => `${n} ${n === 1 ? "deel" : "delen"} · ${laag.aan === false ? "wordt niet gebrand" : `${laag.vermogen}% · ${laag.snelheid} mm/min${laag.passes > 1 ? " · " + laag.passes + "×" : ""}`}`;
function werkSamenvattingenBij() {
  document.querySelectorAll(".laag-samenvatting").forEach((el) => {
    const laag = ontwerp.lagen.find((l) => l.id === el.dataset.laag); if (!laag) return;
    const n = ontwerp.vormen.filter((v) => v.laag === laag.id).length;
    el.textContent = laagSamenvatting(laag, n);
  });
}
// Ongedaan maken: na elke wijziging een stap, ook als het een hele sleep was.
const verleden = new Geschiedenis();
let neemTimer = 0, neemUit = false;
function gewijzigd({ tekenen = true } = {}) {
  neemStraks();
  vuil = true; if (isFrees()) freesGewijzigd();
  if (tekenen) teken();
  werkSamenvattingenBij();
  $("opslag-status").textContent = "Wijzigingen…";
  clearTimeout(bewaarTimer); clearTimeout(syncTimer);
  bewaarTimer = setTimeout(() => { ontwerp.bijgewerkt = Date.now(); opslag.lokaalSchrijf(huidigSleutel(ontwerp), ontwerp); }, 200);
  syncTimer = setTimeout(bewaarInDatabase, 2500);
  werkTaakInfoBij();
}
// Zonder wijziging niet opnieuw bewaren: anders wint een oude versie op dit apparaat van een nieuwere van een ander apparaat.
async function bewaarInDatabase({ altijd = false } = {}) {
  if (!vuil && altijd !== true) return;
  opslag.lokaalSchrijf(huidigSleutel(ontwerp), ontwerp); vuil = false;
  const kopie = structuredClone(ontwerp), id = kopie.id, bezig = opslag.ontwerpOpslaan(kopie);
  ontwerp.bijgewerkt = kopie.bijgewerkt; opslag.lokaalSchrijf(huidigSleutel(ontwerp), ontwerp);
  const r = await bezig;
  if (ontwerp.id !== id) return r;
  $("opslag-status").textContent = r.opgeslagen ? "Opgeslagen" : r.vol ? "Niet bewaard" : "Op dit apparaat bewaard, database volgt";
  $("opslag-status").classList.toggle("mis", !!r.vol);
  if (r.vol) meld("Dit ontwerp is niet bewaard: de opslag van dit apparaat is vol en de database is niet bereikbaar. Laat de app open tot er weer internet is.", "fout");
  clearTimeout(syncTimer); if (r.vol) syncTimer = setTimeout(() => bewaarInDatabase({ altijd: true }), 15000);
  else if (vuil) syncTimer = setTimeout(bewaarInDatabase, 2500);
  return r;
}

// ---------- Opslaan en Opslaan als ----------
// Het ontwerp zoals je het opende (of voor het laatst opsloeg): 'Opslaan als' zet het origineel daarop terug.
const basis = {};
const onthoudBasis = () => { basis[huidigSleutel(ontwerp)] = structuredClone(ontwerp); };
async function vrijeNaam(naam, eigenId) {
  const namen = new Set((await opslag.ontwerpenLijst()).filter((o) => o.id !== eigenId).map((o) => o.naam.toLowerCase()));
  let n = naam;
  for (let i = 2; namen.has(n.toLowerCase()); i++) n = `${naam} ${i}`;
  return n;
}
function vraagNaam(titel, naam, uitleg) {
  const d = $("dlg-opslaan"), veld = $("form-opslaan").elements.naam;
  $("opslaan-titel").textContent = titel; veld.value = naam;
  $("opslaan-uitleg").textContent = uitleg || ""; $("opslaan-uitleg").hidden = !uitleg;
  d.returnValue = ""; d.showModal(); veld.select();
  return new Promise((klaar) => d.addEventListener("close", () => klaar(d.returnValue === "ok" ? veld.value.trim() : ""), { once: true }));
}
async function opslaanNu(naam, melding) {
  ontwerp.naam = naam; delete ontwerp.nieuw; $("ontwerp-naam").value = naam; vuil = true;
  const r = await bewaarInDatabase();
  onthoudBasis();
  if (r?.opgeslagen) meld(`${melding} “${naam}”.`);
  else if (!r?.vol) meld(`“${naam}” staat op dit apparaat. Zodra er internet is gaat hij naar de database.`);
}
async function opslaan() {
  if (ontwerp.naam !== "Naamloos") return opslaanNu(ontwerp.naam, "Opgeslagen:");
  const naam = await vraagNaam("Opslaan", "");
  if (naam) await opslaanNu(await vrijeNaam(naam, ontwerp.id), "Opgeslagen:");
}
async function opslaanAls() {
  const oud = basis[huidigSleutel(ontwerp)];
  // Nog nooit een naam gehad: dan is er geen origineel om naast te bewaren.
  if (!oud || oud.id !== ontwerp.id || oud.naam === "Naamloos") return opslaan();
  const naam = await vraagNaam("Opslaan als", ontwerp.naam, `“${oud.naam}” blijft staan zoals je het opende. Je werkt verder in het nieuwe.`);
  if (!naam) return;
  const nieuw = await vrijeNaam(naam);
  clearTimeout(bewaarTimer); clearTimeout(syncTimer); vuil = false;
  await opslag.ontwerpOpslaan(structuredClone(oud));
  ontwerp.id = uid();
  await opslaanNu(nieuw, "Opgeslagen als nieuw:");
  beginVerleden(); // ongedaan maken mag niet terug naar het origineel
}
$("opslaan").addEventListener("click", opslaan);

// ---------- Nieuw en Sluiten ----------
// Voor je iets anders pakt: het open ontwerp eerst netjes afronden. Geeft false als je toch wilt blijven.
const zonderNaam = () => ontwerp.nieuw && ontwerp.naam === "Naamloos";
async function gooiWeg() {
  clearTimeout(bewaarTimer); clearTimeout(syncTimer); vuil = false;
  opslag.lokaalSchrijf(huidigSleutel(ontwerp), null);
  await opslag.ontwerpVerwijderen(ontwerp.id);
}
async function rondAf() {
  if (!zonderNaam()) { await bewaarInDatabase(); return true; }
  if (!ontwerp.vormen.length) { await gooiWeg(); return true; }
  const d = $("dlg-afronden"); d.returnValue = ""; d.showModal();
  await new Promise((klaar) => d.addEventListener("close", klaar, { once: true }));
  if (d.returnValue === "weg") { await gooiWeg(); return true; }
  if (d.returnValue !== "bewaar") return false;
  await opslaan();
  return !zonderNaam();
}
const verlaat = async (naarFrees) => (naarFrees === isFrees() ? rondAf() : (await bewaarInDatabase(), true));
const leegOntwerp = () => (isFrees() ? nieuwFreesontwerp() : nieuwOntwerp());
$("werk-nieuw").addEventListener("click", async () => {
  if (laser.bezig) return meld("Er loopt nog een taak. Stop die eerst.");
  if (!(await rondAf())) return;
  openOntwerp(leegOntwerp());
  if (isFrees()) stapVoorStap(); else meld("Nieuw, leeg ontwerp.");
});
$("sluit-ontwerp").addEventListener("click", async () => {
  if (laser.bezig) return meld("Er loopt nog een taak. Stop die eerst.");
  const leeg = zonderNaam() && !ontwerp.vormen.length;
  $("dlg-afronden").returnValue = "";
  if (!(await rondAf())) return;
  const naam = ontwerp.naam, weg = leeg || $("dlg-afronden").returnValue === "weg";
  laadOntwerp(leegOntwerp()); location.hash = "#ontwerpen";
  if (!weg) meld(`“${naam}” is opgeslagen en gesloten.`);
});
$("opslaan-als").addEventListener("click", opslaanAls);

// Op een ander apparaat (of door Claude) gewijzigd? Dan die versie tonen, zolang hier niets openstaat.
async function haalNieuwste() {
  const id = ontwerp.id, wacht = () => opslag.lokaalLees("teVersturen", []).includes(id);
  const magNiet = () => ontwerp.id !== id || vuil || laser.bezig || wacht() || document.querySelector("dialog[open]");
  if (magNiet()) return;
  // Eerst de lijst: een nooit bewaard ontwerp staat er niet in.
  const bij = (await opslag.ontwerpenLijst()).find((o) => o.id === id)?.bijgewerkt || 0;
  const nieuwer = (t) => t > Math.max(ontwerp.bijgewerkt, opslag.lokaalLees("ontwerpen", {})[id]?.bijgewerkt || 0);
  if (magNiet() || !nieuwer(bij)) return;
  const n = await opslag.ontwerpOphalen(id).catch(() => null);
  if (!n || magNiet() || !nieuwer(n.bijgewerkt)) return;
  delete basis[huidigSleutel(ontwerp)]; laadOntwerp(n);
  meld(`“${n.naam}” is bijgewerkt met de nieuwste versie.`);
}

// ---------- Tekenen op het werkvlak ----------
const svg = $("tekening");
let zicht = { x: -20, y: -20, w: 440, h: 440 };
// beeld: null = heel werkgebied passend; anders { cx, cy, s } met s = mm per schermpixel.
let beeld = null;
function passend(x1, y1, x2, y2, m) {
  const W = svg.clientWidth || 1, H = svg.clientHeight || 1;
  return { cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, s: Math.max((x2 - x1 + 2 * m) / W, (y2 - y1 + 2 * m) / H) };
}
const heelBeeld = () => passend(0, 0, ontwerp.werkgebied.w, ontwerp.werkgebied.h, 12);
function pasZichtAan() {
  if (!svg.clientWidth || !svg.clientHeight) return;
  const W = svg.clientWidth, H = svg.clientHeight, b = beeld || heelBeeld();
  zicht = { x: b.cx - (b.s * W) / 2, y: b.cy - (b.s * H) / 2, w: b.s * W, h: b.s * H };
  svg.setAttribute("viewBox", `${zicht.x} ${-(zicht.y + zicht.h)} ${zicht.w} ${zicht.h}`);
}
// Zoomen rond een punt (mm). f > 1 = inzoomen.
function zoom(f, cx, cy) {
  const b = beeld || heelBeeld(), max = heelBeeld().s * 1.5;
  const s = Math.min(max, Math.max(0.004, b.s / f)), k = s / b.s;
  if (cx === undefined) { cx = b.cx; cy = b.cy; }
  beeld = { s, cx: cx + (b.cx - cx) * k, cy: cy + (b.cy - cy) * k };
  pasZichtAan(); teken();
}
function zoomOpWerkstuk() {
  const vormen = selectie.size ? ontwerp.vormen.filter((v) => selectie.has(v.id)) : ontwerp.vormen;
  if (!vormen.length) { beeld = null; meld("Er is nog geen werkstuk. Je ziet het hele werkgebied."); }
  else { const k = kaderVanVormen(vormen), m = Math.max(3, 0.08 * Math.max(k.x2 - k.x1, k.y2 - k.y1)); beeld = passend(k.x1, k.y1, k.x2, k.y2, m); }
  pasZichtAan(); teken();
}
// Scherm → mm (Y omhoog).
function naarMm(e) {
  const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse());
  return [q.x, -q.y];
}
const el = (naam, attrs = {}, ouder) => { const n = document.createElementNS(SVGNS, naam); for (const k in attrs) n.setAttribute(k, attrs[k]); ouder && ouder.appendChild(n); return n; };
const padD = (lijnen) => lijnen.map((l) => "M" + l.p.map(([x, y]) => `${x.toFixed(3)},${(-y).toFixed(3)}`).join("L") + (l.dicht ? "Z" : "")).join("");

let kopPositie = null, kopVan = null, kopNaar = null, kopT0 = 0, kopAnimatie = false;
// De kop glijdt vloeiend naar de nieuwe positie (statusberichten komen 4× per seconde).
function zetKop(p) {
  if (!p) { const was = kopPositie; kopPositie = kopNaar = null; if (was) teken(); return; }
  if (!kopPositie) { kopPositie = kopNaar = p; teken(); return; }
  kopVan = [...kopPositie]; kopNaar = p; kopT0 = performance.now();
  if (!kopAnimatie) { kopAnimatie = true; requestAnimationFrame(animeerKop); }
}
function animeerKop(t) {
  if (!kopNaar || !kopPositie) { kopAnimatie = false; return; }
  const f = Math.min(1, Math.max(0, (t - kopT0) / 260));
  kopPositie = [kopVan[0] + (kopNaar[0] - kopVan[0]) * f, kopVan[1] + (kopNaar[1] - kopVan[1]) * f];
  zetBrug($("draai-beeld"), machine(), kopPositie);
  for (const id of ["kop-stip", "kop-ring"]) { const c = document.getElementById(id); if (c) { c.setAttribute("cx", kopPositie[0]); c.setAttribute("cy", -kopPositie[1]); } }
  if (f < 1) requestAnimationFrame(animeerKop); else kopAnimatie = false;
}
const laatsteFotoUrl = new Map();
function teken() {
  svg.replaceChildren();
  const { w, h } = ontwerp.werkgebied, px = zicht.w / Math.max(1, svg.clientWidth);
  $("scherm-laser").classList.toggle("sim", !!simulatie);
  // Het werkgebied als plank hout: berk onder de laser, eik onder de frees.
  const patroon = el("pattern", { id: "vlak-hout", patternUnits: "userSpaceOnUse", width: 640, height: 407 }, el("defs", {}, svg));
  el("image", { href: `/img/${isFrees() ? "eik" : "berk"}.jpg`, width: 640, height: 407 }, patroon);
  el("rect", { x: 0, y: -h, width: w, height: h, fill: "url(#vlak-hout)", stroke: "#8A6B45", "stroke-width": px }, svg);
  const raster = el("g", { stroke: "#5A3418", "stroke-width": px }, svg);
  for (let x = 10; x < w; x += 10) el("line", { x1: x, y1: 0, x2: x, y2: -h, "stroke-opacity": x % 50 ? 0.08 : 0.2 }, raster);
  for (let y = 10; y < h; y += 10) el("line", { x1: 0, y1: -y, x2: w, y2: -y, "stroke-opacity": y % 50 ? 0.08 : 0.2 }, raster);
  // Nulpunt
  el("path", { d: `M${-6 * px * 2},0H${12 * px * 2}M0,${6 * px * 2}V${-12 * px * 2}`, stroke: "#FF6A13", "stroke-width": 2 * px }, svg);

  if (isFrees()) tekenBanen(px);
  for (const laag of ontwerp.lagen) {
    // Wat op een uitgezette laag staat blijft vaag zichtbaar, zodat niets zomaar verdwijnt.
    const doek = laag.aan === false ? el("g", { opacity: 0.3 }, svg) : svg;
    for (const v of ontwerp.vormen.filter((x) => x.laag === laag.id)) {
      if (v.type === "foto") {
        el("image", { href: laatsteFotoUrl.get(v.id) || (v.fotoInst?.uitsnede ? "" : v.foto), x: v.x, y: -(v.y + v.h), width: v.w, height: v.h, preserveAspectRatio: "none", transform: `rotate(${-v.rot} ${v.x + v.w / 2} ${-(v.y + v.h / 2)})`, "image-rendering": "pixelated", "pointer-events": "none" }, doek);
        el("path", { d: padD(wereldLijnen(v)), fill: "transparent", stroke: laag.kleur, "stroke-width": 1 * px, "data-id": v.id, class: "vorm" }, doek).style.cursor = "move";
        continue;
      }
      const lijnen = wereldLijnen(v), vul = laag.modus !== "lijn";
      const p = el("path", { d: padD(lijnen), fill: vul ? laag.kleur : "transparent", "fill-opacity": vul ? 0.18 : 0, "fill-rule": "evenodd", stroke: laag.kleur, "stroke-width": 1.6 * px, "data-id": v.id, class: "vorm" }, doek);
      p.style.cursor = "move";
    }
  }
  // Selectie
  const sel = ontwerp.vormen.filter((v) => selectie.has(v.id));
  if (sel.length) {
    const k = kaderVanVormen(sel), m = 4 * px;
    el("rect", { x: k.x1 - m, y: -(k.y2 + m), width: k.x2 - k.x1 + 2 * m, height: k.y2 - k.y1 + 2 * m, fill: "none", stroke: "#FF6A13", "stroke-width": 1.4 * px, "stroke-dasharray": `${5 * px} ${4 * px}`, "pointer-events": "none" }, svg);
    const g = 14 * px;
    if (!sel.some((v) => v.vast)) [[k.x1 - m, k.y1 - m, 2], [k.x2 + m, k.y1 - m, 3], [k.x2 + m, k.y2 + m, 0], [k.x1 - m, k.y2 + m, 1]].forEach(([x, y, tegen]) => {
      const r = el("rect", { x: x - g / 2, y: -y - g / 2, width: g, height: g, fill: "#FF6A13", "data-greep": tegen }, svg);
      r.style.cursor = "nwse-resize";
    });
  }
  // Laserkop
  if (kopPositie) {
    const [x, y] = kopPositie;
    el("circle", { id: "kop-stip", cx: x, cy: -y, r: 5 * px, fill: "#FF6A13", "pointer-events": "none" }, svg);
    el("circle", { id: "kop-ring", cx: x, cy: -y, r: 11 * px, fill: "none", stroke: "#FF6A13", "stroke-width": 1.5 * px, "pointer-events": "none" }, svg);
  }
  const mb = bed(); $("bed").textContent = `${isFrees() ? "Machine" : "Werkgebied"} ${mb.w} × ${mb.h} mm`;
  werkTransformBij();
}

// Slepen: verplaatsen of schalen.
let sleep = null, knijp = null, meerKiezen = false;
const aanwijzers = new Map();
function knijpStart() {
  // Lopende sleepactie terugdraaien: twee vingers = zoomen.
  if (sleep?.soort === "verplaats") for (const st of sleep.start) { const v = vind(st.id); v.x = st.x; v.y = st.y; }
  if (sleep?.soort === "schaal") for (const st of sleep.start) Object.assign(vind(st.id), st);
  sleep = null;
  const [a, b] = [...aanwijzers.values()], r = svg.getBoundingClientRect();
  knijp = { d0: Math.hypot(a.x - b.x, a.y - b.y) || 1, b0: { ...(beeld || heelBeeld()) }, mx: (a.x + b.x) / 2 - r.left, my: (a.y + b.y) / 2 - r.top };
}
function knijpBeweeg() {
  const [a, b] = [...aanwijzers.values()], r = svg.getBoundingClientRect(), W = svg.clientWidth, H = svg.clientHeight, { b0 } = knijp;
  const d = Math.hypot(a.x - b.x, a.y - b.y) || 1, mx = (a.x + b.x) / 2 - r.left, my = (a.y + b.y) / 2 - r.top;
  const s = Math.min(heelBeeld().s * 1.5, Math.max(0.004, (b0.s * knijp.d0) / d));
  const px = b0.cx + (knijp.mx - W / 2) * b0.s, py = b0.cy - (knijp.my - H / 2) * b0.s; // mm onder het startmidden
  beeld = { s, cx: px - (mx - W / 2) * s, cy: py + (my - H / 2) * s };
  pasZichtAan(); teken();
}
svg.addEventListener("wheel", (e) => { e.preventDefault(); const [mx, my] = naarMm(e); zoom(Math.exp(-e.deltaY * 0.0015), mx, my); }, { passive: false });
svg.addEventListener("pointerdown", (e) => {
  aanwijzers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  try { svg.setPointerCapture(e.pointerId); } catch {}
  if (aanwijzers.size === 2) return knijpStart();
  if (aanwijzers.size > 2) return;
  const [mx, my] = naarMm(e), t = e.target;
  if (t.dataset.start !== undefined) {
    sleep = { soort: "start", op: ontwerp.bewerkingen.find((o) => o.id === t.dataset.start), i: t.dataset.i };
  } else if (t.dataset.greep !== undefined) {
    const sel = ontwerp.vormen.filter((v) => selectie.has(v.id)), k = kaderVanVormen(sel);
    const hoeken = [[k.x2, k.y2], [k.x1, k.y2], [k.x1, k.y1], [k.x2, k.y1]]; // tegenoverliggende hoek per greep
    sleep = { soort: "schaal", anker: hoeken[+t.dataset.greep], k, start: sel.map((v) => structuredClone(v)), mx, my };
  } else if (t.dataset.id) {
    const id = t.dataset.id;
    const eenKiezen = selectie.has(id) && selectie.size > 1 && !(e.shiftKey || meerKiezen) ? id : null;
    if (e.shiftKey || meerKiezen) { selectie.has(id) ? selectie.delete(id) : selectie.add(id); }
    else if (!selectie.has(id)) selectie = new Set([id]);
    const sel = ontwerp.vormen.filter((v) => selectie.has(v.id));
    sleep = { soort: "verplaats", start: sel.map((v) => ({ id: v.id, x: v.x, y: v.y })), mx, my, bewogen: false, eenKiezen };
    teken();
  } else { sleep = { soort: "schuif", sx: e.clientX, sy: e.clientY, b: { ...(beeld || heelBeeld()) }, bewogen: false }; }
});
svg.addEventListener("pointermove", (e) => {
  if (aanwijzers.has(e.pointerId)) aanwijzers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (knijp && aanwijzers.size >= 2) return knijpBeweeg();
  if (!sleep) return;
  if (sleep.soort === "schuif") {
    const dx = e.clientX - sleep.sx, dy = e.clientY - sleep.sy;
    if (Math.hypot(dx, dy) < 4 && !sleep.bewogen) return;
    sleep.bewogen = true; beeld = { s: sleep.b.s, cx: sleep.b.cx - dx * sleep.b.s, cy: sleep.b.cy + dy * sleep.b.s };
    pasZichtAan(); teken(); return;
  }
  const [mx, my] = naarMm(e), dx = mx - sleep.mx, dy = my - sleep.my;
  if (sleep.soort === "start") {
    const k = kaderVanVormen(ontwerp.vormen.filter((v) => sleep.op.vormen.includes(v.id)));
    sleep.op.start = { ...sleep.op.start, [sleep.i]: [rond(mx - k.x1), rond(my - k.y1)] };
    sleep.bewogen = true; freesGewijzigd(); teken();
  } else if (sleep.soort === "verplaats") {
    if (Math.hypot(dx, dy) > 0.2) sleep.bewogen = true;
    if (sleep.start.some((s) => vind(s.id).vast)) {
      if (sleep.bewogen && !sleep.gemeld) { meld("Positie zit vast."); sleep.gemeld = true; }
      sleep.bewogen = false; return;
    }
    for (const s of sleep.start) { const v = vind(s.id); v.x = rond(s.x + dx); v.y = rond(s.y + dy); }
  } else {
    const { anker, k } = sleep, bw = k.x2 - k.x1, bh = k.y2 - k.y1;
    let fx = Math.abs(mx - anker[0]) / Math.max(bw, 0.01), fy = Math.abs(my - anker[1]) / Math.max(bh, 0.01);
    if (slot) fx = fy = Math.max(0.01, Math.max(fx, fy));
    fx = Math.max(0.01, fx); fy = Math.max(0.01, fy);
    for (const s of sleep.start) schaalVorm(vind(s.id), s, anker, fx, fy);
  }
  teken();
});
function aanwijzerLos(e) {
  aanwijzers.delete(e.pointerId);
  if (knijp) { if (aanwijzers.size < 2) knijp = null; sleep = null; return; }
  if (sleep?.soort === "schuif") { if (!sleep.bewogen && e.type === "pointerup") { selectie.clear(); teken(); } }
  else if (sleep?.soort === "verplaats" && !sleep.bewogen && sleep.eenKiezen && e.type === "pointerup") { selectie = new Set([sleep.eenKiezen]); teken(); }
  else if (sleep && (sleep.soort === "schaal" || sleep.bewogen)) gewijzigd();
  sleep = null;
}
svg.addEventListener("pointerup", aanwijzerLos);
svg.addEventListener("pointercancel", aanwijzerLos);
$("zoom-in").addEventListener("click", () => zoom(1.5));
$("zoom-uit").addEventListener("click", () => zoom(1 / 1.5));
$("zoom-werkstuk").addEventListener("click", zoomOpWerkstuk);
$("zoom-alles").addEventListener("click", () => { beeld = null; pasZichtAan(); teken(); });

const vind = (id) => ontwerp.vormen.find((v) => v.id === id);
const rond = (n) => Math.round(n * 100) / 100;
function schaalVorm(v, s, anker, fx, fy) {
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
  const ncx = anker[0] + (cx - anker[0]) * fx, ncy = anker[1] + (cy - anker[1]) * fy;
  // Bij draaiing schalen we gelijk, anders vervormt de vorm.
  const gx = s.rot % 180 ? Math.sqrt(fx * fy) : fx, gy = s.rot % 180 ? Math.sqrt(fx * fy) : fy;
  v.w = rond(s.w * gx); v.h = rond(s.h * gy); v.x = rond(ncx - v.w / 2); v.y = rond(ncy - v.h / 2);
}

// ---------- Gereedschap ----------
document.querySelectorAll("[data-tool]").forEach((b) => b.addEventListener("click", () => {
  const t = b.dataset.tool, { w, h } = ontwerp.werkgebied;
  if (t === "rect") voegToe(nieuweRechthoek(actieveLaag, w / 2 - 25, h / 2 - 15));
  if (t === "ellipse") voegToe(nieuweCirkel(actieveLaag, w / 2 - 20, h / 2 - 20));
  if (t === "dupliceer") {
    const nieuw = ontwerp.vormen.filter((v) => selectie.has(v.id)).map((v) => ({ ...structuredClone(v), id: uid(), x: v.x + 10, y: v.y - 10, vast: false }));
    if (!nieuw.length) return meld("Selecteer eerst iets om te kopiëren.");
    ontwerp.vormen.push(...nieuw); selectie = new Set(nieuw.map((v) => v.id)); gewijzigd();
  }
  if (t === "wis") wisSelectie();
  if (t === "tekst") openTekst(null);
}));

// ---------- Tekst ----------
let bewerkTekst = null;
$("form-tekst").lettertype.replaceChildren(...LETTERTYPES.map((l) => new Option(l.naam, l.id)));
function openTekst(v) {
  bewerkTekst = v; const f = $("form-tekst"), t = v?.tekst;
  f.tekst.value = t?.tekst || ""; f.lettertype.value = t?.lettertype || opslag.lokaalLees("lettertype", "plex-vet");
  f.hoogte.value = String(t ? rond(t.hoogte * (v.h / v.oh)) : 10).replace(".", ","); f.uitlijnen.value = t?.uitlijnen || "links";
  $("dlg-tekst").showModal(); f.tekst.focus();
}
$("form-tekst").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  e.preventDefault();
  const f = e.target, tekst = f.tekst.value.replace(/\s+$/, ""), hoogte = getal(f.hoogte.value);
  if (!tekst.trim()) return meld("Typ eerst een tekst.");
  if (!(hoogte > 0.5 && hoogte < 400)) return meld("Kies een letterhoogte tussen 0,5 en 400 mm.");
  const inst = { tekst, lettertype: f.lettertype.value, hoogte, uitlijnen: f.uitlijnen.value };
  try {
    const lijnen = await tekstNaarLijnen(inst.tekst, inst.lettertype, inst.hoogte, inst.uitlijnen);
    const nieuw = nieuwPad(actieveLaag, lijnen, tekst.split("\n")[0].slice(0, 24));
    nieuw.tekst = inst; opslag.lokaalSchrijf("lettertype", inst.lettertype);
    $("dlg-tekst").close();
    if (bewerkTekst) {
      const v = vind(bewerkTekst.id);
      if (v) { Object.assign(v, { lijnen: nieuw.lijnen, ow: nieuw.ow, oh: nieuw.oh, w: nieuw.w, h: nieuw.h, naam: nieuw.naam, tekst: inst }); gewijzigd(); return; }
    }
    const { w, h } = ontwerp.werkgebied;
    nieuw.x = rond(w / 2 - nieuw.w / 2); nieuw.y = rond(h / 2 - nieuw.h / 2);
    voegToe(nieuw);
  } catch (err) { meld(err.message || "Tekst maken lukte niet.", "fout"); }
});

// ---------- Foto ----------
function fotoLaag() {
  let l = ontwerp.lagen.find((x) => x.foto);
  if (!l) {
    l = { id: uid(), naam: "Foto", kleur: "#23272D", modus: "vullen", vermogen: 50, snelheid: 3000, passes: 1, interval: 0.1, aan: true, foto: true };
    ontwerp.lagen.push(l); tekenLagen();
  }
  return l.id;
}
async function fotoErbij(bestand) {
  try {
    const f = await laadFotoBestand(bestand), { w, h } = ontwerp.werkgebied;
    const lang = 80, bw = f.w >= f.h ? lang : rond((lang * f.w) / f.h), bh = f.w >= f.h ? rond((lang * f.h) / f.w) : lang;
    const v = { id: uid(), type: "foto", laag: fotoLaag(), naam: bestand.name.replace(/\.[^.]+$/, "").slice(0, 24) || "Foto", x: rond(w / 2 - bw / 2), y: rond(h / 2 - bh / 2), w: bw, h: bh, rot: 0, foto: f.data, fotoInst: { ...STANDAARD_FOTO } };
    voegToe(v); openFoto(v);
  } catch (err) { meld(err.message || "Deze foto kon niet worden ingelezen.", "fout"); }
}
$("foto-inladen").addEventListener("change", (e) => { const bestand = e.target.files[0]; e.target.value = ""; if (bestand) fotoErbij(bestand); });

// Rasters (pixels per lijnafstand) worden op de achtergrond berekend en bewaard.
const rasterCache = new Map(), rasterBezig = new Set();
function rasterSleutel(v) { const l = ontwerp.lagen.find((x) => x.id === v.laag); return [v.id, v.w, v.h, l?.interval, JSON.stringify(v.fotoInst), v.foto.length].join("|"); }
function rasterVoor(v) {
  const k = rasterSleutel(v);
  if (rasterCache.has(k)) return rasterCache.get(k);
  if (!rasterBezig.has(k)) {
    rasterBezig.add(k);
    laadBeeld(v.foto).then((img) => {
      const l = ontwerp.lagen.find((x) => x.id === v.laag), [c, r] = rasterMaat(v.w, v.h, l?.interval);
      const ras = rasterVan(img, c, r, v.fotoInst);
      rasterCache.set(k, ras); laatsteFotoUrl.set(v.id, voorbeeldUrl(ras));
      if (rasterCache.size > 12) rasterCache.delete(rasterCache.keys().next().value);
      teken(); werkTaakInfoBij();
    }).catch((e) => meld(e.message, "fout")).finally(() => rasterBezig.delete(k));
  }
  return null;
}
function fotoRasters() {
  const r = {};
  for (const v of ontwerp.vormen) if (v.type === "foto") { const x = rasterVoor(v); if (x) r[v.id] = x; }
  return r;
}

let bewerkFoto = null, fotoOud = null, snijModus = false, snij = null;
const HEEL = { x1: 0, y1: 0, x2: 1, y2: 1 };
$("form-foto").modus.replaceChildren(...FOTO_MODI.map((m) => new Option(m.naam, m.id)));
function openFoto(v) {
  bewerkFoto = v; fotoOud = structuredClone(v.fotoInst || STANDAARD_FOTO); snijModus = false;
  const f = $("form-foto"), i = { ...STANDAARD_FOTO, ...v.fotoInst };
  f.modus.value = i.modus; f.helder.value = i.helder; f.contrast.value = i.contrast; f.drempel.value = i.drempel; f.negatief.checked = !!i.negatief;
  fotoVoorbeeld(); $("dlg-foto").showModal();
}
// Maat na bijsnijden: de schaal (mm per stukje foto) blijft gelijk.
function maatNaUitsnede(v, o, n) {
  o = o || HEEL; n = n || HEEL;
  const volW = v.w / (o.x2 - o.x1), volH = v.h / (o.y2 - o.y1);
  return { x: rond(v.x + volW * (n.x1 - o.x1)), y: rond(v.y + volH * (o.y2 - n.y2)), w: rond(volW * (n.x2 - n.x1)), h: rond(volH * (n.y2 - n.y1)) };
}
const isHeel = (u) => !u || (u.x1 <= 0.001 && u.y1 <= 0.001 && u.x2 >= 0.999 && u.y2 >= 0.999);
function rondSnijAf() {
  if (!snijModus) return;
  snijModus = false; bewerkFoto.fotoInst.uitsnede = isHeel(snij) ? undefined : { ...snij };
}
let fotoTimer;
async function fotoVoorbeeld() {
  const f = $("form-foto"), v = bewerkFoto; if (!v) return;
  v.fotoInst = { modus: f.modus.value, helder: +f.helder.value, contrast: +f.contrast.value, drempel: +f.drempel.value, negatief: f.negatief.checked, uitsnede: v.fotoInst?.uitsnede };
  $("foto-helder-w").textContent = f.helder.value; $("foto-contrast-w").textContent = f.contrast.value; $("foto-drempel-w").textContent = f.drempel.value;
  $("foto-bijsnijden").textContent = snijModus ? "Klaar met bijsnijden" : "Bijsnijden";
  $("foto-bijsnijden").classList.toggle("donker", snijModus);
  const m = maatNaUitsnede(v, fotoOud.uitsnede, snijModus ? snij : v.fotoInst.uitsnede);
  const l = ontwerp.lagen.find((x) => x.id === v.laag), [c, r] = rasterMaat(m.w, m.h, l?.interval);
  $("foto-info").textContent = `${String(m.w).replace(".", ",")} × ${String(m.h).replace(".", ",")} mm · ${c} × ${r} puntjes (lijnafstand ${String(l?.interval || 0.1).replace(".", ",")} mm)`;
  const img = await laadBeeld(v.foto), inst = snijModus ? { ...v.fotoInst, uitsnede: undefined } : v.fotoInst;
  const u = inst.uitsnede || HEEL, bw = (img.naturalWidth || img.width) * (u.x2 - u.x1), bh = (img.naturalHeight || img.height) * (u.y2 - u.y1);
  const sch = Math.min(1, 420 / Math.max(bw, bh)), k = Math.min(c / bw, 1) || 1;
  $("foto-voorbeeld").src = voorbeeldUrl(rasterVan(img, Math.max(1, bw * Math.min(sch, k)), Math.max(1, bh * Math.min(sch, k)), inst));
  zetKaderUitsnede();
}
function zetKaderUitsnede() {
  const k = $("uitsnede-kader"); k.hidden = !snijModus; if (!snijModus) return;
  Object.assign(k.style, { left: snij.x1 * 100 + "%", top: snij.y1 * 100 + "%", width: (snij.x2 - snij.x1) * 100 + "%", height: (snij.y2 - snij.y1) * 100 + "%" });
}
$("foto-bijsnijden").addEventListener("click", () => {
  if (!bewerkFoto) return;
  if (!snijModus) { snijModus = true; snij = { ...(bewerkFoto.fotoInst.uitsnede || HEEL) }; } else rondSnijAf();
  fotoVoorbeeld();
});
$("foto-heel").addEventListener("click", () => {
  if (!bewerkFoto) return;
  snij = { ...HEEL }; if (!snijModus) bewerkFoto.fotoInst.uitsnede = undefined;
  fotoVoorbeeld();
});
// Kader slepen: hoeken of het hele kader.
let snijSleep = null;
$("uitsnede-houder").addEventListener("pointerdown", (e) => {
  if (!snijModus) return;
  const hoek = e.target.dataset?.hoek;
  if (hoek === undefined && e.target.id !== "uitsnede-kader") return;
  e.preventDefault(); try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
  snijSleep = { hoek: hoek === undefined ? null : +hoek, sx: e.clientX, sy: e.clientY, s: { ...snij }, r: $("foto-voorbeeld").getBoundingClientRect() };
});
$("uitsnede-houder").addEventListener("pointermove", (e) => {
  if (!snijSleep) return;
  const { s, r, hoek } = snijSleep, dx = (e.clientX - snijSleep.sx) / r.width, dy = (e.clientY - snijSleep.sy) / r.height, min = 0.05;
  const k = (x) => Math.min(1, Math.max(0, x));
  if (hoek === null) {
    const w = s.x2 - s.x1, h = s.y2 - s.y1, x1 = Math.min(1 - w, Math.max(0, s.x1 + dx)), y1 = Math.min(1 - h, Math.max(0, s.y1 + dy));
    snij = { x1, y1, x2: x1 + w, y2: y1 + h };
  } else {
    const n = { ...s };
    if (hoek === 0 || hoek === 3) n.x1 = Math.min(k(s.x1 + dx), s.x2 - min); else n.x2 = Math.max(k(s.x2 + dx), s.x1 + min);
    if (hoek === 0 || hoek === 1) n.y1 = Math.min(k(s.y1 + dy), s.y2 - min); else n.y2 = Math.max(k(s.y2 + dy), s.y1 + min);
    snij = n;
  }
  zetKaderUitsnede();
});
const snijLos = () => { if (snijSleep) { snijSleep = null; fotoVoorbeeld(); } };
$("uitsnede-houder").addEventListener("pointerup", snijLos);
$("uitsnede-houder").addEventListener("pointercancel", snijLos);

function pasUitsnedeToe(v) {
  rondSnijAf();
  Object.assign(v, maatNaUitsnede(v, fotoOud.uitsnede, v.fotoInst.uitsnede));
}
$("form-foto").addEventListener("input", () => { clearTimeout(fotoTimer); fotoTimer = setTimeout(fotoVoorbeeld, 60); });
$("form-foto").addEventListener("click", (e) => {
  const k = e.target.closest("[data-fijn]"); if (!k) return;
  const r = $("form-foto")[k.dataset.fijn];
  r.value = +r.value + +k.dataset.stap; r.dispatchEvent(new Event("input", { bubbles: true }));
});
$("form-foto").addEventListener("submit", (e) => { if (e.submitter?.value !== "ok") return; if (bewerkFoto) { pasUitsnedeToe(bewerkFoto); zetLaagAan(bewerkFoto.laag); } bewerkFoto = null; gewijzigd(); });
$("foto-annuleer").addEventListener("click", () => { if (bewerkFoto) bewerkFoto.fotoInst = fotoOud; bewerkFoto = null; snijModus = false; $("dlg-foto").close(); teken(); });
$("dlg-foto").addEventListener("cancel", () => { if (bewerkFoto) bewerkFoto.fotoInst = fotoOud; bewerkFoto = null; snijModus = false; });

// Onderdelen herkennen: foto → losse delen met lijnen.
function doelLaagVoorLijnen() {
  const actief = ontwerp.lagen.find((l) => l.id === actieveLaag);
  if (actief && !actief.foto) return actief;
  return ontwerp.lagen.find((l) => !l.foto && l.modus === "lijn") || ontwerp.lagen.find((l) => !l.foto) || actief;
}
$("foto-omzetten").addEventListener("click", async () => {
  const v = bewerkFoto; if (!v) return;
  pasUitsnedeToe(v);
  const img = await laadBeeld(v.foto), u = v.fotoInst.uitsnede || HEEL;
  const bw = (img.naturalWidth || img.width) * (u.x2 - u.x1), bh = (img.naturalHeight || img.height) * (u.y2 - u.y1);
  const f = Math.min(1, 900 / Math.max(bw, bh)), kol = Math.max(2, Math.round(bw * f)), rij = Math.max(2, Math.round(bh * f));
  const ras = rasterVan(img, kol, rij, { ...v.fotoInst, modus: "drempel" });
  const delen = zoekOmtrekken(ras, { minOppervlak: 6, tolerantie: 0.7 });
  if (!delen.length) return meld("Geen onderdelen gevonden. Verschuif de drempel of het contrast en probeer opnieuw.", "fout");
  if (delen.length > 2000) return meld(`Dat zijn ${delen.length} stukjes, te veel om te snijden. Snijd de foto bij of verander drempel of contrast.`, "fout");
  const naar = naarWereld(v), laag = doelLaagVoorLijnen();
  const nieuw = delen.map((d, i) => {
    const lijnen = d.lijnen.map((l) => ({ dicht: true, p: l.p.map(([px, py]) => naar((px / kol) * v.w, v.h - (py / rij) * v.h)) }));
    const k = kaderVan(lijnen), n = nieuwPad(laag.id, lijnen, `Deel ${i + 1}`);
    n.x = rond(k.x1); n.y = rond(k.y1);
    return n;
  });
  ontwerp.vormen = ontwerp.vormen.filter((x) => x.id !== v.id).concat(nieuw);
  selectie = new Set(nieuw.map((x) => x.id)); bewerkFoto = null; $("dlg-foto").close();
  actieveLaag = laag.id; tekenLagen(); gewijzigd();
  meld(`${nieuw.length} ${nieuw.length === 1 ? "onderdeel" : "onderdelen"} herkend, op laag "${laag.naam}". Tik op een deel om het los te kiezen.`);
});
$("t-meer").addEventListener("click", () => { meerKiezen = !meerKiezen; $("t-meer").classList.toggle("aan", meerKiezen); $("t-meer").setAttribute("aria-pressed", meerKiezen); });
$("t-alles").addEventListener("click", () => { selectie = new Set(ontwerp.vormen.map((v) => v.id)); teken(); });
$("t-bewerk").addEventListener("click", () => {
  const sel = ontwerp.vormen.filter((v) => selectie.has(v.id));
  if (sel.length !== 1) return;
  if (sel[0].type === "foto") openFoto(sel[0]); else if (sel[0].tekst) openTekst(sel[0]);
});
// Wat op een uitgezette laag staat is onzichtbaar en wordt niet gebrand.
function zetLaagAan(id) {
  const l = ontwerp.lagen.find((x) => x.id === id);
  if (!l || l.aan !== false) return;
  l.aan = true; tekenLagen(); meld(`De laag "${l.naam}" stond uit. Hij staat nu weer aan.`);
}
function voegToe(v) { zetLaagAan(v.laag); ontwerp.vormen.push(v); selectie = new Set([v.id]); gewijzigd(); }
function wisSelectie() {
  if (!selectie.size) return meld("Selecteer eerst iets om te wissen.");
  ontwerp.vormen = ontwerp.vormen.filter((v) => !selectie.has(v.id)); selectie.clear(); gewijzigd();
}
// Wat voor bestand is dit? Eerst de naam, anders het begin van de inhoud.
async function soortBestand(b) {
  const uit = /\.([a-z0-9]+)$/i.exec(b.name)?.[1].toLowerCase();
  if (uit === "step" || uit === "stp" || uit === "stl") return "step";
  if (uit === "dxf" || uit === "svg") return uit;
  if (/^image\/(?!svg|vnd\.dxf|x-dxf)/.test(b.type) || ["jpg", "jpeg", "png", "heic", "heif", "webp", "gif", "bmp"].includes(uit)) return "foto";
  const begin = await b.slice(0, 4000).text();
  return begin.startsWith("ISO-10303") ? "step" : /<svg[\s>]/i.test(begin) ? "svg" : /(^|\n)\s*SECTION\s*\r?\n/.test(begin) ? "dxf" : null;
}
$("inladen").addEventListener("change", async (e) => {
  const bestand = e.target.files[0]; e.target.value = "";
  if (!bestand) return;
  try {
    const soort = await soortBestand(bestand);
    if (soort === "step") return await openStepVenster({ bestand, frees: isFrees(), klaar: zetStep, meld });
    if (soort === "foto") return isFrees() ? meld("Een foto graveren kan alleen met de laser. Ga naar Laser en laad hem daar in.", "fout") : await fotoErbij(bestand);
    if (!soort) throw new Error("Dit bestand kan niet worden ingeladen. Kies een DXF, SVG, STEP of foto.");
    const tekst = await bestand.text(), lijnen = soort === "dxf" ? leesDxf(tekst) : leesSvg(tekst);
    if (!lijnen.length) throw new Error("Geen lijnen gevonden in dit bestand.");
    const v = nieuwPad(actieveLaag, lijnen, bestand.name.replace(/\.(svg|dxf)$/i, ""));
    const { w, h } = ontwerp.werkgebied;
    if (v.w > w || v.h > h) { const f = Math.min(w / v.w, h / v.h) * 0.8; v.w = rond(v.w * f); v.h = rond(v.h * f); meld("De tekening was groter dan het werkgebied en is verkleind. Controleer de maat."); }
    v.x = rond(w / 2 - v.w / 2); v.y = rond(h / 2 - v.h / 2);
    voegToe(v);
  } catch (err) { meld(err.message || "Dit bestand kon niet worden ingelezen.", "fout"); }
});

// ---------- STEP ----------
// Frezen: een nieuw ontwerp met hout, vormen en bewerkingen. Laser: omtrek en gaten erbij.
function zetStep({ naam, res, rand, model, onder }, doel) {
  if (!isFrees()) {
    const v = nieuwPad(actieveLaag, [...res.buiten, ...res.gaten], naam), { w, h } = ontwerp.werkgebied;
    v.x = rond(w / 2 - v.w / 2); v.y = rond(h / 2 - v.h / 2);
    if (v.w > w || v.h > h) meld("Het model is groter dan het werkgebied.", "fout");
    return voegToe(v);
  }
  const o = doel || nieuwFreesontwerp(), keus = opslag.lokaalLees("frees", null) || "f3";
  const vlakke = alleFrezen().filter((x) => !x.punt && !x.bol), fr = vlakke.find((x) => x.id === keus) || vlakke[0];
  if (model) return zetBol(o, naam, res, rand, model, onder, vlakke.find((x) => x.id === "f6") || fr);
  const werk = freeswerk(res, rand, { uid, frees: fr.id, d: fr.d, maakVorm: (l) => { const v = nieuwPad("t", [l], naam); const k = kaderVan([l]); v.x = k.x1; v.y = k.y1; return v; } });
  // Te diep om uit te snijden met dit freesje (een gedraaid model, om te boren): die stap staat uit.
  const uitsnijden = werk.bewerkingen.at(-1), teDiep = werk.hout.dikte > fr.lengte;
  if (teDiep) uitsnijden.aan = false;
  Object.assign(o, { naam: naam.slice(0, 80), hout: werk.hout, werkgebied: { w: werk.hout.w, h: werk.hout.h }, vormen: werk.vormen, bewerkingen: werk.bewerkingen });
  if (vuil) bewaarInDatabase();
  laadOntwerp(o); gewijzigd(); toonDeel("lagen");
  meld(teDiep ? `Uitsnijden staat uit: het hout is ${komma(werk.hout.dikte)} mm en dit freesje snijdt ${komma(fr.lengte)} mm diep.` : "Klaar gezet. Loop de bewerkingen en diepten na voordat je freest.");
}

function zetBol(o, naam, res, rand, model, onder, vlak) {
  const bol = alleFrezen().find((x) => x.id === "b6" && x.bol) || alleFrezen().find((x) => x.bol);
  if (!bol) return meld("Er is geen bolfrees. Maak er een bij Meer, Freesjes.", "fout");
  const werk = bolwerk(res, rand, model, { uid, bol: bol.id, vlak: vlak?.id, maakVorm: (lijnen) => { const v = nieuwPad("t", lijnen, naam); const k = kaderVan(lijnen); v.x = k.x1; v.y = k.y1; return v; } });
  Object.assign(o, { naam: naam.slice(0, 80), hout: werk.hout, werkgebied: { w: werk.hout.w, h: werk.hout.h }, vormen: werk.vormen, bewerkingen: werk.bewerkingen });
  if (vuil) bewaarInDatabase();
  laadOntwerp(o); gewijzigd(); toonDeel("lagen");
  meld(model.hoog > bol.lengte ? `Het model is ${komma(model.hoog)} mm hoog, je bolfrees snijdt ${komma(bol.lengte)} mm diep. Meet je frees en pas hem aan bij Meer, Freesjes.`
    : onder ? "Let op: de frees komt niet onder overhangende stukken. Die blijven vol." :  `Klaar gezet. Neem hout van ${komma(werk.hout.dikte)} mm: dikker hout geeft extra dikte aan de achterkant.`);
}

// ---------- Ongedaan maken ----------
const knoppenTerug = () => { $("terug-stap").disabled = !verleden.kanTerug; $("weer-stap").disabled = !verleden.kanVooruit; };
function neemNu() { clearTimeout(neemTimer); neemTimer = 0; verleden.neem(ontwerp); knoppenTerug(); }
function beginVerleden() { clearTimeout(neemTimer); neemTimer = 0; verleden.leeg(); neemNu(); }
function neemStraks() { if (neemUit) return; clearTimeout(neemTimer); neemTimer = setTimeout(neemNu, 350); }
function stapTerug(kant) {
  if (laser.bezig) return meld("Er loopt nog een taak. Stop die eerst.");
  if (neemTimer) neemNu();
  const o = verleden[kant](); if (!o) return;
  ontwerp = { ...o, bijgewerkt: Date.now() };
  if (!ontwerp.lagen.some((l) => l.id === actieveLaag)) actieveLaag = ontwerp.lagen[0].id;
  selectie = new Set([...selectie].filter((id) => vind(id)));
  $("ontwerp-naam").value = ontwerp.naam;
  neemUit = true; vulMateriaalKeuze(); toonModus(); tekenLagen(); gewijzigd(); neemUit = false;
  knoppenTerug();
}
$("terug-stap").addEventListener("click", () => stapTerug("terug"));
$("weer-stap").addEventListener("click", () => stapTerug("vooruit"));
document.addEventListener("keydown", (e) => {
  if (!(e.ctrlKey || e.metaKey) || e.target.closest?.("input, textarea, select, dialog") || $("scherm-laser").hidden) return;
  const k = e.key.toLowerCase();
  if (k === "z") { e.preventDefault(); stapTerug(e.shiftKey ? "vooruit" : "terug"); }
  else if (k === "y") { e.preventDefault(); stapTerug("vooruit"); }
});

// ---------- Afspelen ----------
// Dezelfde regels als bij START: laser de hele taak, frees de gekozen ronde.
function taakRegels() {
  if (!isFrees()) return { regels: maakTaak(taakOpties()).regels, titel: ontwerp.naam };
  const p = maakPlan(), r = p.rondes[ronde];
  if (!r) throw new Error(p.fout || "Voeg eerst een bewerking toe.");
  return { regels: r.regels, titel: p.rondes.length > 1 ? `${ontwerp.naam}, ronde ${ronde + 1} van ${p.rondes.length}` : ontwerp.naam };
}
$("afspelen").addEventListener("click", () => {
  try { openSpeelVenster({ ...taakRegels(), snelGang: isFrees() ? machine("frees").vmax || 1200 : 3000 }); }
  catch (e) { meld(e.message, "fout"); }
});
$("gcode-knop").addEventListener("click", () => {
  try { openCodeVenster(taakRegels()); } catch (e) { meld(e.message, "fout"); }
});
$("dubbel-weg").addEventListener("change", () => werkTaakInfoBij());

// ---------- Zuinig leggen ----------
// Wat binnen een andere vorm ligt (een gat) schuift met die vorm mee.
$("zuinig").addEventListener("click", () => {
  const gekozen = selectie.size > 1 ? ontwerp.vormen.filter((v) => selectie.has(v.id)) : ontwerp.vormen;
  if (gekozen.length < 2) return meld("Er zijn minstens twee vormen nodig.");
  const k = new Map(gekozen.map((v) => [v.id, kaderVanVormen([v])])), opp = (b) => (b.x2 - b.x1) * (b.y2 - b.y1);
  const groepen = [];
  for (const v of [...gekozen].sort((a, b) => opp(k.get(b.id)) - opp(k.get(a.id)))) {
    const b = k.get(v.id), g = groepen.find((g) => b.x1 >= g.k.x1 - 0.01 && b.y1 >= g.k.y1 - 0.01 && b.x2 <= g.k.x2 + 0.01 && b.y2 <= g.k.y2 + 0.01);
    g ? g.vormen.push(v) : groepen.push({ id: v.id, k: b, vormen: [v] });
  }
  // Bij de frees rondom ruimte voor het freesje zelf.
  const ruimte = isFrees() ? 8 : 2, m = isFrees() ? 5 : 0, w = ontwerp.werkgebied.w - 2 * m, h = ontwerp.werkgebied.h - 2 * m;
  const uit = legOpPlaat(groepen.map((g) => ({ id: g.id, w: g.k.x2 - g.k.x1, h: g.k.y2 - g.k.y1 })), { w, h, ruimte });
  if (uit.over.length) return meld("Niet alles past op de plaat. Er is niets verschoven.", "fout");
  for (const p of uit.geplaatst) {
    const g = groepen.find((x) => x.id === p.id);
    for (const v of g.vormen) {
      const c = kaderVanVormen([v]), mx = (c.x1 + c.x2) / 2 - g.k.x1, my = (c.y1 + c.y2) / 2 - g.k.y1;
      // Een kwartslag draaien gaat om het midden van de hele groep.
      const [nx, ny] = p.gedraaid ? [g.k.y2 - g.k.y1 - my, mx] : [mx, my];
      if (p.gedraaid) v.rot = (v.rot + 90) % 360;
      v.x = rond(m + p.x + nx - v.w / 2); v.y = rond(m + p.y + ny - v.h / 2);
    }
  }
  gewijzigd(); werkTransformBij();
});

// ---------- Transformeren met maten ----------
function bouwNegen(houder, actief, kies) {
  houder.replaceChildren();
  for (let i = 0; i < 9; i++) {
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", "Vastpunt " + (i + 1));
    if (i === actief) b.className = "aan";
    b.addEventListener("click", () => kies(i)); houder.appendChild(b);
  }
}
function werkTransformBij() {
  const sel = ontwerp.vormen.filter((v) => selectie.has(v.id)), velden = ["t-x", "t-y", "t-w", "t-h", "t-rot"];
  bouwNegen($("t-vast"), vastpuntSel, (i) => { vastpuntSel = i; werkTransformBij(); });
  const een = sel.length === 1 ? sel[0] : null;
  $("t-bewerk").hidden = !(een && (een.type === "foto" || een.tekst));
  $("t-bewerk").textContent = een?.type === "foto" ? "Foto-instellingen" : "Tekst aanpassen";
  const vast = sel.some((v) => v.vast);
  zetSlot("t-pos", "Positie", sel.length > 0 && sel.every((v) => v.vast)); $("t-pos").disabled = !sel.length;
  if (!sel.length) { $("sel-naam").textContent = "Niets geselecteerd"; velden.forEach((f) => { $(f).value = ""; $(f).disabled = true; }); return; }
  // Vaste positie: X en Y op slot, en een groep niet schalen of draaien want dan schuiven de delen.
  velden.forEach((f) => ($(f).disabled = vast && (f === "t-x" || f === "t-y" || sel.length > 1)));
  const k = kaderVanVormen(sel), [ax, ay] = vastpunt(k, vastpuntSel);
  $("sel-naam").textContent = sel.length > 1 ? `${sel.length} delen` : sel[0].naam || { rect: "Rechthoek", ellipse: "Cirkel", pad: "Tekening", foto: "Foto" }[sel[0].type];
  const zet = (id, v) => { if (document.activeElement !== $(id)) $(id).value = String(rond(v)).replace(".", ","); };
  zet("t-x", ax); zet("t-y", ay); zet("t-w", k.x2 - k.x1); zet("t-h", k.y2 - k.y1);
  zet("t-rot", sel.length === 1 ? sel[0].rot : 0);
}
const getal = (s) => parseFloat(String(s).replace(",", "."));
function pasMaatToe(veld) {
  const sel = ontwerp.vormen.filter((v) => selectie.has(v.id));
  if (!sel.length) return;
  const waarde = getal($(veld).value);
  if (!isFinite(waarde)) return werkTransformBij();
  const k = kaderVanVormen(sel), [ax, ay] = vastpunt(k, vastpuntSel);
  if (veld === "t-x" || veld === "t-y") {
    const dx = veld === "t-x" ? waarde - ax : 0, dy = veld === "t-y" ? waarde - ay : 0;
    sel.forEach((v) => { v.x = rond(v.x + dx); v.y = rond(v.y + dy); });
  } else if (veld === "t-w" || veld === "t-h") {
    if (waarde <= 0) return werkTransformBij();
    const bw = k.x2 - k.x1, bh = k.y2 - k.y1;
    let fx = veld === "t-w" ? waarde / bw : 1, fy = veld === "t-h" ? waarde / bh : 1;
    if (slot) { const f = veld === "t-w" ? fx : fy; fx = fy = f; }
    sel.forEach((v) => schaalVorm(v, structuredClone(v), [ax, ay], fx, fy));
  } else if (veld === "t-rot") {
    if (sel.length === 1) sel[0].rot = ((waarde % 360) + 360) % 360;
    else {
      const cx = (k.x1 + k.x2) / 2, cy = (k.y1 + k.y2) / 2, a = (waarde * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
      sel.forEach((v) => { const vx = v.x + v.w / 2 - cx, vy = v.y + v.h / 2 - cy; v.x = rond(cx + vx * c - vy * s - v.w / 2); v.y = rond(cy + vx * s + vy * c - v.h / 2); v.rot = (v.rot + waarde + 360) % 360; });
    }
  }
  gewijzigd();
}
["t-x", "t-y", "t-w", "t-h", "t-rot"].forEach((id) => {
  $(id).addEventListener("change", () => pasMaatToe(id));
  $(id).addEventListener("keydown", (e) => { if (e.key === "Enter") { pasMaatToe(id); e.target.select(); } });
});
function zetSlot(id, wat, dicht) {
  const b = $(id); b.classList.toggle("aan", dicht); b.setAttribute("aria-pressed", dicht);
  b.querySelector("path").setAttribute("d", dicht ? "M8 11V7a4 4 0 0 1 8 0v4" : "M15 11V7a4 4 0 0 1 8 0v3");
  b.querySelector("span").textContent = `${wat} ${dicht ? "vast" : "los"}`;
}
$("t-slot").addEventListener("click", () => { slot = !slot; zetSlot("t-slot", "Verhouding", slot); });
$("t-pos").addEventListener("click", () => {
  const sel = ontwerp.vormen.filter((v) => selectie.has(v.id)), vast = !sel.every((v) => v.vast);
  sel.forEach((v) => (v.vast = vast)); gewijzigd();
});

// ---------- Lagen ----------
function tekenLagen() {
  const houder = $("lagen"); houder.replaceChildren();
  for (const laag of ontwerp.lagen) {
    const d = document.createElement("div"); d.className = "laag" + (laag.id === actieveLaag ? " actief" : "");
    const aantal = ontwerp.vormen.filter((v) => v.laag === laag.id).length;
    d.innerHTML = `
      <div class="laag-kop">
        <svg class="pic" viewBox="0 0 100 78" aria-hidden="true"><use href="#k-${laag.modus === "lijn" ? "snijden" : "graveren"}"/></svg>
        <input type="color" class="laag-kleur" aria-label="Kleur van de laag">
        <input class="laag-naam" aria-label="Naam van de laag">
        <button type="button" class="aanuit" role="switch"></button>
      </div>
      <div class="laag-samenvatting num"></div>
      <div class="laag-velden">
        <label>Soort<select data-v="modus"><option value="lijn">Alleen lijn (snijden)</option><option value="vullen">Vullen (graveren)</option><option value="beide">Vullen + lijn</option></select></label>
        <label>Vermogen %<input class="num" data-v="vermogen" inputmode="decimal"></label>
        <label>Snelheid mm/min<input class="num" data-v="snelheid" inputmode="decimal"></label>
        <label>Herhalen ×<input class="num" data-v="passes" inputmode="numeric"></label>
        <label data-alleen-vullen>Lijnafstand mm<input class="num" data-v="interval" inputmode="decimal"></label>
        <label data-alleen-lijn>Snijbreedte mm<input class="num" data-v="kerf" inputmode="decimal"></label>
        <label data-alleen-lijn>Lipjes mm<input class="num" data-v="lipje" inputmode="decimal"></label>
      </div>`;
    const q = (s) => d.querySelector(s);
    q(".laag-kleur").value = laag.kleur; q(".laag-naam").value = laag.naam;
    q(".aanuit").textContent = laag.aan === false ? "Uit" : "Aan";
    q(".aanuit").setAttribute("aria-checked", laag.aan !== false); q(".aanuit").setAttribute("aria-label", `Laag ${laag.naam} branden`);
    d.classList.toggle("uit", laag.aan === false);
    const naam = q(".laag-naam"); naam.readOnly = true;
    // Pas bij een tik op de al gekozen laag gaat het toetsenbord open.
    naam.addEventListener("pointerdown", () => (naam.readOnly = actieveLaag !== laag.id));
    naam.addEventListener("blur", () => (naam.readOnly = true));
    q(".laag-samenvatting").dataset.laag = laag.id;
    q(".laag-samenvatting").textContent = laagSamenvatting(laag, aantal);
    d.querySelectorAll("[data-v]").forEach((inp) => { inp.value = String(laag[inp.dataset.v] ?? 0).replace(".", ","); });
    q("[data-alleen-vullen]").hidden = laag.modus === "lijn";
    d.querySelectorAll("[data-alleen-lijn]").forEach((x) => (x.hidden = laag.modus === "vullen"));
    for (const [k, min, max, stap, naam] of [["vermogen", 0, 100, 1, "Vermogen"], ["snelheid", 100, 6000, 100, "Snelheid"]]) {
      const inp = q(`[data-v="${k}"]`), r = document.createElement("input");
      r.type = "range"; r.min = min; r.max = Math.max(max, laag[k]); r.step = stap; r.value = laag[k]; r.setAttribute("aria-label", `${naam} schuiven`);
      r.addEventListener("input", () => { inp.value = r.value; });
      r.addEventListener("change", () => inp.dispatchEvent(new Event("change")));
      inp.parentElement.append(r);
    }
    d.addEventListener("pointerdown", () => { if (actieveLaag !== laag.id) { actieveLaag = laag.id; d.parentElement.querySelectorAll(".laag").forEach((x) => x.classList.remove("actief")); d.classList.add("actief"); } });
    q(".laag-kleur").addEventListener("input", (e) => { laag.kleur = e.target.value; gewijzigd(); });
    q(".laag-naam").addEventListener("change", (e) => { laag.naam = e.target.value.trim() || "Laag"; gewijzigd({ tekenen: false }); });
    q(".aanuit").addEventListener("click", () => { laag.aan = laag.aan === false; tekenLagen(); gewijzigd(); });
    d.querySelectorAll("[data-v]").forEach((inp) => inp.addEventListener("change", () => {
      const k = inp.dataset.v;
      if (k === "modus") laag.modus = inp.value;
      else {
        const n = getal(inp.value), grenzen = { vermogen: [0, 100], snelheid: [10, 20000], passes: [1, 50], interval: [0.02, 5], kerf: [0, 1], lipje: [0, 5] }[k];
        if (!isFinite(n)) { inp.value = laag[k]; return meld("Vul een getal in."); }
        laag[k] = k === "passes" ? Math.round(Math.min(grenzen[1], Math.max(grenzen[0], n))) : Math.min(grenzen[1], Math.max(grenzen[0], n));
        if (laag[k] !== n) meld(`Aangepast naar ${laag[k]} (toegestaan: ${grenzen[0]} tot ${grenzen[1]}).`);
      }
      tekenLagen(); gewijzigd();
    }));
    houder.appendChild(d);
  }
}
$("laag-erbij").addEventListener("click", () => {
  if (ontwerp.lagen.length >= KLEUREN.length) return meld(`Maximaal ${KLEUREN.length} lagen.`);
  const kleur = KLEUREN.find((k) => !ontwerp.lagen.some((l) => l.kleur === k)) || KLEUREN[0];
  const laag = { id: uid(), naam: "Laag " + (ontwerp.lagen.length + 1), kleur, modus: "lijn", vermogen: 50, snelheid: 1000, passes: 1, interval: 0.1, aan: true };
  ontwerp.lagen.push(laag); actieveLaag = laag.id; tekenLagen(); gewijzigd();
});
$("naar-laag").addEventListener("click", () => {
  if (!selectie.size) return meld("Selecteer eerst een of meer delen.");
  const doel = ontwerp.lagen.find((l) => l.id === actieveLaag), delen = ontwerp.vormen.filter((v) => selectie.has(v.id));
  if (doel.modus === "lijn" && delen.some((v) => v.type === "foto")) return meld("Een foto kan niet op een snijlaag. Tik eerst op een laag om te graveren.", "fout");
  delen.forEach((v) => (v.laag = doel.id));
  if (doel.aan === false) zetLaagAan(doel.id); else meld(`Verplaatst naar de laag "${doel.naam}".`);
  tekenLagen(); gewijzigd();
});

$("ontwerp-naam").addEventListener("change", (e) => { ontwerp.naam = e.target.value.trim() || "Naamloos"; gewijzigd({ tekenen: false }); });

// ---------- Laser ----------
const laser = new Grbl();
let verbondenMet = null; // "laser" of "frees"
const nul = { xy: false, z: false }; // frees: is het nulpunt gezet sinds het verbinden?
const instellingen = { sMax: 1000, proefVermogen: 1, proefSnelheid: 1000 };
let laatsteTaak = null, taakStart = 0, gepauzeerd = false, taakAnker = null;

function zetChip(id, staat, tekst) { const c = $(id); c.className = "chip " + staat + (c.classList.contains("verberg-mobiel") ? " verberg-mobiel" : ""); c.lastElementChild.textContent = tekst; }
const STAAT_NL = { Idle: "Klaar", Run: "Bezig", Hold: "Gepauzeerd", Jog: "Beweegt", Alarm: "Alarm", Door: "Deur open", Home: "Zoekt nulpunt", Check: "Controle", Sleep: "Slaapt" };

laser.addEventListener("status", ({ detail: s }) => {
  const staat = s.staat.split(":")[0];
  if (!laser.verbonden) { zetChip("chip-laser", "", (isFrees() ? "Frees" : "Laser") + " niet verbonden"); zetKop(null); }
  else {
    zetChip("chip-laser", staat === "Alarm" ? "fout" : staat === "Idle" ? "goed" : "let", (laser.proef ? "Proef: " : verbondenMet === "frees" ? "Frees: " : "Laser: ") + (STAAT_NL[staat] || staat));
    $("pos-x").textContent = "X " + s.wpos[0].toFixed(1).replace(".", ",");
    $("pos-y").textContent = "Y " + s.wpos[1].toFixed(1).replace(".", ",");
    $("pos-z").textContent = "Z " + (s.wpos[2] || 0).toFixed(1).replace(".", ",");
    if (staat === "Alarm") nul.xy = nul.z = false;
    if (verbondenMet !== modus) zetKop(null);
    else if (isFrees() || $("startpunt").value === "machine") zetKop([s.wpos[0], s.wpos[1]]);
    else if (laser.bezig && taakAnker) zetKop([taakAnker[0] + s.wpos[0], taakAnker[1] + s.wpos[1]]);
    else zetKop(ontwerp.vormen.length ? vastpunt(kaderVanVormen(ontwerp.vormen), vastpuntTaak) : null);
  }
  $("ontgrendel").hidden = staat !== "Alarm";
  if (staat === "Hold") { gepauzeerd = true; } else if (staat === "Run") gepauzeerd = false;
  werkKnoppenBij();
});
laser.addEventListener("verbonden", () => {
  verbondenMet = modus; laser.zacht = isFrees(); nul.xy = nul.z = false;
  meld(laser.proef ? "Proefmodus aan: een nagebootste machine. Er gebeurt niets echt." : isFrees() ? "Frees verbonden." : "Laser verbonden.");
  $("proefmodus").textContent = laser.proef ? "Proefmodus uit" : "Proefmodus (nagebootste machine)";
  zetPositie(true); werkKnoppenBij();
});
laser.addEventListener("verbroken", () => {
  verbondenMet = null; laser.instellingen = {}; $("proefmodus").textContent = "Proefmodus (nagebootste machine)";
  $("pos-x").textContent = "X –"; $("pos-y").textContent = "Y –"; $("pos-z").textContent = "Z –"; zetPositie(kanUsb); kopPositie = null; teken(); werkKnoppenBij();
});
function zetPositie(aan) {
  $("paneel-positie").hidden = !aan;
}
$("proefmodus").addEventListener("click", async () => {
  try {
    if (laser.verbonden) { if (laser.bezig) await laser.stop(); await laser.verbreek(); }
    else await laser.verbind(maakNepPoort({ frees: isFrees() }));
  } catch (e) { meld(e.message || "Proefmodus starten lukte niet.", "fout"); }
});
laser.addEventListener("melding", ({ detail }) => meld(detail.tekst, detail.soort));
laser.addEventListener("instellingen", ({ detail: i }) => {
  if (i["30"]) instellingen.sMax = i["30"];
  werkKnoppenBij();
});
laser.addEventListener("voortgang", ({ detail: { klaar, totaal } }) => {
  $("voortgang").hidden = false; const p = totaal ? Math.round((klaar / totaal) * 100) : 0;
  $("voortgang-balk").style.width = p + "%";
  const rest = laatsteTaak ? Math.max(0, Math.round(laatsteTaak.tijdSec * (1 - klaar / Math.max(1, totaal)))) : 0;
  $("voortgang-tekst").textContent = `${p}% · nog ± ${tijdTekst(rest)}`;
});
laser.addEventListener("klaar", () => {
  $("voortgang-balk").style.width = "100%"; $("voortgang-tekst").textContent = "Klaar.";
  if (laatsteTaak?.frees) {
    logFrees("klaar"); rondeKlaar();
  } else if (laatsteTaak?.echt) {
    meld("Taak klaar.");
    opslag.logboekToevoegen({ id: uid(), tijd: Date.now(), proef: laser.proef, ontwerp: ontwerp.naam, materiaal: materialen.lokaal().find((m) => m.id === ontwerp.materiaal)?.naam || null, duurSec: Math.round((Date.now() - taakStart) / 1000), lagen: ontwerp.lagen.filter((l) => l.aan !== false).map(({ naam, modus, vermogen, snelheid, passes }) => ({ naam, modus, vermogen, snelheid, passes })), resultaat: "klaar" });
  }
  laatsteTaak = null; werkKnoppenBij();
});
laser.addEventListener("gestopt", ({ detail }) => {
  $("voortgang-tekst").textContent = detail.storing ? "Gestopt door een storing. " + detail.storing : "Gestopt.";
  if (detail.storing) nul.xy = nul.z = false;
  if (laatsteTaak?.frees) { if (detail.wasBezig) logFrees(detail.storing ? "storing" : "gestopt", detail.storing); }
  else if (detail.wasBezig && laatsteTaak?.echt) opslag.logboekToevoegen({ id: uid(), tijd: Date.now(), proef: laser.proef, ontwerp: ontwerp.naam, materiaal: materialen.lokaal().find((m) => m.id === ontwerp.materiaal)?.naam || null, duurSec: Math.round((Date.now() - taakStart) / 1000), resultaat: detail.storing ? "storing" : "gestopt", reden: detail.storing || null });
  laatsteTaak = null; gepauzeerd = false; werkKnoppenBij();
});

$("verbreek-ander").addEventListener("click", async () => { try { await laser.verbreek(); } catch (e) { meld(e.message, "fout"); } });
$("verbind").addEventListener("click", async () => {
  try { laser.verbonden ? await laser.verbreek() : await laser.verbind(); }
  catch (e) { if (e.name !== "NotFoundError") meld(e.message || "Verbinden lukte niet.", "fout"); }
});
async function stop() { if (laser.verbonden) { const f = verbondenMet === "frees"; await laser.stop(); meld(f ? "Gestopt. Haal de frees met Z omhoog uit het hout." : "Gestopt. Laser is uit."); } }
$("stop").addEventListener("click", stop);
document.addEventListener("keydown", (e) => {
  const inVeld = ["INPUT", "SELECT", "TEXTAREA"].includes(document.activeElement?.tagName);
  if (e.code === "Space" && laser.verbonden && !inVeld) { e.preventDefault(); stop(); }
  if ((e.key === "Delete" || e.key === "Backspace") && !inVeld && selectie.size) { e.preventDefault(); wisSelectie(); }
});

document.querySelectorAll("[data-jog]").forEach((b) => b.addEventListener("click", () => {
  const [x, y] = b.dataset.jog.split(",").map(Number);
  try { laser.verschuif(x * stap, y * stap); } catch (e) { meld(e.message, "fout"); }
}));
$("stap").addEventListener("click", (e) => {
  const b = e.target.closest("[data-stap]"); if (!b) return;
  zetStap(+b.dataset.stap);
});
function zetStap(n) { stap = n; $("stap").querySelectorAll("button").forEach((x) => x.classList.toggle("aan", +x.dataset.stap === n)); }
$("ga").addEventListener("click", () => {
  const x = getal($("ga-x").value), y = getal($("ga-y").value);
  if (!isFinite(x) || !isFinite(y)) return meld("Vul X en Y in, in mm.");
  try { if (isFrees()) laser.opdracht("$J=G90 G21 Z5 F300"); laser.gaNaar(x, y); } catch (e) { meld(e.message, "fout"); }
});
$("naar-nul").addEventListener("click", () => { try { if (isFrees()) laser.opdracht("$J=G90 G21 Z5 F300"); laser.gaNaar(0, 0); } catch (e) { meld(e.message, "fout"); } });
$("nul-hier").addEventListener("click", () => { try { laser.nulpuntHier(); nul.xy = true; werkKnoppenBij(); meld("Nulpunt staat nu op de plek van de kop."); } catch (e) { meld(e.message, "fout"); } });
$("ontgrendel").addEventListener("click", () => { try { laser.ontgrendel(); } catch (e) { meld(e.message, "fout"); } });
$("startpunt").addEventListener("change", () => { opslag.lokaalSchrijf("startpunt", $("startpunt").value); werkTaakInfoBij(); teken(); });
$("startpunt").value = opslag.lokaalLees("startpunt", "kop");

function taakOpties() {
  return { lagen: ontwerp.lagen, vormen: ontwerp.vormen, sMax: instellingen.sMax, startpunt: $("startpunt").value, vastpuntIndex: vastpuntTaak, rasters: fotoRasters(), dubbelWeg: $("dubbel-weg").checked };
}
$("stand-om").addEventListener("click", () => { try { laser.opdracht(isFrees() ? "$32=0" : "$32=1"); laser.vraagInstellingen(); } catch (e) { meld(e.message, "fout"); } });
let taakFout = null;
function werkTaakInfoBij() {
  if (isFrees()) return werkFreesTaakBij();
  bouwNegen($("taak-vast"), vastpuntTaak, (i) => { vastpuntTaak = i; opslag.lokaalSchrijf("vastpuntTaak", i); werkTaakInfoBij(); });
  $("taak-vast").parentElement.hidden = $("startpunt").value !== "kop";
  taakFout = null;
  try { const t = maakTaak(taakOpties()); $("dubbel-blok").hidden = !t.dubbel; $("dubbel-tekst").textContent = `Dubbele lijnen maar één keer snijden (${t.dubbel} gevonden)`; $("taak-tijd").textContent = "± " + tijdTekst(t.tijdSec); taakFout = buitenBed(t.kader, bed(), $("startpunt").value); }
  catch (e) { $("taak-tijd").textContent = "–"; if (ontwerp.vormen.length) taakFout = e.message; }
  werkKnoppenBij();
}
function werkKnoppenBij() {
  const klaar = laser.verbonden && laser.status.staat === "Idle" && !laser.bezig;
  const loopt = laser.verbonden && (laser.bezig || ["Run", "Hold", "Jog"].includes(laser.status.staat));
  // GRBL kent een stand voor laser en een voor frees. In de freesstand blijft de laser branden tussen de lijnen.
  const ander = laser.verbonden && verbondenMet !== modus, frees = isFrees(), st = laser.instellingen["32"];
  const verkeerd = laser.verbonden && !ander && (frees ? st === 1 : st === 0);
  $("stand-om").hidden = !verkeerd; $("stand-om").disabled = !klaar; $("stand-om").textContent = frees ? "Zet machine op frezen" : "Zet machine op laser";
  const fout = ander ? `De ${verbondenMet} is nog verbonden. Verbreek die eerst.` : verkeerd ? (frees ? "De machine staat in de laserstand. Zet hem eerst op frezen." : "De machine staat in de freesstand. Zet hem eerst op laser.") : taakFout;
  const nulOk = !frees || (nul.xy && nul.z && st === 0);
  const mag = klaar && (frees ? !!plan?.rondes.length : !!ontwerp.vormen.length) && !fout && nulOk;
  $("verbind").textContent = laser.verbonden ? "Verbreek" : frees ? "Verbind frees" : "Verbind laser";
  $("proef-donker").disabled = $("proef-licht").disabled = !mag;
  $("start").disabled = !mag;
  $("taak-fout").hidden = !fout; $("taak-fout").textContent = fout || "";
  $("verbreek-ander").hidden = !ander; $("verbreek-ander").textContent = `Verbreek de ${verbondenMet}`; $("verbreek-ander").disabled = laser.bezig;
  const uit = frees ? 0 : ontwerp.vormen.filter((v) => ontwerp.lagen.find((l) => l.id === v.laag)?.aan === false).length;
  $("taak-let").hidden = !uit || uit === ontwerp.vormen.length;
  $("taak-let").textContent = `${uit} ${uit === 1 ? "deel staat op een uitgezette laag en wordt" : "delen staan op een uitgezette laag en worden"} niet gebrand.`;
  $("pauze").disabled = !loopt;
  $("pauze").textContent = gepauzeerd ? "VERDER" : "PAUZE";
  $("stop").disabled = !laser.verbonden;
  document.querySelectorAll("[data-jog], [data-hoogte], #nul-hier, #nul-z").forEach((b) => (b.disabled = !klaar || ander));
  $("ga").disabled = $("naar-nul").disabled = !klaar || ander || (frees && !(nul.xy && nul.z));
  $("nul-hier").classList.toggle("gezet", frees && nul.xy); $("nul-z").classList.toggle("gezet", nul.z);
  $("taak-uitleg").textContent = frees && laser.verbonden && !ander && !(nul.xy && nul.z) ? "Zet eerst bij Kop het nulpunt: X en Y op de hoek linksonder van het hout, Z met de frees net op het hout."
    : frees && !laser.verbonden && kanUsb ? "Verbind de frees, of probeer het uit met Proefmodus."
    : frees && laser.verbonden && !plan?.rondes.length ? "Voeg eerst een bewerking toe."
    : laser.proef ? "Proefmodus: de machine is nagebootst en beweegt 5× sneller dan echt."
    : !kanUsb ? "Op dit apparaat kun je ontwerpen en instellen. De machine bedien je op de laptop in Chrome of Edge. Met Proefmodus kun je alles hier uitproberen."
    : !laser.verbonden ? "Tik bovenaan op Verbind laser en kies de USB-poort van de laser."
    : !ontwerp.vormen.length ? "Teken of laad eerst iets in." : "";
}
// De laptop mag tijdens een taak niet in slaap vallen.
let wakker = null;
async function houdWakker() { try { if (!wakker || wakker.released) wakker = await navigator.wakeLock?.request("screen"); } catch {} }
const laatSlapen = () => { try { wakker?.release(); } catch {} wakker = null; };
laser.addEventListener("klaar", laatSlapen); laser.addEventListener("gestopt", laatSlapen);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && laser.bezig) houdWakker(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") haalNieuwste(); });

function draai(regels, echt) {
  taakAnker = ontwerp.vormen.length ? vastpunt(kaderVanVormen(ontwerp.vormen), vastpuntTaak) : null;
  try { laatsteTaak = { ...(echt || {}), echt: !!echt }; taakStart = Date.now(); gepauzeerd = false; laser.startTaak(regels); houdWakker(); toonDeel("taak"); werkKnoppenBij(); }
  catch (e) { laatsteTaak = null; meld(e.message, "fout"); }
}
$("proef-donker").addEventListener("click", () => { if (isFrees()) { const r = plan?.rondes[ronde]; return r && draai(r.proef); } try { const t = maakTaak(taakOpties()); draai(maakProefloop(t.kader, { licht: false, snelheid: instellingen.proefSnelheid, startpunt: $("startpunt").value })); } catch (e) { meld(e.message, "fout"); } });
$("proef-licht").addEventListener("click", () => { try { const t = maakTaak(taakOpties()); draai(maakProefloop(t.kader, { licht: true, vermogenPct: instellingen.proefVermogen, sMax: instellingen.sMax, snelheid: instellingen.proefSnelheid, startpunt: $("startpunt").value })); } catch (e) { meld(e.message, "fout"); } });
$("start").addEventListener("click", () => {
  if (isFrees()) { const r = plan?.rondes[ronde]; if (r) draai(r.regels, { tijdSec: r.tijdSec, frees: r, naam: ontwerp.naam }); return; }
  try { const t = maakTaak(taakOpties()); draai(t.regels, t); } catch (e) { meld(e.message, "fout"); }
});
$("pauze").addEventListener("click", () => { if (gepauzeerd) { laser.verder(); gepauzeerd = false; } else { laser.pauze(); gepauzeerd = true; } werkKnoppenBij(); });

// ---------- Ontwerpen-scherm ----------
// Een bolle vorm die Claude heeft klaargezet: hier wordt het model uitgerekend.
function bouwBollen(o) {
  for (const op of o.bewerkingen || []) {
    if (op.soort !== "bol" || op.model || !op.bouw) continue;
    const vorm = o.vormen.find((v) => v.id === op.vormen[0]); if (!vorm) continue;
    try {
      const { model, x, y } = uitVormpjes(op.bouw), lijnen = silhouet(model);
      op.model = model;
      Object.assign(vorm, nieuwPad("t", lijnen, o.naam), { id: vorm.id, x: op.bouw.x + x, y: op.bouw.y + y });
    } catch (e) { meld(e.message, "fout"); }
  }
}
// Een 3D-bestand dat Claude heeft gestuurd: bij het openen wordt het freeswerk gemaakt.
const bezigMet = new Set();
async function maakUitBestand(o) {
  if (bezigMet.has(o.id)) return;
  bezigMet.add(o.id);
  try {
    meld("Model openen. Dit kan een halve minuut duren.");
    const m = await leesModel(await opslag.ontwerpBestand(o));
    // Intussen iets anders geopend: dan de volgende keer.
    if (ontwerp !== o) return;
    const bestand = o.bestand; delete o.bestand; delete basis[huidigSleutel(o)];
    try { zetStep({ naam: o.naam, ...m }, o); } catch (e) { o.bestand = bestand; throw e; }
    // Zonder bolfrees is er niets gemaakt: het bestand dan bewaren.
    if (!o.vormen.length) o.bestand = bestand;
  } catch (e) { meld(e.message || "Van dit bestand kon geen freeswerk worden gemaakt.", "fout"); }
  finally { bezigMet.delete(o.id); }
}
function laadOntwerp(o) {
  bouwBollen(o);
  modus = o.soort === "frees" ? "frees" : "laser";
  ontwerp = o; ontwerp.werkgebied = isFrees() ? { w: o.hout.w, h: o.hout.h } : bed(); vuil = false; actieveLaag = o.lagen[0].id; selectie.clear(); beeld = null;
  $("ontwerp-naam").value = o.naam; opslag.lokaalSchrijf(huidigSleutel(o), o); vulMateriaalKeuze(); toonModus();
  tekenLagen(); pasZichtAan(); teken(); werkTaakInfoBij(); beginVerleden();
  if (basis[huidigSleutel(o)]?.id !== o.id) onthoudBasis();
  // Een ander ontwerp begint bij Tekenen, behalve als er net een taak loopt.
  toonDeel(laser.bezig ? "taak" : "maten");
  if (o.bestand) maakUitBestand(o);
}
let ontwerpFilter = "alles";
async function tekenOntwerpen() {
  const alles = await opslag.ontwerpenLijst(), houder = $("ontwerpen-lijst");
  const mensen = opslag.eigenaar ? await opslag.mensenLijst().catch(() => []) : [];
  const soort = (o) => (o.soort === "frees" ? "frees" : "laser"), lijst = alles.filter((o) => ontwerpFilter === "alles" || soort(o) === ontwerpFilter);
  houder.replaceChildren();
  if (!lijst.length) { houder.innerHTML = `<div class="leeg">${alles.length ? "Niets in dit filter." : "Nog geen ontwerpen. Tik op Nieuw."}</div>`; return; }
  for (const o of lijst) {
    const open = o.id === ontwerp.id;
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `<button type="button" class="open"><svg aria-hidden="true"></svg><b></b><span></span></button><button type="button" class="wis"><svg class="i" aria-hidden="true"><use href="#i-wis"/></svg></button>`;
    d.querySelector("b").textContent = o.naam + (open ? " (open)" : "");
    d.querySelector("span").textContent = (soort(o) === "frees" ? "Frees · " : "Laser · ") + new Date(o.bijgewerkt).toLocaleString("nl-NL", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    d.querySelector(".wis").setAttribute("aria-label", `Wis ${o.naam}`);
    d.querySelector(".open").addEventListener("click", async () => {
      if (o.id === ontwerp.id) return openOntwerp(ontwerp);
      if (laser.bezig) return meld("Er loopt nog een taak. Stop die eerst.");
      const n = await opslag.ontwerpOphalen(o.id);
      if (!n) return meld("Dit ontwerp kon niet worden geladen.", "fout");
      // Laser en frees houden elk hun eigen ontwerp open: alleen vragen als dit het andere verdringt.
      if (await verlaat(n.soort === "frees")) openOntwerp(n);
    });
    d.querySelector(".wis").addEventListener("click", async () => {
      if (!confirm(`"${o.naam}" wissen? Dit kan niet terug.`)) return;
      await opslag.ontwerpVerwijderen(o.id);
      const s = o.soort === "frees" ? "huidigFrees" : "huidig";
      if (o.id === ontwerp.id) laadOntwerp(isFrees() ? nieuwFreesontwerp() : nieuwOntwerp());
      else if (opslag.lokaalLees(s, null)?.id === o.id) opslag.lokaalSchrijf(s, null);
      tekenOntwerpen();
    });
    if (mensen.length) {
      const s = document.createElement("button"); s.type = "button"; s.className = "klein stuur"; s.textContent = "Stuur kopie";
      s.addEventListener("click", () => stuurKopie(o, mensen));
      d.appendChild(s);
    }
    houder.appendChild(d);
    // Het plaatje komt erbij zodra het ontwerp geladen is.
    (open ? Promise.resolve(ontwerp) : opslag.ontwerpOphalen(o.id)).then((n) => { if (n && d.isConnected) tekenMiniatuur(d.querySelector(".open svg"), n); }).catch(() => {});
  }
}
document.querySelectorAll("#filter button").forEach((b) => b.addEventListener("click", () => {
  ontwerpFilter = b.dataset.filter;
  document.querySelectorAll("#filter button").forEach((x) => x.setAttribute("aria-pressed", x === b));
  tekenOntwerpen();
}));
$("nieuw").addEventListener("click", () => { const d = $("dlg-nieuw"); d.returnValue = ""; d.showModal(); });
$("dlg-nieuw").addEventListener("close", async () => {
  const soort = $("dlg-nieuw").returnValue; if (soort !== "laser" && soort !== "frees") return;
  if (!(await verlaat(soort === "frees"))) return; openOntwerp(soort === "frees" ? nieuwFreesontwerp() : nieuwOntwerp()); if (soort === "frees") stapVoorStap(); else meld("Nieuw laserontwerp gestart.");
});

async function stuurKopie(o, mensen) {
  if (o.id === ontwerp.id) await bewaarInDatabase();
  const d = $("dlg-stuur");
  $("stuur-uitleg").textContent = `Wie krijgt een eigen kopie van “${o.naam}”?`;
  $("stuur-wie").replaceChildren(...mensen.map((email) => {
    const k = document.createElement("button"); k.type = "button"; k.className = "knop"; k.textContent = email;
    k.addEventListener("click", async () => {
      d.close();
      try { await opslag.stuurKopie(o.id, email); meld(`Kopie van “${o.naam}” staat bij ${email}.`); }
      catch (e) { meld(e.message === "Failed to fetch" ? "Geen internet. Probeer het zo nog eens." : e.message, "fout"); }
    });
    return k;
  }));
  d.showModal();
}

// ---------- Mensen (alleen de eigenaar) ----------
async function tekenMensen(lijst) {
  const houder = $("mensen-lijst");
  try { lijst ||= await opslag.mensenLijst(); } catch { houder.innerHTML = '<div class="leeg">Geen verbinding met de database.</div>'; return; }
  houder.replaceChildren(...lijst.map((email) => {
    const d = document.createElement("div"); d.className = "mens";
    d.innerHTML = '<b></b><button type="button" class="klein">Weghalen</button>';
    d.querySelector("b").textContent = email;
    d.querySelector("button").addEventListener("click", async () => {
      if (!confirm(`${email} weghalen? Die kan dan niet meer inloggen.`)) return;
      try { tekenMensen(await opslag.mensWeg(email)); } catch (e) { meld(e.message, "fout"); }
    });
    return d;
  }));
  if (!lijst.length) houder.innerHTML = '<div class="leeg">Alleen jij.</div>';
}
$("form-mens").addEventListener("submit", async (e) => {
  e.preventDefault();
  const veld = $("mens-email");
  try { tekenMensen(await opslag.mensErbij(veld.value)); meld(`${veld.value.trim().toLowerCase()} kan nu inloggen.`); veld.value = ""; }
  catch (err) { meld(err.message, "fout"); }
});

async function tekenLogboek() {
  const lijst = await opslag.logboekLijst(), houder = $("logboek-lijst");
  houder.replaceChildren();
  if (!lijst.length) { houder.innerHTML = '<div class="leeg">Nog niets gesneden. Elke taak komt hier vanzelf te staan.</div>'; return; }
  for (const r of lijst) {
    const d = document.createElement("div"); d.className = "item";
    const snij = (r.lagen || []).length && r.lagen.every((l) => l.modus === "lijn");
    d.innerHTML = `${plaatje(`<use href="#k-${r.soort === "frees" ? "contour" : snij ? "snijden" : "graveren"}"/>`)}<div class="tekst"><b></b><span></span></div>`;
    d.querySelector("b").textContent = r.ontwerp + (r.resultaat === "gestopt" ? " (gestopt)" : r.resultaat === "storing" ? " (storing)" : "") + (r.proef ? " · proefmodus" : "");
    const lagen = (r.materiaal ? r.materiaal + " · " : "") + (r.lagen || []).map((l) => l.tekst || `${l.naam} ${l.vermogen}% ${l.snelheid}`).join(" · ");
    d.querySelector("span").textContent = `${new Date(r.tijd).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" })} · ${tijdTekst(r.duurSec || 0)}${lagen ? " · " + lagen : ""}`;
    houder.appendChild(d);
  }
}


// ---------- Materialen ----------
const materialen = opslag.verzameling("materialen");
const proefkaarten = opslag.verzameling("proefkaarten");
const getalOf = (v, standaard) => { const n = getal(v); return isFinite(n) ? n : standaard; };
const tekstInst = (i, metInterval) => i ? `${i.vermogen}% · ${i.snelheid} mm/min${metInterval && i.interval ? " · " + String(i.interval).replace(".", ",") + " mm" : ""}${!metInterval && i.passes > 1 ? " · " + i.passes + "×" : ""}` : "–";

function vulMateriaalKeuze() {
  const sel = $("materiaal-keuze"), lijst = materialen.lokaal();
  sel.replaceChildren(new Option("Geen", ""));
  for (const m of lijst.sort((a, b) => a.naam.localeCompare(b.naam))) sel.appendChild(new Option(m.naam, m.id));
  sel.value = ontwerp.materiaal && lijst.some((m) => m.id === ontwerp.materiaal) ? ontwerp.materiaal : "";
}
$("materiaal-keuze").addEventListener("change", (e) => {
  const m = materialen.lokaal().find((x) => x.id === e.target.value);
  ontwerp.materiaal = m ? m.id : null;
  if (m) {
    let n = 0;
    for (const laag of ontwerp.lagen) {
      const i = laag.modus === "lijn" ? m.snijden : m.graveren;
      if (!i) continue;
      laag.vermogen = i.vermogen; laag.snelheid = i.snelheid;
      if (i.interval) laag.interval = i.interval;
      laag.passes = i.passes || 1; n++;
    }
    meld(n ? `Instellingen van ${m.naam} staan nu op de lagen.` : `${m.naam} heeft nog geen instellingen. Vul ze in bij Materialen.`);
  }
  tekenLagen(); gewijzigd();
});

// Kleine tekeningen voor de lijsten onder Meer.
const plaatje = (binnen) => `<svg class="pic" viewBox="0 0 100 78" aria-hidden="true">${binnen}</svg>`;
function plankPic(naam, dikte) {
  const [boven, voor, zij] = /eik|noten|beuk/i.test(naam) ? ["#CFA068", "#A87A47", "#87603A"] : /leer|leder/i.test(naam) ? ["#A9683D", "#7E4A2A", "#66391F"]
    : /acryl|leisteen|zwart/i.test(naam) ? ["#4A5058", "#33383F", "#23272D"] : ["#E9D2A8", "#B98F58", "#9A7343"];
  const d = Math.max(4, Math.min(18, (dikte || 3) * 2));
  return plaatje(`<path d="M8 36 50 15l42 21v${d}L50 ${57 + d} 8 ${36 + d}z" fill="${voor}"/><path d="M50 57v${d}l42-21v-${d}z" fill="${zij}"/><path d="M8 36 50 15l42 21-42 21z" fill="${boven}"/>`);
}
// De proefkaart zelf in het klein: donkerder bij meer vermogen en minder snelheid.
function kaartPic(k) {
  const kol = k.vermogens.length, rij = k.snelheden.length, b = 76 / kol, h = 56 / rij, pmax = Math.max(...k.vermogens), smin = Math.min(...k.snelheden);
  let vak = "";
  k.snelheden.forEach((s, j) => k.vermogens.forEach((p, i) => {
    const sterk = Math.min(0.95, 0.12 + 0.83 * (p / pmax) * Math.sqrt(smin / s));
    vak += `<rect x="${12 + i * b + 1}" y="${11 + j * h + 1}" width="${b - 2}" height="${h - 2}" fill="#5A3418" opacity="${sterk.toFixed(2)}"/>`;
  }));
  return plaatje(`<rect x="6" y="6" width="88" height="66" rx="4" fill="#E9D2A8"/>${vak}`);
}
async function tekenMaterialen() {
  const lijst = await materialen.lijst(), houder = $("materialen-lijst");
  houder.replaceChildren(); vulMateriaalKeuze();
  if (!lijst.length) { houder.innerHTML = '<div class="leeg">Nog geen materialen. Voeg er een toe, of maak eerst een proefkaart.</div>'; return; }
  for (const m of lijst.sort((a, b) => a.naam.localeCompare(b.naam))) {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `${plankPic(m.naam, m.dikte)}<div class="tekst"><b></b><span class="g"></span><span class="s"></span></div><div class="knoppen"><button type="button" class="klein" data-a="bewerk">Bewerk</button><button type="button" class="klein" data-a="wis">Wis</button></div>`;
    d.querySelector("b").textContent = m.naam + (m.dikte ? ` · ${String(m.dikte).replace(".", ",")} mm` : "");
    d.querySelector(".g").textContent = "Graveren: " + tekstInst(m.graveren, true);
    d.querySelector(".s").textContent = "Snijden: " + tekstInst(m.snijden, false) + (m.bron ? ` · uit ${m.bron}` : "");
    d.querySelector('[data-a="bewerk"]').addEventListener("click", () => openMateriaal(m));
    d.querySelector('[data-a="wis"]').addEventListener("click", async () => { if (confirm(`${m.naam} wissen?`)) { await materialen.verwijder(m.id); tekenMaterialen(); } });
    houder.appendChild(d);
  }
}
let bewerkMateriaal = null;
function openMateriaal(m) {
  bewerkMateriaal = m || null; const f = $("form-materiaal");
  f.naam.value = m?.naam || ""; f.dikte.value = m?.dikte ?? ""; f.notitie.value = m?.notitie || "";
  f.gv.value = m?.graveren?.vermogen ?? ""; f.gs.value = m?.graveren?.snelheid ?? ""; f.gi.value = m?.graveren?.interval ?? "0,1";
  f.sv.value = m?.snijden?.vermogen ?? ""; f.ss.value = m?.snijden?.snelheid ?? ""; f.sp.value = m?.snijden?.passes ?? "1";
  $("materiaal-bron").textContent = m?.bron ? `Instelling komt uit ${m.bron}.` : "";
  $("dlg-materiaal").showModal();
}
$("materiaal-nieuw").addEventListener("click", () => openMateriaal(null));
$("form-materiaal").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, naam = f.naam.value.trim();
  if (!naam) { e.preventDefault(); return meld("Geef het materiaal een naam."); }
  const inst = (v, sn, extra) => { const vv = getal(v), ss = getal(sn); return isFinite(vv) && isFinite(ss) ? { vermogen: Math.min(100, Math.max(0, vv)), snelheid: Math.max(10, ss), ...extra } : null; };
  const m = { ...(bewerkMateriaal || { id: uid() }), naam, dikte: isFinite(getal(f.dikte.value)) ? getal(f.dikte.value) : null, notitie: f.notitie.value.trim(),
    graveren: inst(f.gv.value, f.gs.value, { interval: getalOf(f.gi.value, 0.1) }),
    snijden: inst(f.sv.value, f.ss.value, { passes: Math.max(1, Math.round(getalOf(f.sp.value, 1))) }) };
  await materialen.opslaan(m); meld(`${naam} bewaard.`); tekenMaterialen();
});
document.querySelectorAll("[data-sluit]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));

// ---------- Proefkaarten ----------
$("proefkaart-nieuw").addEventListener("click", () => {
  const f = $("form-proefkaart"); f.soort.value = "graveren";
  $("dlg-proefkaart").showModal();
});
$("form-proefkaart").soort.addEventListener("change", (e) => {
  const f = $("form-proefkaart");
  if (e.target.value === "snijden") { f.pv.value = 60; f.pt.value = 100; f.sv.value = 100; f.st.value = 500; }
  else { f.pv.value = 20; f.pt.value = 100; f.sv.value = 1000; f.st.value = 5000; }
});
$("form-proefkaart").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, materiaal = f.materiaal.value.trim();
  if (!materiaal) { e.preventDefault(); return meld("Vul het materiaal in."); }
  const vermogens = reeks(Math.min(100, Math.max(1, getalOf(f.pv.value, 20))), Math.min(100, Math.max(1, getalOf(f.pt.value, 100))), getalOf(f.pn.value, 5));
  const snelheden = reeks(Math.max(10, getalOf(f.sv.value, 1000)), Math.max(10, getalOf(f.st.value, 5000)), getalOf(f.sn.value, 5));
  const nummer = Math.max(0, ...(await proefkaarten.lijst()).map((k) => k.nummer || 0)) + 1;
  const { ontwerp: o, kaart } = maakProefkaart({ nummer, materiaal, soort: f.soort.value, vermogens, snelheden, vak: Math.min(30, Math.max(5, getalOf(f.vak.value, 10))) });
  await proefkaarten.opslaan(kaart);
  await bewaarInDatabase(); openOntwerp(o); gewijzigd();
  meld(`Proefkaart #${nummer} staat klaar. Doe eerst een proefloop.`);
});

async function tekenProefkaarten() {
  const lijst = await proefkaarten.lijst(), houder = $("proefkaarten-lijst");
  houder.replaceChildren();
  if (!lijst.length) { houder.innerHTML = '<div class="leeg">Nog geen proefkaarten.</div>'; return; }
  for (const k of lijst.sort((a, b) => b.nummer - a.nummer)) {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `${k.foto ? '<img alt="">' : kaartPic(k)}<div class="tekst"><b></b><span></span></div><div class="knoppen">
      <label class="foto-knop">Foto<input type="file" accept="image/*" capture="environment" hidden></label>
      <button type="button" class="klein" data-a="kies">Kies vakje</button><button type="button" class="klein" data-a="open">Open ontwerp</button><button type="button" class="klein" data-a="wis">Wis</button></div>`;
    if (k.foto) d.querySelector("img").src = k.foto;
    d.querySelector("b").textContent = `#${k.nummer} ${k.materiaal} · ${k.soort}`;
    d.querySelector("span").textContent = `${new Date(k.datum).toLocaleDateString("nl-NL")} · ${k.vermogens[0]}–${k.vermogens.at(-1)}% · ${k.snelheden[0]}–${k.snelheden.at(-1)} mm/min` + (k.gekozen ? ` · gekozen: ${k.gekozen.vermogen}% · ${k.gekozen.snelheid}` : "");
    d.querySelector("input").addEventListener("change", async (e) => {
      const b = e.target.files[0]; if (!b) return;
      try { k.foto = await verkleinFoto(b); await proefkaarten.opslaan(k); meld("Foto bewaard."); tekenProefkaarten(); } catch (err) { meld(err.message, "fout"); }
    });
    d.querySelector('[data-a="kies"]').addEventListener("click", () => openKies(k));
    d.querySelector('[data-a="open"]').addEventListener("click", async () => {
      const o = await opslag.ontwerpOphalen(k.ontwerpId);
      if (o) { await bewaarInDatabase(); openOntwerp(o); }
      else { const { ontwerp: n } = maakProefkaart({ ...k }); n.id = k.ontwerpId; await bewaarInDatabase(); openOntwerp(n); gewijzigd(); }
    });
    d.querySelector('[data-a="wis"]').addEventListener("click", async () => { if (confirm(`Proefkaart #${k.nummer} wissen?`)) { await proefkaarten.verwijder(k.id); tekenProefkaarten(); } });
    houder.appendChild(d);
  }
}
function openKies(k) {
  $("kies-titel").textContent = `Proefkaart #${k.nummer}: kies het mooiste vakje`;
  const foto = $("kies-foto"); foto.hidden = !k.foto; if (k.foto) foto.src = k.foto;
  const r = $("kies-raster"); r.replaceChildren();
  r.style.gridTemplateColumns = `56px repeat(${k.vermogens.length}, minmax(0, 1fr))`;
  r.appendChild(Object.assign(document.createElement("span"), { textContent: "" }));
  for (const p of k.vermogens) r.appendChild(Object.assign(document.createElement("span"), { textContent: p + "%" }));
  for (const sn of k.snelheden) {
    r.appendChild(Object.assign(document.createElement("span"), { textContent: sn }));
    for (const p of k.vermogens) {
      const b = document.createElement("button"); b.type = "button"; b.textContent = `${p}·${sn}`;
      b.setAttribute("aria-label", `${p} procent, ${sn} millimeter per minuut`);
      if (k.gekozen && k.gekozen.vermogen === p && k.gekozen.snelheid === sn) b.className = "aan";
      b.addEventListener("click", async () => {
        k.gekozen = { vermogen: p, snelheid: sn }; await proefkaarten.opslaan(k);
        const bestaand = (await materialen.lijst()).find((m) => m.naam.toLowerCase() === k.materiaal.toLowerCase());
        const m = bestaand || { id: uid(), naam: k.materiaal, dikte: null, notitie: "", graveren: null, snijden: null };
        if (k.soort === "snijden") m.snijden = { vermogen: p, snelheid: sn, passes: m.snijden?.passes || 1 };
        else m.graveren = { vermogen: p, snelheid: sn, interval: m.graveren?.interval || 0.1 };
        m.bron = `proefkaart #${k.nummer}`;
        await materialen.opslaan(m);
        $("dlg-kies").close(); meld(`${k.materiaal}: ${k.soort} staat nu op ${p}% en ${sn} mm/min.`);
        tekenMaterialen(); tekenProefkaarten();
      });
      r.appendChild(b);
    }
  }
  $("dlg-kies").showModal();
}

// ---------- Werkgebied ----------
$("bed").addEventListener("click", () => { const f = $("form-bed"), b = machine(); for (const k of ["w", "h", "z", "vmax", "smax"]) f[k].value = b[k] ?? ""; $("bed-frees").hidden = !isFrees(); $("dlg-bed").showModal(); });
$("form-bed").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  const w = getal(e.target.w.value), h = getal(e.target.h.value);
  if (!(w >= 50 && w <= 3000 && h >= 50 && h <= 3000)) { e.preventDefault(); return meld("Vul maten in tussen 50 en 3000 mm."); }
  const m = { ...machine(), w, h };
  if (isFrees()) for (const [k, min, max] of [["z", 10, 500], ["vmax", 50, 20000], ["smax", 500, 60000]]) {
    const n = getal(e.target[k].value); if (!(n >= min && n <= max)) { e.preventDefault(); return meld("Controleer de waarden van de machine."); } m[k] = n;
  }
  await machines.opslaan(m); if (isFrees()) { freesGewijzigd(); teken(); werkTaakInfoBij(); } else zetBed();
});
function zetBed() {
  if (isFrees()) return;
  const b = bed(); if (b.w === ontwerp.werkgebied.w && b.h === ontwerp.werkgebied.h) return;
  ontwerp.werkgebied = b; beeld = null; pasZichtAan(); teken(); werkTaakInfoBij();
}

// ---------- Delen op de telefoon: één paneel tegelijk ----------
function toonDeel(d) {
  $("scherm-laser").dataset.deel = d;
  document.querySelectorAll("#delen button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.deel === d));
  if (d === "taak") tekenDraaiBeeld(); else { pasZichtAan(); teken(); }
}
// Op Draaien staat de machine schuin getekend, met de kop op zijn plek.
function tekenDraaiBeeld() {
  const m = machine();
  tekenMachine($("draai-beeld"), { machine: m, ontwerp, maat: m });
  zetBrug($("draai-beeld"), m, kopPositie);
}
$("delen").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) toonDeel(b.dataset.deel); });
$("scherm-laser").dataset.deel = "maten";
document.querySelectorAll("#delen button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.deel === "maten"));

// ---------- Frezen ----------
const frezen = opslag.verzameling("frezen");
// Voorzichtige beginwaarden voor zacht hout op een kleine machine. Eerst een proefstuk.
const STANDAARD_FREZEN = [
  { id: "f3", naam: "Vlakke frees 3,175 mm", d: 3.175, toeren: 12000, voeding: 600, insteek: 200, gang: 1, lengte: 15 },
  { id: "f2", naam: "Vlakke frees 2 mm", d: 2, toeren: 12000, voeding: 400, insteek: 150, gang: 0.5, lengte: 8 },
  { id: "f6", naam: "Vlakke frees 6 mm", d: 6, toeren: 12000, voeding: 800, insteek: 200, gang: 1, lengte: 20 },
  { id: "b6", naam: "Bolfrees 6 mm", d: 6, bol: true, toeren: 12000, voeding: 1000, insteek: 250, gang: 2, lengte: 22 },
  { id: "v60", naam: "V-frees 60°", d: 6.35, punt: 60, toeren: 12000, voeding: 500, insteek: 150, gang: 1, lengte: 5.5 },
];
function basisFrezen() {
  const eigen = frezen.lokaal();
  return [...STANDAARD_FREZEN.filter((s) => !eigen.some((e) => e.id === s.id)), ...eigen].filter((x) => !x.weg && !x.bewerking).sort((a, b) => a.d - b.d);
}
// Met de eigen waarden voor de houtsoort van dit werkstuk, als die er zijn.
const houtSleutel = (s) => String(s || "").trim().toLowerCase();
function alleFrezen(soort = ontwerp?.hout?.soort) {
  const k = houtSleutel(soort);
  return basisFrezen().map((x) => ({ ...x, ...(k && x.perHout?.[k]) }));
}
const vasteBewerkingen = () => frezen.lokaal().filter((x) => x.bewerking && !x.weg).sort((a, b) => a.naam.localeCompare(b.naam));
const komma = (n) => String(rond(n)).replace(".", ",");
function nieuwFreesontwerp() {
  const hout = { w: 200, h: 150, dikte: 6 };
  return { id: uid(), soort: "frees", naam: "Naamloos", nieuw: true, hout, werkgebied: { w: hout.w, h: hout.h }, bewerkingen: [], vormen: [], lagen: [{ id: "t", naam: "Tekening", kleur: "#23272D", modus: "lijn", vermogen: 0, snelheid: 1000, passes: 1, interval: 0.1, aan: true }], bijgewerkt: Date.now() };
}
let plan = null, ronde = 0, simulatie = null;
function freesGewijzigd() { plan = null; ronde = 0; simulatie = null; }
function toonModus() {
  $("scherm-laser").classList.toggle("frees", isFrees()); plan = null; ronde = 0; simulatie = null;
  $("proef-donker").textContent = isFrees() ? "Proefloop in de lucht" : "Proefloop zonder licht";
  zetStap(isFrees() ? 1 : 10); // de frees kan in het hout of de tafel lopen: begin klein
  $("nul-hier").textContent = isFrees() ? "X/Y-nul hier" : "Zet nulpunt hier";
  $("paneel-taak").querySelector("h2").textContent = "Taak";
  if (isFrees()) { $("hout").textContent = `${komma(ontwerp.hout.w)} × ${komma(ontwerp.hout.h)} × ${komma(ontwerp.hout.dikte)} mm${ontwerp.hout.soort ? " " + ontwerp.hout.soort : ""}`; tekenBewerkingen(); }
  if (!laser.verbonden) zetChip("chip-laser", "", (isFrees() ? "Frees" : "Laser") + " niet verbonden");
}
// Van tabblad wisselen: elk tabblad houdt zijn eigen ontwerp.
function wisselModus(naar) {
  if (vuil) bewaarInDatabase();
  clearTimeout(bewaarTimer); clearTimeout(syncTimer);
  const o = opslag.lokaalLees(naar === "frees" ? "huidigFrees" : "huidig", null);
  modus = naar; laadOntwerp(o || (naar === "frees" ? nieuwFreesontwerp() : nieuwOntwerp())); haalNieuwste();
}
function openOntwerp(o) {
  if (laser.bezig) return meld("Er loopt nog een taak. Stop die eerst.");
  laadOntwerp(o); location.hash = isFrees() ? "#frezen" : "#laser";
}

function maakPlan() {
  if (!plan) plan = maakFreesplan({ vormen: ontwerp.vormen, bewerkingen: ontwerp.bewerkingen, hout: ontwerp.hout, frezen: alleFrezen(), machine: machine("frees") });
  if (ronde >= plan.rondes.length) ronde = 0;
  return plan;
}
function werkFreesTaakBij() {
  try { maakPlan(); } catch (e) { plan = { rondes: [], fouten: {}, fout: "De freesbaan kon niet worden berekend.", tijdSec: 0 }; console.error(e); }
  taakFout = plan.fout;
  const r = plan.rondes[ronde];
  $("taak-tijd").textContent = r ? "± " + tijdTekst(r.tijdSec) : "–";
  $("ronde-blok").hidden = plan.rondes.length < 2;
  $("ronde").replaceChildren(...plan.rondes.map((x, i) => new Option(`${i + 1} van ${plan.rondes.length}: ${x.frees.naam}`, i))); $("ronde").value = ronde;
  $("frees-nu").textContent = r ? `${r.frees.naam} · ${r.frees.toeren} toeren per minuut` : "";
  $("kijk3d-knop").disabled = !plan.rondes.length;
  $("simuleer").disabled = !plan.rondes.length; $("simuleer").textContent = simulatie ? "Simulatie uit" : "Simulatie";
  document.querySelectorAll("#bewerkingen [data-op]").forEach((d) => { const t = plan.fouten[d.dataset.op]; d.querySelector(".fout-tekst").textContent = t || ""; d.querySelector(".fout-tekst").hidden = !t; });
  werkKnoppenBij();
}
$("ronde").addEventListener("change", (e) => { ronde = +e.target.value; nul.z = false; werkFreesTaakBij(); });
function rondeKlaar() {
  if (plan && ronde + 1 < plan.rondes.length) {
    ronde++; nul.z = false; werkFreesTaakBij();
    meld(`Zet nu in: ${plan.rondes[ronde].frees.naam}. Zet daarna Z-nul opnieuw op het hout.`);
    $("voortgang-tekst").textContent = `Ronde ${ronde} klaar. Wissel de frees.`;
  } else { ronde = 0; if (plan?.rondes.length > 1) nul.z = false; meld("Taak klaar."); werkFreesTaakBij(); }
}
function logFrees(resultaat, reden) {
  const r = laatsteTaak.frees;
  opslag.logboekToevoegen({ id: uid(), tijd: Date.now(), soort: "frees", proef: laser.proef, ontwerp: laatsteTaak.naam, materiaal: `Frezen · ${r.frees.naam}`, duurSec: Math.round((Date.now() - taakStart) / 1000), lagen: r.ops.map((o) => ({ naam: o.naam, tekst: `${o.naam} ${komma(diepteVan(o, ontwerp.hout))} mm` })), resultaat, reden: reden || null });
}

// Het model van boven: hoe lichter, hoe hoger.
const plaatjes = new Map();
function reliefPlaatje(m) {
  let uit = plaatjes.get(m.data); if (uit) return uit;
  const diep = uitpak(m), c = document.createElement("canvas"); c.width = m.kol; c.height = m.rij;
  const g = c.getContext("2d"), im = g.createImageData(m.kol, m.rij);
  const D = (i, j) => { const v = diep[Math.max(0, Math.min(m.rij - 1, j)) * m.kol + Math.max(0, Math.min(m.kol - 1, i))]; return v < 0 ? m.hoog : v; };
  for (let j = 0; j < m.rij; j++) for (let i = 0; i < m.kol; i++) {
    if (diep[j * m.kol + i] < 0) continue;
    // Licht van linksboven, zodat de bolling zichtbaar is.
    const helling = (D(i + 1, j) - D(i - 1, j) + D(i, j - 1) - D(i, j + 1)) / (4 * m.res), licht = Math.max(0.55, Math.min(1.15, 1 - 0.25 * helling - 0.35 * (D(i, j) / m.hoog)));
    im.data.set([230 * licht, 200 * licht, 150 * licht, 255], ((m.rij - 1 - j) * m.kol + i) * 4);
  }
  g.putImageData(im, 0, 0); uit = c.toDataURL();
  if (plaatjes.size > 4) plaatjes.clear();
  plaatjes.set(m.data, uit); return uit;
}
// Wat er na het frezen overblijft, in 3D om rond te draaien.
function toon3d() {
  const s = simuleer(maakPlan().rondes, ontwerp.hout, Math.max(0.5, Math.max(ontwerp.hout.w, ontwerp.hout.h) / 300));
  const punten = new Float32Array(s.kol * s.rij * 3), index = [], D = ontwerp.hout.dikte;
  for (let j = 0; j < s.rij; j++) for (let i = 0; i < s.kol; i++) punten.set([(i + 0.5) * s.res, (j + 0.5) * s.res, Math.max(-D, s.diep[j * s.kol + i])], (j * s.kol + i) * 3);
  for (let j = 0; j < s.rij - 1; j++) for (let i = 0; i < s.kol - 1; i++) { const a = j * s.kol + i; index.push(a, a + 1, a + s.kol + 1, a, a + s.kol + 1, a + s.kol); }
  const d = document.createElement("dialog"); d.className = "venster3d";
  d.innerHTML = '<div class="v-kop"><b>Zo wordt het</b><button type="button" class="klein">Sluiten</button></div><div class="v-beeld"><div class="v-3d"></div></div>';
  document.body.append(d); d.showModal();
  const kijker = maakKijker(d.querySelector(".v-3d"));
  kijker.zet([{ punten, index: Uint32Array.from(index), vlakken: [[0, index.length / 3 - 1]] }], { nul: [0, 0, 0], assen: [0, 0, 0] }); kijker.zicht("schuin");
  const weg = () => { kijker.weg(); d.close(); d.remove(); };
  d.querySelector("button").addEventListener("click", weg); d.addEventListener("cancel", (e) => { e.preventDefault(); weg(); });
}

// Banen en simulatie op de tekening.
function tekenBanen(px) {
  if (simulatie) { el("image", { href: simulatie, x: 0, y: -ontwerp.hout.h, width: ontwerp.hout.w, height: ontwerp.hout.h, preserveAspectRatio: "none", "pointer-events": "none", id: "simulatie" }, svg); return; }
  let p; try { p = maakPlan(); } catch { return; }
  for (const op of ontwerp.bewerkingen) {
    const vorm = op.soort === "bol" && op.aan !== false && vind(op.vormen[0]);
    if (vorm && op.model) { const { plek } = bolMaat(op, vorm); el("image", { href: reliefPlaatje(op.model), x: plek.x, y: -(plek.y + plek.h), width: plek.w, height: plek.h, preserveAspectRatio: "none", "pointer-events": "none", class: "relief" }, svg); }
  }
  // Bij Bewerken: waar de frees begint. Het groene punt is te verslepen.
  if ($("scherm-laser").dataset.deel === "lagen") requestAnimationFrame(() => {
    svg.querySelectorAll(".startpunt").forEach((e) => e.remove());
    for (const s of p.rondes.flatMap((r) => r.starts).filter((s) => ontwerp.bewerkingen.find((o) => o.id === s.op)?.soort !== "bol")) {
      const g = el("g", { class: "startpunt" }, svg), data = { cx: s.x, cy: -s.y, "data-start": s.op, "data-i": s.i };
      el("circle", { ...data, r: 8 * px, fill: "#2E9E44", stroke: "#fff", "stroke-width": 2.5 * px }, g);
      el("circle", { ...data, r: 20 * px, fill: "transparent" }, g).style.cursor = "grab";
    }
  });
  for (const r of p.rondes) {
    if (r.frees.bol) continue; // duizenden banen naast elkaar: dat verbergt de vorm
    let d = "", pen = false, x = 0, y = 0;
    for (const b of r.bewegingen) { if (b.z < 0) { if (!pen) d += `M${x.toFixed(2)},${(-y).toFixed(2)}`; d += `L${b.x.toFixed(2)},${(-b.y).toFixed(2)}`; pen = true; } else pen = false; x = b.x; y = b.y; }
    el("path", { d, fill: "none", stroke: "#1F5FC4", "stroke-width": 1.2 * px, "stroke-dasharray": `${4 * px} ${3 * px}`, "pointer-events": "none", class: "freesbaan" }, svg);
  }
}
$("kijk3d-knop").addEventListener("click", () => { try { toon3d(); } catch (e) { meld(e.message, "fout"); } });
$("simuleer").addEventListener("click", () => {
  if (simulatie) simulatie = null;
  else {
    const s = simuleer(maakPlan().rondes, ontwerp.hout), c = document.createElement("canvas"); c.width = s.kol; c.height = s.rij;
    const g = c.getContext("2d"), im = g.createImageData(s.kol, s.rij), D = ontwerp.hout.dikte;
    for (let j = 0; j < s.rij; j++) for (let i = 0; i < s.kol; i++) {
      const z = -s.diep[j * s.kol + i], o = ((s.rij - 1 - j) * s.kol + i) * 4, t = Math.min(1, z / D);
      const k = z <= 0.001 ? [226, 200, 158] : z >= D ? [35, 39, 45] : [196 - 90 * t, 160 - 84 * t, 112 - 66 * t];
      im.data.set([...k, 255], o);
    }
    g.putImageData(im, 0, 0); simulatie = c.toDataURL();
  }
  teken(); werkFreesTaakBij();
});

// Hout
$("hout").addEventListener("click", () => { const f = $("form-hout"), h = ontwerp.hout; f.w.value = komma(h.w); f.h.value = komma(h.h); f.dikte.value = komma(h.dikte); f.klem.value = komma(h.klem || 0); f.soort.value = h.soort || ""; $("dlg-hout").showModal(); });
$("form-hout").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, w = getal(f.w.value), h = getal(f.h.value), dikte = getal(f.dikte.value);
  if (!(w >= 10 && w <= 3000 && h >= 10 && h <= 3000 && dikte >= 0.5 && dikte <= 200)) { e.preventDefault(); return meld("Controleer de maten van het hout."); }
  const klem = getal(f.klem.value || "0");
  if (!(klem >= 0 && klem <= 100)) { e.preventDefault(); return meld("Vul bij de klem een hoogte van 0 tot 100 mm in."); }
  ontwerp.hout = { w, h, dikte, klem, soort: f.soort.value.trim() }; ontwerp.werkgebied = { w, h }; beeld = null; toonModus(); pasZichtAan(); gewijzigd();
});

function stapVoorStap() {
  openStapVenster({ werk: ontwerp.hout, machine: machine("frees"), meld, klaar: (h) => { ontwerp.hout = h; ontwerp.werkgebied = { w: h.w, h: h.h }; beeld = null; toonModus(); pasZichtAan(); gewijzigd(); meld("Klaar. Teken of laad nu je vorm."); } });
}
$("stap-voor-stap").addEventListener("click", stapVoorStap);

// Lijst met bewerkingen: van boven naar beneden is de volgorde van frezen.
function tekenBewerkingen() {
  $("start-uitleg").hidden = !ontwerp.bewerkingen.some((o) => o.soort === "contour" && o.aan !== false);
  const houder = $("bewerkingen"); houder.replaceChildren();
  if (!ontwerp.bewerkingen.length) houder.innerHTML = '<p class="zacht klein-tekst">Tik op een vorm in de tekening en kies hieronder wat ermee moet gebeuren.</p>';
  ontwerp.bewerkingen.forEach((op, i) => {
    const d = document.createElement("div"); d.className = "laag bewerking"; d.dataset.op = op.id; const fr = alleFrezen().find((x) => x.id === op.frees);
    d.innerHTML = `<div class="op-kop"><svg class="pic" viewBox="0 0 100 78" aria-hidden="true"><use href="#k-${op.soort}"/></svg><button type="button" class="op-tekst"><b></b><span></span></button></div><p class="fout-tekst" hidden></p>
      <div class="rij"><button type="button" class="klein" data-a="op" aria-label="Eerder">▲</button><button type="button" class="klein" data-a="neer" aria-label="Later">▼</button><button type="button" class="klein" data-a="aan"></button><button type="button" class="klein" data-a="bewerk">Aanpassen</button><button type="button" class="klein" data-a="wis">Wis</button></div>`;
    const n = op.vormen.filter((id) => vind(id)).length, v = metVFrees(op), diep = v && fr?.punt ? vDiepte(op, fr) : diepteVan(op, ontwerp.hout), kant = { buiten: " buitenom", binnen: " binnenom", op: " op de lijn" }[op.kant];
    d.querySelector("b").textContent = `${i + 1}. ${SOORTEN[op.soort]}${op.soort === "contour" ? kant : ""}`;
    d.querySelector("span").textContent = `${op.soort === "vlakken" ? "heel het hout" : `${n} ${n === 1 ? "vorm" : "vormen"}`} · ${v ? komma(op.breedte) + " mm breed" : op.door ? "door en door" : komma(op.diepte) + " mm diep"}${op.hoeken ? " · hoeken uitgehakt" : ""}${op.grof ? " · eerst grof" : ""}${fr ? ` · ${((n) => `${n} ${n === 1 ? "stap" : "stappen"}`)(aantalStappen(diep, Math.min(op.gang || fr.gang, fr.gang)))}` : ""}${op.door && op.lipjes ? " · lipjes" : ""} · ${fr ? fr.naam : "geen frees"}`;
    d.classList.toggle("uit", op.aan === false);
    const doe = (a, fn) => d.querySelector(`[data-a="${a}"]`).addEventListener("click", fn), wissel = (j) => { const b = ontwerp.bewerkingen; [b[i], b[j]] = [b[j], b[i]]; tekenBewerkingen(); gewijzigd(); };
    d.querySelector('[data-a="op"]').disabled = !i; d.querySelector('[data-a="neer"]').disabled = i === ontwerp.bewerkingen.length - 1;
    d.querySelector('[data-a="aan"]').textContent = op.aan === false ? "Uit" : "Aan";
    if (op.soort === "bol") {
      const vorm = vind(op.vormen[0]), maat = vorm && op.model ? bolMaat(op, vorm) : null, fijn = FIJNHEID[op.fijnheid] ? op.fijnheid : "normaal";
      d.querySelector("span").textContent = `${maat ? `${komma(maat.plek.w)} × ${komma(maat.plek.h)} mm, ${komma(maat.hoog)} mm hoog · ` : ""}${fr ? fr.naam : "geen frees"}`;
      const knop = d.querySelector('[data-a="bewerk"]'); knop.dataset.a = "fijn"; knop.textContent = FIJNHEID[fijn].naam; knop.setAttribute("aria-label", `Fijnheid: ${FIJNHEID[fijn].naam}. Tik om te wisselen.`);
      doe("fijn", () => { const k = Object.keys(FIJNHEID); op.fijnheid = k[(k.indexOf(fijn) + 1) % k.length]; tekenBewerkingen(); gewijzigd(); });
    }
    doe("op", () => wissel(i - 1)); doe("neer", () => wissel(i + 1)); if (op.soort !== "bol") doe("bewerk", () => openBewerking(op));
    doe("aan", () => { op.aan = op.aan === false; tekenBewerkingen(); gewijzigd(); });
    doe("wis", () => { ontwerp.bewerkingen.splice(i, 1); tekenBewerkingen(); gewijzigd(); });
    d.querySelector(".op-tekst").addEventListener("click", () => { selectie = new Set(op.vormen.filter((id) => vind(id))); teken(); });
    houder.appendChild(d);
  });
}
document.querySelectorAll("[data-nieuw-op]").forEach((b) => b.addEventListener("click", () => {
  const soort = b.dataset.nieuwOp, vorige = ontwerp.bewerkingen.at(-1), v = metVFrees({ soort }), vlak = soort === "vlakken";
  if (!vlak && !selectie.size) return meld("Tik eerst in de tekening op een of meer vormen.");
  // Een V-frees alleen waar hij hoort.
  const past = (id) => alleFrezen().some((x) => x.id === id && !x.punt === !v && !x.bol);
  const frees = [vlak && "f6", vorige?.frees, opslag.lokaalLees("frees", null), "f3"].find((id) => id && past(id)) || alleFrezen().find((x) => !x.punt === !v && !x.bol)?.id;
  if (!frees) return meld("Er is geen V-frees. Maak er een bij Meer, Freesjes.");
  openBewerking({ id: uid(), nieuw: true, soort, naam: SOORTEN[soort], vormen: vlak ? [] : [...selectie], kant: soort === "contour" ? "buiten" : undefined, door: soort === "contour" || soort === "boren", diepte: vlak ? 0.5 : Math.min(2, ontwerp.hout.dikte), breedte: soort === "vgroef" ? 2 : 1, lipjes: true, frees, aan: true });
}));
let bewerkOp = null;
// Hulpplaatje: van boven de weg van de frees, van opzij de stappen en het lipje.
function hulpPlaatje() {
  const f = $("form-bewerking"), s = bewerkOp.soort, k = f.kant.value, vul = "#E2C89E", weg = "#C49A62", baan = 'fill="none" stroke="#1F5FC4" stroke-width="2" stroke-dasharray="6 4"';
  const m = { buiten: -9, binnen: 9, op: 0 }[k];
  $("op-plaatje").innerHTML = s === "boren" ? `<rect width="240" height="110" fill="${vul}"/><circle cx="80" cy="55" r="16" fill="${weg}"/><circle cx="160" cy="55" r="16" fill="${weg}"/><path d="M80 47v16M72 55h16M160 47v16M152 55h16" stroke="#1F5FC4" stroke-width="2"/>`
    : s === "kamer" ? `<rect width="240" height="110" fill="${vul}"/><rect x="50" y="20" width="140" height="70" rx="5" fill="${weg}"/>${[9, 18, 27].map((q) => `<rect x="${50 + q}" y="${20 + q}" width="${140 - 2 * q}" height="${70 - 2 * q}" ${baan}/>`).join("")}`
    : `<rect width="240" height="110" fill="${vul}"/><rect x="${60 + m}" y="${25 + m}" width="${120 - 2 * m}" height="${60 - 2 * m}" rx="3" fill="none" stroke="${weg}" stroke-width="18"/><rect x="60" y="25" width="120" height="60" fill="none" stroke="#23272D" stroke-width="2"/><rect x="${60 + m}" y="${25 + m}" width="${120 - 2 * m}" height="${60 - 2 * m}" ${baan}/>`;
  $("op-kant").hidden = s !== "contour"; $("op-diepte").hidden = f.door.checked || metVFrees({ soort: s });
  $("op-hoeken").hidden = !(s === "kamer" || (s === "contour" && k === "binnen")); $("op-lipjes").hidden = !(s === "contour" && f.door.checked);
  const metLip = s === "contour" && f.door.checked && f.lipjes.checked, hout = ontwerp.hout;
  // Zoveel lipjes als de frees er bij deze vorm echt laat staan, gelijk verdeeld getekend.
  const aantal = metLip ? aantalLipjes(f) : 0;
  if (aantal) {
    const b = 120 - 2 * m, h = 60 - 2 * m, rond2 = 2 * (b + h), n = Math.min(12, aantal);
    $("op-plaatje").innerHTML += Array.from({ length: n }, (_, i) => {
      let s = (rond2 * (i + 0.5)) / n, x = 60 + m, y = 25 + m, liggend = true;
      if (s < b) x += s; else if ((s -= b) < h) { x += b; y += s; liggend = false; } else if ((s -= h) < b) { x += b - s; y += h; } else { y += h - (s - b); liggend = false; }
      const [bb, hh] = liggend ? [14, 20] : [20, 14];
      return `<rect class="lip" x="${x - bb / 2}" y="${y - hh / 2}" width="${bb}" height="${hh}" fill="${vul}" stroke="#5A3418" stroke-width="2"/>`;
    }).join("");
  }
  const frees = alleFrezen().find((x) => x.id === f.frees.value), gang = getal(f.gang.value);
  const diep = metVFrees({ soort: s }) ? (frees?.punt ? vDiepte({ soort: s, breedte: getal(f.breedte.value) }, frees) : 0) : f.door.checked ? diepteVan({ door: true }, hout) : getal(f.diepte.value);
  if (!(diep > 0) || !(gang > 0) || !frees) { $("op-stappen").textContent = ""; return; }
  const stap = Math.min(gang, frees.gang), n = aantalStappen(diep, stap), H = 36, boven = 130, d = Math.min(1, diep / hout.dikte) * H;
  $("op-stappen").textContent = `${n} ${n === 1 ? "stap" : "stappen"} van ${komma(Math.round((diep / n) * 100) / 100)} mm, samen ${komma(Math.round(diep * 100) / 100)} mm diep${aantal ? `, ${aantal} ${aantal === 1 ? "lipje" : "lipjes"}` : ""}`;
  const snede = (x, b, lip) => `<rect x="${x}" y="${boven}" width="${b}" height="${d}" fill="#fff"/>`
    + (n <= 30 ? Array.from({ length: n }, (_, i) => `<path class="stap-lijn" d="M${x} ${boven + (d * (i + 1)) / n}h${b}" stroke="#1F5FC4" stroke-width="1" stroke-dasharray="3 2"/>`).join("") : "")
    + (lip ? `<rect class="lip" x="${x}" y="${boven + H - 11}" width="${b}" height="11" fill="${vul}" stroke="#5A3418" stroke-width="1.5"/>` : "");
  const tekst = (x, t) => `<text x="${x}" y="124" text-anchor="middle" font-size="11" fill="#23272D">${t}</text>`;
  $("op-plaatje").innerHTML += `<rect y="110" width="240" height="62" fill="#fff"/><rect y="${boven}" width="240" height="${H}" fill="${vul}"/>`
    + (s === "kamer" ? tekst(120, "van opzij") + snede(60, 120) : metLip ? tekst(65, "snede van opzij") + snede(50, 30) + tekst(175, "bij een lipje") + snede(160, 30, true) : tekst(120, "snede van opzij") + snede(105, 30));
}
function openBewerking(op) {
  bewerkOp = op; const f = $("form-bewerking");
  $("op-titel").textContent = SOORTEN[op.soort];
  const v = metVFrees(op), vlak = op.soort === "vlakken";
  f.frees.replaceChildren(...alleFrezen().filter((x) => !x.punt === !v && !x.bol).map((x) => new Option(x.naam, x.id)));
  f.breedte.value = komma(op.breedte || 1); $("op-breedte").hidden = !v; $("op-breedte").firstChild.textContent = op.soort === "vgroef" ? "Breedte van de groef mm" : "Schuine kant mm";
  f.hoeken.checked = !!op.hoeken; $("op-door").hidden = v || vlak; $("op-plaatje").style.display = v || vlak ? "none" : "";
  $("op-uitleg").hidden = !(v || vlak); $("op-uitleg").textContent = vlak ? "Maakt de bovenkant van het hele hout vlak. Zet het vast met tape, niet met klemmen. Daarna Z opnieuw op nul." : op.soort === "vgroef" ? "De punt van de V-frees volgt de lijn. Breder is dieper." : "Zet deze boven Contour in de lijst: eerst de rand schuin, dan uitsnijden."; f.frees.value = op.frees; if (!f.frees.value) f.frees.selectedIndex = 0;
  f.kant.value = op.kant || "buiten"; f.door.checked = !v && !vlak && !!op.door; f.diepte.value = komma(op.diepte); f.lipjes.checked = !!op.lipjes;
  const anders = !op.nieuw && selectie.size && [...selectie].sort().join() !== [...op.vormen].sort().join();
  $("op-vormen-blok").hidden = !anders; f.vormen.checked = false; $("op-vormen").textContent = `Gebruik de ${selectie.size} vormen die nu gekozen zijn`;
  zetGrof(op.grof); f.bewaarals.value = "";
  const vast = vasteBewerkingen().filter((x) => x.bewerking.soort === op.soort);
  $("op-vast").hidden = !vast.length; f.vast.replaceChildren(new Option("Geen", ""), ...vast.map((x) => new Option(x.naam, x.id)));
  zetGang(op.gang); hulpPlaatje(); $("dlg-bewerking").showModal();
}
function aantalLipjes(f) {
  const op = { ...bewerkOp, kant: f.kant.value, frees: f.frees.value, door: true, lipjes: true, aan: true };
  try { return maakFreesplan({ vormen: ontwerp.vormen, bewerkingen: [op], hout: ontwerp.hout, frezen: alleFrezen(), machine: machine("frees") }).rondes[0]?.starts[0]?.lipjes || 0; }
  catch { return 0; }
}
function zetGrof(gekozen) {
  const f = $("form-bewerking"), fijn = alleFrezen().find((x) => x.id === f.frees.value);
  const dikker = alleFrezen().filter((x) => !x.punt && !x.bol && x.d > (fijn?.d || Infinity));
  $("op-grof").hidden = bewerkOp.soort !== "kamer" || !dikker.length;
  f.grof.replaceChildren(new Option("Niet: alles met deze frees", ""), ...dikker.map((x) => new Option(x.naam, x.id)));
  f.grof.value = dikker.some((x) => x.id === gekozen) ? gekozen : "";
}
$("form-bewerking").vast.addEventListener("change", (e) => {
  const w = vasteBewerkingen().find((x) => x.id === e.target.value)?.bewerking, f = $("form-bewerking"); if (!w) return;
  if (alleFrezen().some((x) => x.id === w.frees)) f.frees.value = w.frees;
  if (w.kant) f.kant.value = w.kant;
  f.door.checked = !!w.door; f.lipjes.checked = !!w.lipjes; f.hoeken.checked = !!w.hoeken;
  if (w.diepte) f.diepte.value = komma(w.diepte); if (w.breedte) f.breedte.value = komma(w.breedte);
  zetGrof(w.grof); zetGang(w.gang); hulpPlaatje();
});
// Zonder eigen keuze staat hier wat het freesje per stap aankan.
function zetGang(eigen) {
  const f = $("form-bewerking"), frees = alleFrezen().find((x) => x.id === f.frees.value);
  f.gang.value = komma(Math.min(eigen || Infinity, frees?.gang || eigen || 1));
}
$("form-bewerking").addEventListener("change", (e) => { if (e.target.name === "frees") { zetGang(); zetGrof($("form-bewerking").grof.value); } hulpPlaatje(); });
$("form-bewerking").addEventListener("input", (e) => { if (e.target.name === "gang" || e.target.name === "diepte" || e.target.name === "breedte") hulpPlaatje(); });
$("form-bewerking").addEventListener("submit", (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, op = bewerkOp, diepte = getal(f.diepte.value);
  const breedte = getal(f.breedte.value);
  if (metVFrees(op) ? !(breedte > 0) : !f.door.checked && !(diepte > 0)) { e.preventDefault(); return meld(metVFrees(op) ? "Vul de breedte in." : "Vul een diepte in."); }
  const gang = getal(f.gang.value), max = alleFrezen().find((x) => x.id === f.frees.value)?.gang;
  if (!(gang >= 0.05)) { e.preventDefault(); return meld("Vul de diepte per stap in."); }
  if (gang > max) { e.preventDefault(); return meld(`Dit freesje kan ${komma(max)} mm per stap. Aanpassen kan bij Meer, Freesjes.`); }
  op.gang = gang < max ? gang : null;
  Object.assign(op, { frees: f.frees.value, door: f.door.checked, lipjes: f.lipjes.checked, diepte: diepte > 0 ? diepte : op.diepte }); if (op.soort === "contour") op.kant = f.kant.value;
  if (metVFrees(op)) op.breedte = breedte;
  if (op.soort === "kamer" || op.soort === "contour") op.hoeken = f.hoeken.checked && !$("op-hoeken").hidden;
  if (f.vormen.checked) op.vormen = [...selectie];
  if (op.soort === "kamer") op.grof = $("op-grof").hidden ? "" : f.grof.value;
  const bewaarals = f.bewaarals.value.trim().slice(0, 60);
  if (bewaarals) {
    const { soort, kant, frees, door, lipjes, hoeken, grof, diepte, breedte, gang } = op;
    const id = vasteBewerkingen().find((x) => x.naam.toLowerCase() === bewaarals.toLowerCase())?.id || "bw-" + uid();
    frezen.opslaan({ id, naam: bewaarals, d: 0, bewerking: { soort, kant, frees, door, lipjes, hoeken, grof, diepte, breedte, gang } });
  }
  if (!metVFrees(op) && op.soort !== "vlakken") opslag.lokaalSchrijf("frees", op.frees);
  if (op.nieuw) {
    delete op.nieuw;
    // Uitsnijden komt achteraan: anders ligt het deel los voordat de rest klaar is.
    const uitsnijden = (o) => o.soort === "contour" && o.door, i = uitsnijden(op) ? -1 : ontwerp.bewerkingen.findIndex(uitsnijden);
    i < 0 ? ontwerp.bewerkingen.push(op) : ontwerp.bewerkingen.splice(i, 0, op);
  }
  tekenBewerkingen(); gewijzigd();
});

// Frezenbak
async function tekenFrezen() {
  await frezen.lijst(); const houder = $("frezen-lijst"); houder.replaceChildren();
  for (const x of basisFrezen()) {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `${plaatje('<use href="#k-freesje"/>')}<div class="tekst"><b></b><span></span></div><div class="knoppen"><button type="button" class="klein" data-a="bewerk">Bewerk</button><button type="button" class="klein" data-a="wis">Wis</button></div>`;
    d.querySelector("b").textContent = x.naam;
    d.querySelector("span").textContent = `${x.toeren} toeren · ${x.voeding} mm/min · ${komma(x.gang)} mm per gang${x.perHout ? " · apart voor " + Object.keys(x.perHout).join(", ") : ""}`;
    d.querySelector('[data-a="bewerk"]').addEventListener("click", () => openFrees(x));
    d.querySelector('[data-a="wis"]').addEventListener("click", async () => {
      if (!confirm(`${x.naam} wissen?`)) return;
      if (STANDAARD_FREZEN.some((s) => s.id === x.id)) await frezen.opslaan({ ...x, weg: true }); else await frezen.verwijder(x.id);
      freesGewijzigd(); tekenFrezen(); if (isFrees()) { tekenBewerkingen(); werkTaakInfoBij(); }
    });
    houder.appendChild(d);
  }
  const vast = vasteBewerkingen();
  if (vast.length) houder.insertAdjacentHTML("beforeend", "<h2>Vaste bewerkingen</h2>");
  for (const x of vast) {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `${plaatje(`<use href="#k-${x.bewerking.soort}"/>`)}<div class="tekst"><b></b><span></span></div><div class="knoppen"><button type="button" class="klein">Wis</button></div>`;
    d.querySelector("b").textContent = x.naam; d.querySelector("span").textContent = SOORTEN[x.bewerking.soort];
    d.querySelector("button").addEventListener("click", async () => { if (!confirm(`${x.naam} wissen?`)) return; await frezen.verwijder(x.id); tekenFrezen(); });
    houder.appendChild(d);
  }
}
let bewerkFrees = null;
const FREES_VELDEN = { d: [0.1, 30], lengte: [1, 100], toeren: [500, 60000], voeding: [20, 10000], insteek: [10, 5000], gang: [0.05, 20] };
function openFrees(x) {
  bewerkFrees = x; const f = $("form-frees"), b = x || { ...STANDAARD_FREZEN[0], naam: "" }; f.naam.value = b.naam;
  for (const k in FREES_VELDEN) f[k].value = String(b[k]).replace(".", ",");
  f.punt.value = b.punt ? komma(b.punt) : ""; f.bol.checked = !!b.bol; f.voorhout.value = ""; $("dlg-frees").showModal();
}
// Bestaan er al waarden voor dit hout, dan komen die in de velden.
$("form-frees").voorhout.addEventListener("change", (e) => {
  const f = $("form-frees"), eigen = bewerkFrees?.perHout?.[houtSleutel(e.target.value)], bron = eigen || bewerkFrees;
  if (bron) for (const k of ["toeren", "voeding", "insteek", "gang"]) f[k].value = komma(bron[k]);
});
$("frees-nieuw").addEventListener("click", () => openFrees(null));
$("form-frees").addEventListener("submit", async (e) => {
  if (e.submitter?.value !== "ok") return;
  const f = e.target, x = { id: bewerkFrees?.id || uid(), naam: f.naam.value.trim() };
  if (!x.naam) { e.preventDefault(); return meld("Geef de frees een naam."); }
  for (const [k, [min, max]] of Object.entries(FREES_VELDEN)) { x[k] = getal(f[k].value); if (!(x[k] >= min && x[k] <= max)) { e.preventDefault(); return meld(`Controleer "${f[k].parentElement.firstChild.textContent.trim()}": ${komma(min)} tot ${komma(max)}.`); } }
  const punt = getal(f.punt.value || "0");
  if (punt && !(punt >= 10 && punt <= 150)) { e.preventDefault(); return meld("Vul bij de punt 10 tot 150 graden in, of laat het leeg."); }
  if (punt) x.punt = punt; else if (f.bol.checked) x.bol = true;
  const soort = houtSleutel(f.voorhout.value), oud = bewerkFrees?.perHout;
  if (oud) x.perHout = { ...oud };
  if (soort) {
    // Voor één houtsoort: de gewone waarden blijven zoals ze waren.
    x.perHout = { ...x.perHout, [soort]: { toeren: x.toeren, voeding: x.voeding, insteek: x.insteek, gang: x.gang } };
    if (bewerkFrees) for (const k of ["toeren", "voeding", "insteek", "gang"]) x[k] = bewerkFrees[k];
  }
  await frezen.opslaan(x); freesGewijzigd(); tekenFrezen(); if (isFrees()) { tekenBewerkingen(); werkTaakInfoBij(); }
});

document.querySelectorAll("[data-hoogte]").forEach((b) => b.addEventListener("click", () => { try { laser.hoogte(+b.dataset.hoogte * Math.min(stap, 10)); } catch (e) { meld(e.message, "fout"); } }));
$("nul-z").addEventListener("click", () => { try { laser.nulpuntZ(); nul.z = true; werkKnoppenBij(); meld("Z-nul staat nu op deze hoogte."); } catch (e) { meld(e.message, "fout"); } });

// ---------- Dashboard ----------
const dashZichtbaar = () => !$("scherm-dashboard").hidden;
const dashOntwerp = (id) => (id === modus ? ontwerp : opslag.lokaalLees(id === "frees" ? "huidigFrees" : "huidig", null) || (id === "frees" ? nieuwFreesontwerp() : nieuwOntwerp()));
function dashTijd(id, o) {
  try {
    const t = id === "frees" ? maakFreesplan({ vormen: o.vormen, bewerkingen: o.bewerkingen, hout: o.hout, frezen: alleFrezen(), machine: machine("frees") }).tijdSec
      : maakTaak({ lagen: o.lagen, vormen: o.vormen, sMax: instellingen.sMax, startpunt: $("startpunt").value, vastpuntIndex: vastpuntTaak, rasters: id === modus ? fotoRasters() : {} }).tijdSec;
    const min = Math.max(1, Math.round(t / 60)); return t ? "± " + (min < 60 ? `${min} min` : `${Math.floor(min / 60)} u ${min % 60} min`) : "";
  } catch { return ""; }
}
let dashBeurt = 0;
async function tekenDashboard() {
  const beurt = ++dashBeurt, ml = machine("laser"), mf = machine("frees"), maat = { w: Math.max(ml.w, mf.w), h: Math.max(ml.h, mf.h) };
  for (const m of [ml, mf]) {
    const d = $("dash-" + m.id), o = dashOntwerp(m.id), leeg = !o.vormen.length;
    tekenMachine(d.querySelector("svg"), { machine: m, ontwerp: o, maat });
    const wat = m.id === "frees" ? `${komma(o.hout.w)} × ${komma(o.hout.h)} × ${komma(o.hout.dikte)} mm` : materialen.lokaal().find((x) => x.id === o.materiaal)?.naam;
    d.querySelector(".machine-werk b").textContent = leeg ? "Nog leeg" : o.naam;
    d.querySelector(".machine-werk span").textContent = leeg ? "" : [wat, dashTijd(m.id, o)].filter(Boolean).join(", ");
    const v = d.querySelector(".machine-verder"); v.textContent = leeg ? "Beginnen" : "Verder"; v.setAttribute("aria-label", `${v.textContent} met de ${m.naam.toLowerCase()}`);
    d.dataset.leeg = leeg ? "1" : "";
  }
  werkDashboardBij();
  const [log, kaarten] = await Promise.all([opslag.logboekLijst(), proefkaarten.lijst()]);
  if (beurt !== dashBeurt) return;
  // Een gemaakte proefkaart zonder keuze is nog geen instelling.
  const kaart = kaarten.sort((a, b) => b.nummer - a.nummer).find((k) => !k.gekozen && (k.foto || log.some((r) => !r.proef && r.resultaat === "klaar" && r.ontwerp.startsWith(`Proefkaart #${k.nummer} `))));
  $("dash-kaart").hidden = !kaart;
  if (kaart) { $("dash-kaart").querySelector("span").textContent = `Proefkaart #${kaart.nummer}, ${kaart.materiaal}: nog geen vakje gekozen`; $("dash-kaart").querySelector("button").onclick = () => openKies(kaart); }
}
$("dlg-kies").addEventListener("close", () => { if (dashZichtbaar()) tekenDashboard(); });
// Stand, voortgang en plek van de kop: vier keer per seconde, dus alleen wat verandert.
function werkDashboardBij() {
  if (!dashZichtbaar()) return;
  for (const id of ["laser", "frees"]) {
    const d = $("dash-" + id), hier = laser.verbonden && verbondenMet === id, loopt = hier && laser.bezig, staat = laser.status.staat;
    d.classList.toggle("loopt", loopt);
    const st = d.querySelector(".machine-staat"); st.hidden = !hier && !kanUsb;
    st.textContent = hier ? (laser.proef ? "Proef: " : "") + (STAAT_NL[staat] || staat) : "Niet verbonden";
    st.className = "machine-staat " + (!hier ? "" : staat === "Alarm" ? "fout" : staat === "Idle" ? "goed" : "let");
    d.querySelector(".machine-loopt").hidden = d.querySelector(".machine-pauze").hidden = !loopt;
    // Tijdens een taak kan de andere machine niet open.
    d.querySelector(".machine-verder").hidden = laser.bezig && !loopt;
    if (loopt) {
      d.querySelector(".voortgang div").style.width = $("voortgang-balk").style.width; d.querySelector(".machine-loopt span").textContent = $("voortgang-tekst").textContent.replace(" · ", ", ");
      d.querySelector(".machine-pauze").textContent = gepauzeerd ? "Verder" : "Pauze"; d.querySelector(".machine-verder").textContent = "Bekijken";
    } else if (d.querySelector(".machine-verder").textContent === "Bekijken") d.querySelector(".machine-verder").textContent = d.dataset.leeg ? "Beginnen" : "Verder";
    zetBrug(d.querySelector("svg"), machine(id), hier && id === modus ? kopNaar : null);
  }
}
for (const id of ["laser", "frees"]) {
  $("dash-" + id).querySelector(".machine-pauze").addEventListener("click", () => { $("pauze").click(); werkDashboardBij(); });
}
for (const t of ["status", "voortgang", "klaar", "gestopt", "verbroken"]) laser.addEventListener(t, werkDashboardBij);
for (const t of ["klaar", "gestopt"]) laser.addEventListener(t, () => { if (dashZichtbaar()) tekenDashboard(); });

// ---------- Meer ----------
async function tekenMeer() {
  const [mat, kaarten, , log] = await Promise.all([materialen.lijst(), proefkaarten.lijst(), frezen.lijst(), opslag.logboekLijst()]);
  const open = kaarten.filter((k) => !k.gekozen).length;
  $("meer-materialen").textContent = mat.length ? `${mat.length} ${mat.length === 1 ? "soort" : "soorten"}` : "Nog geen";
  $("meer-proefkaarten").textContent = open ? `${open} zonder keuze` : kaarten.length ? `${kaarten.length} gemaakt` : "Nog geen";
  $("meer-freesjes").textContent = `${alleFrezen().length} in de bak`;
  $("meer-logboek").textContent = log[0] ? `Laatst: ${log[0].ontwerp}` : "Nog leeg";
  $("meer-mensen-rij").hidden = !opslag.eigenaar;
  if (opslag.eigenaar) opslag.mensenLijst().then((l) => { $("meer-mensen").textContent = l.length ? `${l.length} naast jou` : "Alleen jij"; }).catch(() => {});
}

// ---------- Schermen ----------
function toonScherm() {
  let tab = (location.hash || "#dashboard").slice(1);
  // Materialen, proefkaarten en freesjes delen een scherm onder Meer.
  const inMaterialen = ["materialen", "proefkaarten", "freesjes"].includes(tab);
  if ((!$("scherm-" + tab) && tab !== "frezen" && !inMaterialen) || (tab === "mensen" && !opslag.eigenaar)) tab = "dashboard";
  if (document.body.dataset.tab !== tab) window.scrollTo(0, 0);
  document.body.dataset.tab = tab;
  if (tab === "frezen" || tab === "laser") {
    if (laser.bezig && (tab === "frezen") !== isFrees()) { meld("Er loopt nog een taak. Stop die eerst."); location.hash = isFrees() ? "#frezen" : "#laser"; return; }
    if ((tab === "frezen") !== isFrees()) wisselModus(tab === "frezen" ? "frees" : "laser");
  }
  const scherm = tab === "frezen" ? "laser" : inMaterialen ? "materialen" : tab, knop = inMaterialen || tab === "logboek" || tab === "mensen" ? "meer" : tab;
  document.querySelectorAll(".scherm").forEach((s) => (s.hidden = s.id !== "scherm-" + scherm));
  document.querySelectorAll("#scherm-materialen .blok").forEach((b) => (b.hidden = b.dataset.blok !== tab));
  document.querySelectorAll(".tabs a").forEach((a) => (a.dataset.tab === knop ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  if (tab === "laser" || tab === "frezen") { pasZichtAan(); teken(); }
  if (tab === "dashboard") tekenDashboard();
  if (tab === "ontwerpen") tekenOntwerpen();
  if (tab === "logboek") tekenLogboek();
  if (tab === "mensen") tekenMensen();
  if (inMaterialen) { tekenMaterialen(); tekenProefkaarten(); tekenFrezen(); }
  if (tab === "meer") tekenMeer();
}
window.addEventListener("hashchange", toonScherm);
window.addEventListener("resize", () => { pasZichtAan(); teken(); });

// Database-stip
async function checkDatabase() {
  try { const d = await (await fetch("/api/status", { cache: "no-store" })).json(); if (!d.database) throw 0; zetChip("chip-db", "goed", "Database verbonden"); $("dash-offline").hidden = true; opslag.synchroniseer().then(haalNieuwste); }
  catch { zetChip("chip-db", "fout", navigator.onLine ? "Database niet bereikbaar" : "Offline"); $("dash-offline").hidden = false; }
}
window.addEventListener("online", checkDatabase);
window.addEventListener("offline", checkDatabase);

// Niet weggaan tijdens een taak.
window.addEventListener("beforeunload", (e) => { if (laser.bezig) { e.preventDefault(); e.returnValue = ""; } });

// Start
zetPositie(kanUsb);
$("ontwerp-naam").value = ontwerp.naam;
onthoudBasis();
// Vlak voor het sluiten nog gewijzigd en niet in de database? Dan alsnog bewaren.
if (ontwerp.bijgewerkt > (opslag.lokaalLees("ontwerpen", {})[ontwerp.id]?.bijgewerkt ?? Infinity)) { vuil = true; bewaarInDatabase(); }
tekenLagen(); toonScherm(); werkTaakInfoBij(); checkDatabase(); vulMateriaalKeuze(); zetBed(); machines.lijst().then(() => { zetBed(); if (dashZichtbaar()) tekenDashboard(); }); frezen.lijst().then(() => { if (isFrees()) { freesGewijzigd(); tekenBewerkingen(); werkTaakInfoBij(); } }); materialen.lijst().then(vulMateriaalKeuze);
zetInlog({ bezig: () => laser.bezig, meld, klaar: () => { checkDatabase(); machines.lijst().then(() => { zetBed(); if (dashZichtbaar()) tekenDashboard(); }); frezen.lijst().then(() => { if (isFrees()) freesGewijzigd(); }); materialen.lijst().then(vulMateriaalKeuze); toonScherm(); } });
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
window.__majorLaser = { laser, nul, get plan() { return plan; }, get ontwerp() { return ontwerp; } }; // voor testen
