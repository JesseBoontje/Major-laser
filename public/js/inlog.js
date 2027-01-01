// Inlogscherm: mailadres, code uit de mail, klaar. De STOP-knop blijft altijd bereikbaar.
import { zetWie } from "./opslag.js";
const $ = (id) => document.getElementById(id);

export function zetInlog({ bezig, klaar, meld }) {
  const scherm = $("inlog"), mailForm = $("inlog-mail"), codeForm = $("inlog-code"), fout = $("inlog-fout");
  let email = "", wacht = 0;

  const stap = (metCode) => { mailForm.hidden = metCode; codeForm.hidden = !metCode; fout.textContent = ""; };
  function toon() {
    // Tijdens een taak niet over de bediening heen; daarna alsnog.
    if (bezig()) { clearTimeout(wacht); wacht = setTimeout(controleer, 5000); return; }
    if (!scherm.hidden) return;
    stap(false); scherm.hidden = false; document.body.classList.add("op-slot");
    $("inlog-email").focus();
  }
  async function controleer() {
    try { const r = await fetch("/api/wie", { cache: "no-store" }); if (r.status === 401) toon(); else if (r.ok) zetWie(await r.json()); } catch {}
  }
  async function stuur(knop, pad, data) {
    knop.disabled = true; fout.textContent = "";
    try {
      const r = await fetch("/api/" + pad, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
      if (r.ok) return (await r.json().catch(() => null)) || true;
      fout.textContent = (await r.json().catch(() => ({}))).fout || "Dat lukte niet. Probeer het nog eens.";
    } catch { fout.textContent = "Geen internet. Probeer het zo nog eens."; }
    finally { knop.disabled = false; }
    return false;
  }

  mailForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    email = $("inlog-email").value.trim();
    if (!(await stuur(mailForm.querySelector("button"), "inloggen/code", { email }))) return;
    stap(true); $("inlog-naar").textContent = email; $("inlog-cijfers").value = ""; $("inlog-cijfers").focus();
  });
  codeForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    const wie = await stuur(codeForm.querySelector("button"), "inloggen", { email, code: $("inlog-cijfers").value });
    if (!wie || zetWie(wie)) return;
    scherm.hidden = true; document.body.classList.remove("op-slot"); meld("Je bent ingelogd."); klaar();
  });
  $("inlog-terug").addEventListener("click", () => stap(false));
  $("uitloggen").addEventListener("click", async () => {
    if (bezig()) return meld("Er loopt nog een taak. Stop die eerst.", "fout");
    try { const r = await fetch("/api/uitloggen", { method: "POST" }); if (!r.ok) throw 0; toon(); }
    catch { meld("Uitloggen lukt niet zonder internet.", "fout"); }
  });
  window.addEventListener("niet-ingelogd", toon);
  controleer();
}
