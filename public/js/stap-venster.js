// Stap voor stap een nieuw freeswerk klaarzetten: hout, vastzetten, nulpunt. Eén vraag per scherm.
const komma = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
const getal = (s) => parseFloat(String(s).replace(",", "."));
const hout = '<path d="M8 38 50 17l42 21v9L50 68 8 47z" fill="#B98F58"/><path d="M50 59v9l42-21v-9z" fill="#9A7343"/><path d="M8 38 50 17l42 21-42 21z" fill="#E9D2A8"/>';
const MANIEREN = {
  klemmen: ["Klemmen", '<path d="M14 24h20v6H14zM16 30v8h5v-8M66 46h20v6H66zM78 52v8h5v-8" fill="#33383F"/>'],
  schroeven: ["Schroeven", '<g fill="#33383F"><circle cx="22" cy="38" r="4"/><circle cx="50" cy="24" r="4"/><circle cx="78" cy="38" r="4"/><circle cx="50" cy="52" r="4"/></g>'],
  tape: ["Dubbelzijdige tape", '<path d="M20 44 62 23l8 4-42 21zM38 53l42-21 4 2-42 21z" fill="#1F5FC4" opacity=".6"/>'],
  bankschroef: ["Bankschroef", '<path d="M4 36 18 29v12L4 48zM96 36 82 29v12l14 7z" fill="#33383F"/>'],
};
const plaatje = (extra) => `<svg class="pic" viewBox="0 0 100 78" aria-hidden="true">${hout}${extra}</svg>`;

export function openStapVenster({ werk, machine, klaar, meld }) {
  const h = { ...werk }; let stap = 0, manier = h.klem > 0 ? "klemmen" : null;
  const d = document.createElement("dialog"); d.className = "dialoog stappen";
  document.body.append(d);
  const weg = () => { d.close(); d.remove(); };
  d.addEventListener("cancel", (e) => { e.preventDefault(); weg(); });
  function toon() {
    const kop = (t) => `<p class="zacht klein-tekst">Stap ${stap + 1} van 3</p><h2>${t}</h2>`;
    const inhoud = [
      `${kop("Welk hout?")}
      <div class="drie"><label>Breedte mm<input name="w" inputmode="decimal" value="${komma(h.w)}"></label><label>Lengte mm<input name="h" inputmode="decimal" value="${komma(h.h)}"></label><label>Dikte mm<input name="dikte" inputmode="decimal" value="${komma(h.dikte)}"></label></div>
      <label>Houtsoort (mag leeg)<input name="soort" list="houtsoorten" value=""></label>
      <p class="zacht klein-tekst">Je machine kan ${komma(machine.w)} × ${komma(machine.h)} mm.</p>`,
      `${kop("Hoe zet je het vast?")}
      <div class="stap-keus">${Object.entries(MANIEREN).map(([k, [naam, extra]]) => `<button type="button" class="knop-licht" data-manier="${k}" aria-pressed="${manier === k}">${plaatje(extra)}${naam}</button>`).join("")}</div>
      ${manier && manier !== "tape" ? `<label>Hoogste punt boven het hout mm<input name="klem" inputmode="decimal" value="${h.klem ? komma(h.klem) : ""}"></label><p class="zacht klein-tekst">De frees rijdt daar 5 mm boven. Zorg dat niets in de freesbaan zelf zit.</p>` : ""}`,
      `${kop("Waar is nul?")}
      <svg class="stap-nul" viewBox="0 0 100 78" aria-label="Nulpunt op de hoek linksvoor, bovenop het hout">${hout}<circle cx="8" cy="38" r="5" fill="#FF6A13" stroke="#fff" stroke-width="2"/></svg>
      <p>Zet de frees op de hoek linksvoor. X en Y op de hoek, Z met de punt net op het hout.</p>
      <p class="zacht klein-tekst">Dat doe je straks op de laptop bij Kop. Begin met een proefloop in de lucht.</p>`,
    ][stap];
    d.innerHTML = `<form>${inhoud}<div class="rij"><button type="button" class="knop-licht" data-a="${stap ? "terug" : "over"}">${stap ? "Terug" : "Overslaan"}</button><button type="submit" class="knop">${stap === 2 ? "Klaar" : "Verder"}</button></div></form>`;
    if (stap === 0) d.querySelector('[name="soort"]').value = h.soort || "";
  }
  function lees() {
    const f = d.querySelector("form");
    if (stap === 0) {
      const w = getal(f.w.value), l = getal(f.h.value), dikte = getal(f.dikte.value);
      if (!(w >= 10 && w <= 3000 && l >= 10 && l <= 3000 && dikte >= 0.5 && dikte <= 200)) return "Controleer de maten van het hout.";
      if (w > machine.w || l > machine.h) return `Dit hout is groter dan wat je machine kan: ${komma(machine.w)} × ${komma(machine.h)} mm.`;
      Object.assign(h, { w, h: l, dikte, soort: f.soort.value.trim() });
    }
    if (stap === 1) {
      if (!manier) return "Kies hoe je het hout vastzet.";
      const klem = manier === "tape" ? 0 : getal(f.klem.value);
      if (!(klem >= 0 && klem <= 100)) return "Vul de hoogte in, van 0 tot 100 mm.";
      h.klem = klem;
    }
    return null;
  }
  d.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.a === "over") return weg();
    if (b.dataset.a === "terug") { stap--; toon(); }
    if (b.dataset.manier) { manier = b.dataset.manier; toon(); }
  });
  d.addEventListener("submit", (e) => {
    e.preventDefault();
    const fout = lees(); if (fout) return meld(fout);
    if (stap === 2) { weg(); return klaar(h); }
    stap++; toon();
  });
  toon(); d.showModal();
}
