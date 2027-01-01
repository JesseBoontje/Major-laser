// Van tekening en bewerkingen naar freesbanen en G-code. Maten in mm.
// X0 Y0 = hoek linksonder van het hout, Z0 = bovenkant van het hout.
import C from "./clipper.js";
import { wereldLijnen, kaderVan } from "./geo.js";
import { binnenEerst } from "./gcode.js";
import { veiligeKaart, frees3d, bodemVan, FIJNHEID } from "./bol.js";

const S = 1000, VEILIG = 5, DOOR = 0.2, HELLING = Math.tan((5 * Math.PI) / 180);
export const LIP = { breed: 5, hoog: 1.5, omDe: 100 };
const f = (n) => (Math.round(n * 1000) / 1000 + 0).toString();
const nl = (n) => String(Math.round(n * 100) / 100).replace(".", ",");

// ---------- Vlakken en verschuiven ----------
const naar = (p) => p.map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }));
const van = (p) => { const q = p.map((a) => [a.X / S, a.Y / S]); q.push(q[0]); return q; };
// Gesloten lijnen samen tot een vlak (even-oneven): buitenranden linksom, gaten rechtsom.
const vlakVan = (lijnen) => C.Clipper.SimplifyPolygons(lijnen.filter((l) => l.dicht && l.p.length > 2).map((l) => naar(l.p)), C.PolyFillType.pftEvenOdd);
function verschuif(vlak, d) {
  const co = new C.ClipperOffset(2, 5), uit = new C.Paths();
  co.AddPaths(vlak, C.JoinType.jtRound, C.EndType.etClosedPolygon);
  co.Execute(uit, d * S);
  return uit;
}
// Losse stukken: elk een buitenrand met zijn gaten.
function stukken(vlak) {
  const c = new C.Clipper(), boom = new C.PolyTree();
  c.AddPaths(vlak, C.PolyType.ptSubject, true);
  c.Execute(C.ClipType.ctUnion, boom, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero);
  return C.JS.PolyTreeToExPolygons(boom).map((e) => [e.outer, ...e.holes]);
}
const binnen = (x, y, vlak) => { let n = 0; for (const p of vlak) { const r = C.Clipper.PointInPolygon({ X: Math.round(x * S), Y: Math.round(y * S) }, p); if (r === -1) return true; n += r; } return n % 2 === 1; };

