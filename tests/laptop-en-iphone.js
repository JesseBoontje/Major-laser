// Test: zie tests/README.md. Gebruik: node tests/laptop-en-iphone.js [uitvoermap]
const path = require('path'), os = require('os');
const BASIS = process.env.BASIS || 'http://localhost:8788';
const HIER = __dirname;
const { chromium, devices } = require('playwright');
const S = process.argv[2] || os.tmpdir();
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1366, height: 900 } });
  await ctx.addInitScript({ path: HIER + '/nep-grbl.js' });
  const p = await ctx.newPage(); const fouten = [];
  p.on('pageerror', e => fouten.push(e.message)); p.on('console', m => m.type() === 'error' && fouten.push(m.text()));
  p.on('dialog', d => d.accept());
  await p.goto(BASIS + '/#laser'); await p.waitForTimeout(800);
  // Rechthoek, maat aanpassen
  await p.click('[data-tool=rect]');
  await p.fill('#t-w', '80'); await p.press('#t-w', 'Enter');
  console.log('na breedte 80 (slot aan):', await p.inputValue('#t-w'), await p.inputValue('#t-h'));
  await p.click('#t-vast button:nth-child(7)'); // linksonder
  await p.fill('#t-x', '10'); await p.press('#t-x', 'Enter'); await p.fill('#t-y', '20'); await p.press('#t-y', 'Enter');
  let v = await p.evaluate(() => window.__majorLaser.ontwerp.vormen[0]);
  console.log('rechthoek:', v.x, v.y, v.w, v.h);
  await p.fill('#t-rot', '90'); await p.press('#t-rot', 'Enter');
  console.log('na draai: B', await p.inputValue('#t-w'), 'H', await p.inputValue('#t-h'));
  await p.fill('#t-rot', '0'); await p.press('#t-rot', 'Enter');
  // Slepen
  const box = await p.locator('path.vorm').first().boundingBox();
  await p.mouse.move(box.x + box.width/2, box.y + box.height/2); await p.mouse.down(); await p.mouse.move(box.x + box.width/2 + 40, box.y + box.height/2, { steps: 5 }); await p.mouse.up();
  v = await p.evaluate(() => window.__majorLaser.ontwerp.vormen[0]); console.log('na slepen x:', v.x);
  // SVG inladen
  const fs = require('fs'); fs.writeFileSync(S + '/proef.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="100mm" height="50mm" viewBox="0 0 100 50"><path d="M10 10 h80 v30 h-80 z M20 20 h10 v10 h-10 z"/><circle cx="70" cy="25" r="8"/></svg>');
  await p.setInputFiles('#inladen', S + '/proef.svg'); await p.waitForTimeout(500);
  v = await p.evaluate(() => window.__majorLaser.ontwerp.vormen.at(-1));
  console.log('svg ingeladen:', v.type, v.w.toFixed(2), v.h.toFixed(2), 'lijnen', v.lijnen.length);
  // Verbinden
  await p.click('#verbind'); await p.waitForTimeout(800);
  console.log('chip:', await p.innerText('#chip-laser'), '| start knop actief:', await p.isEnabled('#start'));
  await p.click('[data-deel=taak]');
  // Met een echte machine blijft START uit tot alles is afgevinkt.
  console.log('vinkjes:', await p.innerText('#vinken'), '| start actief zonder vinkjes:', await p.isEnabled('#start'));
  if (await p.isEnabled('#start')) throw new Error('START mag niet aan zonder vinkjes');
  const vink = async () => { for (const i of await p.locator('#vinken input').all()) await i.check(); };
  await p.click('[data-jog="1,0"]'); await p.waitForTimeout(400);
  console.log('positie na jog 10:', await p.innerText('#pos-x'));
  await p.click('#nul-hier'); await p.waitForTimeout(400);
  console.log('positie na nulpunt:', await p.innerText('#pos-x'));
  console.log('tijd:', await p.innerText('#taak-tijd'));
  await p.click('#proef-licht'); await p.waitForTimeout(1500);
  const proef = await p.evaluate(() => window.__ontvangen.filter(r => r.startsWith('M3') || r.includes('F1000')).slice(0,3));
  console.log('proefloop:', proef);
  // Start, pauze, verder
  await vink(); console.log('start actief na vinkjes:', await p.isEnabled('#start'));
  await p.click('#start'); await p.waitForTimeout(150);
  console.log('vinkjes na start gewist:', await p.locator('#vinken input:checked').count() === 0);
  await p.click('#pauze'); await p.waitForTimeout(300);
  console.log('tijdens pauze:', await p.innerText('#chip-laser'), '| knop:', await p.innerText('#pauze'));
  await p.click('#pauze');
  await p.waitForFunction(() => document.getElementById('voortgang-tekst').textContent === 'Klaar.', null, { timeout: 60000 });
  console.log('taak klaar, regels ontvangen:', await p.evaluate(() => window.__ontvangen.length));
  // Stop met spatie tijdens taak
  await vink(); await p.click('#start'); await p.waitForTimeout(150); await p.click('body', { position: { x: 5, y: 600 } }); await p.keyboard.press('Space'); await p.waitForTimeout(400);
  console.log('na spatie:', await p.innerText('#voortgang-tekst'));
  await p.screenshot({ path: S + '/f4-laptop.png' });
  await p.waitForTimeout(3000);
  await p.click('a[data-tab=meer]'); await p.click('a[data-tab=logboek]'); await p.waitForTimeout(800);
  console.log('logboek:', (await p.innerText('#logboek-lijst')).replace(/\n/g,' | '));
  await p.click('a[data-tab=ontwerpen]'); await p.waitForTimeout(800);
  console.log('ontwerpen:', (await p.innerText('#ontwerpen-lijst')).replace(/\n/g,' | '));
  // Herladen: blijft ontwerp bewaard?
  await p.reload(); await p.waitForTimeout(800);
  console.log('na herladen vormen:', await p.evaluate(() => window.__majorLaser.ontwerp.vormen.length));
  console.log('fouten laptop:', fouten);
  // iPhone
  const ip = await (await b.newContext(devices['iPhone 13'])).newPage(); const f2 = [];
  ip.on('pageerror', e => f2.push(e.message));
  await ip.addInitScript(() => { delete Navigator.prototype.serial; });
  await ip.goto(BASIS + '/#laser'); await ip.waitForTimeout(1000);
  await ip.click('[data-tool=ellipse]'); await ip.waitForTimeout(300);
  console.log('iphone positie-paneel verborgen:', await ip.isHidden('#paneel-positie'), '| uitleg:', await ip.innerText('#taak-uitleg'));
  await ip.screenshot({ path: S + '/f4-iphone.png', fullPage: false });
  console.log('fouten iphone:', f2);
  await b.close();
})();
