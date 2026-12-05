// Major Laser – fase 4: tekenen, lagen, laser bedienen.
import { uid, nieuweRechthoek, nieuweCirkel, nieuwPad, wereldLijnen, kaderVanVormen, vastpunt, leesSvg } from "./js/geo.js";
import { maakTaak, maakProefloop, tijdTekst } from "./js/gcode.js";
import { Grbl } from "./js/grbl.js";
import * as opslag from "./js/opslag.js";
import { maakNepPoort } from "./js/nep-laser.js";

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
  return { id: uid(), naam: "Naamloos", lagen: standaardLagen(), vormen: [], werkgebied: { w: 400, h: 400 }, bijgewerkt: Date.now() };
}
let ontwerp = opslag.lokaalLees("huidig", null) || nieuwOntwerp();
let actieveLaag = ontwerp.lagen[0].id;
let selectie = new Set();
let slot = true, vastpuntSel = 6, vastpuntTaak = opslag.lokaalLees("vastpuntTaak", 6), stap = 10;

let bewaarTimer, syncTimer;
function werkSamenvattingenBij() {
  document.querySelectorAll(".laag-samenvatting").forEach((el) => {
    const laag = ontwerp.lagen.find((l) => l.id === el.dataset.laag); if (!laag) return;
    const n = ontwerp.vormen.filter((v) => v.laag === laag.id).length;
    el.textContent = `${n} ${n === 1 ? "deel" : "delen"} · ${laag.vermogen}% · ${laag.snelheid} mm/min${laag.passes > 1 ? " · " + laag.passes + "×" : ""}`;
  });
}
function gewijzigd({ tekenen = true } = {}) {
  if (tekenen) teken();
  werkSamenvattingenBij();
  $("opslag-status").textContent = "Wijzigingen…";
  clearTimeout(bewaarTimer); clearTimeout(syncTimer);
  bewaarTimer = setTimeout(() => { ontwerp.bijgewerkt = Date.now(); opslag.lokaalSchrijf("huidig", ontwerp); }, 200);
  syncTimer = setTimeout(bewaarInDatabase, 2500);
  werkTaakInfoBij();
}
async function bewaarInDatabase() {
  opslag.lokaalSchrijf("huidig", ontwerp);
  const r = await opslag.ontwerpOpslaan(structuredClone(ontwerp));
  $("opslag-status").textContent = r.opgeslagen ? "Opgeslagen" : "Op dit apparaat bewaard, database volgt";
}

// ---------- Tekenen op het werkvlak ----------
const svg = $("tekening");
let zicht = { x: -20, y: -20, w: 440, h: 440 };
function pasZichtAan() {
  const { w, h } = ontwerp.werkgebied, r = svg.clientWidth / Math.max(1, svg.clientHeight);
  const m = 12, bw = w + 2 * m, bh = h + 2 * m;
  if (bw / bh > r) zicht = { x: -m, w: bw, h: bw / r, y: 0 }; else zicht = { y: 0, h: bh, w: bh * r, x: 0 };
  zicht.x = w / 2 - zicht.w / 2; zicht.y = h / 2 - zicht.h / 2;
  svg.setAttribute("viewBox", `${zicht.x} ${-(zicht.y + zicht.h)} ${zicht.w} ${zicht.h}`);
}
// Scherm → mm (Y omhoog).
function naarMm(e) {
  const p = svg.createSVGPoint(); p.x = e.clientX; p.y = e.clientY;
  const q = p.matrixTransform(svg.getScreenCTM().inverse());
  return [q.x, -q.y];
}
const el = (naam, attrs = {}, ouder) => { const n = document.createElementNS(SVGNS, naam); for (const k in attrs) n.setAttribute(k, attrs[k]); ouder && ouder.appendChild(n); return n; };
const padD = (lijnen) => lijnen.map((l) => "M" + l.p.map(([x, y]) => `${x.toFixed(3)},${(-y).toFixed(3)}`).join("L") + (l.dicht ? "Z" : "")).join("");

