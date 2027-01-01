// Tekeningen voor Start en Ontwerpen: de machine schuin van boven met het echte ontwerp op schaal, en kleine voorbeelden.
import { wereldLijnen, kaderVanVormen } from "./geo.js";

const NS = "http://www.w3.org/2000/svg";
const el = (naam, attrs, ouder) => { const n = document.createElementNS(NS, naam); for (const k in attrs) n.setAttribute(k, attrs[k]); ouder?.appendChild(n); return n; };
const pad = (lijnen) => lijnen.map((l) => "M" + l.p.map(([x, y]) => `${x.toFixed(2)},${(-y).toFixed(2)}`).join("L") + (l.dicht ? "Z" : "")).join("");
const BRAND = "#5A3418", KAMER = "#8A5F34", GAT = "#3A2413";
const GRIJS = ["#F6F5F2", "#D6D4CD", "#BDBAB2"], ALU = ["#D9D7D1", "#B8B5AD", "#A09D95"], DONKER = ["#4A5058", "#33383F", "#23272D"], ORANJE = ["#FF9350", "#FF6A13", "#D9540A"];

// Schuin aanzicht: x loopt rechts omlaag, y (van achter naar voor) links omlaag, z omhoog.
const K = 0.866;
const P = (x, y, z = 0) => [(x - y) * K, (x + y) * 0.5 - z];
const punten = (p) => "M" + p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join("L") + "Z";
const vlakP = (p, fill, ouder) => el("path", { d: punten(p), fill }, ouder);
function doos(ouder, x, y, z, w, d, h, [boven, voor, zij]) {
  vlakP([P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h)], boven, ouder);
  vlakP([P(x, y + d, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x, y + d, z + h)], voor, ouder);
  vlakP([P(x + w, y, z), P(x + w, y + d, z), P(x + w, y + d, z + h), P(x + w, y, z + h)], zij, ouder);
}
// Alles wat in dit vlak getekend wordt, ligt plat op hoogte z. In de groep geldt: x naar rechts, y van achter naar voor.
const plat = (ouder, z, klas = "") => el("g", { transform: `matrix(${K} .5 ${-K} .5 0 ${-z})`, class: klas }, ouder);
function houtPatroon(svg, id, soort) {
  const p = el("pattern", { id, patternUnits: "userSpaceOnUse", width: 640, height: 407 }, el("defs", {}, svg));
  el("image", { href: `/img/${soort}.jpg`, width: 640, height: 407 }, p);
  return `url(#${id})`;
}

// Tekent het ontwerp in machinecoördinaten (x rechts, y omhoog is negatief in svg).
function tekenWerk(g, o) {
  if (o.soort === "frees") {
    for (const v of o.vormen) {
      const ops = (o.bewerkingen || []).filter((b) => b.aan !== false && b.vormen.includes(v.id)), kamer = ops.some((b) => b.soort === "kamer"), gat = ops.some((b) => b.soort === "boren");
      el("path", { d: pad(wereldLijnen(v)), fill: gat ? GAT : kamer ? KAMER : "none", "fill-rule": "evenodd", stroke: BRAND }, g);
    }
    return;
  }
  for (const laag of o.lagen) {
    if (laag.aan === false) continue;
    for (const v of o.vormen.filter((x) => x.laag === laag.id)) {
      if (v.type === "foto") {
        // Bijgesneden foto: een venster dat alleen het gekozen stuk laat zien.
        const u = v.fotoInst?.uitsnede || { x1: 0, y1: 0, x2: 1, y2: 1 };
        const draai = el("g", { transform: `rotate(${-v.rot} ${v.x + v.w / 2} ${-(v.y + v.h / 2)})` }, g);
        const venster = el("svg", { x: v.x, y: -(v.y + v.h), width: v.w, height: v.h, viewBox: `${u.x1} ${u.y1} ${u.x2 - u.x1} ${u.y2 - u.y1}`, preserveAspectRatio: "none" }, draai);
        el("image", { href: v.foto, width: 1, height: 1, preserveAspectRatio: "none" }, venster);
      }
      const vul = v.type !== "foto" && laag.modus !== "lijn";
      el("path", { d: pad(wereldLijnen(v)), fill: vul ? BRAND : "none", "fill-opacity": 0.6, "fill-rule": "evenodd", stroke: BRAND }, g);
    }
  }
}

