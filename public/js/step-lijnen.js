// Van een 3D-model naar gewone lijnen, van bovenaf gezien: buitenrand, gaten en kamers met hun diepte.
import C from "./clipper.js";
import { naarNul } from "./nulpunt.js";

const S = 1000;
const afronden = (v) => Math.round(v * 1000) / 1000;

// Alle punten in de maten van het gekozen nulpunt.
export function gedraaid(deel, stand) {
  const uit = new Float64Array(deel.punten.length);
  for (let i = 0; i < uit.length; i += 3) uit.set(naarNul([deel.punten[i], deel.punten[i + 1], deel.punten[i + 2]], stand), i);
  return uit;
}
function normaal(p, a, b, c) {
  const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2];
  const vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2];
  const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], l = Math.hypot(...n) || 1;
  return n.map((x) => x / l);
}
const naarPad = (p, idx) => idx.map((i) => ({ X: Math.round(p[i * 3] * S), Y: Math.round(p[i * 3 + 1] * S) }));

// Randen die twee driehoeken delen vallen tegen elkaar weg; wat overblijft zijn de omtrekken.
// Zo hoeft niet elke driehoek apart samengevoegd te worden: een bol model heeft er tienduizenden.
export function omtrekken(driehoeken) {
  const punt = new Map(), randen = new Map();
  const sleutel = (q) => { const k = q.X + "," + q.Y; if (!punt.has(k)) punt.set(k, q); return k; };
  for (const [a, b, c] of driehoeken) {
    const opp = (b.X - a.X) * (c.Y - a.Y) - (b.Y - a.Y) * (c.X - a.X);
    if (!opp) continue;
    const k = (opp > 0 ? [a, b, c] : [a, c, b]).map(sleutel);
    for (let i = 0; i < 3; i++) {
      const van = k[i], naar = k[(i + 1) % 3], terug = randen.get(naar);
      const t = terug ? terug.indexOf(van) : -1;
      if (t >= 0) terug.splice(t, 1);
      else if (randen.has(van)) randen.get(van).push(naar);
      else randen.set(van, [naar]);
    }
  }
  const uit = [];
  for (const [begin, naar] of randen) {
    while (naar.length) {
      const pad = [punt.get(begin)];
      for (let nu = naar.pop(); nu !== begin; nu = randen.get(nu).pop()) pad.push(punt.get(nu));
      uit.push(pad);
    }
  }
  return uit;
}
// Driehoeken samenvoegen tot een vlak (boom: buitenranden met gaten).
function samen(driehoeken) {
  const c = new C.Clipper(), eerste = new C.Paths();
  c.AddPaths(omtrekken(driehoeken), C.PolyType.ptSubject, true);
  c.Execute(C.ClipType.ctUnion, eerste, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  // Haarscheurtjes tussen driehoeken dichten.
  const verschuif = (paden, d) => { const o = new C.ClipperOffset(2, 0.25), u = new C.Paths(); o.AddPaths(paden, C.JoinType.jtMiter, C.EndType.etClosedPolygon); o.Execute(u, d); return u; };
  const dicht = verschuif(verschuif(eerste, 1), -1);
  const c2 = new C.Clipper(), boom = new C.PolyTree();
  c2.AddPaths(dicht, C.PolyType.ptSubject, true);
  c2.Execute(C.ClipType.ctUnion, boom, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  return C.JS.PolyTreeToExPolygons(boom);
}
function alsLijn(pad) {
  const p = C.Clipper.CleanPolygon(pad, 1.5).map((q) => [q.X / S, q.Y / S]);
  p.push(p[0]);
  return cirkelVan(p) || { dicht: true, p };
}
// Is dit een cirkel? Dan er een echte van maken.
export function cirkelVan(p) {
  if (p.length < 17) return null;
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rs = p.map((q) => Math.hypot(q[0] - cx, q[1] - cy)), r = Math.max(...rs);
  if (r < 0.2 || rs.some((x) => r - x > 0.02 + r * 0.001)) return null;
  for (let i = 1; i < p.length; i++) if (Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]) > r * 0.6) return null;
  const n = Math.max(48, Math.min(720, Math.ceil(2 * Math.PI * r / 0.5)));
  const q = Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos((i / n) * 2 * Math.PI), cy + r * Math.sin((i / n) * 2 * Math.PI)]);
  q[n] = q[0];
  return { dicht: true, p: q, cirkel: { x: afronden(cx), y: afronden(cy), d: afronden(2 * r) } };
}

// delen: uit leesStep. stand: nulpunt en assen. Geeft { dikte, boven, buiten: [lijn], gaten: [lijn], kamers: [{ diepte, lijnen }] }.
export function bovenaanzicht(delen, stand) {
  const alle = [], vlak = new Map();
  let zmin = Infinity, zmax = -Infinity;
  for (const deel of delen) {
    const p = gedraaid(deel, stand);
    for (let i = 2; i < p.length; i += 3) { zmin = Math.min(zmin, p[i]); zmax = Math.max(zmax, p[i]); }
    for (const [eerste, laatste] of deel.vlakken) {
      const dr = [];
      let plat = true, z = null;
      for (let t = eerste; t <= laatste; t++) {
        const [a, b, c] = [deel.index[t * 3], deel.index[t * 3 + 1], deel.index[t * 3 + 2]];
        const n = normaal(p, a, b, c);
        const hoogtes = [a, b, c].map((i) => p[i * 3 + 2]);
        if (n[2] > 0.001) alle.push(naarPad(p, [a, b, c]));
        if (n[2] < 0.9999) plat = false;
        else { z ??= hoogtes[0]; dr.push(naarPad(p, [a, b, c])); }
      }
      if (plat && dr.length) { const k = afronden(z); vlak.set(k, [...(vlak.get(k) || []), ...dr]); }
    }
  }
  const omtrek = samen(alle);
  const buiten = omtrek.map((e) => alsLijn(e.outer)), gaten = omtrek.flatMap((e) => e.holes.map(alsLijn));
  const kamers = [];
  for (const [z, dr] of [...vlak].sort((a, b) => b[0] - a[0])) {
    const diepte = afronden(zmax - z);
    if (diepte < 0.005) continue;
    for (const e of samen(dr)) kamers.push({ diepte, lijnen: [alsLijn(e.outer), ...e.holes.map(alsLijn)] });
  }
  return { dikte: afronden(zmax - zmin), boven: afronden(zmax), buiten, gaten, kamers };
}
