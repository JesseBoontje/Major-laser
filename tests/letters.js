// Elke letter moet op elke hoogte dezelfde vorm houden (vroeger vielen bij sommige hoogtes letters weg). Stopt met foutcode 1 als er iets niet klopt.
const assert = require('assert');
const BASIS = process.env.BASIS || 'http://localhost:8788';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.goto(BASIS + '/#logboek');
  const r = await p.evaluate(async () => {
    const t = await import('/js/tekst.js'), fout = []; let n = 0;
    const vlak = (l) => l.reduce((s, { p }) => s + p.reduce((a, q, i) => { const m = p[(i + 1) % p.length]; return a + (q[0] * m[1] - m[0] * q[1]) / 2; }, 0), 0);
    const hoogtes = [...Array.from({ length: 38 }, (_, i) => i + 3), 50, 80, 120];
    for (const { id } of t.LETTERTYPES) for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789') {
      const maat = async (h) => vlak(await t.tekstNaarLijnen(c, id, h)) / (h * h), goed = await maat(100);
      for (const h of hoogtes) { n++; const v = await maat(h); if (!(Math.abs(v - goed) <= Math.abs(goed) * 0.02)) fout.push([id, c, h]); }
    }
    return { n, aantal: fout.length, fout: fout.slice(0, 10) };
  });
  console.log(r); assert.strictEqual(r.aantal, 0); await b.close(); console.log('klopt');
})().catch((e) => { console.error(e); process.exit(1); });