// ---------- Een gesloten baan, aan te lopen op afstand ----------
class Ring {
  constructor(p) {
    this.p = p; this.l = [0];
    for (let i = 1; i < p.length; i++) this.l.push(this.l[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    this.lengte = this.l.at(-1);
  }
  punt(s) {
    s = ((s % this.lengte) + this.lengte) % this.lengte;
    let a = 0, b = this.l.length - 1; while (b - a > 1) { const m = (a + b) >> 1; this.l[m] <= s ? (a = m) : (b = m); }
    const d = this.l[b] - this.l[a], t = d ? (s - this.l[a]) / d : 0;
    return [this.p[a][0] + (this.p[b][0] - this.p[a][0]) * t, this.p[a][1] + (this.p[b][1] - this.p[a][1]) * t];
  }
  // Dichtstbijzijnde plek op de baan.
  dichtbij(x, y) {
    let best = { d: Infinity, s: 0 };
    for (let i = 1; i < this.p.length; i++) {
      const [x1, y1] = this.p[i - 1], [x2, y2] = this.p[i], q = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      const t = q ? Math.max(0, Math.min(1, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / q)) : 0;
      const d = Math.hypot(x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1));
      if (d < best.d) best = { d, s: this.l[i - 1] + t * Math.sqrt(q) };
    }
    return best;
  }
  // Knikken en extra plekken tussen s0 en s1.
  plekken(s0, s1, extra = []) {
    const uit = [s0, s1], P = this.lengte;
    for (let k = Math.floor(s0 / P); k * P <= s1; k++) for (const a of [...this.l, ...extra]) { const s = k * P + a; if (s > s0 + 1e-6 && s < s1 - 1e-6) uit.push(s); }
    return uit.sort((a, b) => a - b).filter((s, i, r) => !i || s - r[i - 1] > 1e-6);
  }
}

// ---------- Bewegingen verzamelen ----------
class Baan {
  constructor(frees, machine, veilig = VEILIG) { this.veilig = veilig; this.b = []; this.starts = []; this.x = 0; this.y = 0; this.z = veilig; this.v = Math.min(frees.voeding, machine.vmax); this.in = Math.min(frees.insteek, machine.vmax); }
  zet(x, y, z, v) { if (Math.abs(x - this.x) < 5e-4 && Math.abs(y - this.y) < 5e-4 && Math.abs(z - this.z) < 5e-4) return; this.b.push({ x, y, z, v }); this.x = x; this.y = y; this.z = z; }
  omhoog() { this.zet(this.x, this.y, this.veilig, 0); }
  // Boven een plek komen en rustig zakken tot z (waar al gefreesd is, of de bovenkant).
  naar(x, y, z) { this.omhoog(); this.zet(x, y, this.veilig, 0); this.zet(x, y, Math.min(VEILIG, z + 0.5), 0); this.zet(x, y, z, this.in); }
  snij(x, y, z) { const recht = Math.hypot(x - this.x, y - this.y) < 5e-4; this.zet(x, y, z, recht && z < this.z ? this.in : this.v); }
  // Schuin zakken van z naar nz over de baan, daarna één volle ronde. Geeft de nieuwe plek terug.
  ronde(ring, s, z, nz, lip) {
    const extra = lip ? lip.randen : [], hoog = (q, zz) => { if (!lip) return zz; const m = ((q % ring.lengte) + ring.lengte) % ring.lengte; return lip.stukken.some(([a, b]) => m > a && m < b) ? Math.max(zz, lip.z) : zz; };
    const loop = (s0, s1, zf) => {
      const pl = ring.plekken(s0, s1, extra);
      for (let i = 1; i < pl.length; i++) {
        const mid = (pl[i - 1] + pl[i]) / 2, opLip = hoog(mid, -1e9) > -1e8, zz = (q) => (opLip ? Math.max(zf(q), lip.z) : zf(q));
        this.snij(...ring.punt(pl[i - 1]), zz(pl[i - 1])); this.snij(...ring.punt(pl[i]), zz(pl[i]));
      }
    };
    if (z > nz) { const L = ring.lengte < 2 ? 0 : (z - nz) / HELLING; if (L) loop(s, s + L, (q) => z - ((q - s) / L) * (z - nz)); else this.snij(this.x, this.y, nz); s += L; }
    loop(s, s + ring.lengte, () => nz);
    return s + ring.lengte;
  }
}
export const aantalStappen = (diep, gang) => Math.max(1, Math.ceil(diep / gang - 1e-6));
const lagen = (diep, gang) => { const n = aantalStappen(diep, gang); return Array.from({ length: n }, (_, i) => -(diep * (i + 1)) / n); };

function lippenVoor(ring, d, dikte) {
  const b = LIP.breed + d, n = Math.min(Math.max(ring.lengte < 60 ? 2 : 3, Math.round(ring.lengte / LIP.omDe)), Math.floor(ring.lengte / (2.5 * b)));
  if (n < 1) return null;
  const st = Array.from({ length: n }, (_, i) => {
    // Liefst op een recht stuk: schuif een beetje op tot de baan daar het rechtst is.
    const vak = ring.lengte / n, begin = i * vak + b / 2 + 0.1, eind = (i + 1) * vak - b / 2 - 0.1; let best = null;
    for (let q = 0; q <= 40; q++) {
      const m = begin + ((eind - begin) * q) / 40, [x1, y1] = ring.punt(m - b / 2), [x2, y2] = ring.punt(m + b / 2);
      const score = Math.hypot(x2 - x1, y2 - y1) - (0.01 * Math.abs(m - (i + 0.5) * vak)) / vak;
      if (!best || score > best.score) best = { score, m };
    }
    return [best.m - b / 2, best.m + b / 2];
  });
  return { stukken: st, randen: st.flat(), z: -dikte + Math.min(LIP.hoog, dikte / 2) };
}

// Een zelf gekozen startpunt staat opgeslagen ten opzichte van de vormen, zodat het meeschuift.
const gekozenStart = (op, i, anker) => (op.start?.[i] ? [anker.x1 + op.start[i][0], anker.y1 + op.start[i][1]] : null);
function contour(baan, ringen, diep, frees, lip, dikte, op, anker, vanaf = 0) {
  for (const [i, p] of ringen.entries()) {
    const r = new Ring(p), l = lip ? lippenVoor(r, frees.d, dikte) : null, eigen = gekozenStart(op, i, anker);
    let z = -vanaf, s = eigen ? r.dichtbij(...eigen).s : 0;
    const [x, y] = r.punt(s);
    baan.starts.push({ op: op.id, i, x, y, lipjes: l ? l.stukken.length : 0 });
    baan.naar(x, y, z);
    // Wat boven "vanaf" zit is al weg (rondom een bolle vorm): daar geen rondjes door de lucht.
    for (const nz of lagen(diep - vanaf, frees.gang).map((q) => q - vanaf)) { s = baan.ronde(r, s, z, nz, l); z = nz; }
    baan.omhoog();
  }
}
function openLijn(baan, p, diep, frees, op, i, anker) {
  // Een open lijn kan alleen aan een van de twee uiteinden beginnen.
  const eigen = gekozenStart(op, i, anker), ver = (q) => Math.hypot(q[0] - eigen[0], q[1] - eigen[1]);
  if (eigen && ver(p.at(-1)) < ver(p[0])) p = [...p].reverse();
  baan.starts.push({ op: op.id, i, x: p[0][0], y: p[0][1] });
  baan.naar(p[0][0], p[0][1], 0); let heen = true;
  for (const nz of lagen(diep, frees.gang)) { baan.snij(baan.x, baan.y, nz); for (const [x, y] of heen ? p : [...p].reverse()) baan.snij(x, y, nz); heen = !heen; }
  baan.omhoog();
}
// Kamer: per diepte van binnen naar buiten, de laatste ronde loopt langs de rand.
function kamer(baan, vlak, diep, frees) {
  const r = frees.d / 2, stap = frees.d * 0.45;
  for (const stuk of stukken(vlak)) {
    const rondes = [];
    for (let i = 0; ; i++) { const v = verschuif(stuk, -r - i * stap); if (!v.length) break; rondes.push(v.map((p) => new Ring(van(p).reverse()))); }
    if (!rondes.length) return false;
    const mag = verschuif(stuk, -r + 0.02);
    const vrij = (x1, y1, x2, y2) => { const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 0.2)); for (let i = 0; i <= n; i++) if (!binnen(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, mag)) return false; return true; };
    let z = 0;
    for (const nz of lagen(diep, frees.gang)) {
      let los = true;
      for (const ringen of [...rondes].reverse()) {
        const over = [...ringen];
        while (over.length) {
          over.sort((a, b) => a.dichtbij(baan.x, baan.y).d - b.dichtbij(baan.x, baan.y).d);
          const g = over.shift(), n = g.dichtbij(baan.x, baan.y), [x, y] = g.punt(n.s);
          if (!los && n.d <= frees.d && vrij(baan.x, baan.y, x, y)) { baan.snij(x, y, nz); baan.ronde(g, n.s, nz, nz); }
          else { baan.naar(x, y, z); baan.ronde(g, n.s, z, nz); los = false; }
        }
      }
      z = nz;
    }
    baan.omhoog();
  }
  return true;
}
function vlakken(baan, hout, diep, frees) {
  const n = Math.max(1, Math.ceil(hout.h / (frees.d * 0.6)));
  let z = 0;
  for (const nz of lagen(diep, frees.gang)) {
    baan.naar(0, 0, z); baan.snij(0, 0, nz);
    for (let i = 0; i <= n; i++) {
      const y = (hout.h * i) / n;
      baan.snij(baan.x, y, nz); baan.snij(baan.x > hout.w / 2 ? 0 : hout.w, y, nz);
    }
    z = nz; baan.omhoog();
  }
}
// Een ronde frees laat in een binnenhoek een boogje staan. Een klein hapje in de hoek maakt hem passend.
export function hoekHappen(vlak, r) {
  const uit = [];
  for (const p of vlak) for (let i = 0; i < p.length; i++) {
    const a = p[(i - 1 + p.length) % p.length], v = p[i], b = p[(i + 1) % p.length];
    const u = [a.X - v.X, a.Y - v.Y], w = [b.X - v.X, b.Y - v.Y], lu = Math.hypot(...u), lw = Math.hypot(...w);
    // Alleen echte hoeken (geen stukjes van een rondje) die in het materiaal steken.
    if (lu < S || lw < S) continue;
    const hoek = Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1]) / (lu * lw))));
    const links = (v.X - a.X) * (b.Y - v.Y) - (v.Y - a.Y) * (b.X - v.X) > 0;
    if (!links || hoek < Math.PI / 3 - 0.01 || hoek > (3 * Math.PI) / 4) continue;
    let h = [u[0] / lu + w[0] / lw, u[1] / lu + w[1] / lw]; const l = Math.hypot(...h); h = [h[0] / l, h[1] / l];
    const ver = r / Math.sin(hoek / 2);
    uit.push({ van: [v.X / S + h[0] * ver, v.Y / S + h[1] * ver], naar: [v.X / S + h[0] * r, v.Y / S + h[1] * r] });
  }
  return uit;
}
function happen(baan, lijst, diep, frees) {
  for (const { van: [x, y], naar: [x2, y2] } of lijst) {
    baan.naar(x, y, 0);
    for (const nz of lagen(diep, frees.gang)) { baan.snij(x, y, nz); baan.snij(x2, y2, nz); baan.snij(x, y, nz); }
    baan.omhoog();
  }
}
// Na de grote frees: alleen de hoeken en smalle stukken waar die niet kwam.
function restKamer(baan, op, vlak, diep, frees) {
  const R = op.rest / 2, r = frees.d / 2;
  const boolse = (soort, a, b) => { const c = new C.Clipper(), uit = new C.Paths(); c.AddPaths(a, C.PolyType.ptSubject, true); c.AddPaths(b, C.PolyType.ptClip, true); c.Execute(soort, uit, C.PolyFillType.pftNonZero, C.PolyFillType.pftNonZero); return uit; };
  const binnenwaarts = verschuif(vlak, -R);
  const gehad = binnenwaarts.length ? verschuif(binnenwaarts, R) : [];
  const over = boolse(C.ClipType.ctDifference, vlak, gehad).filter((p) => Math.abs(C.Clipper.Area(p)) > 0.02 * S * S || !C.Clipper.Orientation(p));
  if (over.length) {
    // Een stukje de al gefreesde ruimte in, zodat de kleine frees er goed bij kan.
    const gebied = boolse(C.ClipType.ctIntersection, verschuif(over, frees.d), vlak);
    for (const stuk of stukken(gebied)) if (verschuif(stuk, -r).length) kamer(baan, stuk, diep, frees);
  }
  if (op.hoeken) happen(baan, hoekHappen(vlak, r), diep, frees);
  return null;
}
function boor(baan, x, y, diep, frees) {
  baan.naar(x, y, 0); let z = 0;
  for (const nz of lagen(diep, frees.gang)) { if (z < 0) { baan.zet(x, y, 1, 0); baan.zet(x, y, z + 0.3, 0); } baan.zet(x, y, nz, baan.in); z = nz; }
  baan.omhoog();
}

