// De G-code bekijken: precies de regels die bij START naar de machine gaan.
// Alleen de zichtbare regels staan op het scherm, want een foto geeft er honderdduizenden.
const HOOG = 20;

export function openCodeVenster({ regels, titel }) {
  const d = document.createElement("dialog"); d.className = "dialoog code-venster";
  d.innerHTML = `<div class="code-kop"><b></b><button type="button" class="klein">Sluiten</button></div>
  <p class="zacht klein-tekst num"></p>
  <div class="code-lijst" tabindex="0" aria-label="G-code"><div><pre></pre></div></div>`;
  d.querySelector("b").textContent = titel;
  d.querySelector("p").textContent = `${regels.length.toLocaleString("nl-NL")} regels`;
  document.body.append(d); d.showModal();
  const lijst = d.querySelector(".code-lijst"), ruimte = lijst.firstElementChild, pre = ruimte.firstElementChild;
  const breed = String(regels.length).length;
  ruimte.style.height = regels.length * HOOG + "px";
  function teken() {
    const van = Math.max(0, Math.floor(lijst.scrollTop / HOOG) - 20), tot = Math.min(regels.length, van + Math.ceil(lijst.clientHeight / HOOG) + 40);
    pre.style.transform = `translateY(${van * HOOG}px)`;
    pre.textContent = regels.slice(van, tot).map((r, i) => `${String(van + i + 1).padStart(breed)}  ${r}`).join("\n");
  }
  lijst.addEventListener("scroll", teken);
  const weg = () => { d.close(); d.remove(); };
  d.addEventListener("cancel", (e) => { e.preventDefault(); weg(); });
  d.querySelector("button").addEventListener("click", weg);
  teken();
}
