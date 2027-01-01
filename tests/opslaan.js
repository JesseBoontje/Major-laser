// Opslaan, Opslaan als, en twee apparaten met dezelfde database.
const { chromium } = require("playwright");
const assert = require("assert");
const BASIS = process.env.BASIS || "http://localhost:8788";
const map = process.argv[2];
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(), fouten = [];
  const apparaat = async (opties) => {
    const p = await (await b.newContext(opties)).newPage();
    p.on("pageerror", (e) => fouten.push(e.message));
    await p.goto(BASIS + "/#laser"); await wacht(1200);
    return p;
  };
  const p = await apparaat({ viewport: { width: 1280, height: 800 } });
  const lijst = () => p.evaluate(async () => (await (await fetch("/api/ontwerpen")).json()));
  const haal = (id) => p.evaluate(async (id) => (await (await fetch("/api/ontwerpen/" + id)).json()), id);
  const huidig = () => p.evaluate(() => structuredClone(window.__majorLaser.ontwerp));
  const teken = async (x) => { await p.click('[data-tool=rect]'); const k = await p.locator("#tekening").boundingBox(); await p.mouse.move(k.x + x, k.y + 60); await p.mouse.down(); await p.mouse.move(k.x + x + 60, k.y + 120); await p.mouse.up(); };
  const proef = "Proef " + Date.now();
  await teken(100);
  await p.click("#opslaan"); assert(await p.isVisible("#dlg-opslaan"), "vraagt een naam");
  await p.fill("#dlg-opslaan [name=naam]", proef); await p.click("#dlg-opslaan .knop"); await wacht(800);
  const een = await huidig(); assert.strictEqual(een.naam, proef);
  assert.strictEqual((await haal(een.id)).vormen.length, 1);
  await p.click("#opslaan"); await wacht(500); assert(!(await p.isVisible("#dlg-opslaan")), "tweede keer zonder vraag");
  // Opslaan als: origineel blijft zoals het was, ook na wijzigingen die al automatisch bewaard zijn.
  await teken(220); await wacht(3200);
  await p.click("#opslaan-als"); await p.fill("#dlg-opslaan [name=naam]", proef + " groot");
  if (map) await p.screenshot({ path: map + "/opslaan-als.png" });
  await p.click("#dlg-opslaan .knop"); await wacht(1000);
  const twee = await huidig(); assert.notStrictEqual(twee.id, een.id);
  assert.strictEqual((await haal(een.id)).vormen.length, 1, "origineel"); assert.strictEqual((await haal(twee.id)).vormen.length, 2, "kopie");
  assert(await p.isDisabled("#terug-stap"), "ongedaan gaat niet naar het origineel");
  // Dezelfde naam nog eens: krijgt een 2.
  await p.click("#opslaan-als"); await p.fill("#dlg-opslaan [name=naam]", proef); await p.click("#dlg-opslaan .knop"); await wacht(1000);
  assert.strictEqual((await huidig()).naam, proef + " 2");
  const drie = await huidig();
  // Tweede apparaat opent hetzelfde ontwerp; het eerste wijzigt daarna.
  const t = await apparaat({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await t.goto(BASIS + "/#ontwerpen"); await wacht(800);
  await t.click(`#ontwerpen-lijst .item:has(b:text-is("${proef} 2")) .open`); await wacht(800);
  if (map) await t.screenshot({ path: map + "/iphone.png" });
  await teken(330); await wacht(3200);
  await t.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))); await wacht(1000);
  assert.strictEqual(await t.evaluate(() => window.__majorLaser.ontwerp.vormen.length), 3, "telefoon haalt de nieuwste versie");
  // Wisselen zonder wijziging mag niets overschrijven.
  const voor = (await haal(drie.id)).bijgewerkt;
  await t.goto(BASIS + "/#ontwerpen"); await wacht(500); await t.click(`#ontwerpen-lijst .item:has(b:text-is("${proef}")) .open`); await wacht(800);
  assert.strictEqual((await haal(drie.id)).bijgewerkt, voor, "niet opnieuw bewaard");
  // Gewist op het ene apparaat: ook uit de lijst van het andere.
  p.on("dialog", (d) => d.accept());
  await p.goto(BASIS + "/#ontwerpen"); await wacht(800);
  for (const n of [proef + " groot", proef, proef + " 2"]) { await p.click(`#ontwerpen-lijst .item:has(b:text-matches("^${n}( \\\\(open\\\\))?$")) .wis`); await wacht(700); }
  assert(!(await lijst()).some((o) => o.naam.startsWith(proef)));
  await t.goto(BASIS + "/#dashboard"); await t.goto(BASIS + "/#ontwerpen"); await wacht(1000);
  assert(!(await t.textContent("#ontwerpen-lijst")).includes(proef + " groot"), "gewist ontwerp niet meer zichtbaar");
  console.log("fouten:", fouten); assert.strictEqual(fouten.length, 0);
  await b.close(); console.log("opslaan: goed");
})().catch((e) => { console.error(e); process.exit(1); });
