// Major Laser als programma op de computer: een eigen venster om de webapp heen,
// met toegang tot de USB-poort van de laser. Nieuwe versies van de app komen vanzelf mee,
// en het programma zelf werkt zich bij (bijwerken.js).
const { app, BrowserWindow, Menu, dialog, powerSaveBlocker, shell } = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const { zoekUpdate, installeer } = require("./bijwerken");

const ADRES = "https://majorlaser.djez.app";
const EIGEN = new URL(ADRES).origin;
const ZELFTEST = process.env.MAJORLASER_ZELFTEST || "";
let venster = null, poortGevraagd = false, update = null;

const eigen = (u) => { try { return new URL(u).origin === EIGEN; } catch { return false; } };

async function kiesPoort(poorten) {
  const usb = poorten.filter((p) => p.vendorId);
  const lijst = (usb.length ? usb : poorten.filter((p) => !/bluetooth|debug/i.test(p.portName))).slice(0, 6);
  if (!lijst.length) {
    await dialog.showMessageBox(venster, { message: "Geen laser gevonden", detail: "Sluit de laser aan met de USB-kabel, zet hem aan en tik nog eens op verbinden." });
    return "";
  }
  const { response } = await dialog.showMessageBox(venster, {
    message: "Op welke poort zit de laser?",
    buttons: [...lijst.map((p) => p.displayName ? `${p.displayName} (${p.portName})` : p.portName), "Annuleren"],
    cancelId: lijst.length,
  });
  return lijst[response]?.portId || "";
}

function maakVenster() {
  venster = new BrowserWindow({
    width: 1280, height: 860, minWidth: 420, minHeight: 600, title: "Major Laser", backgroundColor: "#F3F2EE",
    // Niet vertragen als het venster uit beeld is: een lopende taak moet doorgaan.
    webPreferences: { sandbox: true, contextIsolation: true, backgroundThrottling: false },
  });
  const wc = venster.webContents, ses = wc.session;

  ses.setPermissionCheckHandler((_w, _recht, oorsprong) => eigen(oorsprong));
  ses.setPermissionRequestHandler((w, _recht, klaar) => klaar(eigen(w.getURL())));
  ses.setDevicePermissionHandler((d) => d.deviceType === "serial" && eigen(d.origin));
  ses.removeAllListeners("select-serial-port");
  ses.on("select-serial-port", (e, poorten, _w, klaar) => {
    e.preventDefault();
    poortGevraagd = true;
    if (ZELFTEST) return klaar("");
    kiesPoort(poorten).then(klaar, () => klaar(""));
  });

  // Alleen de eigen app in dit venster; andere links gaan naar de gewone browser.
  wc.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: "deny" }; });
  wc.on("will-navigate", (e, url) => { if (!eigen(url)) e.preventDefault(); });

  // De app houdt sluiten tegen zolang er een taak loopt.
  wc.on("will-prevent-unload", (e) => {
    const keus = dialog.showMessageBoxSync(venster, {
      type: "warning", message: "Er loopt nog een taak", detail: "Stop eerst de laser. Sluit je toch, dan breekt de taak af.",
      buttons: ["Open laten", "Toch sluiten"], defaultId: 0, cancelId: 0,
    });
    if (keus === 1) e.preventDefault();
  });

  wc.on("did-fail-load", (_e, code, _tekst, _url, hoofd) => {
    if (!hoofd || code === -3) return;
    const html = `<meta charset="utf-8"><body style="font:18px -apple-system,sans-serif;background:#F3F2EE;color:#23272D;text-align:center;padding-top:30vh">
      <p>Geen verbinding. Controleer het internet.</p><a href="${ADRES}" style="display:inline-block;padding:14px 28px;background:#23272D;color:#fff;text-decoration:none">Opnieuw proberen</a>`;
    wc.loadURL("data:text/html;charset=utf-8," + encodeURIComponent(html));
  });

  venster.loadURL(ADRES);
}

// Zelftest voor de bouwserver: opent de app, controleert of USB beschikbaar is en maakt een schermfoto.
async function zelftest() {
  const uit = { arch: process.arch, macos: process.getSystemVersion() };
  try {
    await new Promise((ok, nee) => { venster.webContents.once("did-finish-load", ok); setTimeout(() => nee(new Error("laden duurt te lang")), 60000); });
    await new Promise((r) => setTimeout(r, 5000));
    const js = (code) => venster.webContents.executeJavaScript(code, true);
    uit.adres = venster.webContents.getURL();
    uit.titel = await js("document.title");
    uit.usb = await js("'serial' in navigator");
    await js("navigator.serial.requestPort().then(() => 1, () => 0)");
    uit.poortkeuze = poortGevraagd;
    fs.writeFileSync(path.join(ZELFTEST, `scherm-${process.arch}.png`), (await venster.webContents.capturePage()).toPNG());
    uit.versie = app.getVersion();
    uit.update = await update;
    uit.goed = eigen(uit.adres) && /major laser/i.test(uit.titel) && uit.usb && uit.poortkeuze;
  } catch (e) { uit.fout = String(e); }
  fs.writeFileSync(path.join(ZELFTEST, `uitslag-${process.arch}.json`), JSON.stringify(uit, null, 2));
  // Gewoon afsluiten als het goed ging, zodat ook het omwisselen meegetest wordt.
  if (uit.goed) app.quit(); else app.exit(1);
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => { venster?.restore(); venster?.focus(); });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(Menu.buildFromTemplate([
      ...(process.platform === "darwin" ? [{ role: "appMenu" }] : []),
      { label: "Wijzig", submenu: [{ role: "undo" }, { role: "redo" }, { type: "separator" }, { role: "cut" }, { role: "copy" }, { role: "paste" }, { role: "selectAll" }] },
      { label: "Beeld", submenu: [{ role: "reload" }, { role: "resetZoom" }, { role: "zoomIn" }, { role: "zoomOut" }, { role: "togglefullscreen" }] },
      { role: "windowMenu" },
    ]));
    powerSaveBlocker.start("prevent-app-suspension"); // Mac niet in slaap tijdens het branden.
    maakVenster();
    update = zoekUpdate(venster).catch((e) => `mislukt: ${e.message}`); // geen internet: volgende keer weer
    if (ZELFTEST) zelftest();
    app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) maakVenster(); });
  });
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", installeer);
}
