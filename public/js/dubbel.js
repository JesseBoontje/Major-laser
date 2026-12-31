// Lijnen die op elkaar liggen maar één keer snijden.
const lengteVan = (p) => p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);

// Geeft { lijnen, aantal, lengte }: de lijnen zonder dubbele stukken, hoeveel stukken en hoeveel mm wegvielen.
export function zonderDubbel(lijnen, tol = 0.05) {
  const gehad = []; // eerder gehouden rechte stukjes
  let aantal = 0, lengte = 0;
  const uit = [];
  for (const l of lijnen) {
    let stuk = [], gewijzigd = false;
    const delen = [];
    const klaar = () => { if (stuk.length > 1) delen.push(stuk); stuk = []; };
    const eigen = [];
    for (let i = 1; i < l.p.length; i++) {
      const [ax, ay] = l.p[i - 1], [bx, by] = l.p[i];
      const L = Math.hypot(bx - ax, by - ay);
      if (L < 1e-9) continue;
      const ux = (bx - ax) / L, uy = (by - ay) / L;
      let vrij = [[0, L]];
      for (const s of gehad) {
        if (Math.max(ax, bx) < s.x1 - tol || Math.min(ax, bx) > s.x2 + tol || Math.max(ay, by) < s.y1 - tol || Math.min(ay, by) > s.y2 + tol) continue;
        // Beide uiteinden van het eerdere stuk moeten op de lijn van dit stuk liggen.
        const afst = (x, y) => Math.abs((x - ax) * uy - (y - ay) * ux);
        if (afst(s.a[0], s.a[1]) > tol || afst(s.b[0], s.b[1]) > tol) continue;
        const t = (q) => (q[0] - ax) * ux + (q[1] - ay) * uy;
        const lo = Math.min(t(s.a), t(s.b)), hi = Math.max(t(s.a), t(s.b));
        const nieuw = [];
        for (const [v, w] of vrij) {
          if (hi <= v + tol || lo >= w - tol) { nieuw.push([v, w]); continue; }
          if (lo > v + tol) nieuw.push([v, lo]);
          if (hi < w - tol) nieuw.push([hi, w]);
        }
        vrij = nieuw;
      }
      const over = vrij.reduce((a, [v, w]) => a + (w - v), 0);
      if (L - over > tol) { aantal++; lengte += L - over; gewijzigd = true; }
      for (const [v, w] of vrij) {
        const p = [ax + ux * v, ay + uy * v], q = [ax + ux * w, ay + uy * w];
        const laatste = stuk[stuk.length - 1];
        if (!laatste || Math.hypot(laatste[0] - p[0], laatste[1] - p[1]) > tol) { klaar(); stuk.push(p); }
        stuk.push(q);
      }
      if (!vrij.length || vrij[vrij.length - 1][1] < L - tol) klaar();
      eigen.push({ a: [ax, ay], b: [bx, by], x1: Math.min(ax, bx), x2: Math.max(ax, bx), y1: Math.min(ay, by), y2: Math.max(ay, by) });
    }
    klaar();
    gehad.push(...eigen);
    if (!gewijzigd) { uit.push(l); continue; }
    for (const p of delen) if (lengteVan(p) > tol) uit.push({ dicht: false, p });
  }
  return { lijnen: uit, aantal, lengte };
}

// Volgorde met weinig verplaatsen: steeds het dichtstbijzijnde begin, maar binnenvormen altijd eerst.
// `diepte(l)` zegt hoeveel vormen om een lijn heen liggen. Gesloten lijnen mogen op een andere hoek beginnen.
export function kortsteWeg(lijnen, diepte, start = [0, 0]) {
  const groepen = new Map();
  for (const l of lijnen) { const d = diepte.get(l) ?? 0; groepen.set(d, [...(groepen.get(d) || []), l]); }
  let [x, y] = start;
  const uit = [];
  for (const d of [...groepen.keys()].sort((a, b) => b - a)) {
    const over = [...groepen.get(d)];
    while (over.length) {
      let best = null;
      over.forEach((l, i) => {
        const kies = (j) => { const q = l.p[j], a = Math.hypot(q[0] - x, q[1] - y) - (l.dicht && isHoek(l.p, j) ? 0.5 : 0); if (!best || a < best.a) best = { a, i, j }; };
        if (l.dicht) for (let j = 0; j + 1 < l.p.length; j++) kies(j);
        else { kies(0); kies(l.p.length - 1); }
      });
      const [l] = over.splice(best.i, 1);
      let p = l.p;
      if (l.dicht && best.j > 0) p = [...p.slice(best.j, -1), ...p.slice(0, best.j + 1)];
      else if (!l.dicht && best.j > 0) p = [...p].reverse();
      uit.push({ ...l, p });
      [x, y] = p[p.length - 1];
    }
  }
  return uit;
}
// Een scherpe hoek: daar valt een brandplekje minder op.
function isHoek(p, j) {
  const n = p.length - 1, a = p[(j - 1 + n) % n], b = p[j], c = p[(j + 1) % n];
  let h = Math.abs(Math.atan2(c[1] - b[1], c[0] - b[0]) - Math.atan2(b[1] - a[1], b[0] - a[0]));
  if (h > Math.PI) h = 2 * Math.PI - h;
  return h > 0.5;
}
