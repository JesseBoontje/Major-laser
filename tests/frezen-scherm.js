// Test van het tabblad Frezen: tekenen, bewerkingen, nulpunt, proefloop, frezen in twee rondes, stop, eigen ontwerp per tabblad.
const assert = require('assert');
const BASIS = process.env.BASIS || 'http://localhost:8788', S = process.argv[2];
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(), c = await b.newContext(devices['iPhone 13']); await c.addInitScript(() => { delete Navigator.prototype.serial; });
  const p = await c.newPage(), f = []; p.on('pageerror', (e) => f.push(e.message)); p.on('console', (m) => m.type() === 'error' && f.push(m.text())); p.on('dialog', (d) => d.accept());
  const foto = (n) => S && p.screenshot({ path: `${S}/frees-${n}.png` }), deel = (d) => p.click(`.delen [data-deel=${d}]`), wacht = (ms) => p.waitForTimeout(ms);
  await p.goto(BASIS + '/#laser'); await wacht(800);
  await p.click('[data-tool=ellipse]'); const laserId = await p.evaluate(() => window.__majorLaser.ontwerp.id);
  await p.click('a[data-tab=frezen]'); await wacht(400);
  assert.strictEqual(await p.evaluate(() => window.__majorLaser.ontwerp.vormen.length), 0); assert(!(await p.isVisible('#foto-inladen + *'))); assert(!(await p.isVisible('#materiaal-keuze')));
  // Hout 120 × 90 × 6
  await p.click('#hout'); await p.fill('#form-hout [name=w]', '80'); await p.fill('#form-hout [name=h]', '60'); await p.fill('#form-hout [name=dikte]', '3'); await p.click('#form-hout [value=ok]');
  await deel('lagen'); await p.click('[data-nieuw-op=contour]'); assert(/Tik eerst/.test(await p.innerText('#melding')));
  await deel('maten'); await p.click('[data-tool=rect]'); await deel('lagen'); await p.click('[data-nieuw-op=contour]'); await wacht(300); await foto('1-bewerking'); await p.click('#form-bewerking [value=ok]');
  await deel('maten'); await p.click('[data-tool=ellipse]'); await p.fill('#t-w', '12'); await p.press('#t-w', 'Enter'); await deel('lagen');
  await p.click('[data-nieuw-op=kamer]'); await p.selectOption('#form-bewerking [name=frees]', 'f2'); await p.fill('#form-bewerking [name=diepte]', '1'); await p.click('#form-bewerking [value=ok]'); await wacht(400);
  const ops = await p.$$eval('#bewerkingen b', (x) => x.map((y) => y.textContent)); console.log(ops); assert.deepStrictEqual(ops, ['1. Kamer', '2. Contour buitenom']); await foto('2-lijst');
  // Te grote frees geeft een duidelijke melding en blokkeert de start.
  await p.click('.bewerking >> nth=0 >> [data-a=bewerk]'); await p.fill('#form-bewerking [name=diepte]', '9'); await p.click('#form-bewerking [value=ok]'); console.log(await p.innerText('.bewerking .fout-tekst >> nth=0')); assert(await p.isVisible('.bewerking .fout-tekst >> nth=0'));
  await p.click('.bewerking >> nth=0 >> [data-a=bewerk]'); await p.fill('#form-bewerking [name=diepte]', '1'); await p.click('#form-bewerking [value=ok]');
  await deel('taak'); await p.click('#simuleer'); await wacht(400); assert(await p.evaluate(() => !!document.getElementById('simulatie'))); await foto('3-simulatie'); await p.click('#simuleer');
  await p.click('#proefmodus'); await wacht(900); assert(await p.isDisabled('#start')); console.log(await p.innerText('#taak-uitleg'));
  await deel('taak'); await p.click('#stap [data-stap="10"]'); await p.click('[data-hoogte="-1"]'); await wacht(800); await p.click('[data-jog="1,0"]'); await wacht(600);
  console.log('positie:', await p.innerText('.positie')); assert(/Z -10,0/.test(await p.innerText('#pos-z')));
  await p.click('#nul-hier'); await p.click('#nul-z'); await wacht(600); assert(/Z 0,0|Z -0,0/.test(await p.innerText('#pos-z'))); await foto('4-kop');
  await deel('taak'); assert(!(await p.isDisabled('#start')));
  const klaar = () => p.waitForFunction(() => !window.__majorLaser.laser.bezig, null, { timeout: 90000 });
  await p.click('#proef-donker'); await wacht(900); const zProef = await p.innerText('#pos-z').catch(() => ''); await klaar(); await wacht(400);
  await p.click('#start'); await wacht(2500); await p.click('#pauze'); await wacht(400); assert(/Gepauzeerd/.test(await p.innerText('#chip-laser'))); await foto('5-bezig'); await p.click('#pauze'); await klaar(); await wacht(400);
  console.log(await p.innerText('#voortgang-tekst'), '|', await p.innerText('#frees-nu')); assert(/Ronde 1 klaar/.test(await p.innerText('#voortgang-tekst'))); assert(await p.isDisabled('#start'));
  await deel('taak'); await p.click('#nul-z'); await deel('taak'); await wacht(300); await p.click('#start'); await wacht(1500);
  // Tijdens de taak niet naar de laser kunnen; STOP werkt.
  await p.click('a[data-tab=laser]'); await wacht(300); assert(await p.evaluate(() => location.hash === '#frezen'));
  await p.click('#stop'); await wacht(1200); assert.strictEqual(await p.innerText('#voortgang-tekst'), 'Gestopt.');
  // Laserstand (32=1) blokkeert frezen; de knop zet hem om.
  await p.evaluate(() => { const l = window.__majorLaser.laser; l.opdracht('$32=1'); l.vraagInstellingen(); }); await wacht(700); assert(await p.isDisabled('#start')); assert(/laserstand/.test(await p.innerText('#taak-fout'))); await p.click('#stand-om'); await wacht(700); assert(!(await p.isDisabled('#start')));
  // Andere machine op het lasertabblad.
  await p.click('a[data-tab=laser]'); await wacht(400); assert.strictEqual(await p.evaluate(() => window.__majorLaser.ontwerp.id), laserId); await p.click('[data-deel=taak]'); assert(await p.isDisabled('#start')); console.log(await p.innerText('#taak-fout'));
  await p.click('#proefmodus'); await wacht(400); await p.click('#proefmodus'); await wacht(900); assert(!(await p.isDisabled('#start'))); await p.click('#proefmodus');
  await p.click('a[data-tab=meer]'); await p.click('a[data-tab=logboek]'); await wacht(600); const log = await p.innerText('#logboek-lijst'); console.log(log.split('\n').slice(0, 4).join(' | ')); assert(/Frezen/.test(log));
  await p.click('a[data-tab=ontwerpen]'); await wacht(3000); await p.click('a[data-tab=laser]'); await p.click('a[data-tab=ontwerpen]'); await wacht(600); assert(/Frees ·/.test(await p.innerText('#ontwerpen-lijst')));
  await p.click('#ontwerpen-lijst .item:has-text("Frees ·") >> nth=0 >> .open'); await wacht(600); assert.strictEqual(await p.evaluate(() => location.hash), '#frezen'); assert.strictEqual(await p.$$eval('.bewerking', (x) => x.length), 2);
  // Frezenbak: aanpassen telt meteen mee.
  await p.click('a[data-tab=meer]'); await p.click('a[data-tab=freesjes]'); await wacht(600); await p.click('#frezen-lijst .item:has-text("3,175") >> [data-a=bewerk]'); await p.fill('#form-frees [name=voeding]', '500'); await p.click('#form-frees [value=ok]'); await wacht(600); assert(/500 mm\/min/.test(await p.innerText('#frezen-lijst')));
  await p.reload(); await wacht(900); await p.click('a[data-tab=frezen]'); await wacht(400); assert(await p.evaluate(() => window.__majorLaser.plan.rondes[1].regels.some((r) => r.endsWith('F500'))));
  await p.evaluate(() => fetch('/api/frezen/f3', { method: 'DELETE' }));
  // Laptop
  const l = await b.newPage({ viewport: { width: 1280, height: 900 } }); l.on('pageerror', (e) => f.push(e.message)); await l.goto(BASIS + '/#frezen'); await l.waitForTimeout(800); assert.strictEqual(await l.innerText('#verbind'), 'Verbind frees'); await l.click('[data-tool=rect]'); await l.click('[data-deel=lagen]'); await l.click('[data-nieuw-op=contour]'); await l.click('#form-bewerking [value=ok]'); await l.waitForTimeout(300); if (S) await l.screenshot({ path: S + '/frees-laptop.png' });
  console.log('fouten:', f); assert.strictEqual(f.length, 0); await b.close(); console.log('klopt');
})().catch((e) => { console.error(e); process.exit(1); });
