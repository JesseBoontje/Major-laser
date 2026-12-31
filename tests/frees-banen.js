// Rekentest van de freesbanen (zonder scherm). Stopt met foutcode 1 als er iets niet klopt.
const assert = require('assert');
const BASIS = process.env.BASIS || 'http://localhost:8788';
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage(); await p.goto(BASIS + '/#laser');
  const u = await p.evaluate(async () => {
    const F = await import('/js/frees.js'), G = await import('/js/geo.js');
    const frees = { id: 'f', d: 3.175, toeren: 12000, voeding: 600, insteek: 200, gang: 1, lengte: 15 }, f6 = { ...frees, id: 'f6', d: 6 };
    const machine = { w: 400, h: 400, z: 60, vmax: 1200, smax: 12000 }, hout = { w: 140, h: 100, dikte: 6 };
    const R = (x, y, w, h) => G.nieuweRechthoek('a', x, y, w, h), O = (x, y, d) => G.nieuweCirkel('a', x, y, d);
    const plan = (vormen, bewerkingen, h = hout) => F.maakFreesplan({ vormen, bewerkingen: bewerkingen.map((o, i) => ({ id: 'o' + i, frees: 'f', vormen: vormen.map((v) => v.id), ...o })), hout: h, frezen: [frees, f6], machine });
    // Maat van wat blijft staan of weg is, langs een lijn, met fijne simulatie.
    const meet = (r, res = 0.05) => F.simuleer(r, hout, res);
    const uit = {};
    { const v = R(20, 20, 100, 60), pl = plan([v], [{ soort: 'contour', kant: 'buiten', door: true, lipjes: false }]), r = pl.rondes[0], s = meet(pl.rondes);
      const rijM = Math.floor(35 / s.res), kolM = Math.floor(50 / s.res); let br = 0, ho = 0;
      const heel = (i, j) => s.diep[j * s.kol + i] > -0.001;
      for (let i = Math.floor(18.6 / s.res); i < 121.4 / s.res; i++) if (heel(i, rijM)) br++;
      for (let j = Math.floor(18.6 / s.res); j < 81.4 / s.res; j++) if (heel(kolM, j)) ho++;
      let op = 0; for (let i = 1; i < r.bewegingen.length; i++) if (r.bewegingen[i].v === 600) op += Math.hypot(r.bewegingen[i].x - r.bewegingen[i - 1].x, r.bewegingen[i].y - r.bewegingen[i - 1].y);
      uit.contour = { fout: pl.fout, breed: br * s.res, hoog: ho * s.res, res: s.res, weg: op, diepst: Math.min(...r.bewegingen.map((b) => b.z)), tijd: r.tijdSec, kader: r.kader, begin: r.regels.slice(0, 11), eind: r.regels.slice(-3) }; }
    { const v = R(20, 20, 100, 60), pl = plan([v], [{ soort: 'contour', kant: 'buiten', door: true, lipjes: true }]), s = F.simuleer(pl.rondes, hout, 0.1);
      // Loop midden door de gleuf en tel de stukken waar het hout blijft staan.
      const k = pl.rondes[0].kader, rand = []; const pt = (x, y) => rand.push(s.diep[Math.floor(y / s.res) * s.kol + Math.floor(x / s.res)]);
      for (let x = k.x1 + 2; x < k.x2 - 2; x += 0.1) pt(x, k.y1); for (let y = k.y1 + 2; y < k.y2 - 2; y += 0.1) pt(k.x2, y); for (let x = k.x2 - 2; x > k.x1 + 2; x -= 0.1) pt(x, k.y2); for (let y = k.y2 - 2; y > k.y1 + 2; y -= 0.1) pt(k.x1, y);
      let n = 0, lang = 0; rand.forEach((d, i) => { if (d > -5) { lang += 0.1; if (!(rand[i - 1] > -5)) n++; } }); uit.lipjes = { n, gemiddeld: lang / n, hoogste: Math.max(...rand) }; }
    { // Kamer met eiland: alles weg behalve het eiland, niets buiten de rand, niet dieper dan 3.
      const a = R(20, 20, 80, 50), e = O(50, 35, 20), pl = plan([a, e], [{ soort: 'kamer', diepte: 3 }]), s = F.simuleer(pl.rondes, hout, 0.2); let mis = 0, buiten = 0, eiland = 0, dieper = 0;
      for (let j = 0; j < s.rij; j++) for (let i = 0; i < s.kol; i++) { const x = (i + 0.5) * s.res, y = (j + 0.5) * s.res, d = s.diep[j * s.kol + i], q = Math.hypot(x - 60, y - 45);
        const hoek = Math.min(Math.abs(x - 20), Math.abs(x - 100)) < 1.6 && Math.min(Math.abs(y - 20), Math.abs(y - 70)) < 1.6; if (d < -3.001) dieper++;
        if (x > 20.2 && x < 99.8 && y > 20.2 && y < 69.8 && q > 10.2 && !hoek && d > -2.999) mis++; if ((x < 19.8 || x > 100.2 || y < 19.8 || y > 70.2) && d < 0) buiten++; if (q < 9.8 && d < 0) eiland++; }
      uit.kamer = { mis, buiten, eiland, dieper, tijd: pl.tijdSec }; }
    { const g = O(30, 30, 3.175), pl = plan([g], [{ soort: 'boren', door: true }]); const bw = pl.rondes[0].bewegingen; uit.boor = { xy: [...new Set(bw.map((b) => b.x.toFixed(2) + ',' + b.y.toFixed(2)))], diep: Math.min(...bw.map((b) => b.z)), n: bw.filter((b) => b.v === 200 && b.z < 0).length }; }
    { const g = O(30, 30, 12), pl = plan([g], [{ soort: 'boren', door: true }]), s = F.simuleer(pl.rondes, hout, 0.05); let n = 0; for (const d of s.diep) if (d < -6) n++; uit.gat12 = 2 * Math.sqrt((n * s.res * s.res) / Math.PI); }
    { const o = O(30, 30, 20), g = O(35, 35, 10), pl = plan([o, g], [{ soort: 'contour', kant: 'buiten', door: true }]); const eerste = pl.rondes[0].bewegingen[0]; uit.gatEerst = Math.hypot(eerste.x - 40, eerste.y - 40); }
    { const v = [R(20, 20, 40, 30), O(30, 30, 3)], id = v.map((x) => x.id);
      const t = (o, h) => { const q = plan(v, [o], h); return q.fouten.o0 || q.fout; };
      uit.fouten = [t({ soort: 'boren', vormen: [id[1]], door: true, frees: 'f6' }), t({ soort: 'kamer', vormen: [id[1]], diepte: 2 }), t({ soort: 'kamer', diepte: 7 }), t({ soort: 'contour', kant: 'buiten', vormen: id, door: true }), t({ soort: 'kamer', diepte: 16 }, { w: 100, h: 100, dikte: 20 }), t({ soort: 'contour', kant: 'buiten', vormen: [id[0]], door: true }, { w: 30, h: 30, dikte: 6 }), t({ soort: 'contour', kant: 'buiten', vormen: [], door: true })]; }
    { const v = R(20, 20, 40, 30), pl = plan([v], [{ soort: 'kamer', diepte: 2 }, { soort: 'contour', kant: 'buiten', door: true, frees: 'f6' }, { soort: 'contour', kant: 'op', diepte: 1, frees: 'f6' }]); uit.rondes = pl.rondes.map((r) => r.frees.id + ':' + r.ops.length); }
    uit.nooitSnelInHout = true; { const v = [R(20, 20, 80, 50), O(50, 35, 20)], pl = plan(v, [{ soort: 'kamer', diepte: 3 }, { soort: 'contour', kant: 'buiten', door: true, lipjes: true, vormen: [v[0].id] }]); let q = { x: 0, y: 0, z: 5 }; for (const m of pl.rondes[0].bewegingen) { if (!m.v && (Math.hypot(m.x - q.x, m.y - q.y) > 1e-3) && Math.min(m.z, q.z) < 1) uit.nooitSnelInHout = false; q = m; } }
    return uit;
  });
  console.log(JSON.stringify(u, null, 1));
  assert.strictEqual(u.contour.fout, null); assert(Math.abs(u.contour.breed - 100) < 2.1 * u.contour.res + 0.05); assert(Math.abs(u.contour.hoog - 60) < 2.1 * u.contour.res + 0.05); assert(Math.abs(u.contour.diepst + 6.2) < 1e-6);
  // 7 gangen: omtrek 320 + 2πr = 329,97 mm; plus 6,2 mm schuin zakken onder 5 graden = 70,87 mm.
  assert(Math.abs(u.contour.weg - (7 * (320 + Math.PI * 3.175) + 6.2 / Math.tan(Math.PI / 36))) < 1);
  assert(u.lipjes.n >= 3 && Math.abs(u.lipjes.gemiddeld - 5) < 0.6 && Math.abs(u.lipjes.hoogste + 4.5) < 0.01);
  assert(u.kamer.mis === 0 && u.kamer.buiten === 0 && u.kamer.eiland === 0 && u.kamer.dieper === 0);
  assert.deepStrictEqual(u.boor.xy, ['31.59,31.59']); assert.strictEqual(u.boor.n, 7); assert(Math.abs(u.boor.diep + 6.2) < 1e-6);
  assert(Math.abs(u.gat12 - 12) < 0.1); assert(u.gatEerst < 5); assert(u.fouten.every(Boolean)); assert.deepStrictEqual(u.rondes, ['f:1', 'f6:2']); assert(u.nooitSnelInHout);
  await b.close(); console.log('klopt');
})().catch((e) => { console.error(e); process.exit(1); });
