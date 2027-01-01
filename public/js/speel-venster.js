// Vooraf afspelen: laat zien wat de machine gaat doen, met precies de regels die ernaartoe gaan.
import { leesBaan, plekOp } from "./speel.js";

const tijd = (s) => { s = Math.round(s); return s >= 60 ? `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s` : `${s} s`; };

export function openSpeelVenster({ regels, titel, snelGang = 3000 }) {
  const baan = leesBaan(regels, { snelGang });
  if (!baan.stappen.length) throw new Error("Er is niets om af te spelen.");
  const d = document.createElement("dialog"); d.className = "venster3d speel";
  d.innerHTML = `<div class="v-kop"><b></b><button type="button" class="klein" data-a="dicht">Sluiten</button></div>
  <div class="v-beeld"><canvas></canvas></div>
  <div class="v-paneel">
    <p class="v-maat num"></p>
    <input type="range" min="0" max="1000" value="0" aria-label="Plek in de taak">
    <div class="v-rij"><button type="button" class="knop" data-a="speel">Afspelen</button><button type="button" class="klein" data-s="1">1×</button><button type="button" class="klein" data-s="10">10×</button><button type="button" class="klein" data-s="60">60×</button></div>
    <p class="zacht klein-tekst" data-uitleg>Hoe donkerder, hoe meer vermogen. Grijs gestreept is verplaatsen. De machine doet nu niets.</p>
  </div>`;
  d.querySelector(".v-kop b").textContent = titel;
  document.body.append(d); d.showModal();
  if (regels.some((r) => /^G0 Z|^G1 Z/.test(r))) d.querySelector("[data-uitleg]").textContent = "Zwart is frezen. Grijs gestreept is verplaatsen. De machine doet nu niets.";
  const c = d.querySelector("canvas"), schuif = d.querySelector("input");
  let t = 0, loopt = false, snelheid = 10, vorige = null, raf = 0;
  const k = baan.kader, n = baan.stappen.length;
  const heeftZ = baan.stappen.some((st) => st.z0 !== st.z1);
  const maxS = baan.stappen.reduce((m, st) => Math.max(m, st.s || 0), 0) || 1;
  // Vlakken (foto, vulling) worden op een eigen doek getekend, met de echte lijnafstand als dikte.
  // Zo blijven tinten en puntjes zichtbaar, en hoeft elk beeldje alleen het nieuwe stuk erbij.
  const fijn = baan.stappen.reduce((m, st) => (st.vlak ? Math.min(m, st.vlak) : m), Infinity);
  const bw = Math.max(1, k.x2 - k.x1), bh = Math.max(1, k.y2 - k.y1);
  const res = Math.min(1 / fijn, 2400 / Math.max(bw, bh)); // puntjes per mm
  const doek = () => { const e = document.createElement("canvas"); e.width = Math.ceil(bw * res) + 2; e.height = Math.ceil(bh * res) + 2; return e; };
  const DX = (x) => (x - k.x1) * res + 1, DY = (y) => (k.y2 - y) * res + 1;
  function brand(g, van, tot) {
    g.fillStyle = g.strokeStyle = "#23272D";
    for (let i = van; i < tot; i++) {
      const st = baan.stappen[i]; if (!st.vlak || !st.snij) continue;
      const dik = Math.max(1, st.vlak * res); g.globalAlpha = st.s / maxS;
      if (Math.abs(st.y1 - st.y0) < 1e-6) g.fillRect(DX(Math.min(st.x0, st.x1)), DY(st.y0) - dik / 2, Math.abs(st.x1 - st.x0) * res, dik);
      else { g.lineWidth = dik; g.beginPath(); g.moveTo(DX(st.x0), DY(st.y0)); g.lineTo(DX(st.x1), DY(st.y1)); g.stroke(); }
    }
    g.globalAlpha = 1;
  }
  const heeftVlak = Number.isFinite(fijn);
  const straks = heeftVlak ? doek() : null, klaar = heeftVlak ? doek() : null;
  let gebrand = 0;
  if (heeftVlak) brand(straks.getContext("2d"), 0, n);
  function teken() {
    const dpr = Math.min(3, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const s = Math.min((W - 30) / bw, (H - 30) / bh);
    const ox = (W - (k.x2 - k.x1) * s) / 2 - k.x1 * s, oy = (H + (k.y2 - k.y1) * s) / 2 + k.y1 * s;
    const X = (x) => ox + x * s, Y = (y) => oy - y * s, plek = plekOp(baan, t);
    // Losse lijnen en verplaatsingen gaan rechtstreeks op het scherm.
    const lijnen = (tot, kies, kleur, dik, streep) => {
      g.beginPath();
      for (let i = 0; i < tot; i++) { const st = baan.stappen[i]; if (!kies(st)) continue; g.moveTo(X(st.x0), Y(st.y0)); g.lineTo(X(st.x1), Y(st.y1)); }
      const st = baan.stappen[tot];
      if (tot < n && tot === plek.n && kies(st)) { g.moveTo(X(st.x0), Y(st.y0)); g.lineTo(X(plek.x), Y(plek.y)); }
      g.strokeStyle = kleur; g.lineWidth = dik; g.setLineDash(streep || []); g.stroke(); g.setLineDash([]);
    };
    const los = (st) => st.snij && !st.vlak, weg = (st) => !st.snij && !st.vlak;
    if (heeftVlak) {
      const kg = klaar.getContext("2d");
      if (plek.n < gebrand) { kg.clearRect(0, 0, klaar.width, klaar.height); gebrand = 0; }
      brand(kg, gebrand, plek.n); gebrand = plek.n;
      g.imageSmoothingQuality = "high";
      const plaats = [X(k.x1 - 1 / res), Y(k.y2 + 1 / res), (straks.width / res) * s, (straks.height / res) * s];
      g.globalAlpha = 0.18; g.drawImage(straks, ...plaats); g.globalAlpha = 1; g.drawImage(klaar, ...plaats);
    }
    g.globalAlpha = 0.18; lijnen(n, los, "#23272D", 1); g.globalAlpha = 1;
    lijnen(plek.n, weg, "#9A9FA5", 1, [4, 4]); lijnen(plek.n, los, "#23272D", 2);
    g.beginPath(); g.arc(X(plek.x), Y(plek.y), 6, 0, 7); g.fillStyle = "#FF6A13"; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke();
    d.querySelector(".v-maat").textContent = `${tijd(t)} van ${tijd(baan.duur)}. ${heeftZ ? "Frezen" : "Branden"} ${tijd(baan.snijtijd)}, verplaatsen ${tijd(baan.verplaatstijd)}.`;
    d.querySelector('[data-a="speel"]').textContent = loopt ? "Pauze" : "Afspelen";
    d.querySelectorAll("[data-s]").forEach((b) => b.setAttribute("aria-pressed", +b.dataset.s === snelheid));
  }
  function stap(nu) {
    if (!loopt) return;
    if (vorige !== null) t = Math.min(baan.duur, t + ((nu - vorige) / 1000) * snelheid);
    vorige = nu; schuif.value = Math.round((t / baan.duur) * 1000);
    if (t >= baan.duur) loopt = false;
    teken(); raf = requestAnimationFrame(stap);
  }
  const dicht = () => { loopt = false; cancelAnimationFrame(raf); d.close(); d.remove(); };
  d.addEventListener("cancel", (e) => { e.preventDefault(); dicht(); });
  d.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.a === "dicht") return dicht();
    if (b.dataset.s) snelheid = +b.dataset.s;
    if (b.dataset.a === "speel") { loopt = !loopt; if (loopt) { if (t >= baan.duur) t = 0; vorige = null; raf = requestAnimationFrame(stap); } }
    teken();
  });
  schuif.addEventListener("input", () => { loopt = false; t = (schuif.value / 1000) * baan.duur; teken(); });
  teken();
}
