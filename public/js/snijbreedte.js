// Snijbreedte en lipjes voor de laser.
import C from "./clipper.js";

const S = 1000;
const binnen = ([x, y], p) => { let uit = false; for (let i = 0; i + 1 < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[i + 1]; if ((y1 > y) !== (y2 > y) && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) uit = !uit; } return uit; };
const isDicht = (l) => l.dicht && l.p.length > 3;
// Hoeveel vormen liggen om deze lijn heen? Even = buitenrand van een deel, oneven = gat.
const dieptes = (lijnen) => new Map(lijnen.map((l) => [l, lijnen.filter((o) => o !== l && isDicht(o) && binnen(l.p[0], o.p)).length]));

// Buitenranden een halve snijbreedte naar buiten, gaten naar binnen: het deel houdt zijn maat.
export function metSnijbreedte(lijnen, breedte) {
  if (!(breedte > 0)) return lijnen;
  const d = dieptes(lijnen);
  return lijnen.flatMap((l) => {
    if (!isDicht(l)) return [l];
    const pad = l.p.slice(0, -1).map(([x, y]) => ({ X: Math.round(x * S), Y: Math.round(y * S) }));
    if (!C.Clipper.Orientation(pad)) pad.reverse();
    const o = new C.ClipperOffset(2, 1), uit = new C.Paths();
    o.AddPath(pad, C.JoinType.jtMiter, C.EndType.etClosedPolygon);
    o.Execute(uit, ((d.get(l) % 2 ? -1 : 1) * breedte * S) / 2);
    return uit.map((q) => { const p = q.map((r) => [r.X / S, r.Y / S]); p.push(p[0]); return { dicht: true, p }; });
  });
}

// Vier korte onderbrekingen in elke buitenrand, zodat het deel in de plaat blijft zitten.
export function metLipjes(lijnen, lengte, aantal = 4) {
  if (!(lengte > 0)) return lijnen;
  const d = dieptes(lijnen);
  return lijnen.flatMap((l) => {
    if (!isDicht(l) || d.get(l) % 2) return [l];
    const afstand = [0];
    for (let i = 1; i < l.p.length; i++) afstand.push(afstand[i - 1] + Math.hypot(l.p[i][0] - l.p[i - 1][0], l.p[i][1] - l.p[i - 1][1]));
    const rond = afstand.at(-1);
    if (rond < aantal * lengte * 4) return [l]; // te klein voor lipjes
    const punt = (s) => {
      let i = 1; while (i < afstand.length - 1 && afstand[i] < s) i++;
      const k = (s - afstand[i - 1]) / (afstand[i] - afstand[i - 1] || 1), a = l.p[i - 1], b = l.p[i];
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
    };
    const stuk = (s0, s1) => [punt(s0), ...l.p.filter((_, i) => afstand[i] > s0 && afstand[i] < s1), punt(s1)];
    const gaten = Array.from({ length: aantal }, (_, i) => (rond * (i + 0.5)) / aantal);
    const stukken = gaten.slice(0, -1).map((g, i) => ({ dicht: false, p: stuk(g + lengte / 2, gaten[i + 1] - lengte / 2) }));
    // Het laatste stuk loopt over het beginpunt heen.
    stukken.push({ dicht: false, p: [...stuk(gaten.at(-1) + lengte / 2, rond), ...stuk(0, gaten[0] - lengte / 2).slice(1)] });
    return stukken;
  });
}