// ---------- Hele taak ----------
export const SOORTEN = { contour: "Contour", kamer: "Kamer", boren: "Boren", vlakken: "Vlakken", vgroef: "V-groef", afschuinen: "Schuine rand", bol: "Bolle vorm" };
export const metVFrees = (op) => op.soort === "vgroef" || op.soort === "afschuinen";
const tanHalf = (frees) => Math.tan(((frees.punt / 2) * Math.PI) / 180);
// Een V-frees snijdt dieper naarmate de groef breder is. Bij een schuine rand telt de schuine kant zelf.
export const vDiepte = (op, frees) => (op.soort === "vgroef" ? op.breedte / 2 : op.breedte) / tanHalf(frees);
export const diepteVan = (op, hout) => (op.door ? hout.dikte + DOOR : op.diepte);

function planBewerking(baan, op, vormen, gekozen, hout, machine) {
  // Een bewerking mag in kleinere stappen dan het freesje aankan, nooit in grotere.
  const frees = op.gang > 0 && op.gang < gekozen.gang ? { ...gekozen, gang: op.gang } : gekozen;
  const vs = vormen.filter((v) => op.vormen.includes(v.id)), v = metVFrees(op), r = frees.d / 2;
  if (op.soort === "bol") return bolBewerking(baan, op, vs, frees, hout, machine);
  if (frees.bol) return "Een bolfrees is alleen voor een bolle vorm.";
  if (v && !frees.punt) return "Kies hiervoor een V-frees.";
  if (!v && frees.punt) return "Een V-frees is alleen voor V-groef en schuine rand.";
  if (v && !(op.breedte > 0)) return "Vul de breedte in.";
  const nodig = op.soort === "vgroef" ? op.breedte : 2 * op.breedte;
  if (v && nodig > frees.d + 1e-6) return `Te breed voor deze V-frees van ${nl(frees.d)} mm.`;
  const diep = v ? vDiepte(op, frees) : diepteVan(op, hout);
  if (op.soort === "vlakken") {
    if (!(diep > 0)) return "Vul een diepte in.";
    if (diep >= hout.dikte) return "Vlakken mag niet door het hout heen.";
    if (diep > frees.lengte) return `De frees snijdt maar ${nl(frees.lengte)} mm diep.`;
    if (hout.klem > 0) return "Vlakken gaat over het hele hout. Zet het vast met tape in plaats van klemmen en zet de klemhoogte op 0.";
    vlakken(baan, hout, diep, frees); return null;
  }
  if (!vs.length) return "Er zijn geen vormen meer gekozen.";
  if (!(diep > 0)) return "Vul een diepte in.";
  if ((v || !op.door) && diep > hout.dikte + 1e-6) return `${nl(diep)} mm is dieper dan het hout (${nl(hout.dikte)} mm).`;
  const vanaf = !v && op.soort === "contour" && op.kant === "buiten" ? op.vanaf || 0 : 0;
  if (diep - vanaf > frees.lengte) return `De frees snijdt maar ${nl(frees.lengte)} mm diep.`;
  if (diep + VEILIG > machine.z) return "Dit is dieper dan de machine kan.";
  const lijnen = vs.flatMap(wereldLijnen), anker = kaderVan(lijnen), dicht = lijnen.filter((l) => l.dicht && l.p.length > 2);
  if (v) {
    // De punt volgt de lijn zelf.
    for (const [i, l] of binnenEerst(lijnen).entries()) {
      if (!l.dicht) { openLijn(baan, l.p, diep, frees, op, i, anker); continue; }
      contour(baan, [l.p], diep, frees, false, hout.dikte, { id: op.id, start: op.start?.[i] && [op.start[i]] }, anker);
      baan.starts.at(-1).i = i;
    }
    return null;
  }
  if (op.soort === "contour" && op.kant === "op") {
    for (const [i, l] of binnenEerst(lijnen).entries()) {
      if (!l.dicht) { openLijn(baan, l.p, diep, frees, op, i, anker); continue; }
      contour(baan, [l.p], diep, frees, op.door && op.lipjes, hout.dikte, { id: op.id, start: op.start?.[i] && [op.start[i]] }, anker);
      baan.starts.at(-1).i = i;
    }
    return null;
  }
  if (dicht.length < lijnen.length) return "Deze vorm is niet gesloten. Kies Contour op de lijn.";
  if (op.soort === "boren") {
    for (const l of lijnen) {
      const k = kaderVan([l]), b = k.x2 - k.x1, h = k.y2 - k.y1, maat = Math.min(b, h);
      if (maat < frees.d - 0.15) return `Een gat van ${nl(maat)} mm is te klein voor een frees van ${nl(frees.d)} mm.`;
      if (Math.max(b, h) <= frees.d + 0.15) boor(baan, (k.x1 + k.x2) / 2, (k.y1 + k.y2) / 2, diep, frees);
      else if (!kamer(baan, vlakVan([l]), diep, frees)) boor(baan, (k.x1 + k.x2) / 2, (k.y1 + k.y2) / 2, diep, frees);
    }
    return null;
  }
  const vlak = vlakVan(lijnen);
  if (op.soort === "kamer") {
    if (op.rest) return restKamer(baan, op, vlak, diep, frees);
    if (!kamer(baan, vlak, diep, frees)) return `De frees van ${nl(frees.d)} mm past niet in deze vorm.`;
    if (op.hoeken) happen(baan, hoekHappen(vlak, r), diep, frees);
    return null;
  }
  // Past de frees in elk gat (buitenom) of in elke vorm (binnenom)?
  const buitenom = op.kant !== "binnen";
  for (const p of vlak) if (C.Clipper.Orientation(p) !== buitenom) { const q = C.Clipper.Orientation(p) ? p : [...p].reverse(); if (!verschuif([q], -r).length) return `De frees van ${nl(frees.d)} mm past niet in het kleinste gat.`; }
  const ringen = verschuif(vlak, buitenom ? r : -r).map(van);
  if (!ringen.length) return `De frees van ${nl(frees.d)} mm past niet in deze vorm.`;
  if (!buitenom) ringen.forEach((p) => p.reverse());
  // Hapjes eerst: daarna pas ligt het deel los.
  if (!buitenom && op.hoeken) happen(baan, hoekHappen(vlak, r), diep, frees);
  contour(baan, binnenEerst(ringen.map((p) => ({ dicht: true, p }))).map((l) => l.p), diep, frees, op.door && op.lipjes, hout.dikte, op, anker, vanaf);
  return null;
}

