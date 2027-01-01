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
    <p class="zacht klein-tekst">Zwart is snijden. Grijs gestreept is verplaatsen. De machine doet nu niets.</p>
  </div>`;
  d.querySelector(".v-kop b").textContent = titel;
  document.body.append(d); d.showModal();
  const c = d.querySelector("canvas"), schuif = d.querySelector("input");
  let t = 0, loopt = false, snelheid = 10, vorige = null, raf = 0;
  const k = baan.kader;
  function teken() {
    const dpr = Math.min(3, window.devicePixelRatio || 1), W = c.clientWidth, H = c.clientHeight;
    if (c.width !== Math.round(W * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
    const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    const s = Math.min((W - 30) / Math.max(1, k.x2 - k.x1), (H - 30) / Math.max(1, k.y2 - k.y1));
    const ox = (W - (k.x2 - k.x1) * s) / 2 - k.x1 * s, oy = (H + (k.y2 - k.y1) * s) / 2 + k.y1 * s;
    const X = (x) => ox + x * s, Y = (y) => oy - y * s, plek = plekOp(baan, t);
    const lijnen = (tot, snij, kleur, dik, streep) => {
      g.beginPath();
      for (let i = 0; i < tot; i++) { const st = baan.stappen[i]; if (st.snij !== snij) continue; g.moveTo(X(st.x0), Y(st.y0)); g.lineTo(X(st.x1), Y(st.y1)); }
      const st = baan.stappen[tot];
      if (tot < baan.stappen.length && st.snij === snij && tot === plek.n) { g.moveTo(X(st.x0), Y(st.y0)); g.lineTo(X(plek.x), Y(plek.y)); }
      g.strokeStyle = kleur; g.lineWidth = dik; g.setLineDash(streep || []); g.stroke(); g.setLineDash([]);
    };
    const n = baan.stappen.length;
    g.globalAlpha = 0.18; lijnen(n, true, "#23272D", 1); g.globalAlpha = 1;
    lijnen(plek.n, false, "#9A9FA5", 1, [4, 4]); lijnen(plek.n, true, "#23272D", 2);
    g.beginPath(); g.arc(X(plek.x), Y(plek.y), 6, 0, 7); g.fillStyle = "#FF6A13"; g.fill(); g.strokeStyle = "#fff"; g.lineWidth = 2; g.stroke();
    d.querySelector(".v-maat").textContent = `${tijd(t)} van ${tijd(baan.duur)}. Snijden ${tijd(baan.snijtijd)}, verplaatsen ${tijd(baan.verplaatstijd)}.`;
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
  const weg = () => { loopt = false; cancelAnimationFrame(raf); d.close(); d.remove(); };
  d.addEventListener("cancel", (e) => { e.preventDefault(); weg(); });
  d.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.a === "dicht") return weg();
    if (b.dataset.s) snelheid = +b.dataset.s;
    if (b.dataset.a === "speel") { loopt = !loopt; if (loopt) { if (t >= baan.duur) t = 0; vorige = null; raf = requestAnimationFrame(stap); } }
    teken();
  });
  schuif.addEventListener("input", () => { loopt = false; t = (schuif.value / 1000) * baan.duur; teken(); });
  teken();
}
