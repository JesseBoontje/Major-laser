// Bolle vormen (3D) frezen met een bolfrees. Maten in mm.
// Een model wordt bewaard als hoogtekaart: per vakje hoe diep het oppervlak onder het hoogste punt ligt.
// Zo past het in het ontwerp en kan elk apparaat het openen zonder het 3D-bestand.

const LEEG = 65535; // vakje zonder model (in honderdsten mm kan een echte diepte dit nooit halen)
export const TOESLAG = 0.5; // wat bij het voorfrezen blijft staan voor de laatste gang
export const RAND = 8; // zoveel mm rond het model wordt mee weggefreesd
export const FIJNHEID = { snel: { naam: "Snel", stap: 1.5 }, normaal: { naam: "Normaal", stap: 0.8 }, fijn: { naam: "Fijn", stap: 0.4 } };

// ---------- Bewaren ----------
export function pak(diep) {
  const b = new Uint8Array(diep.length * 2);
  diep.forEach((v, i) => { const q = v < 0 ? LEEG : Math.min(LEEG - 1, Math.round(v * 100)); b[2 * i] = q & 255; b[2 * i + 1] = q >> 8; });
  let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}
const uitgepakt = new Map();
export function uitpak(model) {
  let uit = uitgepakt.get(model.data);
  if (!uit) {
    const s = atob(model.data); uit = new Float32Array(s.length / 2);
    for (let i = 0; i < uit.length; i++) { const q = s.charCodeAt(2 * i) | (s.charCodeAt(2 * i + 1) << 8); uit[i] = q === LEEG ? -1 : q / 100; }
    if (uitgepakt.size > 4) uitgepakt.clear();
    uitgepakt.set(model.data, uit);
  }
  return uit;
}

// ---------- Van driehoeken naar hoogtekaart ----------
// driehoeken: reeks punten [x,y,z, x,y,z, x,y,z, ...] in freesmaten (Z omhoog).
export function hoogtekaart(driehoeken) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < driehoeken.length; i++) { const k = i % 3; if (driehoeken[i] < min[k]) min[k] = driehoeken[i]; if (driehoeken[i] > max[k]) max[k] = driehoeken[i]; }
  const w = max[0] - min[0], h = max[1] - min[1], hoog = max[2] - min[2];
  if (!(w > 0.5 && h > 0.5 && hoog > 0.2)) throw new Error("Dit model is plat of leeg.");
  if (hoog > 600) throw new Error("Dit model is te hoog om te frezen.");
  const res = Math.max(0.35, Math.max(w, h) / 600);
  const kol = Math.ceil(w / res) + 1, rij = Math.ceil(h / res) + 1, z = new Float32Array(kol * rij).fill(-Infinity);
  const zet = (i, j, v) => { if (i >= 0 && j >= 0 && i < kol && j < rij && v > z[j * kol + i]) z[j * kol + i] = v; };
  let onder = false;
  const randen = [];
  for (let t = 0; t + 8 < driehoeken.length; t += 9) {
    const a = [0, 1, 2].map((k) => driehoeken[t + k] - min[k]), b = [0, 1, 2].map((k) => driehoeken[t + 3 + k] - min[k]), c = [0, 1, 2].map((k) => driehoeken[t + 6 + k] - min[k]);
    const opp = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    // Een vlak dat naar beneden kijkt en niet de bodem is: daar kan de frees niet onder komen.
    if (opp < -0.5 && Math.min(a[2], b[2], c[2]) > 0.6) onder = true;
    randen.push([a, b], [b, c], [c, a]);
    if (Math.abs(opp) < 1e-9) continue;
    const i1 = Math.ceil(Math.min(a[0], b[0], c[0]) / res), i2 = Math.floor(Math.max(a[0], b[0], c[0]) / res);
    const j1 = Math.ceil(Math.min(a[1], b[1], c[1]) / res), j2 = Math.floor(Math.max(a[1], b[1], c[1]) / res);
    for (let j = j1; j <= j2; j++) for (let i = i1; i <= i2; i++) {
      const x = i * res, y = j * res;
      const u = ((b[0] - x) * (c[1] - y) - (b[1] - y) * (c[0] - x)) / opp, v = ((c[0] - x) * (a[1] - y) - (c[1] - y) * (a[0] - x)) / opp;
      if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
      zet(i, j, u * a[2] + v * b[2] + (1 - u - v) * c[2]);
    }
  }
  // Vakjes die nog leeg zijn krijgen de rand die erdoor loopt: zo vallen ook dunne stukken niet weg.
  const vol = Uint8Array.from(z, (v) => (v === -Infinity ? 0 : 1));
  for (const [p, q] of randen) {
    const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / (res / 2)));
    for (let s = 0; s <= n; s++) {
      const i = Math.round((p[0] + ((q[0] - p[0]) * s) / n) / res), j = Math.round((p[1] + ((q[1] - p[1]) * s) / n) / res);
      if (!vol[j * kol + i]) zet(i, j, p[2] + ((q[2] - p[2]) * s) / n);
    }
  }
  const diep = Float32Array.from(z, (v) => (v === -Infinity ? -1 : Math.max(0, hoog - v)));
  const rond = (v) => Math.round(v * 1000) / 1000;
  return { model: { w: rond(w), h: rond(h), hoog: rond(hoog), res, kol, rij, data: pak(diep) }, onder };
}

