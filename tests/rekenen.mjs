// Rekenwerk zonder browser: node tests/rekenen.mjs
import assert from "node:assert/strict";
import { Geschiedenis } from "../public/js/geschiedenis.js";
import { zonderDubbel } from "../public/js/dubbel.js";
import { leesBaan, plekOp } from "../public/js/speel.js";
import * as N from "../public/js/nulpunt.js";
import { legOpPlaat } from "../public/js/nest.js";
import { leesDxf } from "../public/js/dxf.js";
globalThis.self ||= globalThis; // clipper verwacht een browser
const { maakTaak } = await import("../public/js/gcode.js");
const { maakFreesplan } = await import("../public/js/frees.js");
import { nieuweRechthoek } from "../public/js/geo.js";

const bijna = (a, b, t = 0.01, m = "") => assert.ok(Math.abs(a - b) <= t, `${m} ${a} ≠ ${b}`);
const lengte = (ls) => ls.reduce((s, l) => s + l.p.reduce((a, q, i) => (i ? a + Math.hypot(q[0] - l.p[i - 1][0], q[1] - l.p[i - 1][1]) : 0), 0), 0);

// Ongedaan maken: 5 wijzigingen terug en vooruit, met een foto.
const g = new Geschiedenis(), foto = "data:image/jpeg;base64," + "A".repeat(5000);
const o = { vormen: [], foto };
g.neem(o); const gehad = [structuredClone(o)];
for (let i = 1; i <= 5; i++) { o.vormen.push({ x: i }); g.neem(o); gehad.push(structuredClone(o)); }
for (let i = 4; i >= 0; i--) assert.deepEqual(g.terug(), gehad[i]);
for (let i = 1; i <= 5; i++) assert.deepEqual(g.vooruit(), gehad[i]);
assert.ok(g.stappen.join("").length < 2000, "foto niet bij elke stap gekopieerd");
for (let i = 0; i < 50; i++) g.neem({ n: i });
let n = 0; while (g.terug()) n++; assert.equal(n, 30);

// Twee vierkanten van 50 mm met een gedeelde zijde: 350 mm in plaats van 400.
const vk = (x) => ({ dicht: true, p: [[x, 0], [x + 50, 0], [x + 50, 50], [x, 50], [x, 0]] });
const d = zonderDubbel([vk(0), vk(50)]);
bijna(lengte(d.lijnen), 350, 0.01, "dubbel"); bijna(d.lengte, 50); assert.equal(d.aantal, 1);
// Half overlappende lijnen.
bijna(lengte(zonderDubbel([{ dicht: false, p: [[0, 0], [30, 0]] }, { dicht: false, p: [[20, 0.01], [60, 0.01]] }]).lijnen), 60, 0.05);

// Afspelen: tijd gelijk aan de schatting, eindpunt is de laatste regel.
const lagen = [{ id: "l", naam: "Snijden", modus: "lijn", vermogen: 100, snelheid: 300, passes: 2, aan: true }];
const vormen = [nieuweRechthoek("l", 0, 0, 50, 30), nieuweRechthoek("l", 50, 0, 50, 30)];
const t = maakTaak({ lagen, vormen });
const b = leesBaan(t.regels);
bijna(b.duur, t.tijdSec, 1, "tijd");
assert.deepEqual([plekOp(b, b.duur + 1).x, plekOp(b, b.duur + 1).y], [0, 0]);
bijna(b.snijtijd, (640 / 300) * 60, 0.1, "snijtijd: 2 rechthoeken van 160 mm, 2x");

// Nulpunt, met de sommen uit de bouwopdracht: blok 100 × 60 × 20.
const blok = []; for (const x of [0, 100]) for (const y of [0, 60]) for (const z of [0, 20]) blok.push(x, y, z);
let s = N.opKader(blok, N.beginStand(), "midden", "midden", "boven");
let k = N.kader(blok, s); assert.deepEqual([k.min[0], k.max[0], k.min[1], k.max[1]], [-50, 50, -30, 30]);
s = N.draaiAssen(N.opKader(blok, N.beginStand()), 2, 90);
assert.deepEqual(N.naarNul([100, 0, 20], s), [0, -100, 0]);
s = N.draaiAssen(N.beginStand(), 0, 90);
assert.deepEqual(N.kader(blok, s).maat, [100, 20, 60]);
assert.ok(N.moetKantelen(s));
assert.deepEqual(N.naarNul([0, 0, 0], N.verschuif(N.draaiAssen(N.beginStand(), 2, 90), [10, 0, 0])), [-10, 0, 0]);

