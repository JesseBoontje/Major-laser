// Inloggen. Server: wrangler dev met TOEGESTAAN=test@example.com in .dev.vars (zonder GEEN_INLOG),
// uitvoer naar een logbestand, met een lege database. Draaien: DEVLOG=dev.log node tests/inloggen.js [map]
const { chromium, devices } = require('playwright');
const fs = require('fs'), assert = require('assert');
const BASIS = process.env.BASIS || 'http://localhost:8788', S = process.argv[2] || require('os').tmpdir();
const codes = () => [...fs.readFileSync(process.env.DEVLOG, 'utf8').matchAll(/Subject: (\d{6}) is je inlogcode/g)].map((m) => m[1]);
const post = (pad, data, headers = {}) => fetch(BASIS + '/api/' + pad, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(data) });

(async () => {
  const b = await chromium.launch(), c = await b.newContext(devices['iPhone 13']), p = await c.newPage(), fouten = [];
  p.on('pageerror', (e) => fouten.push(e.message));
  for (const pad of ['ontwerpen', 'materialen', 'logboek', 'wie']) assert.strictEqual((await fetch(BASIS + '/api/' + pad)).status, 401, pad);
  assert.strictEqual((await fetch(BASIS + '/api/ontwerpen/x', { method: 'DELETE' })).status, 401);
  assert.strictEqual((await fetch(BASIS + '/api/status')).status, 200);

  await p.goto(BASIS); await p.waitForSelector('#inlog:not([hidden])');
  await p.screenshot({ path: S + '/inlog-1.png' });
  // Een vreemd adres krijgt hetzelfde antwoord, maar geen mail.
  const voor = codes().length;
  assert.strictEqual((await post('inloggen/code', { email: 'vreemd@example.com' })).status, 200);
  await p.fill('#inlog-email', 'Test@Example.com'); await p.click('#inlog-mail button');
  await p.waitForSelector('#inlog-code:not([hidden])'); await p.waitForTimeout(500);
  assert.strictEqual(codes().length, voor + 1, 'precies één mail');
  const code = codes().pop(), fout = code === '000000' ? '111111' : '000000';
  await p.screenshot({ path: S + '/inlog-2.png' });
  await p.fill('#inlog-cijfers', fout); await p.click('#inlog-code button[type=submit]');
  await p.waitForFunction(() => document.getElementById('inlog-fout').textContent.includes('klopt niet'));
  await p.fill('#inlog-cijfers', code); await p.click('#inlog-code button[type=submit]');
  await p.waitForSelector('#inlog', { state: 'hidden' });
  assert.strictEqual(await p.evaluate(async () => (await fetch('/api/ontwerpen')).status), 200);
  const k = (await c.cookies()).find((x) => x.name === 'ml_sessie');
  assert.ok(k.httpOnly && k.secure && k.sameSite === 'Lax');
  // Dezelfde code werkt maar één keer.
  assert.strictEqual((await post('inloggen', { email: 'test@example.com', code })).status, 401);
  // Een andere website mag niets wijzigen, ook niet met de cookie.
  assert.strictEqual((await fetch(BASIS + '/api/ontwerpen/x', { method: 'DELETE', headers: { cookie: 'ml_sessie=' + k.value, origin: 'https://elders.example' } })).status, 403);
  await p.reload(); await p.waitForTimeout(1000);
  assert.ok(await p.isHidden('#inlog'), 'blijft ingelogd');
  await p.click('a[data-tab=meer]'); await p.click('a[data-tab=logboek]'); await p.click('#uitloggen');
  await p.waitForSelector('#inlog:not([hidden])');
  assert.strictEqual((await fetch(BASIS + '/api/ontwerpen', { headers: { cookie: 'ml_sessie=' + k.value } })).status, 401, 'oude cookie is dood');
  // Vijf keer fout: ook de goede code werkt daarna niet meer.
  await post('inloggen/code', { email: 'test@example.com' }); await p.waitForTimeout(500);
  const c2 = codes().pop(), f2 = c2 === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) await post('inloggen', { email: 'test@example.com', code: f2 });
  assert.strictEqual((await post('inloggen', { email: 'test@example.com', code: c2 })).status, 401, 'code op na 5 keer');
  // Hooguit drie codes per kwartier.
  assert.strictEqual((await post('inloggen/code', { email: 'test@example.com' })).status, 200);
  assert.strictEqual((await post('inloggen/code', { email: 'test@example.com' })).status, 429);
  console.log('fouten:', fouten); assert.deepStrictEqual(fouten, []);
  console.log('klopt'); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
