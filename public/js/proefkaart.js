// Proefkaart: een raster van vakjes, elk met een eigen vermogen en snelheid.
// De waarden worden klein meegegraveerd, zodat je altijd ziet welk vakje welke stand had.
import { uid, nieuweRechthoek, nieuwPad, lijnTekst } from "./geo.js";

export function reeks(van, tot, stappen) {
  const n = Math.max(2, Math.min(10, Math.round(stappen)));
  return Array.from({ length: n }, (_, i) => Math.round(van + ((tot - van) * i) / (n - 1)));
}

export function maakProefkaart({ nummer, materiaal, soort, vermogens, snelheden, vak = 10, tussen = 4, tekst = { vermogen: 30, snelheid: 1500 } }) {
  const th = Math.max(2, Math.min(4, vak * 0.3)); // teksthoogte mm
  const breedteLabel = Math.max(...snelheden.map((s) => String(s).length)) * 0.85 * th + 3;
  const links = 5 + breedteLabel, onder = 5, stap = vak + tussen, rijen = snelheden.length;
  const lagen = [
    { id: "vak", naam: soort === "snijden" ? "Vakjes (snijden)" : "Vakjes (graveren)", kleur: "#1F5FC4", modus: soort === "snijden" ? "lijn" : "vullen", vermogen: 50, snelheid: 1000, passes: 1, interval: 0.1, aan: true },
    { id: "tekst", naam: "Tekst", kleur: "#2E9E44", modus: "lijn", vermogen: tekst.vermogen, snelheid: tekst.snelheid, passes: 1, interval: 0.1, aan: true },
  ];
  const vormen = [];
  const label = (t, x, y) => { const v = nieuwPad("tekst", lijnTekst(t, th), t); v.x = Math.round(x * 100) / 100; v.y = Math.round(y * 100) / 100; vormen.push(v); return v; };
  snelheden.forEach((s, r) => {
    const y = onder + (rijen - 1 - r) * stap;
    vermogens.forEach((p, c) => {
      const v = nieuweRechthoek("vak", links + c * stap, y, vak, vak);
      v.naam = `${p}% · ${s}`;
      v.instelling = soort === "snijden" ? { modus: "lijn", vermogen: p, snelheid: s, passes: 1 } : { modus: "vullen", vermogen: p, snelheid: s, interval: 0.1, passes: 1 };
      vormen.push(v);
    });
    const lv = label(String(s), 0, 0); lv.x = Math.round((links - 2 - lv.w) * 100) / 100; lv.y = Math.round((y + vak / 2 - th / 2) * 100) / 100;
  });
  const boven = onder + (rijen - 1) * stap + vak + 2;
  vermogens.forEach((p, c) => { const lv = label(`${p}%`, 0, boven); lv.x = Math.round((links + c * stap + vak / 2 - lv.w / 2) * 100) / 100; });
  label(`#${nummer}`, 5, boven + th + 3);
  const ontwerp = { id: uid(), naam: `Proefkaart #${nummer} ${materiaal}`.trim(), lagen, vormen, werkgebied: { w: 400, h: 400 }, bijgewerkt: Date.now() };
  const kaart = { id: uid(), nummer, materiaal, soort, vermogens, snelheden, ontwerpId: ontwerp.id, datum: Date.now(), foto: null, gekozen: null };
  return { ontwerp, kaart };
}

// Foto verkleinen tot max 1200 px, als JPEG (klein genoeg voor de database).
export function verkleinFoto(bestand, max = 1200) {
  return new Promise((ok, fout) => {
    const img = new Image(), url = URL.createObjectURL(bestand);
    img.onload = () => {
      const f = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.7));
    };
    img.onerror = () => { URL.revokeObjectURL(url); fout(new Error("Deze foto kon niet worden gelezen.")); };
    img.src = url;
  });
}
