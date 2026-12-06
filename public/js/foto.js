// Foto graveren: foto inlezen, bewerken (helderheid, contrast, negatief) en omzetten naar puntjes of grijstinten.
export const FOTO_MODI = [
  { id: "jarvis", naam: "Jarvis (fijn, aanrader)" },
  { id: "stucki", naam: "Stucki (scherp)" },
  { id: "floyd", naam: "Floyd-Steinberg" },
  { id: "atkinson", naam: "Atkinson (licht, veel contrast)" },
  { id: "drempel", naam: "Zwart-wit (drempel)" },
  { id: "grijs", naam: "Grijstinten (vermogen varieert)" },
];
export const STANDAARD_FOTO = { modus: "jarvis", helder: 0, contrast: 0, negatief: false, drempel: 50 };

const KERNEN = {
  floyd: [[1, 0, 7], [-1, 1, 3], [0, 1, 5], [1, 1, 1]].map(([x, y, w]) => [x, y, w / 16]),
  jarvis: [[1,0,7],[2,0,5],[-2,1,3],[-1,1,5],[0,1,7],[1,1,5],[2,1,3],[-2,2,1],[-1,2,3],[0,2,5],[1,2,3],[2,2,1]].map(([x, y, w]) => [x, y, w / 48]),
  stucki: [[1,0,8],[2,0,4],[-2,1,2],[-1,1,4],[0,1,8],[1,1,4],[2,1,2],[-2,2,1],[-1,2,2],[0,2,4],[1,2,2],[2,2,1]].map(([x, y, w]) => [x, y, w / 42]),
  atkinson: [[1,0,1],[2,0,1],[-1,1,1],[0,1,1],[1,1,1],[0,2,1]].map(([x, y, w]) => [x, y, w / 8]),
};

// Foto (bestand) → verkleinde JPEG data-URL.
export function laadFotoBestand(bestand, max = 1000) {
  return new Promise((ok, fout) => {
    const url = URL.createObjectURL(bestand), img = new Image();
    img.onload = () => {
      const f = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok({ data: c.toDataURL("image/jpeg", 0.85), w: c.width, h: c.height });
    };
    img.onerror = () => { URL.revokeObjectURL(url); fout(new Error("Deze foto kon niet worden gelezen.")); };
    img.src = url;
  });
}

const beelden = new Map();
export function laadBeeld(data) {
  if (!beelden.has(data)) beelden.set(data, new Promise((ok, fout) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fout(new Error("Foto kon niet worden geladen.")); i.src = data; }));
  return beelden.get(data);
}

// Geeft per pixel een waarde 0..1 (1 = vol vermogen / zwart), kolommen × rijen, rij 0 = bovenkant.
export function rasterVan(img, kolommen, rijen, inst = STANDAARD_FOTO) {
  kolommen = Math.max(1, Math.round(kolommen)); rijen = Math.max(1, Math.round(rijen));
  const c = document.createElement("canvas"); c.width = kolommen; c.height = rijen;
  const g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, kolommen, rijen);
  g.imageSmoothingQuality = "high";
  const u = inst.uitsnede || { x1: 0, y1: 0, x2: 1, y2: 1 }, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  g.drawImage(img, u.x1 * iw, u.y1 * ih, Math.max(1, (u.x2 - u.x1) * iw), Math.max(1, (u.y2 - u.y1) * ih), 0, 0, kolommen, rijen);
  const d = g.getImageData(0, 0, kolommen, rijen).data, n = kolommen * rijen, v = new Float32Array(n);
  const hel = (inst.helder || 0) / 100, con = (inst.contrast || 0) / 100, cf = con >= 0 ? 1 + con * 3 : 1 + con;
  for (let i = 0; i < n; i++) {
    let l = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) / 255; // 1 = wit
    l = (l - 0.5) * cf + 0.5 + hel;
    l = Math.min(1, Math.max(0, l));
    if (inst.negatief) l = 1 - l;
    v[i] = 1 - l; // donkerte
  }
  const modus = inst.modus || "jarvis";
  if (modus === "grijs") return { kolommen, rijen, waarden: v, grijs: true };
  if (modus === "drempel") {
    const t = 1 - (inst.drempel ?? 50) / 100;
    for (let i = 0; i < n; i++) v[i] = v[i] > t ? 1 : 0;
    return { kolommen, rijen, waarden: v, grijs: false };
  }
  const kern = KERNEN[modus] || KERNEN.jarvis;
  for (let y = 0; y < rijen; y++) for (let x = 0; x < kolommen; x++) {
    const i = y * kolommen + x, oud = v[i], nieuw = oud >= 0.5 ? 1 : 0, fout = oud - nieuw;
    v[i] = nieuw;
    for (const [dx, dy, w] of kern) {
      const nx = x + dx, ny = y + dy;
      if (nx >= 0 && nx < kolommen && ny < rijen) v[ny * kolommen + nx] += fout * w;
    }
  }
  return { kolommen, rijen, waarden: v, grijs: false };
}

// Voorbeeld als plaatje (data-URL), zwart = branden.
export function voorbeeldUrl(raster) {
  const { kolommen, rijen, waarden } = raster, c = document.createElement("canvas"); c.width = kolommen; c.height = rijen;
  const g = c.getContext("2d"), im = g.createImageData(kolommen, rijen);
  for (let i = 0; i < waarden.length; i++) { const l = Math.round(255 * (1 - Math.min(1, Math.max(0, waarden[i])))); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = l; im.data[i * 4 + 3] = 255; }
  g.putImageData(im, 0, 0);
  return c.toDataURL("image/png");
}

// Aantal pixels voor een foto van w × h mm bij lijnafstand a mm.
export function rasterMaat(w, h, a) {
  let s = Math.max(0.05, a || 0.1);
  if ((w / s) * (h / s) > 4e6) s = Math.sqrt((w * h) / 4e6); // niet meer dan 4 miljoen puntjes
  return [Math.max(1, Math.round(w / s)), Math.max(1, Math.round(h / s))];
}