// Op de plaat: 10 stuks 50 × 30 op 200 × 100 met 2 mm, zonder overlap.
const delen = Array.from({ length: 10 }, (_, i) => ({ id: i, w: 50, h: 30 }));
const pl = legOpPlaat(delen, { w: 200, h: 100, ruimte: 2 });
assert.equal(pl.over.length, 0, "alles past: " + pl.geplaatst.length);
const kaders = pl.geplaatst.map((p) => ({ x1: p.x, y1: p.y, x2: p.x + (p.gedraaid ? 30 : 50), y2: p.y + (p.gedraaid ? 50 : 30) }));
kaders.forEach((a, i) => { assert.ok(a.x2 <= 200.001 && a.y2 <= 100.001); kaders.slice(i + 1).forEach((c) => assert.ok(a.x2 + 2 <= c.x1 + 0.001 || c.x2 + 2 <= a.x1 + 0.001 || a.y2 + 2 <= c.y1 + 0.001 || c.y2 + 2 <= a.y1 + 0.001, "overlap")); });

// DXF: rechthoek van losse lijnen 100 × 50 met gat Ø10, en hetzelfde in inch.
const dxf = (eenheid, f) => {
  const u = [0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, eenheid, 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES"];
  const h = [[0, 0], [100 * f, 0], [100 * f, 50 * f], [0, 50 * f]];
  h.forEach((p, i) => { const q = h[(i + 1) % 4]; u.push(0, "LINE", 10, p[0], 20, p[1], 11, q[0], 21, q[1]); });
  u.push(0, "CIRCLE", 10, 20 * f, 20, 20 * f, 40, 5 * f, 0, "ENDSEC", 0, "EOF");
  return u.join("\n");
};
for (const [e, f] of [[4, 1], [1, 1 / 25.4]]) {
  const l = leesDxf(dxf(e, f));
  assert.equal(l.length, 2); assert.ok(l.every((x) => x.dicht));
  const xs = l.flatMap((x) => x.p.map((p) => p[0])), ys = l.flatMap((x) => x.p.map((p) => p[1]));
  bijna(Math.max(...xs) - Math.min(...xs), 100); bijna(Math.max(...ys) - Math.min(...ys), 50);
}
// Snijbreedte en lipjes: vierkant van 20 mm, kerf 0,15 wordt 20,15; 4 lipjes van 1 mm schelen 4 mm.
{
  const laag = { id: "s", naam: "Snijden", modus: "lijn", vermogen: 100, snelheid: 300, passes: 1, aan: true };
  const taak = (extra) => maakTaak({ lagen: [{ ...laag, ...extra }], vormen: [nieuweRechthoek("s", 10, 10, 20, 20)], startpunt: "machine" });
  const k = taak({ kerf: 0.15 }).kader; bijna(k.x2 - k.x1, 20.15, 0.002, "kerf"); bijna(taak({ kerf: 0.15 }).lengte, 80.6, 0.01);
  bijna(taak({ lipje: 1 }).lengte, 76, 0.01, "lipjes");
}
// Klemmen: met een klem van 12 mm rijdt de frees op 17 mm.
{
  const v = nieuweRechthoek("t", 20, 20, 40, 30);
  const plan = (klem) => maakFreesplan({ vormen: [v], bewerkingen: [{ id: "a", soort: "contour", vormen: [v.id], kant: "buiten", door: true, lipjes: false, frees: "f3", aan: true }], hout: { w: 100, h: 80, dikte: 6, klem }, frezen: [{ id: "f3", d: 3.175, toeren: 12000, voeding: 600, insteek: 200, gang: 1, lengte: 15 }], machine: { w: 400, h: 400, z: 60, vmax: 1200, smax: 12400 } });
  assert.ok(plan(0).rondes[0].regels.includes("G0 Z5")); assert.ok(plan(12).rondes[0].regels.includes("G0 Z17")); assert.ok(plan(12).rondes[0].proef.includes("G0 Z17"));
  assert.ok(plan(60).fout.includes("klemhoogte"));
}
// Extra bewerkingen.
{
  const { hoekHappen, vDiepte, simuleer } = await import("../public/js/frees.js");
  bijna(vDiepte({ soort: "vgroef", breedte: 4 }, { punt: 60 }), 3.464, 0.001, "V-groef 4 mm");
  bijna(vDiepte({ soort: "afschuinen", breedte: 1 }, { punt: 60 }), 1.732, 0.001, "schuine rand");
  // Vierkante uitsparing: vier hapjes van 0,66 mm bij een frees van 3,175.
  const vierkant = [[0, 0], [20, 0], [20, 20], [0, 20]].map(([x, y]) => ({ X: x * 1000, Y: y * 1000 }));
  const h = hoekHappen([vierkant], 1.5875); assert.equal(h.length, 4);
  for (const x of h) bijna(Math.hypot(x.van[0] - x.naar[0], x.van[1] - x.naar[1]), 0.6576, 0.001, "hapje");
  bijna(h[0].naar[0], 1.5875 / Math.SQRT2, 0.001); // de frees raakt precies de hoek
  const vlak = { id: "v6", d: 6, toeren: 12000, voeding: 800, insteek: 200, gang: 1, lengte: 20 }, vee = { id: "v60", d: 6.35, punt: 60, toeren: 12000, voeding: 500, insteek: 150, gang: 1, lengte: 5.5 };
  const machine = { w: 400, h: 400, z: 60, vmax: 1200, smax: 12400 }, hout = { w: 100, h: 80, dikte: 6 };
  const plan = (op, frees, extra = {}, vormen = []) => maakFreesplan({ vormen, bewerkingen: [{ id: "a", vormen: vormen.map((v) => v.id), aan: true, frees: frees.id, ...op }], hout: { ...hout, ...extra }, frezen: [frees], machine });
  // Vlakken: elk plekje van het hout is 0,5 mm lager.
  const p = plan({ soort: "vlakken", diepte: 0.5 }, vlak); assert.equal(p.fout, null);
  const sim = simuleer(p.rondes, hout, 0.5); assert.ok(sim.diep.every((z) => Math.abs(z + 0.5) < 1e-6), "niet overal gevlakt");
  assert.ok(plan({ soort: "vlakken", diepte: 0.5 }, vlak, { klem: 10 }).fout, "met klemmen niet vlakken");
  // V-groef op een lijn: op de lijn 3,46 diep, 1 mm ernaast 1,73 minder.
  const lijn = nieuweRechthoek("t", 20, 20, 40, 30), g = plan({ soort: "vgroef", breedte: 4 }, vee, {}, [lijn]); assert.equal(g.fout, null);
  const s2 = simuleer(g.rondes, hout, 0.1), op = (x, y) => s2.diep[Math.floor(y / s2.res) * s2.kol + Math.floor(x / s2.res)];
  bijna(op(40, 20.05), -3.46, 0.12, "midden van de groef"); bijna(op(40, 21.05), -1.65, 0.2, "naast de groef"); bijna(op(40, 22.55), 0, 1e-6, "buiten de groef");
  assert.ok(plan({ soort: "vgroef", breedte: 4 }, vlak, {}, [lijn]).fouten.a, "vlakke frees geweigerd");
  // Hoeken uithakken in een kamer: de hoek is nu wel weg.
  const kamer = (hoeken) => { const q = plan({ soort: "kamer", diepte: 2, hoeken }, vlak, {}, [lijn]); const s = simuleer(q.rondes, hout, 0.1); return s.diep[Math.floor(20.15 / s.res) * s.kol + Math.floor(20.15 / s.res)]; };
  bijna(kamer(false), 0, 1e-6); bijna(kamer(true), -2, 1e-6, "hoek uitgehakt");
}
// Eerst grof (6 mm), dan de hoeken met 2 mm: niets blijft staan dat de kleine frees alleen ook haalt.
{
  const { simuleer } = await import("../public/js/frees.js");
  const groot = { id: "g", d: 6, toeren: 12000, voeding: 800, insteek: 200, gang: 1, lengte: 20 }, fijn = { ...groot, id: "k", d: 2 };
  const v = nieuweRechthoek("t", 20, 20, 40, 30), hout = { w: 100, h: 80, dikte: 6 }, machine = { w: 400, h: 400, z: 60, vmax: 1200, smax: 12400 };
  const plan = (extra) => maakFreesplan({ vormen: [v], bewerkingen: [{ id: "a", soort: "kamer", vormen: [v.id], diepte: 2, frees: "k", aan: true, ...extra }], hout, frezen: [groot, fijn], machine });
  const twee = plan({ grof: "g" }), een = plan({});
  assert.equal(twee.fout, null); assert.deepEqual(twee.rondes.map((r) => r.frees.id), ["g", "k"]);
  const a = simuleer(twee.rondes, hout, 0.2), b = simuleer(een.rondes, hout, 0.2);
  assert.equal(b.diep.reduce((n, z, i) => n + (z < -1.9 && a.diep[i] > -1.9 ? 1 : 0), 0), 0, "er blijft materiaal staan");
  assert.ok(a.diep.every((z, i) => z > -0.01 || b.diep[i] < -0.01), "buiten de vorm gefreesd");
  assert.ok(twee.rondes[1].tijdSec < een.tijdSec / 2, "de kleine frees doet te veel");
  assert.ok(plan({ grof: "k", frees: "g" }).fout, "grof moet dikker zijn");
}
console.log("rekenen: alles klopt");