// Een 3D-model: het ligt in het kader van de bijbehorende vorm, het hoogste punt op de bovenkant van het hout.
export function bolMaat(op, vorm) {
  const k = kaderVan(wereldLijnen(vorm)), plek = { x: k.x1, y: k.y1, w: k.x2 - k.x1, h: k.y2 - k.y1 };
  return { plek, hoog: op.model.hoog * Math.min(plek.w / op.model.w, plek.h / op.model.h) };
}
function bolBewerking(baan, op, vs, frees, hout, machine) {
  if (!frees.bol) return "Kies hiervoor een bolfrees.";
  if (!op.model || !vs.length) return "Het model ontbreekt. Laad het bestand opnieuw in.";
  if (vs[0].rot) return "Draai het model niet op de tekening. Draai het bij het inladen.";
  const { plek, hoog } = bolMaat(op, vs[0]);
  if (hoog > hout.dikte + 0.05) return `Het model is ${nl(hoog)} mm hoog. Het hout moet minstens ${nl(hoog)} mm dik zijn.`;
  if (hoog > frees.lengte) return `Het model is ${nl(hoog)} mm hoog. Deze frees snijdt maar ${nl(frees.lengte)} mm diep.`;
  if (hoog + VEILIG > machine.z) return "Dit is dieper dan de machine kan.";
  if (plek.x < -0.01 || plek.y < -0.01 || plek.x + plek.w > hout.w + 0.01 || plek.y + plek.h > hout.h + 0.01) return "Het model ligt buiten het hout.";
  const k = veiligeKaart(op.model, plek, hout, frees.d / 2);
  baan.starts.push({ op: op.id, i: 0, x: k.x1, y: k.y1 });
  frees3d(baan, k, frees, (FIJNHEID[op.fijnheid] || FIJNHEID.normaal).stap);
  return null;
}

