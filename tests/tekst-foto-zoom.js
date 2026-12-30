// Test: zie tests/README.md. Gebruik: node tests/tekst-foto-zoom.js [uitvoermap]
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
  await p.goto(BASIS + '/#laser'); await p.waitForTimeout(800);
  const vb = () => p.getAttribute('#tekening', 'viewBox');
  // Tekst
  await p.click('[data-tool=tekst]'); await p.fill('#form-tekst [name=tekst]', 'Jesse'); await p.selectOption('#form-tekst [name=lettertype]', 'slab');
  await p.fill('#form-tekst [name=hoogte]', '10'); await p.click('#form-tekst button[value=ok]'); await p.waitForTimeout(1500);
  const t = await p.evaluate(() => { const v = window.__majorLaser.ontwerp.vormen.at(-1); return [v.naam, v.w, v.h, v.lijnen.length, JSON.stringify(v.tekst)]; });
  console.log('tekst:', t, '| balk:', await p.innerText('#t-bewerk'));
  console.log('zicht voor:', await vb());
  await p.click('#zoom-werkstuk'); await p.waitForTimeout(300); console.log('na werkstuk:', await vb());
  await p.screenshot({ path: S + '/f6-tekst.png' });
  await p.click('#zoom-in'); console.log('na +:', await vb());
  await p.click('#zoom-alles'); console.log('na alles:', await vb());
  // Tekst aanpassen
  await p.click('#t-bewerk'); await p.fill('#form-tekst [name=tekst]', 'Major'); await p.click('#form-tekst button[value=ok]'); await p.waitForTimeout(800);
  console.log('aangepast:', await p.evaluate(() => { const v = window.__majorLaser.ontwerp.vormen.at(-1); return [v.naam, v.h, window.__majorLaser.ontwerp.vormen.length]; }));
  // Knijpen (twee aanwijzers)
  const r = await p.evaluate(() => { const svg = document.getElementById('tekening'), b = svg.getBoundingClientRect(), cx = b.left + b.width/2, cy = b.top + b.height/2;
    const ev = (t, id, x, y) => svg.dispatchEvent(new PointerEvent(t, { pointerId: id, clientX: x, clientY: y, bubbles: true, pointerType: 'touch' }));
    ev('pointerdown', 11, cx - 20, cy); ev('pointerdown', 12, cx + 20, cy); ev('pointermove', 11, cx - 80, cy); ev('pointermove', 12, cx + 80, cy); ev('pointerup', 11, cx-80, cy); ev('pointerup', 12, cx+80, cy);
    return svg.getAttribute('viewBox'); });
  console.log('na knijpen:', r);
  await p.click('#zoom-alles');
  // Foto
  await p.setInputFiles('#foto-inladen', HIER + '/testfoto.png'); await p.waitForTimeout(1500);
  console.log('foto dialoog open:', await p.isVisible('#dlg-foto'), '| info:', await p.innerText('#foto-info'), '| voorbeeld:', (await p.getAttribute('#foto-voorbeeld', 'src') || '').slice(0, 22));
  await p.selectOption('#form-foto [name=modus]', 'stucki'); await p.waitForTimeout(400);
  await p.screenshot({ path: S + '/f6-foto-dlg.png' });
  await p.click('#form-foto button[value=ok]'); await p.waitForTimeout(2500);
  console.log('lagen:', await p.evaluate(() => window.__majorLaser.ontwerp.lagen.map(l => l.naam)), '| plaatjes:', await p.evaluate(() => document.querySelectorAll('#tekening image').length), '| tijd:', await p.innerText('#taak-tijd'));
  await p.screenshot({ path: S + '/f6-foto.png' });
  // Proefmodus, proefloop, vloeiende kop
  await p.click('[data-deel=taak]'); await p.click('#proefmodus'); await p.waitForTimeout(800);
  await p.click('#proef-donker'); await p.waitForTimeout(300);
  const xs = []; for (let i = 0; i < 20; i++) { xs.push(await p.evaluate(() => document.getElementById('kop-stip')?.getAttribute('cx'))); await p.waitForTimeout(50); }
  console.log('kop-standen in 1 s:', new Set(xs).size, 'verschillend');
  await p.waitForFunction(() => document.getElementById('voortgang-tekst').textContent === 'Klaar.', null, { timeout: 60000 });
  await p.click('#start'); await p.waitForTimeout(2000);
  console.log('start:', await p.innerText('#chip-laser'), '|', await p.innerText('#voortgang-tekst'));
  await p.click('#stop'); await p.waitForTimeout(800);
  console.log('na stop:', await p.innerText('#chip-laser'));
  console.log('fouten:', f);
  await b.close();
})();
