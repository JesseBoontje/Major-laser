// Van ontwerp naar G-code voor GRBL (lasermodus, $32=1).
import { wereldLijnen, kaderVan, vastpunt, naarWereld } from "./geo.js";
import { zonderDubbel } from "./dubbel.js";
import { metSnijbreedte, metLipjes } from "./snijbreedte.js";

const f = (n) => (Math.round(n * 1000) / 1000).toString();

// Vul-lijnen: horizontale scanlijnen over alle gesloten vormen van een laag (even-oneven).
export function vulSegmenten(lijnen, afstand) {
  const dicht = lijnen.filter((l) => l.dicht && l.p.length > 2);
  if (!dicht.length || !(afstand > 0)) return [];
  const k = kaderVan(dicht), segs = [];
  let rij = 0;
  for (let y = k.y1 + afstand / 2; y < k.y2; y += afstand, rij++) {
    const xs = [];
    for (const l of dicht) for (let i = 0; i + 1 < l.p.length; i++) {
      const [x1, y1] = l.p[i], [x2, y2] = l.p[i + 1];
      if ((y1 <= y && y2 > y) || (y2 <= y && y1 > y)) xs.push(x1 + ((y - y1) * (x2 - x1)) / (y2 - y1));
    }
    xs.sort((a, b) => a - b);
    const rijSegs = [];
    for (let i = 0; i + 1 < xs.length; i += 2) if (xs[i + 1] - xs[i] > 1e-6) rijSegs.push([[xs[i], y], [xs[i + 1], y]]);
    if (rij % 2) rijSegs.reverse().forEach((s) => s.reverse());
    segs.push(...rijSegs);
  }
  return segs;
}

// Van binnen naar buiten: een gat eerst, daarna de rand eromheen. Anders ligt het deel al los.
export function binnenEerst(lijnen) {
  const opp = (p) => { let a = 0; for (let i = 0; i + 1 < p.length; i++) a += p[i][0] * p[i + 1][1] - p[i + 1][0] * p[i][1]; return Math.abs(a) / 2; };
  const inVorm = ([x, y], p) => { let in_ = false; for (let i = 0; i + 1 < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[i + 1]; if ((y1 > y) !== (y2 > y) && x < x1 + ((y - y1) * (x2 - x1)) / (y2 - y1)) in_ = !in_; } return in_; };
  const l = lijnen.map((x, i) => ({ x, i, k: kaderVan([x]), o: x.dicht ? opp(x.p) : 0 }));
  const ligtIn = (a, b) => b.x.dicht && b.o > a.o && a.k.x1 >= b.k.x1 && a.k.x2 <= b.k.x2 && a.k.y1 >= b.k.y1 && a.k.y2 <= b.k.y2 && inVorm(a.x.p[0], b.x.p);
  for (const a of l) a.diep = l.reduce((n, b) => n + (b !== a && ligtIn(a, b) ? 1 : 0), 0);
  return l.sort((a, b) => b.diep - a.diep || a.i - b.i).map((a) => a.x);
}

