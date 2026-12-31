// STEP bekijken, het nulpunt en de assen zetten, en als freeswerk in het ontwerp zetten.
import { leesStep } from "./step.js";
import { bovenaanzicht, gedraaid } from "./step-lijnen.js";
import { beginStand, opKader, verschuif, draaiAssen, moetKantelen, kader } from "./nulpunt.js";
import { maakKijker } from "./kijk3d.js";

const komma = (n) => String(Math.round(n * 100) / 100).replace(".", ",");
const getal = (s) => parseFloat(String(s).replace(",", "."));
const NAMEN = { x: ["links", "midden", "rechts"], y: ["voor", "midden", "achter"], z: ["boven", "onder"] };

// bestand: File. frees: true in het tabblad Frezen. klaar({ naam, res, rand }) zet het in het ontwerp.
export async function openStepVenster({ bestand, frees, klaar, meld }) {
  meld("Model openen. Dit kan een halve minuut duren.");
  const delen = await leesStep(await bestand.arrayBuffer());
  meld("");
  if (!delen.length) throw new Error("In dit bestand zit geen model.");
  const naam = bestand.name.replace(/\.(step|stp)$/i, "");
  const punten = [];
  for (const d of delen) for (const v of d.punten) punten.push(v);
  let stand = opKader(punten, beginStand()), keus = { x: "links", y: "voor", z: "boven" };

  const d = document.createElement("dialog"); d.className = "venster3d";
  d.innerHTML = `<div class="v-kop"><b></b><button type="button" class="klein" data-a="dicht">Sluiten</button></div>
  <div class="v-beeld"><div class="v-3d"></div>
    <div class="v-zichten">${[["boven", "Boven"], ["voor", "Voor"], ["rechts", "Rechts"], ["schuin", "Schuin"]].map(([v, t]) => `<button type="button" class="klein" data-zicht="${v}">${t}</button>`).join("")}</div>
  </div>
  <div class="v-paneel">
    <p class="v-maat num"></p>
    <h3>Nulpunt</h3>
    <p class="zacht klein-tekst">Kies een hoek, of tik op een hoekpunt van het model.</p>
    ${Object.entries(NAMEN).map(([as, n]) => `<div class="v-rij" data-as="${as}">${n.map((k) => `<button type="button" class="klein" data-kies="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div>`).join("")}
    <div class="v-drie">${["X", "Y", "Z"].map((a, i) => `<label>Schuif ${a} mm<input class="num" inputmode="text" data-schuif="${i}" value="0"></label>`).join("")}</div>
    <h3>Draaien</h3>
    <div class="v-rij">${["X", "Y", "Z"].map((a, i) => `<button type="button" class="klein" data-draai="${i}">${a} + 90°</button>`).join("")}</div>
    <div class="v-drie">${["X", "Y", "Z"].map((a, i) => `<label>${a} graden<input class="num" inputmode="text" data-graden="${i}" value="0"></label>`).join("")}</div>
    <p class="v-let" hidden>De frees kan niet kantelen. Leg of klem het hout zo neer als je het hier ziet.</p>
    <button type="button" class="knop-licht" data-a="begin">Terug naar begin</button>
    ${frees ? `<label>Hout rondom extra mm<input class="num" inputmode="decimal" data-rand value="10"></label>` : ""}
    <p class="zacht klein-tekst v-uit"></p>
  </div>
  <div class="v-onder"><button type="button" class="knop" data-a="zet">${frees ? "Maak freeswerk" : "Zet in het ontwerp"}</button></div>`;
  d.querySelector(".v-kop b").textContent = naam;
  document.body.append(d); d.showModal();
  let kijker;
  const weg = () => { kijker?.weg(); d.close(); d.remove(); };
  d.addEventListener("cancel", (e) => { e.preventDefault(); weg(); });

  function werkBij() {
    kijker.zet(delen, stand);
    const k = kader(punten, stand);
    d.querySelector(".v-maat").textContent = `${komma(k.maat[0])} × ${komma(k.maat[1])} mm, ${komma(k.maat[2])} mm dik`;
    d.querySelectorAll("[data-as] [data-kies]").forEach((b) => b.setAttribute("aria-pressed", keus?.[b.parentElement.dataset.as] === b.dataset.kies));
    d.querySelectorAll("[data-graden]").forEach((i) => (i.value = komma(stand.assen[+i.dataset.graden])));
    d.querySelector(".v-let").hidden = !moetKantelen(stand);
    d.querySelector(".v-uit").textContent = frees ? "Op de machine zet je het nulpunt straks op de hoek linksvoor van het hout, bovenop. Het punt hierboven verandert dat niet." : "Alleen de omtrek en de gaten van bovenaf komen in het ontwerp.";
  }
  const opnieuwKiezen = () => { if (keus) stand = opKader(punten, stand, keus.x, keus.y, keus.z); };
  kijker = maakKijker(d.querySelector(".v-3d"), { tik: (m) => { stand = { ...stand, nul: m }; keus = null; werkBij(); } });
  d.addEventListener("click", async (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.zicht) return kijker.zicht(b.dataset.zicht);
    if (b.dataset.kies) { keus = { ...(keus || { x: "links", y: "voor", z: "boven" }), [b.parentElement.dataset.as]: b.dataset.kies }; opnieuwKiezen(); return werkBij(); }
    if (b.dataset.draai) { stand = draaiAssen(stand, +b.dataset.draai, 90); opnieuwKiezen(); return werkBij(); }
    if (b.dataset.a === "begin") { keus = { x: "links", y: "voor", z: "boven" }; stand = opKader(punten, beginStand()); return werkBij(); }
    if (b.dataset.a === "dicht") return weg();
    if (b.dataset.a === "zet") {
      const rand = frees ? getal(d.querySelector("[data-rand]").value) : 0;
      if (frees && !(rand >= 0 && rand <= 200)) return meld("Vul bij het extra hout een maat van 0 tot 200 mm in.");
      b.disabled = true;
      try { klaar({ naam, res: bovenaanzicht(delen, stand), rand }); weg(); }
      catch (err) { b.disabled = false; console.error(err); meld("Van dit model kon geen tekening worden gemaakt.", "fout"); }
    }
  });
  d.addEventListener("change", (e) => {
    const s = e.target.dataset.schuif, g = e.target.dataset.graden;
    if (s !== undefined) {
      // Het veld toont hoeveel je in totaal hebt geschoven sinds het kiezen van het punt.
      const nieuw = getal(e.target.value) || 0, oud = +(e.target.dataset.oud || 0), v = [0, 0, 0]; v[+s] = nieuw - oud;
      e.target.dataset.oud = nieuw; stand = verschuif(stand, v); keus = null; werkBij();
    }
    if (g !== undefined) { const n = getal(e.target.value); if (isFinite(n)) { stand = draaiAssen(stand, +g, n - stand.assen[+g]); opnieuwKiezen(); } werkBij(); }
  });
  d.addEventListener("click", (e) => { if (e.target.closest("[data-kies],[data-draai],[data-a='begin']")) d.querySelectorAll("[data-schuif]").forEach((i) => { i.value = "0"; i.dataset.oud = 0; }); });
  werkBij(); kijker.zicht("schuin");
  d.kijker = kijker;
}

// Van bovenaanzicht naar vormen en bewerkingen. maakVorm(lijn) geeft een vorm op de goede plek.
export function freeswerk(res, rand, { maakVorm, uid, frees = "f3", d: diameter = 3.175 }) {
  const alle = res.buiten.flatMap((l) => l.p);
  const x1 = Math.min(...alle.map((p) => p[0])), y1 = Math.min(...alle.map((p) => p[1])), x2 = Math.max(...alle.map((p) => p[0])), y2 = Math.max(...alle.map((p) => p[1]));
  const r2 = (v) => Math.round(v * 1000) / 1000;
  const vorm = (l) => maakVorm({ dicht: l.dicht, p: l.p.map(([x, y]) => [x - x1 + rand, y - y1 + rand]) });
  const vormen = [], bew = [];
  const erbij = (soort, lijnen, extra) => { const v = lijnen.map(vorm); vormen.push(...v); bew.push({ id: uid(), soort, vormen: v.map((x) => x.id), frees, aan: true, gang: null, lipjes: false, door: false, diepte: 1, ...extra }); };
  const klein = (l) => l.cirkel && l.cirkel.d <= diameter + 0.35;
  // Eerst alles wat binnen ligt, ondiep voor diep; uitsnijden als laatste.
  const boor = new Map(), kamers = [];
  for (const k of res.kamers) {
    if (k.lijnen.length === 1 && klein(k.lijnen[0])) boor.set(k.diepte, [...(boor.get(k.diepte) || []), k.lijnen[0]]);
    else kamers.push(k);
  }
  for (const k of kamers) erbij("kamer", k.lijnen, { diepte: k.diepte });
  for (const [diepte, l] of boor) erbij("boren", l, { diepte });
  const door = res.gaten.filter(klein), groot = res.gaten.filter((l) => !klein(l));
  if (door.length) erbij("boren", door, { door: true, diepte: res.dikte });
  if (groot.length) erbij("contour", groot, { kant: "binnen", door: true, diepte: res.dikte });
  erbij("contour", res.buiten, { kant: "buiten", door: true, lipjes: true, diepte: res.dikte });
  return { vormen, bewerkingen: bew, hout: { w: r2(x2 - x1 + 2 * rand), h: r2(y2 - y1 + 2 * rand), dikte: res.dikte } };
}
