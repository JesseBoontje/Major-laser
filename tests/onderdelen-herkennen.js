// Test: zie tests/README.md. Gebruik: node tests/onderdelen-herkennen.js [uitvoermap]
const path = require('path'), os = require('os');
const BASIS = process.env.BASIS || 'http://localhost:8788';
const HIER = __dirname;
const { chromium, devices } = require('playwright');
const S = process.argv[2] || os.tmpdir();
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext(devices['iPhone 13']);
  await ctx.addInitScript(() => { delete Navigator.prototype.serial; });
  const p = await ctx.newPage(); const f = []; p.on('pageerror', e => f.push(e.message)); p.on('console', m => m.type()==='error' && f.push(m.text()));
  await p.goto(BASIS + '/#laser'); await p.waitForTimeout(800);
  await p.setInputFiles('#foto-inladen', HIER + '/testdelen.png'); await p.waitForTimeout(1500);
  const voor = await p.evaluate(() => { const v = window.__majorLaser.ontwerp.vormen[0]; return [v.x, v.y, v.w, v.h]; });
  console.log('foto voor:', voor);
  // Bijsnijden: kader aan, linkerbovenhoek naar binnen slepen
  await p.click('#foto-bijsnijden'); await p.waitForTimeout(400);
  const r = await p.locator('#foto-voorbeeld').boundingBox();
  const h = await p.locator('[data-hoek="0"]').boundingBox();
  await p.mouse.move(h.x + 10, h.y + 10); await p.mouse.down(); await p.mouse.move(h.x + 10 + r.width * 0.02, h.y + 10 + r.height * 0.02, { steps: 5 }); await p.mouse.up();
  await p.waitForTimeout(400);
  await p.screenshot({ path: S + '/f7-snij.png' });
  await p.click('#foto-bijsnijden'); await p.waitForTimeout(500);
  console.log('info na bijsnijden:', await p.innerText('#foto-info'));
  await p.selectOption('#form-foto [name=modus]', 'drempel'); await p.waitForTimeout(400);
  await p.screenshot({ path: S + '/f7-drempel.png' });
  await p.click('#foto-omzetten'); await p.waitForTimeout(2500);
  console.log('melding:', await p.innerText('#melding'));
  const st = await p.evaluate(() => { const o = window.__majorLaser.ontwerp; return { vormen: o.vormen.length, types: [...new Set(o.vormen.map(v => v.type))], lagen: [...new Set(o.vormen.map(v => v.laag))], kader: (() => { let a=[1e9,1e9,-1e9,-1e9]; for (const v of o.vormen) { a=[Math.min(a[0],v.x),Math.min(a[1],v.y),Math.max(a[2],v.x+v.w),Math.max(a[3],v.y+v.h)]; } return a.map(n=>Math.round(n*10)/10); })() }; });
  console.log('na omzetten:', JSON.stringify(st), '| sel:', await p.innerText('#sel-naam'));
  await p.click('#zoom-werkstuk'); await p.waitForTimeout(400);
  await p.screenshot({ path: S + '/f7-delen.png' });
  // Eén deel aantikken
  await p.evaluate(() => { const el = document.querySelectorAll('#tekening path.vorm')[5]; const svg = document.getElementById('tekening'); const ev = (t) => el.dispatchEvent(new PointerEvent(t, { pointerId: 3, bubbles: true, clientX: 10, clientY: 10 })); ev('pointerdown'); svg.dispatchEvent(new PointerEvent('pointerup', { pointerId: 3, bubbles: true, clientX: 10, clientY: 10 })); }); await p.waitForTimeout(300);
  console.log('na tikken:', await p.innerText('#sel-naam'));
  // Meerdere kiezen
  await p.click('#t-meer'); await p.evaluate(() => { const el = document.querySelectorAll('#tekening path.vorm')[8]; const svg = document.getElementById('tekening'); el.dispatchEvent(new PointerEvent('pointerdown', { pointerId: 4, bubbles: true, clientX: 10, clientY: 10 })); svg.dispatchEvent(new PointerEvent('pointerup', { pointerId: 4, bubbles: true, clientX: 10, clientY: 10 })); }); await p.waitForTimeout(300);
  console.log('meerdere:', await p.innerText('#sel-naam'));
  await p.click('#t-alles'); await p.waitForTimeout(300); console.log('alles:', await p.innerText('#sel-naam'), '| tijd:', await p.innerText('#taak-tijd'));
  console.log('fouten:', f);
  await b.close();
})();