// ---------- Een model uit eenvoudige vormpjes (zo maakt Claude een bolle vorm) ----------
export function uitVormpjes({ vormpjes, basis = 0 }) {
  const vakken = vormpjes.map((s) => s.soort === "ellips"
    ? [s.cx - Math.max(s.rx, s.ry), s.cy - Math.max(s.rx, s.ry), s.cx + Math.max(s.rx, s.ry), s.cy + Math.max(s.rx, s.ry)]
    : [Math.min(s.x1 - s.r1, s.x2 - s.r2), Math.min(s.y1 - s.r1, s.y2 - s.r2), Math.max(s.x1 + s.r1, s.x2 + s.r2), Math.max(s.y1 + s.r1, s.y2 + s.r2)]);
  const x1 = Math.min(...vakken.map((v) => v[0])), y1 = Math.min(...vakken.map((v) => v[1])), x2 = Math.max(...vakken.map((v) => v[2])), y2 = Math.max(...vakken.map((v) => v[3]));
  if (!(x2 - x1 <= 1000 && y2 - y1 <= 1000)) throw new Error("Deze vorm is te groot.");
  const res = Math.max(0.35, Math.max(x2 - x1, y2 - y1) / 600), kol = Math.ceil((x2 - x1) / res) + 1, rij = Math.ceil((y2 - y1) / res) + 1;
  const z = new Float32Array(kol * rij).fill(-1);
  vormpjes.forEach((s, n) => {
    const [a1, b1, a2, b2] = vakken[n];
    for (let j = Math.max(0, Math.floor((b1 - y1) / res)); j <= Math.min(rij - 1, Math.ceil((b2 - y1) / res)); j++) for (let i = Math.max(0, Math.floor((a1 - x1) / res)); i <= Math.min(kol - 1, Math.ceil((a2 - x1) / res)); i++) {
      const x = x1 + i * res, y = y1 + j * res;
      let q, hoog;
      if (s.soort === "ellips") {
        const a = (s.draai * Math.PI) / 180, u = (x - s.cx) * Math.cos(a) + (y - s.cy) * Math.sin(a), v = -(x - s.cx) * Math.sin(a) + (y - s.cy) * Math.cos(a);
        q = (u / s.rx) ** 2 + (v / s.ry) ** 2; hoog = s.hoogte;
      } else {
        const dx = s.x2 - s.x1, dy = s.y2 - s.y1, L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - s.x1) * dx + (y - s.y1) * dy) / L)) : 0;
        q = (Math.hypot(x - s.x1 - t * dx, y - s.y1 - t * dy) / (s.r1 + (s.r2 - s.r1) * t)) ** 2; hoog = s.h1 + (s.h2 - s.h1) * t;
      }
      if (q <= 1) z[j * kol + i] = Math.max(z[j * kol + i], basis + hoog * Math.sqrt(1 - q));
    }
  });
  let top = 0, i1 = kol, i2 = -1, j1 = rij, j2 = -1;
  for (let j = 0; j < rij; j++) for (let i = 0; i < kol; i++) if (z[j * kol + i] >= 0) { top = Math.max(top, z[j * kol + i]); i1 = Math.min(i1, i); i2 = Math.max(i2, i); j1 = Math.min(j1, j); j2 = Math.max(j2, j); }
  if (i2 - i1 < 2 || j2 - j1 < 2) throw new Error("Deze vorm is te klein.");
  const k = i2 - i1 + 1, r = j2 - j1 + 1, diep = new Float32Array(k * r).fill(-1);
  for (let j = 0; j < r; j++) for (let i = 0; i < k; i++) { const v = z[(j + j1) * kol + i + i1]; if (v >= 0) diep[j * k + i] = top - v; }
  const rond = (v) => Math.round(v * 1000) / 1000;
  return { model: { w: rond((k - 1) * res), h: rond((r - 1) * res), hoog: rond(top), res, kol: k, rij: r, data: pak(diep) }, x: rond(x1 + i1 * res), y: rond(y1 + j1 * res) };
}

