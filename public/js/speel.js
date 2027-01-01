// Vooraf afspelen: leest precies de regels die naar de machine gaan, niet het ontwerp.
// snelGang = snelheid van G0 in mm/min. Geeft { stappen, duur, snijtijd, verplaatstijd, kader }.
export function leesBaan(regels, { snelGang = 3000 } = {}) {
  let x = 0, y = 0, z = 0, f = 0, s = 0, soort = 0, aan = false, vlak = 0, t = 0, snijtijd = 0, verplaats = 0, heeftZ = false;
  const stappen = [], kader = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
  for (const regel of regels) {
    const merk = /^;\s*(vlak|lijn)\s*([\d.]*)/.exec(regel);
    if (merk) vlak = merk[1] === "vlak" ? +merk[2] || 0.1 : 0; // lijnafstand in mm, 0 = losse lijn
    const r = regel.replace(/;.*$/, "").trim().toUpperCase();
    if (!r) continue;
    const w = {};
    for (const m of r.matchAll(/([A-Z])\s*(-?[\d.]+)/g)) (w[m[1]] ||= []).push(+m[2]);
    if (w.M) for (const m of w.M) { if (m === 3 || m === 4) aan = true; if (m === 5) aan = false; }
    if (w.S) s = w.S[0];
    if (w.F) f = w.F[0];
    const g = w.G || [];
    if (g.includes(4)) { const d = w.P?.[0] || 0; stappen.push({ soort: "wacht", x0: x, y0: y, z0: z, x1: x, y1: y, z1: z, t, duur: d, snij: false }); t += d; continue; }
    if (g.includes(10) || g.includes(92)) continue; // nulpunt zetten beweegt niets
    if (g.includes(0)) soort = 0; if (g.includes(1)) soort = 1;
    if (!w.X && !w.Y && !w.Z) continue;
    if (w.Z) heeftZ = true;
    const x1 = w.X ? w.X[0] : x, y1 = w.Y ? w.Y[0] : y, z1 = w.Z ? w.Z[0] : z;
    const afstand = Math.hypot(x1 - x, y1 - y, z1 - z), v = soort === 0 || !f ? snelGang : f;
    const duur = (afstand / v) * 60;
    // Laser: snijden = G1 met vermogen. Frees: snijden = onder de bovenkant van het hout.
    const snij = heeftZ ? soort === 1 && Math.min(z, z1) < 0 : soort === 1 && aan && s > 0;
    stappen.push({ soort: soort ? "lijn" : "snel", x0: x, y0: y, z0: z, x1, y1, z1, t, duur, snij, s: snij ? s : 0, vlak });
    if (snij) snijtijd += duur; else verplaats += duur;
    t += duur;
    for (const [px, py] of [[x, y], [x1, y1]]) { kader.x1 = Math.min(kader.x1, px); kader.y1 = Math.min(kader.y1, py); kader.x2 = Math.max(kader.x2, px); kader.y2 = Math.max(kader.y2, py); }
    x = x1; y = y1; z = z1;
  }
  return { stappen, duur: t, snijtijd, verplaatstijd: verplaats, kader };
}

// Waar is de machine op tijdstip t? Geeft { x, y, z, n } met n = aantal afgeronde stappen.
export function plekOp(baan, t) {
  const st = baan.stappen;
  if (!st.length) return { x: 0, y: 0, z: 0, n: 0 };
  let a = 0, b = st.length;
  while (a < b) { const m = (a + b) >> 1; if (st[m].t + st[m].duur <= t) a = m + 1; else b = m; }
  if (a >= st.length) { const l = st[st.length - 1]; return { x: l.x1, y: l.y1, z: l.z1, n: st.length }; }
  const s = st[a], k = s.duur ? Math.max(0, (t - s.t) / s.duur) : 0;
  return { x: s.x0 + (s.x1 - s.x0) * k, y: s.y0 + (s.y1 - s.y0) * k, z: s.z0 + (s.z1 - s.z0) * k, n: a };
}