// `maat` is het grootste werkgebied van beide machines, zodat ze op dezelfde schaal staan.
export function tekenMachine(svg, { machine: m, ontwerp: o, maat }) {
  const { w, h } = m, frees = m.id === "frees", s = maat.w / 400;
  svg.replaceChildren();
  const zBrug = (frees ? 112 : 96) * s, rand = 50 * s;
  const midden = (w - h) * K / 2, breedte = (maat.w + maat.h) * K + 2 * rand;
  svg.setAttribute("viewBox", `${midden - breedte / 2} ${-zBrug - 14 * s} ${breedte} ${(maat.w + maat.h) * 0.5 + zBrug + 124 * s}`);
  svg.setAttribute("aria-label", `${m.naam}${o.vormen.length ? ` met ${o.naam}` : ", leeg"}`);
  // Onderstel en werkblad
  vlakP([P(-40 * s, 20 * s, -46 * s), P(w + 40 * s, 20 * s, -46 * s), P(w + 70 * s, h + 70 * s, -46 * s), P(-10 * s, h + 70 * s, -46 * s)], frees ? "#D8D3C7" : "#DCD9D1", svg);
  for (const [x, y] of [[-32 * s, h + 2 * s], [w + 6 * s, -26 * s], [w + 6 * s, h + 2 * s]]) doos(svg, x, y, -46 * s, 26 * s, 26 * s, 24 * s, DONKER);
  doos(svg, -34 * s, -28 * s, -22 * s, w + 68 * s, h + 56 * s, 22 * s, GRIJS);
  const blad = plat(svg, 0);
  el("rect", { x: 0, y: 0, width: w, height: h, fill: frees ? "#CFCCC4" : "#4A5058" }, blad);
  if (frees) for (let y = 30 * s; y < h; y += 55 * s) el("path", { d: `M0 ${y}h${w}`, stroke: "#A09D95", "stroke-width": 7 * s }, blad);
  else {
    const id = `raat-${m.id}`, p = el("pattern", { id, patternUnits: "userSpaceOnUse", width: 30 * s, height: 30 * s }, el("defs", {}, svg));
    el("circle", { cx: 15 * s, cy: 15 * s, r: 10.5 * s, fill: "#363B42" }, p);
    el("rect", { x: 0, y: 0, width: w, height: h, fill: `url(#${id})` }, blad);
  }
  // Werkstuk: bij de frees het ingestelde hout, bij de laser een plankje om het ontwerp heen.
  let plank = null;
  if (frees) plank = { x1: 0, y1: 0, x2: o.hout.w, y2: o.hout.h, dik: Math.max(o.hout.dikte, 8 * s) };
  else if (o.vormen.length) {
    const k = kaderVanVormen(o.vormen), r = 15 * s;
    plank = { x1: Math.max(0, k.x1 - r), y1: Math.max(0, k.y1 - r), x2: Math.min(w, k.x2 + r), y2: Math.min(h, k.y2 + r), dik: 9 * s };
  }
  if (plank && plank.x2 > plank.x1 && plank.y2 > plank.y1) {
    const { x1, x2, dik } = plank, voor = h - plank.y1, achter = h - plank.y2;
    vlakP([P(x1, voor, 0), P(x2, voor, 0), P(x2, voor, dik), P(x1, voor, dik)], frees ? "#A87A47" : "#C09A66", svg);
    vlakP([P(x2, achter, 0), P(x2, voor, 0), P(x2, voor, dik), P(x2, achter, dik)], frees ? "#87603A" : "#A07C4E", svg);
    const hout = houtPatroon(svg, `hout-${m.id}`, frees ? "eik" : "berk");
    el("rect", { x: x1, y: achter, width: x2 - x1, height: voor - achter, fill: hout }, plat(svg, dik));
    if (o.vormen.length) tekenWerk(el("g", { transform: `translate(0 ${h})` }, plat(svg, dik, "werk")), o);
  }
  // Brug: achterin geparkeerd tot de machine zijn plek meldt.
  const brug = el("g", { class: "brug" }, svg), z = (frees ? 92 : 66) * s, b = (frees ? 26 : 16) * s;
  doos(brug, -28 * s, -12 * s, 0, 18 * s, 24 * s, z, frees ? GRIJS : DONKER);
  doos(brug, -22 * s, -8 * s, z - b + 8 * s, w + 44 * s, 15 * s, b, frees ? ALU : DONKER);
  doos(brug, w + 10 * s, -12 * s, 0, 18 * s, 24 * s, z, frees ? GRIJS : DONKER);
  const kop = el("g", { class: "kop-blok" }, brug);
  if (frees) {
    doos(kop, -24 * s, 7 * s, z - 40 * s, 48 * s, 15 * s, 62 * s, GRIJS);
    doos(kop, -13 * s, 22 * s, z - 30 * s, 26 * s, 26 * s, 60 * s, DONKER);
    const [x, y] = P(0, 35 * s, z - 30 * s);
    el("path", { d: `M${x} ${y}v${30 * s}`, stroke: "#8D9299", "stroke-width": 6 * s }, kop);
  } else {
    doos(kop, -20 * s, 7 * s, z - 34 * s, 40 * s, 22 * s, 56 * s, ORANJE);
    const [x, y] = P(0, 24 * s, z - 34 * s), [, onder] = P(0, 24 * s, 10 * s);
    el("path", { d: `M${x} ${y}V${onder}`, stroke: "#FF6A13", "stroke-width": 3 * s }, kop);
    el("ellipse", { cx: x, cy: onder, rx: 6 * s, ry: 3.5 * s, fill: "#fff", stroke: "#FF6A13", "stroke-width": 2 * s }, kop);
  }
  svg.dataset.h = h; svg.dataset.w = w;
  zetBrug(svg, m, null);
}
// Verbonden: brug en kop op de echte plek. Anders achteraan geparkeerd.
export function zetBrug(svg, m, p) {
  const brug = svg.querySelector(".brug"); if (!brug) return;
  const klem = (n, max) => Math.min(max, Math.max(0, n));
  const [x, y] = p ? [klem(p[0], m.w), klem(p[1], m.h)] : [m.w * 0.82, m.h * 0.96];
  const plek = m.h - y; // in de tekening loopt y van achter naar voor
  brug.setAttribute("transform", `translate(${-plek * K} ${plek * 0.5})`);
  brug.querySelector(".kop-blok").setAttribute("transform", `translate(${x * K} ${x * 0.5})`);
}

let beurt = 0;
export function tekenMiniatuur(svg, o) {
  svg.replaceChildren();
  const frees = o.soort === "frees", leeg = !o.vormen.length;
  const k = frees ? { x1: 0, y1: 0, x2: o.hout.w, y2: o.hout.h } : leeg ? { x1: 0, y1: 0, x2: 100, y2: 75 } : kaderVanVormen(o.vormen);
  // Kader van 4 bij 3 met wat lucht eromheen.
  let w = (k.x2 - k.x1) * 1.16 + 2, h = (k.y2 - k.y1) * 1.16 + 2;
  if (w / h < 4 / 3) w = (h * 4) / 3; else h = (w * 3) / 4;
  const x = (k.x1 + k.x2) / 2 - w / 2, y = -(k.y1 + k.y2) / 2 - h / 2;
  svg.setAttribute("viewBox", `${x} ${y} ${w} ${h}`);
  const hout = houtPatroon(svg, `mini-hout-${++beurt}`, frees ? "eik" : "berk");
  el("rect", { x, y, width: w, height: h, fill: hout }, svg);
  tekenWerk(svg, o);
}
