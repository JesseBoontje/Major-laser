// Nieuw en Sluiten: ontwerpen lopen niet door elkaar en er blijven geen lege "Naamloos" achter.
const { chromium } = require("playwright");
const assert = require("assert");
const BASIS = process.env.BASIS || "http://localhost:8788", map = process.argv[2];
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch(), fouten = [];
  for (const [naam, opties] of [["laptop", { viewport: { width: 1280, height: 800 } }], ["iphone", { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ["smal", { viewport: { width: 320, height: 640 }, hasTouch: true, isMobile: true }]]) {
    const p = await (await b.newContext(opties)).newPage();
    p.on("pageerror", (e) => fouten.push(e.message));
    await p.goto(BASIS + "/#laser"); await wacht(1200);
    const lijst = () => p.evaluate(async () => (await (await fetch("/api/ontwerpen")).json()));
    const huidig = () => p.evaluate(() => structuredClone(window.__majorLaser.ontwerp));
    const teken = async () => { await p.click("[data-tool=rect]"); const k = await p.locator("#tekening").boundingBox(); await p.mouse.move(k.x + 100, k.y + 60); await p.mouse.down(); await p.mouse.move(k.x + 160, k.y + 120); await p.mouse.up(); };
    const voor = (await lijst()).length;
    // Leeg sluiten laat niets achter.
    await p.click("#sluit-ontwerp"); await wacht(600);
    assert.strictEqual(await p.evaluate(() => location.hash), "#ontwerpen"); assert.strictEqual((await lijst()).length, voor);
    await p.goto(BASIS + "/#laser"); await wacht(500);
    // Niet bewaren: ook wat al automatisch bewaard was gaat weg.
    await teken(); await wacht(3200); assert.strictEqual((await lijst()).length, voor + 1);
    if (map) await p.screenshot({ path: `${map}/${naam}-knoppen.png` });
    await p.click("#werk-nieuw"); assert(await p.isVisible("#dlg-afronden"));
    if (map) await p.screenshot({ path: `${map}/${naam}-vraag.png` });
    await p.click("#dlg-afronden [value='']"); await wacht(300); assert.strictEqual((await huidig()).vormen.length, 1, "annuleren: alles blijft");
    await p.click("#werk-nieuw"); await p.click("#dlg-afronden [value=weg]"); await wacht(800);
    assert.strictEqual((await huidig()).vormen.length, 0); assert.strictEqual((await lijst()).length, voor);
    // Bewaren bij sluiten.
    await teken(); await p.click("#sluit-ontwerp"); await p.click("#dlg-afronden [value=bewaar]");
    const n = `Sluit ${naam} ${Date.now()}`; await p.fill("#dlg-opslaan [name=naam]", n); await p.click("#dlg-opslaan .knop"); await wacht(1000);
    assert.strictEqual(await p.evaluate(() => location.hash), "#ontwerpen"); assert((await lijst()).some((o) => o.naam === n));
    assert.strictEqual((await huidig()).vormen.length, 0, "werkvlak is leeg na sluiten");
    // Openen uit de lijst en met naam sluiten: zonder vraag.
    await p.click(`#ontwerpen-lijst .item:has-text("${n}") .open`); await wacht(700);
    await p.click("#sluit-ontwerp"); await wacht(700); assert(!(await p.isVisible("#dlg-afronden"))); assert((await lijst()).some((o) => o.naam === n));
    // Frees: Nieuw geeft een leeg freesontwerp.
    await p.goto(BASIS + "/#frezen"); await wacht(700);
    assert(await p.isVisible("#werk-nieuw") && await p.isVisible("#sluit-ontwerp"));
    const breed = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); assert(breed, naam + ": past op het scherm");
    if (map) await p.screenshot({ path: `${map}/${naam}-frees.png` });
    const id = (await lijst()).find((o) => o.naam === n).id; await p.evaluate((id) => fetch("/api/ontwerpen/" + id, { method: "DELETE" }), id);
  }
  console.log("fouten:", fouten); assert.strictEqual(fouten.length, 0);
  await b.close(); console.log("nieuw en sluiten: goed");
})().catch((e) => { console.error(e); process.exit(1); });