// Uitsnijden na een bolle vorm: rondom is het hout al bijna weg, dus pas onderaan beginnen.
// De marge van een halve bolfrees houdt rekening met de afronding onder in de hoek.
function naBol(op, werk, vormen, hout, frezen) {
  if (op.soort !== "contour" || op.kant !== "buiten") return op;
  const bol = werk.slice(0, werk.indexOf(op)).find((o) => o.soort === "bol" && o.model && op.vormen.length === 1 && o.vormen[0] === op.vormen[0]);
  const vorm = bol && vormen.find((v) => v.id === bol.vormen[0]), frees = bol && frezen.find((x) => x.id === bol.frees);
  if (!vorm || !frees) return op;
  const straal = frees.d / 2, bodem = bodemVan(bolMaat(bol, vorm).hoog, hout.dikte, straal);
  return { ...op, vanaf: Math.max(0, bodem - straal - 0.5) };
}

// Geeft { rondes: [{ frees, bewegingen, regels, proef, tijdSec, kader }], fouten: { bewerkingId: tekst }, fout }.
// Een ronde = alles wat na elkaar met dezelfde frees kan.
// Vrije hoogte boven het hout: boven de hoogste klem uit.
export const veiligeHoogte = (hout) => Math.max(VEILIG, hout.klem > 0 ? hout.klem + VEILIG : 0);
export function maakFreesplan({ vormen, bewerkingen, hout, frezen, machine }) {
  const rondes = [], fouten = {}, veilig = veiligeHoogte(hout);
  let nu = null;
  // "Eerst grof" is twee stappen na elkaar: de grote frees ruimt leeg, de kleine doet de hoeken.
  const werk = bewerkingen.filter((o) => o.aan !== false).flatMap((o) => (o.soort === "kamer" && o.grof && o.grof !== o.frees
    ? [{ ...o, frees: o.grof, hoeken: false }, { ...o, rest: frezen.find((x) => x.id === o.grof)?.d, eindfrees: true }]
    : [o]));
  for (const op of werk) {
    if (fouten[op.id]) continue;
    const frees = frezen.find((x) => x.id === op.frees);
    if (!frees) { fouten[op.id] = "Kies een frees."; continue; }
    if (op.eindfrees && !(op.rest > frees.d)) { fouten[op.id] = "De grove frees moet dikker zijn dan de fijne."; continue; }
    const nieuw = !nu || nu.frees.id !== frees.id, ronde = nieuw ? { frees, baan: new Baan(frees, machine, veilig), ops: [] } : nu;
    const n = ronde.baan.b.length, fout = planBewerking(ronde.baan, naBol(op, werk, vormen, hout, frezen), vormen, frees, hout, machine);
    if (fout) { fouten[op.id] = fout; ronde.baan.b.length = n; continue; }
    // Niets te doen (de grote frees kwam overal): geen lege ronde.
    if (ronde.baan.b.length === n) continue;
    ronde.ops.push(op); if (nieuw) rondes.push((nu = ronde));
  }
  let fout = Object.keys(fouten).length ? "Een bewerking klopt nog niet. Kijk bij Bewerkingen." : null;
  for (const r of rondes) {
    r.bewegingen = r.baan.b; r.starts = r.baan.starts; delete r.baan;
    const k = kaderVan([{ p: r.bewegingen.map((b) => [b.x, b.y]) }]); r.kader = k;
    const w = Math.max(k.x2, 0) - Math.min(k.x1, 0), h = Math.max(k.y2, 0) - Math.min(k.y1, 0);
    if (!fout && (w > machine.w || h > machine.h)) fout = `De frees moet ${nl(w)} × ${nl(h)} mm kunnen bewegen. Je machine kan ${nl(machine.w)} × ${nl(machine.h)} mm.`;
    if (!fout && (k.x1 < -r.frees.d - 0.01 || k.y1 < -r.frees.d - 0.01 || k.x2 > hout.w + r.frees.d + 0.01 || k.y2 > hout.h + r.frees.d + 0.01)) fout = "De tekening ligt buiten het hout.";
    const toeren = Math.min(r.frees.toeren, machine.smax), kop = ["G21", "G90", "G94", "G17"];
    r.regels = [...kop, `G0 Z${veilig}`, `M3 S${toeren}`, "G4 P4"]; r.tijdSec = 4;
    let x = 0, y = 0, z = veilig, v = null;
    for (const b of r.bewegingen) {
      let s = b.v ? "G1" : "G0";
      if (f(b.x) !== f(x)) s += ` X${f(b.x)}`; if (f(b.y) !== f(y)) s += ` Y${f(b.y)}`; if (f(b.z) !== f(z)) s += ` Z${f(b.z)}`;
      if (b.v && b.v !== v) { s += ` F${Math.round(b.v)}`; v = b.v; }
      if (s.length > 2) r.regels.push(s);
      r.tijdSec += (Math.hypot(b.x - x, b.y - y, b.z - z) / (b.v || machine.vmax)) * 60; x = b.x; y = b.y; z = b.z;
    }
    r.regels.push(`G0 Z${veilig}`, "M5", "G0 X0 Y0"); r.tijdSec = Math.round(r.tijdSec);
    r.proef = [...kop, "M5", `G0 Z${veilig}`, `G0 X${f(k.x1)} Y${f(k.y1)}`, ...[[k.x2, k.y1], [k.x2, k.y2], [k.x1, k.y2], [k.x1, k.y1]].map(([a, b], i) => `G1 X${f(a)} Y${f(b)}${i ? "" : " F" + Math.min(1000, machine.vmax)}`), "G0 X0 Y0"];
  }
  const diepst = Math.max(0, ...rondes.flatMap((r) => r.bewegingen.map((b) => -b.z)));
  if (!fout && diepst + veilig > machine.z) fout = `Met deze klemhoogte moet de frees ${nl(diepst + veilig)} mm op en neer. Je machine kan ${nl(machine.z)} mm.`;
  // Na het vlakken is de bovenkant gezakt: Z moet opnieuw op nul. Daarom nooit samen met ander werk.
  const aan = bewerkingen.filter((o) => o.aan !== false);
  if (aan.some((o) => o.soort === "vlakken") && aan.some((o) => o.soort !== "vlakken")) fout = "Vlakken doe je apart. Zet de andere bewerkingen uit, vlak het hout, zet Z opnieuw op nul en zet daarna vlakken uit.";
  return { rondes, fouten, fout, tijdSec: rondes.reduce((a, r) => a + r.tijdSec, 0) };
}