let kopPositie = null;
function teken() {
  svg.replaceChildren();
  const { w, h } = ontwerp.werkgebied, px = zicht.w / Math.max(1, svg.clientWidth);
  el("rect", { x: 0, y: -h, width: w, height: h, fill: "#FBFAF7", stroke: "#B9B7B0", "stroke-width": px }, svg);
  const raster = el("g", { stroke: "#E7E5DF", "stroke-width": px }, svg);
  for (let x = 10; x < w; x += 10) el("line", { x1: x, y1: 0, x2: x, y2: -h, stroke: x % 50 ? "#EEECE7" : "#DEDBD4" }, raster);
  for (let y = 10; y < h; y += 10) el("line", { x1: 0, y1: -y, x2: w, y2: -y, stroke: y % 50 ? "#EEECE7" : "#DEDBD4" }, raster);
  // Nulpunt
  el("path", { d: `M${-6 * px * 2},0H${12 * px * 2}M0,${6 * px * 2}V${-12 * px * 2}`, stroke: "#23272D", "stroke-width": 2 * px }, svg);

  for (const laag of ontwerp.lagen) {
    if (laag.aan === false) continue;
    for (const v of ontwerp.vormen.filter((x) => x.laag === laag.id)) {
      const lijnen = wereldLijnen(v), vul = laag.modus !== "lijn";
      const p = el("path", { d: padD(lijnen), fill: vul ? laag.kleur : "transparent", "fill-opacity": vul ? 0.18 : 0, "fill-rule": "evenodd", stroke: laag.kleur, "stroke-width": 1.6 * px, "data-id": v.id, class: "vorm" }, svg);
      p.style.cursor = "move";
    }
  }
  // Selectie
  const sel = ontwerp.vormen.filter((v) => selectie.has(v.id));
  if (sel.length) {
    const k = kaderVanVormen(sel), m = 4 * px;
    el("rect", { x: k.x1 - m, y: -(k.y2 + m), width: k.x2 - k.x1 + 2 * m, height: k.y2 - k.y1 + 2 * m, fill: "none", stroke: "#FF6A13", "stroke-width": 1.4 * px, "stroke-dasharray": `${5 * px} ${4 * px}`, "pointer-events": "none" }, svg);
    const g = 14 * px;
    [[k.x1 - m, k.y1 - m, 2], [k.x2 + m, k.y1 - m, 3], [k.x2 + m, k.y2 + m, 0], [k.x1 - m, k.y2 + m, 1]].forEach(([x, y, tegen]) => {
      const r = el("rect", { x: x - g / 2, y: -y - g / 2, width: g, height: g, fill: "#FF6A13", "data-greep": tegen }, svg);
      r.style.cursor = "nwse-resize";
    });
  }
  // Laserkop
  if (kopPositie) {
    const [x, y] = kopPositie;
    el("circle", { cx: x, cy: -y, r: 5 * px, fill: "#FF6A13", "pointer-events": "none" }, svg);
    el("circle", { cx: x, cy: -y, r: 11 * px, fill: "none", stroke: "#FF6A13", "stroke-width": 1.5 * px, "pointer-events": "none" }, svg);
  }
  $("werkvlak-info").textContent = `Werkgebied ${w} × ${h} mm · raster 10 mm`;
  werkTransformBij();
}

