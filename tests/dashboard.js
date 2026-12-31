// Test van Start en Ontwerpen: leeg begin, echt ontwerp op de machine, lopende taak met pauze en stop, eerder gemaakt openen. Stopt met foutcode 1 als er iets niet klopt.
const assert = require('assert');
const BASIS = process.env.BASIS || 'http://localhost:8788', S = process.argv[2];
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(), c = await b.newContext(devices['iPhone 13']); await c.addInitScript(() => { delete Navigator.prototype.serial; });
  const p = await c.newPage(), f = []; p.on('pageerror', (e) => f.push(e.message)); p.on('console', (m) => m.type() === 'error' && f.push(m.text()));
  const wacht = (ms) => p.waitForTimeout(ms), t = (s) => p.innerText(s), tab = (n) => p.click(`a[data-tab=${n}]`), foto = (n) => S && p.screenshot({ path: `${S}/dashboard-${n}.png` });
  await p.goto(BASIS); await wacht(700);
  assert.strictEqual(await t('#dash-laser b'), 'Nog leeg'); assert.strictEqual(await t('#dash-laser .machine-verder'), 'Beginnen'); assert(await p.isHidden('#dash-offline'));
  await p.click('#dash-laser .machine-verder'); assert.strictEqual(await p.evaluate(() => location.hash), '#laser');
  await p.click('[data-tool=rect]'); await p.fill('#ontwerp-naam', 'Dashproef'); await p.press('#ontwerp-naam', 'Tab');
  await tab('dashboard'); await wacht(500); assert.strictEqual(await t('#dash-laser b'), 'Dashproef'); assert.strictEqual(await t('#dash-laser .machine-verder'), 'Verder');
  // 50 × 30 mm op ware schaal in de tekening
  const vak = await p.evaluate(() => { const s = document.querySelector('#dash-laser svg'), v = [...s.querySelectorAll('.werk path')].at(-1).getBBox(); return [v.width, v.height]; }); assert.deepStrictEqual(vak, [50, 30]);
  await foto('klaar');
  // Taak loopt: voortgang, brug beweegt, pauze en verder, stop.
  await tab('laser'); await p.click('[data-deel=taak]'); await p.click('#proefmodus'); await wacht(800); await p.click('#start'); await tab('dashboard'); await wacht(600);
  const brug = () => p.getAttribute('#dash-laser .kop-blok', 'transform'), stand = () => t('#dash-laser .machine-staat');
  assert.strictEqual(await stand(), 'Proef: Bezig'); assert(/%, nog/.test(await t('#dash-laser .machine-loopt'))); assert(await p.isHidden('#dash-frees .machine-verder'));
  const reeks = new Set(); for (let i = 0; i < 5; i++) { reeks.add(await brug()); await wacht(300); } assert(reeks.size > 1, 'brug beweegt'); await foto('bezig');
  await p.click('#dash-laser .machine-pauze'); await wacht(500); assert.strictEqual(await stand(), 'Proef: Gepauzeerd'); assert.strictEqual(await t('#dash-laser .machine-pauze'), 'Verder');
  await p.click('#dash-laser .machine-pauze'); await wacht(500); assert.strictEqual(await stand(), 'Proef: Bezig');
  await p.click('#stop'); await wacht(1000); assert(await p.isHidden('#dash-laser .machine-loopt'));
  // Gestopte taak staat in het logboek. Nieuw: het vorige ontwerp blijft bewaard en staat bij Ontwerpen.
  await tab('meer'); await p.click('a[data-tab=logboek]'); await wacht(600); assert(/Dashproef/.test(await t('#logboek-lijst'))); assert(/gestopt/.test(await t('#logboek-lijst')));
  await tab('laser'); await p.click('#proefmodus'); await tab('ontwerpen'); await p.click('#nieuw'); await p.click('#dlg-nieuw [value=laser]'); await wacht(700); assert.strictEqual(await p.evaluate(() => window.__majorLaser.ontwerp.vormen.length), 0);
  await tab('ontwerpen'); await p.click('[data-filter=frees]'); await wacht(500); assert(!/Dashproef/.test(await t('#ontwerpen-lijst'))); await p.click('[data-filter=alles]'); await wacht(700); assert(await p.$$eval('#ontwerpen-lijst .open svg path', (x) => x.length > 0), 'plaatje'); await p.click('#ontwerpen-lijst .item:has-text("Dashproef") .open'); await wacht(400); assert.strictEqual(await p.inputValue('#ontwerp-naam'), 'Dashproef'); assert.strictEqual(await p.evaluate(() => window.__majorLaser.ontwerp.vormen.length), 1);
  // Smalle telefoon: niets steekt uit.
  await p.setViewportSize({ width: 320, height: 640 }); await tab('dashboard'); await wacht(400); assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await foto('smal');
  assert.deepStrictEqual(f, []);
  // Zonder verbinding: eerlijke melding.
  await p.route('**/api/**', (r) => r.abort()); await p.reload(); await wacht(900); assert(await p.isVisible('#dash-offline')); assert.strictEqual(await t('#dash-laser b'), 'Dashproef');
  await b.close(); console.log('klopt');
})().catch((e) => { console.error(e); process.exit(1); });
