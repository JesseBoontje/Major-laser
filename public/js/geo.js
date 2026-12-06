// Vormen en meetkunde. Alle maten in mm. Y omhoog (oorsprong linksonder), net als de laser.

export const uid = () => Math.random().toString(36).slice(2, 10);

// Een vorm: { id, type: 'rect'|'ellipse'|'pad', laag, x, y, w, h, rot, (pad: lijnen, ow, oh) }
// x,y = linksonder van het (ongedraaide) kader. rot in graden, linksom, rond het midden.

export function nieuweRechthoek(laag, x, y, w = 50, h = 30) {
  return { id: uid(), type: "rect", laag, x, y, w, h, rot: 0 };
}
export function nieuweCirkel(laag, x, y, d = 40) {
  return { id: uid(), type: "ellipse", laag, x, y, w: d, h: d, rot: 0 };
}
// Pad uit geïmporteerde lijnen (in mm, Y omhoog). Normaliseert naar linksonder = 0,0.
export function nieuwPad(laag, lijnen, naam) {
  const b = kaderVan(lijnen);
  const ow = Math.max(b.x2 - b.x1, 0.001), oh = Math.max(b.y2 - b.y1, 0.001);
  const genormaliseerd = lijnen.map((l) => ({ dicht: l.dicht, p: l.p.map(([x, y]) => [x - b.x1, y - b.y1]) }));
  return { id: uid(), type: "pad", laag, naam, x: 0, y: 0, w: ow, h: oh, ow, oh, rot: 0, lijnen: genormaliseerd };
}

// Lokale lijnen van een vorm (0..w, 0..h), vóór draaien en verplaatsen.
function lokaleLijnen(v) {
  if (v.type === "rect" || v.type === "foto") return [{ dicht: true, p: [[0, 0], [v.w, 0], [v.w, v.h], [0, v.h], [0, 0]] }];
  if (v.type === "ellipse") {
    const rx = v.w / 2, ry = v.h / 2;
    const n = Math.max(48, Math.min(720, Math.ceil(Math.PI * (rx + ry) / 0.5)));
    const p = [];
    for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; p.push([rx + rx * Math.cos(a), ry + ry * Math.sin(a)]); }
    return [{ dicht: true, p }];
  }
  const sx = v.w / v.ow, sy = v.h / v.oh;
  return v.lijnen.map((l) => ({ dicht: l.dicht, p: l.p.map(([x, y]) => [x * sx, y * sy]) }));
}