// Bouwt de taak. Geeft { regels, kader, tijdSec, lengte } terug.
// opties: { lagen, vormen, sMax, startpunt: 'kop'|'machine', vastpunt: 0..8, snelGang }
export function maakTaak({ lagen, vormen, sMax = 1000, startpunt = "kop", vastpuntIndex = 6, snelGang = 3000, rasters = {}, dubbelWeg = false }) {
  const actief = vormen.filter((v) => lagen.find((l) => l.id === v.laag && l.aan !== false));
  if (!actief.length) throw new Error(vormen.length ? "Alles staat op een uitgezette laag. Zet die laag aan bij Instellen." : "Er is niets om te laseren. Teken of laad eerst iets in.");
  const alles = actief.flatMap(wereldLijnen);
  const kader = kaderVan(alles);
  const [ox, oy] = startpunt === "kop" ? vastpunt(kader, vastpuntIndex) : [0, 0];
  const regels = ["G21", "G90", "M5", ...(startpunt === "kop" ? ["G10 L20 P1 X0 Y0"] : []), "M4 S0"];
  let px = null, py = null, tijd = 0, lengte = 0, dubbel = 0;
  const g0 = (x, y) => {
    x -= ox; y -= oy;
    if (px !== null) tijd += (Math.hypot(x - px, y - py) / snelGang) * 60;
    regels.push(`G0 X${f(x)} Y${f(y)}`); px = x; py = y;
  };
  const g1 = (x, y, s, fr) => {
    x -= ox; y -= oy;
    const d = px === null ? 0 : Math.hypot(x - px, y - py);
    tijd += (d / fr) * 60; lengte += d;
    regels.push(`G1 X${f(x)} Y${f(y)} S${Math.round(s)} F${Math.round(fr)}`); px = x; py = y;
  };
  for (const laag of lagen) {
    if (laag.aan === false) continue;
    const vormenLaag = actief.filter((v) => v.laag === laag.id);
    if (!vormenLaag.length) continue;
    regels.push(`; Laag: ${laag.naam}`);
    // Vormen met een eigen instelling (proefkaart-vakjes) apart; de rest van de laag samen.
    const groepen = [{ inst: laag, vormen: vormenLaag.filter((v) => !v.instelling && v.type !== "foto") }];
    for (const v of vormenLaag.filter((v) => v.instelling && v.type !== "foto")) groepen.push({ inst: { ...laag, ...v.instelling }, vormen: [v] });
    // Foto's: regel voor regel, heen en weer, vermogen per stukje.
    // "; vlak" en "; lijn" zijn er voor het afspelen; de machine slaat ze over.
    for (const v of vormenLaag.filter((v) => v.type === "foto")) {
      const r = rasters[v.id];
      if (!r) throw new Error("De foto is nog niet klaar. Probeer het zo nog eens.");
      const sF = (Math.max(0, Math.min(100, laag.vermogen)) / 100) * sMax, w = naarWereld(v);
      const sx = v.w / r.kolommen, sy = v.h / r.rijen, drempel = r.grijs ? 0.03 : 0.5;
      const niveau = (x) => (r.grijs ? Math.round(Math.min(1, x) * 20) / 20 : x >= 0.5 ? 1 : 0);
      regels.push(`; vlak ${laag.interval || 0.1}`);
      for (let pass = 0; pass < Math.max(1, laag.passes || 1); pass++) {
        let heen = true;
        for (let j = 0; j < r.rijen; j++) {
          const rij = r.waarden.subarray(j * r.kolommen, (j + 1) * r.kolommen);
          let a = -1, b = -1;
          for (let i = 0; i < rij.length; i++) if (rij[i] >= drempel) { if (a < 0) a = i; b = i; }
          if (a < 0) continue;
          const ly = v.h - (j + 0.5) * sy;
          const stappen = [];
          for (let i = a; i <= b; ) { const n = niveau(rij[i]); let k = i; while (k <= b && niveau(rij[k]) === n) k++; stappen.push([i, k, n]); i = k; }
          if (!heen) stappen.reverse();
          const start = heen ? a * sx : (b + 1) * sx;
          g0(...w(start, ly));
          for (const [i, k, n] of stappen) g1(...w((heen ? k : i) * sx, ly), n * sF, laag.snelheid);
          heen = !heen;
        }
      }
    }
    for (const { inst, vormen: vs } of groepen) {
      if (!vs.length) continue;
      const lijnen = vs.flatMap(wereldLijnen);
      const s = (Math.max(0, Math.min(100, inst.vermogen)) / 100) * sMax;
      for (let pass = 0; pass < Math.max(1, inst.passes || 1); pass++) {
        if (inst.modus === "vullen" || inst.modus === "beide") {
          regels.push(`; vlak ${inst.interval || 0.1}`);
          for (const [[x1, y1], [x2, y2]] of vulSegmenten(lijnen, inst.interval || 0.1)) { g0(x1, y1); g1(x2, y2, s, inst.snelheid); }
        }
        if (inst.modus === "lijn" || inst.modus === "beide") {
          // Een rand die twee vormen delen wordt anders twee keer gesneden.
          let snij = binnenEerst(metSnijbreedte(lijnen, inst.kerf));
          const schoon = zonderDubbel(snij);
          if (!pass) dubbel += schoon.aantal;
          if (dubbelWeg && schoon.aantal) snij = schoon.lijnen;
          regels.push("; lijn");
          for (const l of metLipjes(snij, inst.lipje)) { g0(l.p[0][0], l.p[0][1]); for (let i = 1; i < l.p.length; i++) g1(l.p[i][0], l.p[i][1], s, inst.snelheid); }
        }
      }
    }
  }
  regels.push("M5", "G0 X0 Y0");
  if (px !== null) tijd += (Math.hypot(px, py) / snelGang) * 60;
  // Met snijbreedte komt de snede iets buiten de tekening.
  const rand = Math.max(0, ...lagen.filter((l) => l.aan !== false && l.modus !== "vullen").map((l) => l.kerf || 0)) / 2;
  const k = { x1: kader.x1 - ox - rand, y1: kader.y1 - oy - rand, x2: kader.x2 - ox + rand, y2: kader.y2 - oy + rand };
  return { regels, kader: k, tijdSec: Math.round(tijd), lengte, dubbel };
}

// Past de taak op het bed? Geeft een melding in gewone taal, of null.
export function buitenBed(kader, bed, startpunt) {
  const n = (x) => String(Math.round(x * 10) / 10).replace(".", ","), b = kader.x2 - kader.x1, h = kader.y2 - kader.y1;
  if (b > bed.w + 0.01 || h > bed.h + 0.01) return `Het ontwerp is ${n(b)} × ${n(h)} mm en past niet op het werkgebied van ${n(bed.w)} × ${n(bed.h)} mm.`;
  if (startpunt === "machine" && (kader.x1 < -0.01 || kader.y1 < -0.01 || kader.x2 > bed.w + 0.01 || kader.y2 > bed.h + 0.01)) return "Het ontwerp steekt buiten het werkgebied. Verplaats het of maak het kleiner.";
  return null;
}

// Proefloop: het kader langzaam aflopen. Met zacht licht (constant vermogen) of zonder licht.
export function maakProefloop(kader, { licht, vermogenPct = 1, sMax = 1000, snelheid = 1000, startpunt = "kop" }) {
  const { x1, y1, x2, y2 } = kader;
  const s = licht ? Math.max(1, Math.round((vermogenPct / 100) * sMax)) : 0;
  const r = ["G21", "G90", "M5", ...(startpunt === "kop" ? ["G10 L20 P1 X0 Y0"] : []), licht ? `M3 S${s}` : "M5", `G0 X${f(x1)} Y${f(y1)}`];
  for (const [x, y] of [[x2, y1], [x2, y2], [x1, y2], [x1, y1]]) r.push(`G1 X${f(x)} Y${f(y)} F${snelheid}${licht ? ` S${s}` : ""}`);
  r.push("M5", "G0 X0 Y0");
  return r;
}

export function tijdTekst(sec) {
  const m = Math.floor(sec / 60), s = sec % 60;
  return m ? `${m} min ${String(s).padStart(2, "0")} s` : `${s} s`;
}