// Hoe diep wordt rondom het model weggefreesd? Zo mogelijk een halve freesdikte onder het model
// (anders blijft er een ronde voet staan), maar altijd 1 mm hout overhouden zodat het deel niet losschiet.
export const bodemVan = (hoog, dikte, straal) => Math.min(hoog + straal, dikte - 1);

// ---------- Waar mag de punt van de bolfrees komen? ----------
// Rooster over het stuk hout dat bewerkt wordt. opp = hoogte van het model (0 = bovenkant hout, negatief = dieper),
// punt = de laagste veilige stand van de punt van de frees boven elk roosterpunt.
export function veiligeKaart(model, plek, hout, straal) {
  const sx = plek.w / model.w, sy = plek.h / model.h, sz = Math.min(sx, sy), hoog = model.hoog * sz;
  const bodem = bodemVan(hoog, hout.dikte, straal);
  const x1 = Math.max(0, plek.x - RAND), y1 = Math.max(0, plek.y - RAND), x2 = Math.min(hout.w, plek.x + plek.w + RAND), y2 = Math.min(hout.h, plek.y + plek.h + RAND);
  const res = Math.max(0.35, model.res, Math.max(x2 - x1, y2 - y1) / 700);
  const kol = Math.floor((x2 - x1) / res) + 1, rij = Math.floor((y2 - y1) / res) + 1, opp = new Float32Array(kol * rij).fill(-bodem);
  const bron = uitpak(model), mx = model.res * sx, my = model.res * sy;
  for (let j = 0; j < rij; j++) for (let i = 0; i < kol; i++) {
    const u = (x1 + i * res - plek.x) / mx, v = (y1 + j * res - plek.y) / my;
    // Tussen de vakjes eromheen; aan de rand van het model telt het hoogste vakje.
    const a = Math.floor(u + 1e-6), b = Math.floor(v + 1e-6), fu = Math.max(0, u - a), fv = Math.max(0, v - b);
    let som = 0, gewicht = 0, hoogste = -Infinity, mist = false;
    for (const [da, db, g] of [[0, 0, (1 - fu) * (1 - fv)], [1, 0, fu * (1 - fv)], [0, 1, (1 - fu) * fv], [1, 1, fu * fv]]) {
      if (g < 1e-3) continue;
      const x = a + da, y = b + db, d = x < 0 || y < 0 || x >= model.kol || y >= model.rij ? -1 : bron[y * model.kol + x];
      if (d < 0) { mist = true; continue; }
      som += -d * sz * g; gewicht += g; hoogste = Math.max(hoogste, -d * sz);
    }
    if (gewicht) opp[j * kol + i] = Math.max(-bodem, mist ? hoogste : som / gewicht);
  }
  const n = Math.ceil(straal / res) + 1, tik = [];
  for (let b = -n; b <= n; b++) for (let a = -n; a <= n; a++) {
    const d = Math.max(0, Math.hypot(a, b) * res - res * 0.5);
    if (d < straal) tik.push([a, b, Math.sqrt(straal * straal - d * d) - straal]);
  }
  tik.sort((p, q) => q[2] - p[2]);
  let top = -bodem; for (const v of opp) if (v > top) top = v;
  const punt = new Float32Array(kol * rij);
  for (let j = 0; j < rij; j++) for (let i = 0; i < kol; i++) {
    let best = -bodem;
    for (const [a, b, dz] of tik) {
      if (top + dz <= best) break;
      const x = i + a, y = j + b;
      if (x < 0 || y < 0 || x >= kol || y >= rij) continue;
      const z = opp[y * kol + x] + dz; if (z > best) best = z;
    }
    punt[j * kol + i] = best;
  }
  return { x1, y1, res, kol, rij, opp, punt, hoog, bodem };
}

