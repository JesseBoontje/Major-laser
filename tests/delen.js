// Mensen toelaten en een kopie sturen. Server als bij inloggen.js (TOEGESTAAN=test@example.com, zonder GEEN_INLOG),
// met een lege database. Draaien: DEVLOG=dev.log node tests/delen.js [map]
const { chromium, devices } = require('playwright');
const fs = require('fs'), assert = require('assert');
const BASIS = process.env.BASIS || 'http://localhost:8788', S = process.argv[2] || require('os').tmpdir();
const codes = () => [...fs.readFileSync(process.env.DEVLOG, 'utf8').matchAll(/Subject: (\d{6}) is je inlogcode/g)].map((m) => m[1]);
const wacht = (ms) => new Promise((r) => setTimeout(r, ms));
const EIG = 'test@example.com', GAST = 'gast@example.com';

(async () => {
  const b = await chromium.launch(), fouten = [];
  const apparaat = async (o) => { const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', (e) => fouten.push(e.message)); p.on('dialog', (d) => d.accept()); await p.goto(BASIS); return p; };
  const login = async (p, email) => {
    await p.waitForSelector('#inlog:not([hidden])'); await p.fill('#inlog-email', email); await p.click('#inlog-mail button');
    await p.waitForSelector('#inlog-code:not([hidden])'); await wacht(700);
    await p.fill('#inlog-cijfers', codes().pop()); await p.click('#inlog-code button[type=submit]');
    await p.waitForSelector('#inlog', { state: 'hidden' }); await wacht(1500);
  };
  const api = (p, pad, method = 'GET', body) => p.evaluate(async ([pad, method, body]) => { const r = await fetch('/api/' + pad, { method, headers: { 'content-type': 'application/json' }, body: body && JSON.stringify(body) }); return { s: r.status, d: await r.json() }; }, [pad, method, body]);

  const e = await apparaat({ viewport: { width: 1280, height: 800 } });
  await login(e, EIG);
  await e.goto(BASIS + '/#mensen'); await e.fill('#mens-email', 'Gast@Example.com'); await e.click('#form-mens button'); await wacht(800);
  assert((await e.textContent('#mensen-lijst')).includes(GAST)); await e.screenshot({ path: S + '/mensen.png' });
  await e.goto(BASIS + '/#laser'); await wacht(500);
  await e.click('[data-tool=rect]'); const k = await e.locator('#tekening').boundingBox(); await e.mouse.move(k.x + 100, k.y + 80); await e.mouse.down(); await e.mouse.move(k.x + 180, k.y + 140); await e.mouse.up();
  await e.click('#opslaan'); await e.fill('#dlg-opslaan [name=naam]', 'Plankje'); await e.click('#dlg-opslaan .knop'); await wacht(800);
  await api(e, 'materialen/m1', 'PUT', { id: 'm1', naam: 'Eiken van Jesse', bijgewerkt: Date.now() });
  await e.goto(BASIS + '/#ontwerpen'); await wacht(900); await e.screenshot({ path: S + '/stuur-knop.png' });
  await e.click('#ontwerpen-lijst .item:has-text("Plankje") .stuur'); await e.screenshot({ path: S + '/stuur.png' });
  await e.click('#stuur-wie button'); await wacht(1000);
  const vanMij = (await api(e, 'ontwerpen')).d;
  assert.strictEqual(vanMij.length, 1, 'de kopie staat niet in mijn lijst');

  const g = await apparaat(devices['iPhone 13']);
  await login(g, GAST);
  const zijn = (await api(g, 'ontwerpen')).d;
  assert.deepStrictEqual(zijn.map((o) => o.naam), ['Plankje']); assert.notStrictEqual(zijn[0].id, vanMij[0].id);
  assert.strictEqual((await api(g, 'materialen')).d.length, 0, 'ziet mijn materialen niet');
  assert.strictEqual((await api(g, 'ontwerpen/' + vanMij[0].id)).s, 404, 'kan mijn ontwerp niet lezen');
  assert.strictEqual((await api(g, 'mensen')).s, 403); assert.strictEqual((await api(g, 'stuur', 'POST', { id: zijn[0].id, email: GAST })).s, 403);
  // Hetzelfde id gebruiken of wissen raakt mijn spullen niet.
  await api(g, 'ontwerpen/' + vanMij[0].id, 'PUT', { id: vanMij[0].id, naam: 'Van de gast', bijgewerkt: Date.now() + 1e6 });
  await api(g, 'materialen/m1', 'PUT', { id: 'm1', naam: 'Van de gast', bijgewerkt: Date.now() + 1e6 });
  await api(g, 'materialen/m1', 'DELETE');
  await api(g, 'ontwerpen/' + vanMij[0].id, 'DELETE');
  assert.strictEqual((await api(e, 'ontwerpen/' + vanMij[0].id)).d.naam, 'Plankje');
  assert.strictEqual((await api(e, 'materialen')).d[0].naam, 'Eiken van Jesse');
  await g.goto(BASIS + '/#ontwerpen'); await wacht(1200); await g.screenshot({ path: S + '/gast.png' });
  assert.strictEqual(await g.locator('#ontwerpen-lijst .stuur').count(), 0);
  await g.goto(BASIS + '/#meer'); await wacht(500); assert(await g.isHidden('#meer-mensen-rij'));
  // Koppelen met Claude mag een gast niet.
  const reg = await (await fetch(BASIS + '/oauth/register', { method: 'POST', body: JSON.stringify({ redirect_uris: ['https://claude.ai/cb'] }) })).json();
  await g.goto(`${BASIS}/oauth/authorize?client_id=${reg.client_id}&redirect_uri=https%3A%2F%2Fclaude.ai%2Fcb&response_type=code&code_challenge_method=S256&code_challenge=${'a'.repeat(43)}`);
  assert(!(await g.content()).includes('Toestaan</button>'), 'geen toestemmingsknop');
  // Op hetzelfde apparaat van account wisselen: niets loopt door elkaar.
  await e.goto(BASIS + '/#logboek'); await e.click('#uitloggen'); await wacht(500);
  await login(e, GAST); await e.goto(BASIS + '/#ontwerpen'); await wacht(1500);
  assert.strictEqual((await api(e, 'materialen')).d.length, 0, 'mijn materialen gaan niet mee naar de gast');
  assert.strictEqual(await e.evaluate(() => window.__majorLaser.ontwerp.vormen.length), 0, 'mijn open ontwerp is niet van de gast');
  // Weghalen: meteen buiten.
  const b2 = await apparaat({ viewport: { width: 1280, height: 800 } });
  await g.goto(BASIS); await wacht(500); assert.strictEqual((await api(g, 'wie')).s, 200);
  await e.goto(BASIS + '/#logboek'); await e.click('#uitloggen'); await wacht(500);
  await login(b2, EIG); await api(b2, 'mensen', 'DELETE', { email: GAST });
  assert.strictEqual((await api(g, 'wie')).s, 401, 'weggehaald: meteen buiten');
  console.log('fouten:', fouten); assert.deepStrictEqual(fouten, []);
  console.log('klopt'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
