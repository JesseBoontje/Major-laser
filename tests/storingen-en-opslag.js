// Test: zie tests/README.md. Stopt met foutcode 1 als er iets niet klopt.
const assert = require('assert');
const BASIS = process.env.BASIS || 'http://localhost:8788';
const { chromium, devices } = require('playwright');
(async () => {
  const b = await chromium.launch(), f = [];
  const nieuw = async (o = {}) => { const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', (e) => f.push(e.message)); await p.goto(BASIS + '/#laser'); await p.waitForTimeout(900); return p; };
  const p = await nieuw();

  // Storing tijdens een taak: stoppen, niet "klaar" melden.
  const storing = (soort) => p.evaluate(async (soort) => {
    const { Grbl } = await import('/js/grbl.js');
    let c, st = 'Idle', reset = 0; const ontv = [], zeg = (t) => c.enqueue(new TextEncoder().encode(t + '\r\n'));
    const poort = { async open() {}, async close() {}, readable: new ReadableStream({ start(x) { c = x; } }), writable: new WritableStream({ write(k) {
      const t = new TextDecoder().decode(k); if (t.includes('\x18')) { reset++; return; }
      for (const r of t.split('\n').map((s) => s.trim()).filter(Boolean)) {
        if (r === '?') { zeg(`<${st}|MPos:0,0,0|WCO:0,0,0>`); continue; }
        if (r === '!') continue; if (r === '$$') { zeg('ok'); continue; }
        ontv.push(r);
        setTimeout(() => { if (soort === 'alarm' && ontv.length >= 5 && st !== 'Alarm') { st = 'Alarm'; zeg('ALARM:1'); } zeg(st === 'Alarm' ? 'error:9' : soort === 'fout' && r === 'G1 X5 Y0 S500 F1000' ? 'error:33' : 'ok'); if (soort === 'herstart' && ontv.length === 8) zeg('Grbl 1.1h'); }, 5);
      } } }) };
    const g = new Grbl(), ev = []; g.addEventListener('klaar', () => ev.push('klaar')); g.addEventListener('gestopt', (e) => ev.push(e.detail.storing ? 'storing' : 'gestopt'));
    await g.verbind(poort); await new Promise((r) => setTimeout(r, 500));
    g.startTaak(Array.from({ length: 200 }, (_, i) => `G1 X${i} Y0 S500 F1000`));
    await new Promise((r) => setTimeout(r, 300)); if (soort === 'kabel') await g.verbreek();
    await new Promise((r) => setTimeout(r, 900)); return { verstuurd: ontv.length, ev, reset };
  }, soort);
  for (const s of ['fout', 'alarm', 'herstart']) { const r = await storing(s); console.log(s, r); assert.deepStrictEqual(r.ev, ['storing']); assert(r.verstuurd < 60); assert.strictEqual(r.reset, 1); }

  // Volgorde: gat voor buitenrand. Buiten het bed: melding.
  const g = await p.evaluate(async () => {
    const g = await import('/js/gcode.js'), m = await import('/js/geo.js'), lagen = [{ id: 'a', naam: 's', modus: 'lijn', vermogen: 100, snelheid: 300, passes: 1 }];
    const t = g.maakTaak({ lagen, vormen: [m.nieuweRechthoek('a', 10, 10, 50, 30), m.nieuweCirkel('a', 25, 15, 10)], startpunt: 'machine' });
    const k = (x, y, w, h) => ({ x1: x, y1: y, x2: x + w, y2: y + h }), bed = { w: 400, h: 400 };
    return { eerste: t.regels.find((r) => r.startsWith('G0')), n: t.regels.filter((r) => r.startsWith('G0')).length, over: g.buitenBed(k(380, 380, 100, 100), bed, 'machine'), groot: g.buitenBed(k(0, 0, 401, 10), bed, 'kop'), past: g.buitenBed(k(0, 0, 400, 400), bed, 'machine') };
  });
  console.log(g); assert.strictEqual(g.eerste, 'G0 X35 Y20'); assert.strictEqual(g.n, 3); assert(g.over && g.groot); assert.strictEqual(g.past, null);

  // Opslag vol: het ontwerp komt toch in de database, of er staat eerlijk dat het niet bewaard is.
  const vol = async (offline) => p.evaluate(async (offline) => {
    const o = await import('/js/opslag.js'), id = 'vol' + Date.now().toString(36), echt = window.fetch;
    localStorage.clear(); let i = 0; for (const n of [500000, 5000, 100]) try { for (;;) localStorage.setItem('v' + i++, 'x'.repeat(n)); } catch {}
    if (offline) window.fetch = () => Promise.reject(new Error('offline'));
    const r = await o.ontwerpOpslaan({ id, naam: 'Groot', lagen: [], vormen: [{ foto: 'y'.repeat(60000) }] });
    window.fetch = echt; localStorage.clear(); const s = (await fetch('/api/ontwerpen/' + id)).status; await fetch('/api/ontwerpen/' + id, { method: 'DELETE' }); return { r, s };
  }, offline);
  const v1 = await vol(false), v2 = await vol(true); console.log('vol:', v1, 'vol en offline:', v2);
  assert(v1.r.opgeslagen && v1.s === 200); assert(!v2.r.opgeslagen && v2.r.vol);

  // Gewist op het ene apparaat = weg op het andere; nog niet verstuurd blijft staan.
  const p1 = await nieuw(), p2 = await nieuw();
  const doe = (p, actie, id) => p.evaluate(async ([actie, id]) => { const v = (await import('/js/opslag.js')).verzameling('materialen'); if (actie === 'maak') await v.opslaan({ id, naam: 'Wisproef' }); if (actie === 'wis') await v.verwijder(id); return (await v.lijst()).some((m) => m.id === id); }, [actie, id]);
  await doe(p1, 'maak', 'wisproef'); assert(await doe(p2, 'lijst', 'wisproef')); await doe(p1, 'wis', 'wisproef'); assert(!(await doe(p2, 'lijst', 'wisproef')));

  // Werkgebied instellen, waarschuwing, en delen op de telefoon.
  const ip = await nieuw(devices['iPhone 13']);
  await ip.click('[data-tool=rect]'); await ip.click('#bed'); await ip.fill('#form-bed [name=w]', '40'); await ip.click('#form-bed button[value=ok]'); assert(await ip.isVisible('#dlg-bed'));
  await ip.fill('#form-bed [name=w]', '60'); await ip.fill('#form-bed [name=h]', '100'); await ip.click('#form-bed button[value=ok]'); await ip.waitForTimeout(500);
  await ip.click('[data-deel=taak]'); const plek = await ip.evaluate(() => document.getElementById('start').getBoundingClientRect().bottom + scrollY);
  console.log('START op', Math.round(plek), 'px; melding na maat:', await ip.evaluate(() => { const e = document.getElementById('t-w'); return e.value; }));
  await ip.click('[data-deel=maten]'); await ip.fill('#t-w', '70'); await ip.press('#t-w', 'Enter'); await ip.click('[data-deel=taak]');
  const tekst = await ip.innerText('#taak-fout'); console.log(tekst); assert(/past niet/.test(tekst));
  if (process.argv[2]) await ip.screenshot({ path: process.argv[2] + '/telefoon-taak.png' });
  await ip.evaluate(() => fetch('/api/machines/laser', { method: 'DELETE' }));
  console.log('fouten:', f); assert.strictEqual(f.length, 0);
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
