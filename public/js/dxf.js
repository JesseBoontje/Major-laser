// DXF inlezen (ASCII). Geeft lijnen in mm: [{ dicht, p: [[x,y],...] }], Y omhoog.
const EENHEID = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000 };

export function leesDxf(tekst) {
  if (tekst.startsWith("AutoCAD Binary")) throw new Error("Dit is een binair DXF-bestand. Bewaar het als ASCII-DXF.");
  const r = tekst.split(/\r\n|\n|\r/);
  const paren = [];
  for (let i = 0; i + 1 < r.length; i += 2) paren.push([parseInt(r[i], 10), r[i + 1].trim()]);
  // Opdelen in losse objecten (elke code 0 begint er een).
  let sectie = null, naam = null, blok = null, schaal = 1;
  const blokken = {}, dingen = [];
  let nu = null;
  const sluit = () => { if (!nu) return; if (sectie === "ENTITIES") dingen.push(nu); else if (blok) blok.dingen.push(nu); nu = null; };
  for (let i = 0; i < paren.length; i++) {
    const [c, v] = paren[i];
    if (c === 0) {
      sluit();
      if (v === "SECTION") { sectie = paren[i + 1]?.[1]; i++; continue; }
      if (v === "ENDSEC") { sectie = null; continue; }
      if (v === "BLOCK") { blok = { basis: [0, 0], dingen: [] }; naam = null; continue; }
      if (v === "ENDBLK") { blok = null; continue; }
      if (sectie === "ENTITIES" || (sectie === "BLOCKS" && blok)) nu = { type: v, w: [] };
      continue;
    }
    if (sectie === "HEADER" && c === 9 && v === "$INSUNITS") schaal = EENHEID[+paren[i + 1]?.[1]] || 1;
    if (nu) nu.w.push([c, v]);
    else if (blok) { if (c === 2 && !naam) { naam = v; blokken[v] = blok; } if (c === 10) blok.basis[0] = +v; if (c === 20) blok.basis[1] = +v; }
  }
  sluit();
  const lijnen = [];
  maak(dingen, blokken, ([x, y]) => [x, y], lijnen, 0);
  for (const l of lijnen) l.p = l.p.map(([x, y]) => [x * schaal, y * schaal]);
  const ketens = aaneen(lijnen);
  if (!ketens.length) throw new Error("In dit DXF-bestand staan geen lijnen die te snijden zijn.");
  return ketens;
}