// Slepen: verplaatsen of schalen.
let sleep = null;
svg.addEventListener("pointerdown", (e) => {
  const [mx, my] = naarMm(e), t = e.target;
  if (t.dataset.greep !== undefined) {
    const sel = ontwerp.vormen.filter((v) => selectie.has(v.id)), k = kaderVanVormen(sel);
    const hoeken = [[k.x2, k.y2], [k.x1, k.y2], [k.x1, k.y1], [k.x2, k.y1]]; // tegenoverliggende hoek per greep
    sleep = { soort: "schaal", anker: hoeken[+t.dataset.greep], k, start: sel.map((v) => structuredClone(v)), mx, my };
  } else if (t.dataset.id) {
    const id = t.dataset.id;
    if (e.shiftKey) { selectie.has(id) ? selectie.delete(id) : selectie.add(id); }
    else if (!selectie.has(id)) selectie = new Set([id]);
    const sel = ontwerp.vormen.filter((v) => selectie.has(v.id));
    sleep = { soort: "verplaats", start: sel.map((v) => ({ id: v.id, x: v.x, y: v.y })), mx, my, bewogen: false };
    teken();
  } else { selectie.clear(); teken(); return; }
  svg.setPointerCapture(e.pointerId);
});
svg.addEventListener("pointermove", (e) => {
  if (!sleep) return;
  const [mx, my] = naarMm(e), dx = mx - sleep.mx, dy = my - sleep.my;
  if (sleep.soort === "verplaats") {
    if (Math.hypot(dx, dy) > 0.2) sleep.bewogen = true;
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
svg.addEventListener("pointerup", () => { if (sleep && (sleep.soort === "schaal" || sleep.bewogen)) gewijzigd(); sleep = null; });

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
    const nieuw = ontwerp.vormen.filter((v) => selectie.has(v.id)).map((v) => ({ ...structuredClone(v), id: uid(), x: v.x + 10, y: v.y - 10 }));
    if (!nieuw.length) return meld("Selecteer eerst iets om te kopiëren.");
    ontwerp.vormen.push(...nieuw); selectie = new Set(nieuw.map((v) => v.id)); gewijzigd();
  }
  if (t === "wis") wisSelectie();
}));
function voegToe(v) { ontwerp.vormen.push(v); selectie = new Set([v.id]); gewijzigd(); }
function wisSelectie() {
  if (!selectie.size) return meld("Selecteer eerst iets om te wissen.");
  ontwerp.vormen = ontwerp.vormen.filter((v) => !selectie.has(v.id)); selectie.clear(); gewijzigd();
}
$("inladen").addEventListener("change", async (e) => {
  const bestand = e.target.files[0]; e.target.value = "";
  if (!bestand) return;
  try {
    const lijnen = leesSvg(await bestand.text());
    const v = nieuwPad(actieveLaag, lijnen, bestand.name.replace(/\.svg$/i, ""));
    const { w, h } = ontwerp.werkgebied;
    if (v.w > w || v.h > h) { const f = Math.min(w / v.w, h / v.h) * 0.8; v.w = rond(v.w * f); v.h = rond(v.h * f); meld("De tekening was groter dan het werkgebied en is verkleind. Controleer de maat."); }
    v.x = rond(w / 2 - v.w / 2); v.y = rond(h / 2 - v.h / 2);
    voegToe(v);
  } catch (err) { meld(err.message || "Dit bestand kon niet worden ingelezen.", "fout"); }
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
  if (!sel.length) { $("sel-naam").textContent = "Niets geselecteerd"; velden.forEach((f) => { $(f).value = ""; $(f).disabled = true; }); return; }
  velden.forEach((f) => ($(f).disabled = false));
  const k = kaderVanVormen(sel), [ax, ay] = vastpunt(k, vastpuntSel);
  $("sel-naam").textContent = sel.length > 1 ? `${sel.length} delen` : sel[0].naam || { rect: "Rechthoek", ellipse: "Cirkel", pad: "Tekening" }[sel[0].type];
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
$("t-slot").addEventListener("click", () => { slot = !slot; $("t-slot").classList.toggle("aan", slot); $("t-slot").setAttribute("aria-pressed", slot); });

// ---------- Lagen ----------
function tekenLagen() {
  const houder = $("lagen"); houder.replaceChildren();
  for (const laag of ontwerp.lagen) {
    const d = document.createElement("div"); d.className = "laag" + (laag.id === actieveLaag ? " actief" : "");
    const aantal = ontwerp.vormen.filter((v) => v.laag === laag.id).length;
    d.innerHTML = `
      <div class="laag-kop">
        <input type="color" class="laag-kleur" aria-label="Kleur van de laag">
        <input class="laag-naam" aria-label="Naam van de laag">
        <button type="button" class="aanuit"></button>
      </div>
      <div class="laag-samenvatting num"></div>
      <div class="laag-velden">
        <label>Soort<select data-v="modus"><option value="lijn">Alleen lijn (snijden)</option><option value="vullen">Vullen (graveren)</option><option value="beide">Vullen + lijn</option></select></label>
        <label>Vermogen %<input class="num" data-v="vermogen" inputmode="decimal"></label>
        <label>Snelheid mm/min<input class="num" data-v="snelheid" inputmode="decimal"></label>
        <label>Herhalen ×<input class="num" data-v="passes" inputmode="numeric"></label>
        <label data-alleen-vullen>Lijnafstand mm<input class="num" data-v="interval" inputmode="decimal"></label>
      </div>`;
    const q = (s) => d.querySelector(s);
    q(".laag-kleur").value = laag.kleur; q(".laag-naam").value = laag.naam;
    q(".aanuit").textContent = laag.aan === false ? "Uit" : "Aan";
    q(".laag-samenvatting").dataset.laag = laag.id;
    q(".laag-samenvatting").textContent = `${aantal} ${aantal === 1 ? "deel" : "delen"} · ${laag.vermogen}% · ${laag.snelheid} mm/min${laag.passes > 1 ? " · " + laag.passes + "×" : ""}`;
    d.querySelectorAll("[data-v]").forEach((inp) => { inp.value = String(laag[inp.dataset.v]).replace(".", ","); });
    q("[data-alleen-vullen]").hidden = laag.modus === "lijn";
    d.addEventListener("pointerdown", () => { if (actieveLaag !== laag.id) { actieveLaag = laag.id; d.parentElement.querySelectorAll(".laag").forEach((x) => x.classList.remove("actief")); d.classList.add("actief"); } });
    q(".laag-kleur").addEventListener("input", (e) => { laag.kleur = e.target.value; gewijzigd(); });
    q(".laag-naam").addEventListener("change", (e) => { laag.naam = e.target.value.trim() || "Laag"; gewijzigd({ tekenen: false }); });
    q(".aanuit").addEventListener("click", () => { laag.aan = laag.aan === false; tekenLagen(); gewijzigd(); });
    d.querySelectorAll("[data-v]").forEach((inp) => inp.addEventListener("change", () => {
      const k = inp.dataset.v;
      if (k === "modus") laag.modus = inp.value;
      else {
        const n = getal(inp.value), grenzen = { vermogen: [0, 100], snelheid: [10, 20000], passes: [1, 50], interval: [0.02, 5] }[k];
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
  ontwerp.vormen.forEach((v) => selectie.has(v.id) && (v.laag = actieveLaag)); tekenLagen(); gewijzigd();
});

$("ontwerp-naam").addEventListener("change", (e) => { ontwerp.naam = e.target.value.trim() || "Naamloos"; gewijzigd({ tekenen: false }); });

// ---------- Laser ----------
const laser = new Grbl();
const instellingen = { sMax: 1000, proefVermogen: 1, proefSnelheid: 1000 };
let laatsteTaak = null, taakStart = 0, gepauzeerd = false, taakAnker = null;

function zetChip(id, staat, tekst) { const c = $(id); c.className = "chip " + staat + (c.classList.contains("verberg-mobiel") ? " verberg-mobiel" : ""); c.lastElementChild.textContent = tekst; }
const STAAT_NL = { Idle: "Klaar", Run: "Bezig", Hold: "Gepauzeerd", Jog: "Beweegt", Alarm: "Alarm", Door: "Deur open", Home: "Zoekt nulpunt", Check: "Controle", Sleep: "Slaapt" };

laser.addEventListener("status", ({ detail: s }) => {
  const staat = s.staat.split(":")[0];
  if (!laser.verbonden) { zetChip("chip-laser", "", "Laser niet verbonden"); kopPositie = null; }
  else {
    zetChip("chip-laser", staat === "Alarm" ? "fout" : staat === "Idle" ? "goed" : "let", (laser.proef ? "Proef: " : "Laser: ") + (STAAT_NL[staat] || staat));
    $("pos-x").textContent = "X " + s.wpos[0].toFixed(1).replace(".", ",");
    $("pos-y").textContent = "Y " + s.wpos[1].toFixed(1).replace(".", ",");
    if ($("startpunt").value === "machine") kopPositie = [s.wpos[0], s.wpos[1]];
    else if (laser.bezig && taakAnker) kopPositie = [taakAnker[0] + s.wpos[0], taakAnker[1] + s.wpos[1]];
    else kopPositie = ontwerp.vormen.length ? vastpunt(kaderVanVormen(ontwerp.vormen), vastpuntTaak) : null;
  }
  $("ontgrendel").hidden = staat !== "Alarm";
  if (staat === "Hold") { gepauzeerd = true; } else if (staat === "Run") gepauzeerd = false;
  werkKnoppenBij();
  if (kopPositie) teken();
});
laser.addEventListener("verbonden", () => {
  meld(laser.proef ? "Proefmodus aan: een nagebootste laser. Er wordt niets echt gelaserd." : "Laser verbonden.");
  $("verbind").textContent = "Verbreek"; $("proefmodus").textContent = laser.proef ? "Proefmodus uit" : "Proefmodus (nagebootste laser)";
  $("paneel-positie").hidden = false; werkKnoppenBij();
});
laser.addEventListener("verbroken", () => {
  $("verbind").textContent = "Verbind laser"; $("proefmodus").textContent = "Proefmodus (nagebootste laser)";
  $("pos-x").textContent = "X –"; $("pos-y").textContent = "Y –"; $("paneel-positie").hidden = !kanUsb; kopPositie = null; teken(); werkKnoppenBij();
});
$("proefmodus").addEventListener("click", async () => {
  try {
    if (laser.verbonden) { if (laser.bezig) await laser.stop(); await laser.verbreek(); }
    else await laser.verbind(maakNepPoort());
  } catch (e) { meld(e.message || "Proefmodus starten lukte niet.", "fout"); }
});
laser.addEventListener("melding", ({ detail }) => meld(detail.tekst, detail.soort));
laser.addEventListener("instellingen", ({ detail: i }) => {
  if (i["30"]) instellingen.sMax = i["30"];
  if (i["32"] === 0) meld("Let op: de lasermodus staat uit op de laser ($32=0). Vraag mij om hulp voordat je gaat snijden.", "fout");
});
laser.addEventListener("voortgang", ({ detail: { klaar, totaal } }) => {
  $("voortgang").hidden = false; const p = totaal ? Math.round((klaar / totaal) * 100) : 0;
  $("voortgang-balk").style.width = p + "%";
  const rest = laatsteTaak ? Math.max(0, Math.round(laatsteTaak.tijdSec * (1 - klaar / Math.max(1, totaal)))) : 0;
  $("voortgang-tekst").textContent = `${p}% · nog ± ${tijdTekst(rest)}`;
});
laser.addEventListener("klaar", () => {
  $("voortgang-balk").style.width = "100%"; $("voortgang-tekst").textContent = "Klaar.";
  if (laatsteTaak?.echt) {
    meld("Taak klaar.");
    opslag.logboekToevoegen({ id: uid(), tijd: Date.now(), proef: laser.proef, ontwerp: ontwerp.naam, duurSec: Math.round((Date.now() - taakStart) / 1000), lagen: ontwerp.lagen.filter((l) => l.aan !== false).map(({ naam, modus, vermogen, snelheid, passes }) => ({ naam, modus, vermogen, snelheid, passes })), resultaat: "klaar" });
  }
  laatsteTaak = null; werkKnoppenBij();
});
laser.addEventListener("gestopt", ({ detail }) => {
  $("voortgang-tekst").textContent = "Gestopt.";
  if (detail.wasBezig && laatsteTaak?.echt) opslag.logboekToevoegen({ id: uid(), tijd: Date.now(), proef: laser.proef, ontwerp: ontwerp.naam, duurSec: Math.round((Date.now() - taakStart) / 1000), resultaat: "gestopt" });
  laatsteTaak = null; gepauzeerd = false; werkKnoppenBij();
});

$("verbind").addEventListener("click", async () => {
  try { laser.verbonden ? await laser.verbreek() : await laser.verbind(); }
  catch (e) { if (e.name !== "NotFoundError") meld(e.message || "Verbinden lukte niet.", "fout"); }
});
async function stop() { if (laser.verbonden) { await laser.stop(); meld("Gestopt. Laser is uit."); } }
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
  stap = +b.dataset.stap; $("stap").querySelectorAll("button").forEach((x) => x.classList.toggle("aan", x === b));
});
$("ga").addEventListener("click", () => {
  const x = getal($("ga-x").value), y = getal($("ga-y").value);
  if (!isFinite(x) || !isFinite(y)) return meld("Vul X en Y in, in mm.");
  try { laser.gaNaar(x, y); } catch (e) { meld(e.message, "fout"); }
});
$("naar-nul").addEventListener("click", () => { try { laser.gaNaar(0, 0); } catch (e) { meld(e.message, "fout"); } });
$("nul-hier").addEventListener("click", () => { try { laser.nulpuntHier(); meld("Nulpunt staat nu op de plek van de kop."); } catch (e) { meld(e.message, "fout"); } });
$("ontgrendel").addEventListener("click", () => { try { laser.ontgrendel(); } catch (e) { meld(e.message, "fout"); } });
$("startpunt").addEventListener("change", () => { opslag.lokaalSchrijf("startpunt", $("startpunt").value); werkTaakInfoBij(); teken(); });
$("startpunt").value = opslag.lokaalLees("startpunt", "kop");

function taakOpties() {
  return { lagen: ontwerp.lagen, vormen: ontwerp.vormen, sMax: instellingen.sMax, startpunt: $("startpunt").value, vastpuntIndex: vastpuntTaak };
}
function werkTaakInfoBij() {
  bouwNegen($("taak-vast"), vastpuntTaak, (i) => { vastpuntTaak = i; opslag.lokaalSchrijf("vastpuntTaak", i); werkTaakInfoBij(); });
  $("taak-vast").parentElement.hidden = $("startpunt").value !== "kop";
  try { const t = maakTaak(taakOpties()); $("taak-tijd").textContent = "± " + tijdTekst(t.tijdSec); }
  catch { $("taak-tijd").textContent = "–"; }
  werkKnoppenBij();
}
function werkKnoppenBij() {
  const klaar = laser.verbonden && laser.status.staat === "Idle" && !laser.bezig;
  const loopt = laser.verbonden && (laser.bezig || ["Run", "Hold", "Jog"].includes(laser.status.staat));
  $("start").disabled = !klaar || !ontwerp.vormen.length;
  $("proef-donker").disabled = !klaar || !ontwerp.vormen.length;
  $("proef-licht").disabled = !klaar || !ontwerp.vormen.length;
  $("pauze").disabled = !loopt;
  $("pauze").textContent = gepauzeerd ? "VERDER" : "PAUZE";
  $("stop").disabled = !laser.verbonden;
  document.querySelectorAll("[data-jog], #ga, #naar-nul, #nul-hier").forEach((b) => (b.disabled = !klaar));
  $("taak-uitleg").textContent = laser.proef ? "Proefmodus: de laser is nagebootst en beweegt 5× sneller dan echt."
    : !kanUsb ? "Op dit apparaat kun je ontwerpen en instellen. De laser bedien je op de laptop in Chrome of Edge. Met Proefmodus kun je alles hier uitproberen."
    : !laser.verbonden ? "Tik bovenaan op Verbind laser en kies de USB-poort van de laser."
    : !ontwerp.vormen.length ? "Teken of laad eerst iets in." : "";
}
function draai(regels, echt) {
  taakAnker = ontwerp.vormen.length ? vastpunt(kaderVanVormen(ontwerp.vormen), vastpuntTaak) : null;
  try { laatsteTaak = { ...(echt || {}), echt: !!echt }; taakStart = Date.now(); gepauzeerd = false; laser.startTaak(regels); werkKnoppenBij(); }
  catch (e) { laatsteTaak = null; meld(e.message, "fout"); }
}
$("proef-donker").addEventListener("click", () => { try { const t = maakTaak(taakOpties()); draai(maakProefloop(t.kader, { licht: false, snelheid: instellingen.proefSnelheid, startpunt: $("startpunt").value })); } catch (e) { meld(e.message, "fout"); } });
$("proef-licht").addEventListener("click", () => { try { const t = maakTaak(taakOpties()); draai(maakProefloop(t.kader, { licht: true, vermogenPct: instellingen.proefVermogen, sMax: instellingen.sMax, snelheid: instellingen.proefSnelheid, startpunt: $("startpunt").value })); } catch (e) { meld(e.message, "fout"); } });
$("start").addEventListener("click", () => {
  try { const t = maakTaak(taakOpties()); draai(t.regels, t); } catch (e) { meld(e.message, "fout"); }
});
$("pauze").addEventListener("click", () => { if (gepauzeerd) { laser.verder(); gepauzeerd = false; } else { laser.pauze(); gepauzeerd = true; } werkKnoppenBij(); });

// ---------- Ontwerpen-scherm ----------
async function tekenOntwerpen() {
  const lijst = await opslag.ontwerpenLijst(), houder = $("ontwerpen-lijst");
  houder.replaceChildren();
  if (!lijst.length) { houder.innerHTML = '<div class="leeg">Nog geen ontwerpen. Begin op het scherm Laser met een rechthoek, cirkel of SVG.</div>'; return; }
  for (const o of lijst) {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `<div class="tekst"><b></b><span></span></div><button type="button" class="knop">Open</button><button type="button" class="klein">Wis</button>`;
    d.querySelector("b").textContent = o.naam + (o.id === ontwerp.id ? " (open)" : "");
    d.querySelector("span").textContent = new Date(o.bijgewerkt).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" });
    d.querySelector(".knop").addEventListener("click", async () => {
      await bewaarInDatabase();
      const n = await opslag.ontwerpOphalen(o.id);
      if (!n) return meld("Dit ontwerp kon niet worden geladen.", "fout");
      laadOntwerp(n); location.hash = "#laser";
    });
    d.querySelector(".klein").addEventListener("click", async () => {
      if (!confirm(`"${o.naam}" wissen? Dit kan niet terug.`)) return;
      await opslag.ontwerpVerwijderen(o.id);
      if (o.id === ontwerp.id) laadOntwerp(nieuwOntwerp());
      tekenOntwerpen();
    });
    houder.appendChild(d);
  }
}
function laadOntwerp(o) {
  ontwerp = o; actieveLaag = o.lagen[0].id; selectie.clear();
  $("ontwerp-naam").value = o.naam; opslag.lokaalSchrijf("huidig", o);
  tekenLagen(); pasZichtAan(); teken(); werkTaakInfoBij();
}
$("nieuw").addEventListener("click", async () => { await bewaarInDatabase(); laadOntwerp(nieuwOntwerp()); location.hash = "#laser"; meld("Nieuw ontwerp gestart."); });

async function tekenLogboek() {
  const lijst = await opslag.logboekLijst(), houder = $("logboek-lijst");
  houder.replaceChildren();
  if (!lijst.length) { houder.innerHTML = '<div class="leeg">Nog niets gesneden. Elke taak komt hier vanzelf te staan.</div>'; return; }
  for (const r of lijst) {
    const d = document.createElement("div"); d.className = "item";
    d.innerHTML = `<div class="tekst"><b></b><span></span></div>`;
    d.querySelector("b").textContent = r.ontwerp + (r.resultaat === "gestopt" ? " (gestopt)" : "") + (r.proef ? " · proefmodus" : "");
    const lagen = (r.lagen || []).map((l) => `${l.naam} ${l.vermogen}% ${l.snelheid}`).join(" · ");
    d.querySelector("span").textContent = `${new Date(r.tijd).toLocaleString("nl-NL", { dateStyle: "medium", timeStyle: "short" })} · ${tijdTekst(r.duurSec || 0)}${lagen ? " · " + lagen : ""}`;
    houder.appendChild(d);
  }
}

// ---------- Schermen ----------
function toonScherm() {
  const tab = (location.hash || "#laser").slice(1);
  document.querySelectorAll(".scherm").forEach((s) => (s.hidden = s.id !== "scherm-" + tab));
  document.querySelectorAll(".tabs a").forEach((a) => (a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  if (tab === "laser") { pasZichtAan(); teken(); }
  if (tab === "ontwerpen") tekenOntwerpen();
  if (tab === "logboek") tekenLogboek();
}
window.addEventListener("hashchange", toonScherm);
window.addEventListener("resize", () => { pasZichtAan(); teken(); });

// Database-stip
async function checkDatabase() {
  try { const d = await (await fetch("/api/status", { cache: "no-store" })).json(); if (!d.database) throw 0; zetChip("chip-db", "goed", "Database verbonden"); opslag.synchroniseer(); }
  catch { zetChip("chip-db", "fout", navigator.onLine ? "Database niet bereikbaar" : "Offline"); }
}
window.addEventListener("online", checkDatabase);
window.addEventListener("offline", checkDatabase);

// Niet weggaan tijdens een taak.
window.addEventListener("beforeunload", (e) => { if (laser.bezig) { e.preventDefault(); e.returnValue = ""; } });

// Start
if (!kanUsb) $("paneel-positie").hidden = true;
$("ontwerp-naam").value = ontwerp.naam;
tekenLagen(); toonScherm(); werkTaakInfoBij(); checkDatabase();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
window.__majorLaser = { laser, get ontwerp() { return ontwerp; } }; // voor testen
