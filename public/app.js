// Major Laser – fase 3: basis van de app.

function zet(id, staat, tekst) {
  const el = document.getElementById(id);
  el.classList.remove("goed", "fout", "let");
  el.classList.add(staat);
  el.querySelector("span:not(.stip)").textContent = tekst;
}

// Schermen wisselen via het menu.
function toonScherm() {
  const tab = (location.hash || "#laser").slice(1);
  document.querySelectorAll(".scherm").forEach((s) => (s.hidden = s.id !== "scherm-" + tab));
  document.querySelectorAll(".tabs a").forEach((a) =>
    a.dataset.tab === tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
}
window.addEventListener("hashchange", toonScherm);
toonScherm();

// App zelf.
const geinstalleerd = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
zet("check-app", "goed", geinstalleerd ? "Geïnstalleerd en actief" : "Actief in de browser");

// Database.
async function checkDatabase() {
  try {
    const r = await fetch("/api/status", { cache: "no-store" });
    const d = await r.json();
    if (d.database) {
      zet("check-db", "goed", "Verbonden");
      zet("chip-db", "goed", "Database verbonden");
    } else throw new Error();
  } catch {
    const offline = !navigator.onLine;
    zet("check-db", "fout", offline ? "Geen internet. De app werkt verder met wat op dit apparaat staat." : "Niet bereikbaar. Probeer het zo opnieuw.");
    zet("chip-db", "fout", offline ? "Offline" : "Database niet bereikbaar");
  }
}
checkDatabase();
window.addEventListener("online", checkDatabase);
window.addEventListener("offline", checkDatabase);

// USB: alleen Chrome en Edge op een computer kunnen met de laser praten.
if ("serial" in navigator) {
  zet("check-usb", "goed", "Deze browser kan met de laser praten. Verbinden komt in de volgende fase.");
} else {
  const mobiel = /iPhone|iPad|Android/i.test(navigator.userAgent);
  zet("check-usb", "let", mobiel
    ? "Op dit apparaat kan dat niet. Hier kun je instellen, volgen en stoppen."
    : "Deze browser kan het niet. Gebruik Chrome of Edge op de laptop.");
}

// Werken zonder internet.
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js");