// Punt binnen de vorm (0..w, 0..h) naar werkgebied-coördinaten (met draaiing).
export function naarWereld(v) {
  const cx = v.w / 2, cy = v.h / 2, a = (v.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return (x, y) => { const dx = x - cx, dy = y - cy; return [v.x + cx + dx * c - dy * s, v.y + cy + dx * s + dy * c]; };
}

// Wereldlijnen: geschaald, gedraaid rond het midden, verplaatst.
export function wereldLijnen(v) {
  const cx = v.w / 2, cy = v.h / 2, a = (v.rot * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  return lokaleLijnen(v).map((l) => ({
    dicht: l.dicht,
    p: l.p.map(([x, y]) => { const dx = x - cx, dy = y - cy; return [v.x + cx + dx * c - dy * s, v.y + cy + dx * s + dy * c]; }),
  }));
}

export function kaderVan(lijnen) {
  let x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
  for (const l of lijnen) for (const [x, y] of l.p) { if (x < x1) x1 = x; if (y < y1) y1 = y; if (x > x2) x2 = x; if (y > y2) y2 = y; }
  return { x1, y1, x2, y2 };
}
export function kaderVanVormen(vormen) { return kaderVan(vormen.flatMap(wereldLijnen)); }

// 9 vastpunten: 0..8, rij voor rij van boven naar onder, links naar rechts.
export function vastpunt(k, i) {
  const kol = i % 3, rij = Math.floor(i / 3);
  return [k.x1 + ((k.x2 - k.x1) * kol) / 2, k.y2 - ((k.y2 - k.y1) * rij) / 2];
}

// ---------- SVG inlezen ----------
// Geeft lijnen in mm met Y omhoog.
export function leesSvg(tekst) {
  const doc = new DOMParser().parseFromString(tekst, "image/svg+xml");
  const svg = doc.documentElement;
  if (!svg || svg.nodeName.toLowerCase() !== "svg") throw new Error("Dit is geen geldig SVG-bestand.");
  const vb = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  const eenheid = (w) => {
    const m = /^([\d.]+)\s*(mm|cm|in|pt|px)?$/.exec((w || "").trim());
    if (!m) return null;
    const f = { mm: 1, cm: 10, in: 25.4, pt: 25.4 / 72, px: 25.4 / 96, undefined: 25.4 / 96 }[m[2]];
    return parseFloat(m[1]) * f;
  };
  const breedteMm = eenheid(svg.getAttribute("width"));
  let schaal = 25.4 / 96;
  if (vb.length === 4 && vb[2] > 0 && breedteMm) schaal = breedteMm / vb[2];
  else if (vb.length === 4 && vb[2] > 0 && !svg.getAttribute("width")) schaal = 25.4 / 96;

  const lijnen = [];
  const loop = (el, m) => {
    if (el.nodeType !== 1) return;
    const naam = el.nodeName.toLowerCase();
    if (["defs", "clippath", "mask", "symbol", "style", "title", "metadata", "pattern"].includes(naam)) return;
    if (el.getAttribute("display") === "none") return;
    const mm = vermenigvuldig(m, leesTransform(el.getAttribute("transform")));
    let ls = [];
    const g = (a) => parseFloat(el.getAttribute(a) || 0);
    if (naam === "path") ls = padNaarLijnen(el.getAttribute("d") || "");
    else if (naam === "rect") { const x = g("x"), y = g("y"), w = g("width"), h = g("height"); ls = [{ dicht: true, p: [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]] }]; }
    else if (naam === "circle" || naam === "ellipse") {
      const cx = g("cx"), cy = g("cy"), rx = naam === "circle" ? g("r") : g("rx"), ry = naam === "circle" ? g("r") : g("ry");
      const p = []; for (let i = 0; i <= 96; i++) { const a = (i / 96) * 2 * Math.PI; p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
      ls = [{ dicht: true, p }];
    } else if (naam === "line") ls = [{ dicht: false, p: [[g("x1"), g("y1")], [g("x2"), g("y2")]] }];
    else if (naam === "polyline" || naam === "polygon") {
      const n = (el.getAttribute("points") || "").trim().split(/[\s,]+/).map(Number); const p = [];
      for (let i = 0; i + 1 < n.length; i += 2) p.push([n[i], n[i + 1]]);
      if (naam === "polygon" && p.length) p.push(p[0]);
      ls = [{ dicht: naam === "polygon", p }];
    }
    for (const l of ls) if (l.p.length > 1) lijnen.push({ dicht: l.dicht, p: l.p.map((pt) => pasToe(mm, pt)) });
    for (const k of el.children) loop(k, mm);
  };
  const begin = vb.length === 4 ? [1, 0, 0, 1, -vb[0], -vb[1]] : [1, 0, 0, 1, 0, 0];
  for (const k of svg.children) loop(k, begin);
  if (!lijnen.length) throw new Error("Geen lijnen gevonden in dit bestand.");
  // SVG heeft Y omlaag: spiegelen naar Y omhoog en naar mm.
  return lijnen.map((l) => ({ dicht: l.dicht, p: l.p.map(([x, y]) => [x * schaal, -y * schaal]) }));
}

function vermenigvuldig(a, b) {
  return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
}
const pasToe = (m, [x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
function leesTransform(t) {
  let m = [1, 0, 0, 1, 0, 0];
  if (!t) return m;
  const re = /(matrix|translate|scale|rotate|skewX|skewY)\s*\(([^)]*)\)/g; let r;
  while ((r = re.exec(t))) {
    const a = r[2].trim().split(/[\s,]+/).map(Number); let n;
    if (r[1] === "matrix") n = a;
    else if (r[1] === "translate") n = [1, 0, 0, 1, a[0], a[1] || 0];
    else if (r[1] === "scale") n = [a[0], 0, 0, a[1] ?? a[0], 0, 0];
    else if (r[1] === "rotate") {
      const h = (a[0] * Math.PI) / 180, c = Math.cos(h), s = Math.sin(h);
      n = [c, s, -s, c, 0, 0];
      if (a.length === 3) n = vermenigvuldig(vermenigvuldig([1, 0, 0, 1, a[1], a[2]], n), [1, 0, 0, 1, -a[1], -a[2]]);
    } else if (r[1] === "skewX") n = [1, 0, Math.tan((a[0] * Math.PI) / 180), 1, 0, 0];
    else n = [1, Math.tan((a[0] * Math.PI) / 180), 0, 1, 0, 0];
    m = vermenigvuldig(m, n);
  }
  return m;
}

// SVG-pad (d) naar lijnen. Bochten worden in korte stukjes verdeeld.
export function padNaarLijnen(d) {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  const lijnen = []; let huidig = null, i = 0, cmd = "", x = 0, y = 0, sx = 0, sy = 0, lcx = 0, lcy = 0, lq = null;
  const getal = () => parseFloat(tokens[i++]);
  const naar = (nx, ny) => { huidig.p.push([nx, ny]); x = nx; y = ny; };
  const bezier = (pts) => {
    const n = 16;
    for (let k = 1; k <= n; k++) {
      const t = k / n, u = 1 - t;
      if (pts.length === 4) naar(u*u*u*pts[0][0] + 3*u*u*t*pts[1][0] + 3*u*t*t*pts[2][0] + t*t*t*pts[3][0], u*u*u*pts[0][1] + 3*u*u*t*pts[1][1] + 3*u*t*t*pts[2][1] + t*t*t*pts[3][1]);
      else naar(u*u*pts[0][0] + 2*u*t*pts[1][0] + t*t*pts[2][0], u*u*pts[0][1] + 2*u*t*pts[1][1] + t*t*pts[2][1]);
    }
  };
  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase(), C = cmd.toUpperCase();
    const ox = rel ? x : 0, oy = rel ? y : 0;
    if (C === "M") { const nx = getal() + ox, ny = getal() + oy; huidig = { dicht: false, p: [[nx, ny]] }; lijnen.push(huidig); x = sx = nx; y = sy = ny; cmd = rel ? "l" : "L"; lq = null; continue; }
    if (!huidig) { huidig = { dicht: false, p: [[x, y]] }; lijnen.push(huidig); }
    if (C === "Z") { naar(sx, sy); huidig.dicht = true; huidig = null; lq = null; continue; }
    if (C === "L") naar(getal() + ox, getal() + oy);
    else if (C === "H") naar(getal() + ox, y);
    else if (C === "V") naar(x, getal() + oy);
    else if (C === "C") { const p1 = [getal() + ox, getal() + oy], p2 = [getal() + ox, getal() + oy], p3 = [getal() + ox, getal() + oy]; bezier([[x, y], p1, p2, p3]); lcx = p2[0]; lcy = p2[1]; lq = "c"; continue; }
    else if (C === "S") { const p1 = lq === "c" ? [2 * x - lcx, 2 * y - lcy] : [x, y]; const p2 = [getal() + ox, getal() + oy], p3 = [getal() + ox, getal() + oy]; bezier([[x, y], p1, p2, p3]); lcx = p2[0]; lcy = p2[1]; lq = "c"; continue; }
    else if (C === "Q") { const p1 = [getal() + ox, getal() + oy], p2 = [getal() + ox, getal() + oy]; bezier([[x, y], p1, p2]); lcx = p1[0]; lcy = p1[1]; lq = "q"; continue; }
    else if (C === "T") { const p1 = lq === "q" ? [2 * x - lcx, 2 * y - lcy] : [x, y]; const p2 = [getal() + ox, getal() + oy]; bezier([[x, y], p1, p2]); lcx = p1[0]; lcy = p1[1]; lq = "q"; continue; }
    else if (C === "A") { const rx = getal(), ry = getal(), rotx = getal(), fa = getal(), fs = getal(); const nx = getal() + ox, ny = getal() + oy; boog(x, y, rx, ry, rotx, fa, fs, nx, ny, naar); }
    else { i++; continue; }
    lq = null;
  }
  return lijnen;
}
function boog(x1, y1, rx, ry, rotGraden, fa, fs, x2, y2, naar) {
  if (rx === 0 || ry === 0) return naar(x2, y2);
  rx = Math.abs(rx); ry = Math.abs(ry);
  const phi = (rotGraden * Math.PI) / 180, c = Math.cos(phi), s = Math.sin(phi);
  const dx = (x1 - x2) / 2, dy = (y1 - y2) / 2, x1p = c * dx + s * dy, y1p = -s * dx + c * dy;
  const lam = (x1p * x1p) / (rx * rx) + (y1p * y1p) / (ry * ry);
  if (lam > 1) { rx *= Math.sqrt(lam); ry *= Math.sqrt(lam); }
  const num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p, den = rx * rx * y1p * y1p + ry * ry * x1p * x1p;
  let co = Math.sqrt(Math.max(0, num / den)); if (fa === fs) co = -co;
  const cxp = (co * rx * y1p) / ry, cyp = (-co * ry * x1p) / rx;
  const cx = c * cxp - s * cyp + (x1 + x2) / 2, cy = s * cxp + c * cyp + (y1 + y2) / 2;
  const hoek = (ux, uy, vx, vy) => Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
  const t1 = hoek(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry);
  let dt = hoek((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry);
  if (!fs && dt > 0) dt -= 2 * Math.PI; else if (fs && dt < 0) dt += 2 * Math.PI;
  const n = Math.max(4, Math.ceil(Math.abs(dt) / (Math.PI / 24)));
  for (let k = 1; k <= n; k++) { const t = t1 + (dt * k) / n; naar(cx + rx * Math.cos(t) * c - ry * Math.sin(t) * s, cy + rx * Math.cos(t) * s + ry * Math.sin(t) * c); }
}

// ---------- Eenvoudig lijnlettertype (voor de proefkaart: cijfers en tekens) ----------
const LETTERS = {
  "0": [[[0,0],[0.6,0],[0.6,1],[0,1],[0,0]]],
  "1": [[[0.12,0.8],[0.3,1],[0.3,0]], [[0.1,0],[0.5,0]]],
  "2": [[[0,1],[0.6,1],[0.6,0.5],[0,0.5],[0,0],[0.6,0]]],
  "3": [[[0,1],[0.6,1],[0.6,0],[0,0]], [[0.1,0.5],[0.6,0.5]]],
  "4": [[[0,1],[0,0.45],[0.6,0.45]], [[0.45,0.75],[0.45,0]]],
  "5": [[[0.6,1],[0,1],[0,0.5],[0.6,0.5],[0.6,0],[0,0]]],
  "6": [[[0.6,1],[0,1],[0,0],[0.6,0],[0.6,0.5],[0,0.5]]],
  "7": [[[0,1],[0.6,1],[0.2,0]]],
  "8": [[[0,0],[0.6,0],[0.6,1],[0,1],[0,0]], [[0,0.5],[0.6,0.5]]],
  "9": [[[0,0],[0.6,0],[0.6,1],[0,1],[0,0.5],[0.6,0.5]]],
  "%": [[[0,0],[0.6,1]], [[0,0.78],[0.18,0.78],[0.18,1],[0,1],[0,0.78]], [[0.42,0],[0.6,0],[0.6,0.22],[0.42,0.22],[0.42,0]]],
  "#": [[[0.15,0],[0.25,1]], [[0.38,0],[0.48,1]], [[0,0.33],[0.6,0.33]], [[0,0.66],[0.6,0.66]]],
  ",": [[[0.3,0.12],[0.22,-0.1]]],
  ".": [[[0.25,0],[0.32,0],[0.32,0.07],[0.25,0.07],[0.25,0]]],
  "-": [[[0.1,0.5],[0.5,0.5]]],
  "×": [[[0.1,0.15],[0.5,0.6]], [[0.5,0.15],[0.1,0.6]]],
  "S": [[[0.6,1],[0,1],[0,0.5],[0.6,0.5],[0.6,0],[0,0]]],
  "P": [[[0,0],[0,1],[0.6,1],[0.6,0.5],[0,0.5]]],
  "V": [[[0,1],[0.3,0],[0.6,1]]],
};
// Tekst als open lijnen. Hoogte in mm, linksonder op 0,0.
export function lijnTekst(tekst, hoogte) {
  const lijnen = []; let x = 0;
  for (const ch of String(tekst)) {
    const g = LETTERS[ch];
    if (g) for (const l of g) lijnen.push({ dicht: false, p: l.map(([a, b]) => [(x + a) * hoogte, b * hoogte]) });
    x += ch === " " ? 0.6 : 0.85;
  }
  return lijnen;
}