// Rijen over de breedte met tussenafstand stap; de laatste rij ligt altijd op de rand.
function rijen(k, stap) {
  const s = Math.max(1, Math.floor(stap / k.res + 1e-6)), uit = [];
  for (let j = 0; j < k.rij - 1; j += s) uit.push(j);
  uit.push(k.rij - 1);
  return uit;
}
// Punten die (bijna) op een rechte lijn liggen weglaten. Nooit meer dan 0,02 mm onder de berekende weg.
function dunner(p) {
  if (p.length < 3) return p;
  const uit = [p[0]]; let a = 0;
  for (let b = 2; b <= p.length; b++) {
    let recht = b < p.length;
    for (let m = a + 1; recht && m < b; m++) {
      const [x1, y1, z1] = p[a], [x2, y2, z2] = p[b], [x, y, z] = p[m], L = (x2 - x1) ** 2 + (y2 - y1) ** 2;
      const t = L ? ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / L : 0;
      const afw = z1 + (z2 - z1) * t - z, zij = Math.hypot(x - x1 - (x2 - x1) * t, y - y1 - (y2 - y1) * t);
      recht = zij < 0.005 && afw > -0.02 && afw < 0.02;
    }
    if (!recht) { uit.push(p[b - 1]); a = b - 1; }
  }
  return uit;
}

// Eerst in lagen het meeste hout weg, daarna één keer nauwkeurig over de vorm.
export function frees3d(baan, k, frees, stap) {
  const X = (i) => k.x1 + i * k.res, Y = (j) => k.y1 + j * k.res;
  const lagen = Math.max(1, Math.ceil(k.bodem / frees.gang - 1e-6));
  let vorige = 0;
  for (let n = 1; n <= lagen; n++) {
    const laag = -(k.bodem * n) / lagen; let heen = true;
    for (const j of rijen(k, frees.d * 0.55)) {
      const doel = (i) => k.punt[j * k.kol + i] + TOESLAG, stukken = [];
      let s = null;
      for (let i = 0; i <= k.kol; i++) {
        const werk = i < k.kol && vorige - doel(i) > 0.05;
        if (werk && s === null) s = i;
        if (!werk && s !== null) { stukken.push([s, i - 1]); s = null; }
      }
      if (!stukken.length) continue;
      if (!heen) stukken.reverse();
      for (const [a, b] of stukken) {
        const p = [];
        for (let i = a; i <= b; i++) p.push([X(i), Y(j), Math.max(laag, doel(i))]);
        if (!heen) p.reverse();
        const q = dunner(p);
        baan.naar(q[0][0], q[0][1], vorige); baan.snij(...q[0]);
        for (const punt of q.slice(1)) baan.snij(...punt);
        baan.omhoog();
      }
      heen = !heen;
    }
    vorige = laag;
  }
  // Nauwkeurige gang: heen en terug, in één doorlopende weg.
  const p = []; let heen = true, vorigeRij = null;
  for (const j of rijen(k, stap)) {
    const i0 = heen ? 0 : k.kol - 1;
    if (vorigeRij !== null) for (let m = vorigeRij + 1; m < j; m++) p.push([X(i0), Y(m), k.punt[m * k.kol + i0]]);
    for (let s = 0; s < k.kol; s++) { const i = heen ? s : k.kol - 1 - s; p.push([X(i), Y(j), k.punt[j * k.kol + i]]); }
    vorigeRij = j; heen = !heen;
  }
  const q = dunner(p);
  baan.naar(q[0][0], q[0][1], 0); baan.snij(...q[0]);
  for (const punt of q.slice(1)) baan.snij(...punt);
  baan.omhoog();
}
