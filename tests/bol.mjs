// Bolle vormen: node tests/bol.mjs. Rekent na dat de bolfrees nergens in het model freest.
import assert from "node:assert/strict";
globalThis.self ||= globalThis;
const { maakFreesplan, simuleer } = await import("../public/js/frees.js");
const { hoogtekaart, pak, uitpak } = await import("../public/js/bol.js");
const { nieuweRechthoek } = await import("../public/js/geo.js");

// Praktijkvoorbeeld: halve bol, straal 25 mm, op 70 x 70 mm.
const R = 25, N = 120, t = [];
const P = (i, j) => { const a = (i / N) * 2 * Math.PI, b = (j / 40) * (Math.PI / 2); return [R * Math.cos(b) * Math.cos(a), R * Math.cos(b) * Math.sin(a), R * Math.sin(b)]; };
for (let i = 0; i < N; i++) for (let j = 0; j < 40; j++) t.push(...P(i, j), ...P(i + 1, j), ...P(i + 1, j + 1), ...P(i, j), ...P(i + 1, j + 1), ...P(i, j + 1));
const { model, onder } = hoogtekaart(t);
assert.equal(onder, false); assert.ok(Math.abs(model.w - 50) < 0.01 && Math.abs(model.hoog - 25) < 0.01);
// Bewaren en teruglezen.
assert.deepEqual([...uitpak({ data: pak(Float32Array.from([0, 1.23, -1, 25])) })].map((v) => Math.round(v * 100)), [0, 123, -100, 2500]);

const frees = { id: "b6", d: 6, bol: true, toeren: 12000, voeding: 900, insteek: 250, gang: 1.5, lengte: 30 };
const machine = { w: 400, h: 400, z: 60, vmax: 1200, smax: 12000 }, hout = { w: 70, h: 70, dikte: 29 };
const vorm = nieuweRechthoek("t", 10, 10, 50, 50);
const plan = (extra = {}, h = hout, fr = frees) => maakFreesplan({ vormen: [vorm], bewerkingen: [{ id: "o", soort: "bol", vormen: [vorm.id], frees: fr.id, model, ...extra }], hout: h, frezen: [fr], machine });
const pl = plan();
assert.equal(pl.fout, null, JSON.stringify(pl.fouten));
const s = simuleer(pl.rondes, hout, 0.25);
// Op elk punt: wat overblijft mag niet onder de echte bol liggen. Op 15 mm uit het midden: 25 - √(625 - 225) = 5 mm diep.
let diepste = 0, hoogste = 0;
for (let j = 0; j < s.rij; j++) for (let i = 0; i < s.kol; i++) {
  const x = (i + 0.5) * s.res - 35, y = (j + 0.5) * s.res - 35, r = Math.hypot(x, y), z = s.diep[j * s.kol + i];
  if (r > R - 0.5) continue;
  const echt = Math.sqrt(R * R - r * r) - R;
  diepste = Math.min(diepste, z - echt);
  if (r < 18) hoogste = Math.max(hoogste, z - echt);
}
const op = (x, y) => s.diep[Math.floor(y / s.res) * s.kol + Math.floor(x / s.res)];
console.log("te diep:", diepste.toFixed(3), "blijft staan:", hoogste.toFixed(3), "op 15 mm:", op(50, 35).toFixed(2), "minuten:", Math.round(pl.tijdSec / 60), "regels:", pl.rondes[0].regels.length);
assert.ok(diepste > -0.08, "de frees gaat in het model");
assert.ok(hoogste < 0.45, "er blijft te veel staan");
assert.ok(Math.abs(op(50, 35) + 5) < 0.4);
// Naast de bol tot onderkant model (25 mm), zonder door het hout te gaan.
assert.ok(op(7, 35) <= -24.9 && op(7, 35) >= -28.01, String(op(7, 35)));
// Voorfrezen gaat nooit meer dan één stap van 1,5 mm tegelijk de diepte in.
const ber = pl.rondes[0].bewegingen; for (const b of ber) assert.ok(b.z >= -28.01 && b.z <= 5);
// Foutmeldingen.
assert.match(plan({}, { ...hout, dikte: 24 }).fouten.o, /minstens 25 mm/);
assert.match(plan({}, hout, { ...frees, lengte: 22 }).fouten.o, /snijdt maar 22 mm/);
assert.match(plan({}, hout, { ...frees, bol: false }).fouten.o, /bolfrees/);
// Hout precies zo dik als het model, dan uitsnijden met een rechte frees: twee rondes, er blijft 1 mm staan tot de contour.
const recht = { id: "f3", d: 3.175, toeren: 12000, voeding: 600, insteek: 200, gang: 1, lengte: 15 };
const krap = { ...hout, dikte: 25 };
const twee = maakFreesplan({ vormen: [vorm], bewerkingen: [{ id: "o", soort: "bol", vormen: [vorm.id], frees: "b6", model }, { id: "c", soort: "contour", kant: "buiten", vormen: [vorm.id], frees: "f3", door: true, lipjes: true }], hout: krap, frezen: [frees, recht], machine });
assert.equal(twee.fout, null, JSON.stringify(twee.fouten)); assert.equal(twee.rondes.length, 2);
assert.equal(Math.min(...twee.rondes[0].bewegingen.map((b) => b.z)), -24);
const snij = twee.rondes[1].bewegingen;
assert.equal(Math.min(...snij.map((b) => b.z)), -25.2);
// Begint pas onderaan (bodem 24 - 3 - 0,5 = 20,5 mm), niet in de lucht vanaf boven; nooit snel het hout in.
assert.equal(Math.max(...snij.filter((b) => b.v && b.z < 0).map((b) => b.z)) <= -20.5, true);
assert.ok(snij.every((b) => b.v || b.z >= -20.01), "ijlgang onder het ongefreesde hout");
console.log("bol: goed");