const eerste = (d, code, std = 0) => { const q = d.w.find(([c]) => c === code); return q ? +q[1] : std; };
function boog(cx, cy, r, a0, a1) {
  let d = a1 - a0; while (d <= 1e-9) d += 2 * Math.PI;
  const n = Math.max(2, Math.ceil(d / Math.min(0.15, 2 * Math.acos(Math.max(0, 1 - 0.01 / Math.max(r, 0.011))))));
  return Array.from({ length: n + 1 }, (_, i) => [cx + r * Math.cos(a0 + (d * i) / n), cy + r * Math.sin(a0 + (d * i) / n)]);
}
// Stuk tussen twee hoekpunten met een bulge (boog).
function bulge(p, q, b) {
  if (!b) return [q];
  const hoek = 4 * Math.atan(b), dx = q[0] - p[0], dy = q[1] - p[1], koorde = Math.hypot(dx, dy);
  if (koorde < 1e-9) return [q];
  const r = koorde / (2 * Math.sin(hoek / 2)), m = r * Math.cos(hoek / 2);
  const cx = (p[0] + q[0]) / 2 - (dy / koorde) * m, cy = (p[1] + q[1]) / 2 + (dx / koorde) * m;
  const a0 = Math.atan2(p[1] - cy, p[0] - cx), n = Math.max(2, Math.ceil(Math.abs(hoek) / 0.1));
  const uit = Array.from({ length: n }, (_, i) => { const a = a0 + (hoek * (i + 1)) / n; return [cx + Math.abs(r) * Math.cos(a), cy + Math.abs(r) * Math.sin(a)]; });
  uit[n - 1] = q;
  return uit;
}
function polylijn(hoeken, dicht) {
  if (hoeken.length < 2) return null;
  const p = [hoeken[0].p], n = hoeken.length;
  for (let i = 0; i < (dicht ? n : n - 1); i++) p.push(...bulge(hoeken[i].p, hoeken[(i + 1) % n].p, hoeken[i].b));
  return { dicht, p };
}
// Spline met De Boor.
function spline(d) {
  const graad = eerste(d, 71, 3), knopen = d.w.filter(([c]) => c === 40).map(([, v]) => +v);
  const punten = [], fit = [];
  let x = null, fx = null;
  for (const [c, v] of d.w) { if (c === 10) x = +v; if (c === 20) punten.push([x, +v]); if (c === 11) fx = +v; if (c === 21) fit.push([fx, +v]); }
  if (punten.length <= graad || knopen.length < punten.length + graad + 1) return fit.length > 1 ? fit : punten;
  const uit = [], t0 = knopen[graad], t1 = knopen[punten.length], n = Math.max(32, punten.length * 12);
  for (let i = 0; i <= n; i++) {
    const t = i === n ? t1 - 1e-9 : t0 + ((t1 - t0) * i) / n;
    let k = graad; while (k < punten.length - 1 && t >= knopen[k + 1]) k++;
    const q = Array.from({ length: graad + 1 }, (_, j) => [...punten[j + k - graad]]);
    for (let r = 1; r <= graad; r++) for (let j = graad; j >= r; j--) {
      const a = knopen[j + k - graad], b = knopen[j + 1 + k - r], u = b === a ? 0 : (t - a) / (b - a);
      q[j] = [(1 - u) * q[j - 1][0] + u * q[j][0], (1 - u) * q[j - 1][1] + u * q[j][1]];
    }
    uit.push(q[graad]);
  }
  return uit;
}
function maak(dingen, blokken, plaats, uit, diep) {
  const zet = (l) => { if (l && l.p.length > 1) uit.push({ dicht: l.dicht, p: l.p.map(plaats) }); };
  for (let i = 0; i < dingen.length; i++) {
    const d = dingen[i];
    if (d.type === "LINE") zet({ dicht: false, p: [[eerste(d, 10), eerste(d, 20)], [eerste(d, 11), eerste(d, 21)]] });
    else if (d.type === "CIRCLE" || d.type === "ARC") {
      const spiegel = eerste(d, 230, 1) < 0 ? -1 : 1;
      const vol = d.type === "CIRCLE";
      const p = boog(eerste(d, 10), eerste(d, 20), eerste(d, 40), vol ? 0 : (eerste(d, 50) * Math.PI) / 180, vol ? 2 * Math.PI : (eerste(d, 51) * Math.PI) / 180);
      if (vol) p[p.length - 1] = p[0];
      zet({ dicht: vol, p: p.map(([x, y]) => [x * spiegel, y]) });
    } else if (d.type === "ELLIPSE") {
      const cx = eerste(d, 10), cy = eerste(d, 20), mx = eerste(d, 11), my = eerste(d, 21), v = eerste(d, 40, 1);
      let a0 = eerste(d, 41, 0), a1 = eerste(d, 42, 2 * Math.PI); while (a1 <= a0 + 1e-9) a1 += 2 * Math.PI;
      const vol = a1 - a0 > 2 * Math.PI - 1e-4, n = 180;
      const p = Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n, c = Math.cos(a), s = Math.sin(a) * v; return [cx + mx * c - my * s, cy + my * c + mx * s]; });
      if (vol) p[n] = p[0];
      zet({ dicht: vol, p });
    } else if (d.type === "LWPOLYLINE") {
      const h = [];
      for (const [c, v] of d.w) { if (c === 10) h.push({ p: [+v, 0], b: 0 }); else if (c === 20 && h.length) h[h.length - 1].p[1] = +v; else if (c === 42 && h.length) h[h.length - 1].b = +v; }
      zet(polylijn(h, !!(eerste(d, 70) & 1)));
    } else if (d.type === "POLYLINE") {
      const h = [];
      while (dingen[i + 1]?.type === "VERTEX") { const q = dingen[++i]; h.push({ p: [eerste(q, 10), eerste(q, 20)], b: eerste(q, 42) }); }
      zet(polylijn(h, !!(eerste(d, 70) & 1)));
    } else if (d.type === "SPLINE") {
      const p = spline(d);
      zet({ dicht: !!(eerste(d, 70) & 1), p });
    } else if (d.type === "INSERT" && diep < 8) {
      const naam = d.w.find(([c]) => c === 2)?.[1], blok = blokken[naam];
      if (!blok) continue;
      const x = eerste(d, 10), y = eerste(d, 20), sx = eerste(d, 41, 1), sy = eerste(d, 42, 1), a = (eerste(d, 50) * Math.PI) / 180;
      const c = Math.cos(a), s = Math.sin(a);
      maak(blok.dingen, blokken, (q) => { const dx = (q[0] - blok.basis[0]) * sx, dy = (q[1] - blok.basis[1]) * sy; return plaats([x + dx * c - dy * s, y + dx * s + dy * c]); }, uit, diep + 1);
    }
  }
}
// Losse stukken die op elkaar aansluiten samenvoegen tot ketens.
function aaneen(lijnen, tol = 0.01) {
  const uit = lijnen.filter((l) => l.dicht), open = lijnen.filter((l) => !l.dicht);
  const bij = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) <= tol;
  while (open.length) {
    let p = [...open.shift().p];
    for (let gevonden = true; gevonden && !(p.length > 2 && bij(p[0], p[p.length - 1])); ) {
      gevonden = false;
      for (let i = 0; i < open.length; i++) {
        const q = open[i].p, eind = p[p.length - 1], begin = p[0];
        if (bij(eind, q[0])) p.push(...q.slice(1));
        else if (bij(eind, q[q.length - 1])) p.push(...[...q].reverse().slice(1));
        else if (bij(begin, q[q.length - 1])) p.unshift(...q.slice(0, -1));
        else if (bij(begin, q[0])) p.unshift(...[...q].reverse().slice(0, -1));
        else continue;
        open.splice(i, 1); gevonden = true; break;
      }
    }
    const dicht = p.length > 2 && bij(p[0], p[p.length - 1]);
    if (dicht) p[p.length - 1] = p[0];
    uit.push({ dicht, p });
  }
  return uit;
}
