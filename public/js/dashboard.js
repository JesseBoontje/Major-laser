// Tekeningen voor het dashboard: de machine van boven, met het echte ontwerp op schaal, en miniaturen.
import { wereldLijnen, kaderVanVormen } from "./geo.js";

const NS = "http://www.w3.org/2000/svg";
const el = (naam, attrs, ouder) => { const n = document.createElementNS(NS, naam); for (const k in attrs) n.setAttribute(k, attrs[k]); ouder?.appendChild(n); return n; };
const pad = (lijnen) => lijnen.map((l) => "M" + l.p.map(([x, y]) => `${x.toFixed(2)},${(-y).toFixed(2)}`).join("L") + (l.dicht ? "Z" : "")).join("");
const HOUT = "#E2C89E", KAMER = "#B98A52", INKT = "#23272D";

function tekenWerk(g, o) {
  if (o.soort === "frees") {
    el("rect", { x: 0, y: -o.hout.h, width: o.hout.w, height: o.hout.h, fill: HOUT, stroke: "#A98555" }, g);
    for (const v of o.vormen) {
      const ops = (o.bewerkingen || []).filter((b) => b.aan !== false && b.vormen.includes(v.id)), kamer = ops.some((b) => b.soort === "kamer"), gat = ops.some((b) => b.soort === "boren");
      el("path", { d: pad(wereldLijnen(v)), fill: gat ? INKT : kamer ? KAMER : "none", "fill-rule": "evenodd", stroke: INKT }, g);
    }
    return;
  }
  for (const laag of o.lagen) {
    if (laag.aan === false) continue;
    for (const v of o.vormen.filter((x) => x.laag === laag.id)) {
      if (v.type === "foto" && !v.fotoInst?.uitsnede) el("image", { href: v.foto, x: v.x, y: -(v.y + v.h), width: v.w, height: v.h, preserveAspectRatio: "none", transform: `rotate(${-v.rot} ${v.x + v.w / 2} ${-(v.y + v.h / 2)})` }, g);
      const vul = v.type !== "foto" && laag.modus !== "lijn";
      el("path", { d: pad(wereldLijnen(v)), fill: vul ? laag.kleur : "none", "fill-opacity": 0.3, "fill-rule": "evenodd", stroke: laag.kleur }, g);
    }
  }
}

// Bovenaanzicht. `maat` is het grootste werkgebied van beide machines, zodat ze op dezelfde schaal staan.
export function tekenMachine(svg, { machine: m, ontwerp: o, maat }) {
  const { w, h } = m, frees = m.id === "frees", over = (maat.w - w) / 2;
  svg.replaceChildren();
  svg.setAttribute("viewBox", `${-40 - over} ${-maat.h - 84} ${maat.w + 80} ${maat.h + 110}`);
  svg.setAttribute("aria-label", `${m.naam} van boven${o.vormen.length ? ` met ${o.naam}` : ", leeg"}`);
  const staal = { fill: "#CFCDC6", stroke: INKT };
  el("rect", { x: -30, y: -h - 80, width: w + 60, height: 14, ...staal }, svg);
  el("rect", { x: -30, y: 8, width: w + 60, height: 14, ...staal }, svg);
  el("rect", { x: -36, y: -h - 80, width: 18, height: h + 102, ...staal }, svg);
  el("rect", { x: w + 18, y: -h - 80, width: 18, height: h + 102, ...staal }, svg);
  el("rect", { x: 0, y: -h, width: w, height: h, fill: frees ? "#E9E7E1" : "#FFFFFF", stroke: INKT }, svg);
  // Laser: raster per 50 mm. Frees: de T-gleuven van het bed.
  const lijnen = el("g", { stroke: frees ? "#BDBAB2" : "#DEDBD4", class: frees ? "gleuf" : "" }, svg);
  for (let y = frees ? 25 : 50; y < h; y += 50) el("line", { x1: 0, y1: -y, x2: w, y2: -y }, lijnen);
  if (!frees) for (let x = 50; x < w; x += 50) el("line", { x1: x, y1: 0, x2: x, y2: -h }, lijnen);
  if (o.vormen.length) tekenWerk(el("g", {}, svg), o);
  const brug = el("g", { class: "brug" }, svg);
  el("rect", { x: -40, y: -12, width: w + 80, height: 24, fill: INKT }, brug);
  const kop = el("g", { class: "kop-blok" }, brug);
  if (frees) { el("rect", { x: -27, y: -27, width: 54, height: 54, ...staal }, kop); el("circle", { cx: 0, cy: 0, r: 16, fill: INKT }, kop); }
  else el("rect", { x: -18, y: -24, width: 36, height: 48, fill: "#FF6A13", stroke: INKT }, kop);
  zetBrug(svg, m, null);
}
// Verbonden: brug en kop op de echte plek. Anders achteraan geparkeerd.
export function zetBrug(svg, m, p) {
  const brug = svg.querySelector(".brug"); if (!brug) return;
  const klem = (n, max) => Math.min(max, Math.max(0, n));
  const [x, y] = p ? [klem(p[0], m.w), klem(p[1], m.h)] : [m.w - 40, m.h + 40];
  brug.setAttribute("transform", `translate(0 ${-y})`);
  brug.querySelector(".kop-blok").setAttribute("transform", `translate(${x} 0)`);
}

export function tekenMiniatuur(svg, o) {
  svg.replaceChildren();
  const k = o.soort === "frees" ? { x1: 0, y1: 0, x2: o.hout.w, y2: o.hout.h } : kaderVanVormen(o.vormen);
  const m = Math.max(k.x2 - k.x1, k.y2 - k.y1) * 0.06 + 1;
  svg.setAttribute("viewBox", `${k.x1 - m} ${-k.y2 - m} ${k.x2 - k.x1 + 2 * m} ${k.y2 - k.y1 + 2 * m}`);
  tekenWerk(svg, o);
}
