// Nulpunt en assenkruis op een model. Het model zelf blijft ongewijzigd:
// bewaard worden alleen het nulpunt (in modelmaten) en de draaiing van de assen (graden om X, Y, Z).
export const beginStand = () => ({ nul: [0, 0, 0], assen: [0, 0, 0] });

const draai = ([x, y, z], as, graden) => {
  const a = (graden * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  if (as === 0) return [x, y * c - z * s, y * s + z * c];
  if (as === 1) return [x * c + z * s, y, -x * s + z * c];
  return [x * c - y * s, x * s + y * c, z];
};
const rond = (v) => (Math.abs(v) < 1e-7 ? 0 : Math.round(v * 1e6) / 1e6);
// Van modelmaat naar de draairichting van de assen (zonder verschuiven).
const heen = (p, [a, b, c]) => draai(draai(draai(p, 0, -a), 1, -b), 2, -c);
const terug = (p, [a, b, c]) => draai(draai(draai(p, 2, c), 1, b), 0, a);

// Modelpunt → maat ten opzichte van het nulpunt.
export const naarNul = (p, stand) => heen([p[0] - stand.nul[0], p[1] - stand.nul[1], p[2] - stand.nul[2]], stand.assen).map(rond);

export function kader(punten, stand) {
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < punten.length; i += 3) {
    const q = naarNul([punten[i], punten[i + 1], punten[i + 2]], stand);
    for (let k = 0; k < 3; k++) { if (q[k] < min[k]) min[k] = q[k]; if (q[k] > max[k]) max[k] = q[k]; }
  }
  return { min, max, maat: min.map((v, k) => rond(max[k] - v)) };
}

// Zet het nulpunt op een hoek of midden van het kader zoals het nu ligt.
// x: "links" | "midden" | "rechts", y: "voor" | "midden" | "achter", z: "boven" | "onder".
export function opKader(punten, stand, x = "links", y = "voor", z = "boven") {
  const k = kader(punten, stand);
  const kies = (i, w) => (w === "links" || w === "voor" || w === "onder" ? k.min[i] : w === "midden" ? (k.min[i] + k.max[i]) / 2 : k.max[i]);
  return verschuif(stand, [kies(0, x), kies(1, y), kies(2, z)]);
}
// Verschuif het nulpunt met een maat in de huidige assen.
export function verschuif(stand, d) {
  const m = terug(d, stand.assen);
  return { ...stand, nul: stand.nul.map((v, i) => rond(v + m[i])) };
}
export const draaiAssen = (stand, as, graden) => ({ ...stand, assen: stand.assen.map((v, i) => (i === as ? (((v + graden) % 360) + 360) % 360 : v)) });
// Moet Jesse het hout anders neerleggen? De machine kan niet kantelen.
export const moetKantelen = (stand) => stand.assen[0] % 360 !== 0 || stand.assen[1] % 360 !== 0;
