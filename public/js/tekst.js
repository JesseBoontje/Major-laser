// Tekst met echte lettertypes, omgezet naar lijnen (mm, Y omhoog).
import { padNaarLijnen } from "./geo.js";

export const LETTERTYPES = [
  { id: "plex", naam: "Strak (Plex)", bestand: "ibm-plex-sans-latin-400-normal.woff" },
  { id: "plex-vet", naam: "Strak vet", bestand: "ibm-plex-sans-latin-700-normal.woff" },
  { id: "slab", naam: "Schreef vet (Slab)", bestand: "roboto-slab-latin-700-normal.woff" },
  { id: "smal", naam: "Smal (Oswald)", bestand: "oswald-latin-400-normal.woff" },
  { id: "hand", naam: "Handschrift (Pacifico)", bestand: "pacifico-latin-400-normal.woff" },
  { id: "stencil", naam: "Stencil", bestand: "allerta-stencil-latin-400-normal.woff" },
];

let ot = null;
const geladen = {};
async function laad(id) {
  const lt = LETTERTYPES.find((l) => l.id === id) || LETTERTYPES[0];
  if (!geladen[lt.id]) geladen[lt.id] = (async () => {
    ot = ot || (await import("./opentype.js"));
    const r = await fetch("/fonts/" + lt.bestand);
    if (!r.ok) throw new Error("Lettertype kon niet worden geladen.");
    return ot.parse(await r.arrayBuffer());
  })().catch((e) => { delete geladen[lt.id]; throw e; });
  return geladen[lt.id];
}

// Letters één voor één plaatsen (met spatiëring), zonder de lettervervanging van opentype.js die niet alle lettertypes aankan.
function kern(font, a, b) { try { return font.getKerningValue(a, b) || 0; } catch { return 0; } }
function glyphs(font, tekst) { return [...tekst].map((c) => font.charToGlyph(c)); }
function breedte(font, tekst, grootte) {
  const g = glyphs(font, tekst), f = grootte / font.unitsPerEm;
  return g.reduce((som, gl, i) => som + (gl.advanceWidth || 0) * f + (i ? kern(font, g[i - 1], gl) * f : 0), 0);
}
// Zelf uitschrijven: toPathData van opentype.js geeft bij sommige maten NaN (afrondfout), en dan valt een letter weg.
const padTekst = (cs) => cs.map((c) => c.type + ["x1", "y1", "x2", "y2", "x", "y"].filter((k) => c[k] !== undefined).map((k) => c[k].toFixed(3)).join(" ")).join("");
function pad(font, tekst, x, y, grootte) {
  const g = glyphs(font, tekst), f = grootte / font.unitsPerEm; let d = "";
  g.forEach((gl, i) => { if (i) x += kern(font, g[i - 1], gl) * f; d += padTekst(gl.getPath(x, y, grootte).commands); x += (gl.advanceWidth || 0) * f; });
  return d;
}

// hoogte = hoogte van een hoofdletter in mm. uitlijnen: 'links' | 'midden' | 'rechts'.
export async function tekstNaarLijnen(tekst, lettertype, hoogte, uitlijnen = "links") {
  const font = await laad(lettertype);
  const hBox = font.charToGlyph("H").getBoundingBox();
  const kapHoogte = (hBox.y2 - hBox.y1) || font.unitsPerEm * 0.7;
  const grootte = (hoogte * font.unitsPerEm) / kapHoogte;
  const regels = String(tekst).split("\n");
  const breedtes = regels.map((r) => breedte(font, r, grootte));
  const maxB = Math.max(...breedtes, 0);
  const lijnen = [];
  regels.forEach((r, i) => {
    if (!r.trim()) return;
    const dx = uitlijnen === "midden" ? (maxB - breedtes[i]) / 2 : uitlijnen === "rechts" ? maxB - breedtes[i] : 0;
    const d = pad(font, r, dx, i * hoogte * 1.6, grootte);
    if (!d) return;
    for (const l of padNaarLijnen(d)) lijnen.push({ dicht: l.dicht, p: l.p.map(([x, y]) => [x, -y]) });
  });
  if (!lijnen.length) throw new Error("Typ eerst een tekst.");
  return lijnen;
}
