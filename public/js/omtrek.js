// Onderdelen herkennen in een zwart-witbeeld: omtrekken zoeken (marching squares),
// vereenvoudigen en gaten bij het juiste deel zetten.
// Invoer: { kolommen, rijen, waarden } met waarde 1 = donker. Uitvoer: delen [{ lijnen: [{dicht, p:[[x,y]...]}] }] in pixels (y omlaag).

// Per celgeval de randstukken, met het donker steeds aan dezelfde kant.
// Randen: 0 boven, 1 rechts, 2 onder, 3 links.
const TABEL = { 1: [[3, 2]], 2: [[2, 1]], 3: [[3, 1]], 4: [[1, 0]], 5: [[3, 2], [1, 0]], 6: [[2, 0]], 7: [[3, 0]],
  8: [[0, 3]], 9: [[0, 2]], 10: [[0, 3], [2, 1]], 11: [[0, 1]], 12: [[1, 3]], 13: [[1, 2]], 14: [[2, 3]] };
const RAND = [[1, 0], [2, 1], [1, 2], [0, 1]]; // in halve pixels binnen de cel

export function zoekOmtrekken({ kolommen: W, rijen: H, waarden }, { minOppervlak = 6, tolerantie = 0.7 } = {}) {
  const PW = W + 2, PH = H + 2, g = new Uint8Array(PW * PH);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) g[(y + 1) * PW + x + 1] = waarden[y * W + x] >= 0.5 ? 1 : 0;
  const start = new Map(), stukken = [];
  const sleutel = (x, y) => y * (PW * 2 + 2) + x;
  for (let y = 0; y < PH - 1; y++) for (let x = 0; x < PW - 1; x++) {
    const i = g[y * PW + x] * 8 + g[y * PW + x + 1] * 4 + g[(y + 1) * PW + x + 1] * 2 + g[(y + 1) * PW + x];
    const t = TABEL[i]; if (!t) continue;
    for (const [a, b] of t) {
      const ax = x * 2 + RAND[a][0], ay = y * 2 + RAND[a][1], bx = x * 2 + RAND[b][0], by = y * 2 + RAND[b][1];
      const s = { ax, ay, bx, by, gebruikt: false }; stukken.push(s);
      const k = sleutel(ax, ay); if (start.has(k)) start.get(k).push(s); else start.set(k, [s]);
    }
  }
  const lussen = [];
  for (const s0 of stukken) {
    if (s0.gebruikt) continue;
    const p = []; let s = s0;
    while (s && !s.gebruikt) {
      s.gebruikt = true; p.push([s.ax / 2 - 1, s.ay / 2 - 1]);
      const volgende = (start.get(sleutel(s.bx, s.by)) || []).find((x) => !x.gebruikt);
      s = volgende;
    }
    if (p.length < 3) continue;
    p.push([...p[0]]);
    const opp = oppervlak(p);
    if (Math.abs(opp) < minOppervlak) continue;
    lussen.push({ p: vereenvoudig(p, tolerantie), opp });
  }
  // Buitenranden en gaten hebben een tegengestelde draairichting.
  const buiten = lussen.filter((l) => l.opp > 0), gaten = lussen.filter((l) => l.opp < 0);
  const delen = buiten.map((b) => ({ b, kader: kaderP(b.p), lijnen: [{ dicht: true, p: b.p }] }));
  for (const gat of gaten) {
    const [px, py] = gat.p[0];
    let beste = null;
    for (const d of delen) {
      const k = d.kader;
      if (px < k[0] || px > k[2] || py < k[1] || py > k[3]) continue;
      if (binnen(px, py, d.b.p) && (!beste || d.b.opp < beste.b.opp)) beste = d;
    }
    if (beste) beste.lijnen.push({ dicht: true, p: gat.p });
  }
  return delen.map((d) => ({ lijnen: d.lijnen }));
}

function oppervlak(p) { let a = 0; for (let i = 0; i + 1 < p.length; i++) a += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1]; return a / 2; }
function kaderP(p) { let a = [Infinity, Infinity, -Infinity, -Infinity]; for (const [x, y] of p) { if (x < a[0]) a[0] = x; if (y < a[1]) a[1] = y; if (x > a[2]) a[2] = x; if (y > a[3]) a[3] = y; } return a; }
function binnen(x, y, p) {
  let in_ = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) in_ = !in_;
  }
  return in_;
}
// Douglas-Peucker voor een gesloten lus.
function vereenvoudig(p, tol) {
  if (p.length < 5) return p;
  const houd = new Uint8Array(p.length); houd[0] = houd[p.length - 1] = 1;
  // Splits de lus op het verste punt van het begin, zodat er twee open stukken zijn.
  let ver = 0, vd = -1; for (let i = 1; i < p.length - 1; i++) { const d = (p[i][0] - p[0][0]) ** 2 + (p[i][1] - p[0][1]) ** 2; if (d > vd) { vd = d; ver = i; } }
  houd[ver] = 1;
  const stapel = [[0, ver], [ver, p.length - 1]];
  while (stapel.length) {
    const [a, b] = stapel.pop(); let m = -1, md = tol;
    const [ax, ay] = p[a], [bx, by] = p[b], dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * (p[i][0] - ax) - dx * (p[i][1] - ay)) / l; if (d > md) { md = d; m = i; } }
    if (m > 0) { houd[m] = 1; stapel.push([a, m], [m, b]); }
  }
  return p.filter((_, i) => houd[i]);
}
