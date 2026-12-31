// Test: zie tests/README.md. Gebruik: node tests/materialen-proefkaart.js [uitvoermap]
const path = require('path'), os = require('os');
const BASIS = process.env.BASIS || 'http://localhost:8788';
const HIER = __dirname;
const { chromium, devices } = require('playwright');
const S = process.argv[2] || os.tmpdir();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext(devices['iPhone 13']);
  await ctx.addInitScript(() => { delete Navigator.prototype.serial; });
  const p = await ctx.newPage(); const f = []; p.on('pageerror', e => f.push(e.message)); p.on('console', m => m.type()==='error' && f.push(m.text()));
  p.on('dialog', d => d.accept());
  await p.goto(BASIS + '/#materialen'); await p.waitForTimeout(800);
  console.log('leeg:', (await p.innerText('#materialen-lijst')).slice(0,40));
  await p.click('#materiaal-nieuw');
  await p.fill('#form-materiaal [name=naam]', 'Leer 2 mm'); await p.fill('#form-materiaal [name=gv]', '35'); await p.fill('#form-materiaal [name=gs]', '2500');
  await p.fill('#form-materiaal [name=sv]', '90'); await p.fill('#form-materiaal [name=ss]', '400'); await p.fill('#form-materiaal [name=sp]', '2');
  await p.click('#form-materiaal button[value=ok]'); await p.waitForTimeout(600);
  console.log('materiaal:', (await p.innerText('#materialen-lijst')).replace(/\n/g,' | '));
  await p.click('a[data-tab=meer]'); await p.click('a[data-tab=proefkaarten]'); await p.click('#proefkaart-nieuw'); await p.fill('#form-proefkaart [name=materiaal]', 'Multiplex 3 mm');
  await p.screenshot({ path: S + '/f5-dialoog.png' });
  await p.click('#form-proefkaart button[value=ok]'); await p.waitForTimeout(1200);
  console.log('na proefkaart: scherm', await p.evaluate(() => location.hash), '| ontwerp:', await p.inputValue('#ontwerp-naam'), '| vormen:', await p.evaluate(() => window.__majorLaser.ontwerp.vormen.length), '| tijd:', await p.textContent('#taak-tijd'));
  await p.screenshot({ path: S + '/f5-kaart.png' });
  await p.click('a[data-tab=meer]'); await p.click('a[data-tab=proefkaarten]'); await p.waitForTimeout(1000);
  console.log('proefkaarten:', (await p.innerText('#proefkaarten-lijst')).replace(/\n/g,' | '));
  await p.setInputFiles('#proefkaarten-lijst input[type=file]', path.join(HIER, '../public/icons/icon-512.png')); await p.waitForTimeout(1200);
  console.log('foto zichtbaar:', await p.isVisible('#proefkaarten-lijst img'));
  await p.click('#proefkaarten-lijst [data-a=kies]'); await p.waitForTimeout(400);
  await p.screenshot({ path: S + '/f5-kies.png' });
  await p.click('#kies-raster button >> nth=7'); await p.waitForTimeout(1200);
  console.log('na kiezen:', await p.innerText('#melding'));
  console.log('materialen nu:', (await p.innerText('#materialen-lijst')).replace(/\n/g,' | '));
  // Materiaal kiezen op laser-scherm
  await p.click('a[data-tab=laser]'); await p.waitForTimeout(500);
  await p.click('[data-deel=lagen]');
  const opties = await p.$$eval('#materiaal-keuze option', o => o.map(x => x.textContent));
  console.log('keuze opties:', opties);
  await p.selectOption('#materiaal-keuze', { label: 'Leer 2 mm' }); await p.waitForTimeout(500);
  console.log('lagen na keuze:', await p.evaluate(() => window.__majorLaser.ontwerp.lagen.map(l => `${l.naam} ${l.modus} ${l.vermogen}/${l.snelheid}/${l.passes}`)));
  // Database
  console.log('db materialen:', await p.evaluate(async () => (await (await fetch('/api/materialen')).json()).map(m => m.naam + ' ' + JSON.stringify(m.graveren))));
  console.log('fouten:', f);
  await b.close();
})();
