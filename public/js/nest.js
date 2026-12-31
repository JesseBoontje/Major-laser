// Zuinig op de plaat leggen: rechthoekig, met 0 of 90 graden draaien (MaxRects).
// delen: [{ id, w, h }]. Geeft { geplaatst: [{ id, x, y, gedraaid }], over: [id] }. x,y = linksonder.
export function legOpPlaat(delen, { w, h, ruimte = 2, draaien = true }) {
  const vrij = [{ x: 0, y: 0, w: w + ruimte, h: h + ruimte }], geplaatst = [], over = [];
  const volgorde = [...delen].sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h) || b.w * b.h - a.w * a.h);
  for (const d of volgorde) {
    let best = null;
    for (const gedraaid of draaien && d.w !== d.h ? [false, true] : [false]) {
      const bw = (gedraaid ? d.h : d.w) + ruimte, bh = (gedraaid ? d.w : d.h) + ruimte;
      for (const v of vrij) {
        if (bw > v.w + 1e-6 || bh > v.h + 1e-6) continue;
        // Zo laag mogelijk, dan zo veel mogelijk links.
        const score = [v.y + bh, v.x];
        if (!best || score[0] < best.score[0] - 1e-6 || (Math.abs(score[0] - best.score[0]) <= 1e-6 && score[1] < best.score[1])) best = { x: v.x, y: v.y, w: bw, h: bh, gedraaid, score };
      }
    }
    if (!best) { over.push(d.id); continue; }
    geplaatst.push({ id: d.id, x: best.x, y: best.y, gedraaid: best.gedraaid });
    const nieuw = [];
    for (const v of vrij) {
      if (best.x >= v.x + v.w || best.x + best.w <= v.x || best.y >= v.y + v.h || best.y + best.h <= v.y) { nieuw.push(v); continue; }
      if (best.x > v.x) nieuw.push({ x: v.x, y: v.y, w: best.x - v.x, h: v.h });
      if (best.x + best.w < v.x + v.w) nieuw.push({ x: best.x + best.w, y: v.y, w: v.x + v.w - best.x - best.w, h: v.h });
      if (best.y > v.y) nieuw.push({ x: v.x, y: v.y, w: v.w, h: best.y - v.y });
      if (best.y + best.h < v.y + v.h) nieuw.push({ x: v.x, y: best.y + best.h, w: v.w, h: v.y + v.h - best.y - best.h });
    }
    vrij.length = 0;
    nieuw.forEach((a, i) => { if (!nieuw.some((b, j) => i !== j && a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h && (j < i || a.w !== b.w || a.h !== b.h || a.x !== b.x || a.y !== b.y))) vrij.push(a); });
  }
  return { geplaatst, over };
}