// ---------- Simulatie: hoe diep is elk stukje hout weggefreesd? ----------
export function simuleer(rondes, hout, res = 0.5) {
  res = Math.max(res, Math.max(hout.w, hout.h) / 900);
  const kol = Math.ceil(hout.w / res), rij = Math.ceil(hout.h / res), diep = new Float32Array(kol * rij);
  for (const { frees, bewegingen } of rondes) {
    const r = frees.d / 2, helling = frees.punt ? 1 / tanHalf(frees) : 0, stempel = (x, y, z) => {
      const j1 = Math.max(0, Math.floor((y - r) / res)), j2 = Math.min(rij - 1, Math.ceil((y + r) / res)), i1 = Math.max(0, Math.floor((x - r) / res)), i2 = Math.min(kol - 1, Math.ceil((x + r) / res));
      for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) {
        const q = ((i + 0.5) * res - x) ** 2 + ((j + 0.5) * res - y) ** 2; if (q > r * r) continue;
        const zz = helling ? z + Math.sqrt(q) * helling : frees.bol ? z + r - Math.sqrt(r * r - q) : z; if (zz < diep[j * kol + i]) diep[j * kol + i] = zz;
      }
    };
    let x = 0, y = 0, z = VEILIG;
    for (const b of rondes.length ? bewegingen : []) {
      if (b.z < 0 || z < 0) { const n = Math.max(1, Math.ceil(Math.hypot(b.x - x, b.y - y) / (res / 2))); for (let i = 0; i <= n; i++) { const t = i / n, zz = z + (b.z - z) * t; if (zz < 0) stempel(x + (b.x - x) * t, y + (b.y - y) * t, zz); } }
      x = b.x; y = b.y; z = b.z;
    }
  }
  return { kol, rij, res, diep };
}
