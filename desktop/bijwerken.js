// Het programma werkt zichzelf bij: bij het openen kijken of er een nieuwere versie is,
// die op de achtergrond ophalen en controleren, en bij het afsluiten omwisselen.
// Nooit tijdens een taak: wisselen gebeurt pas als het programma dicht gaat.
// Apples eigen bijwerker vraagt een betaald keurmerk; daarom doet het programma het zelf.
const { app, net, dialog, shell } = require("electron");
const fs = require("original-fs"); // gewone bestanden, ook rond app.asar
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { Readable } = require("node:stream");
const { pipeline } = require("node:stream/promises");

const TEST = !!process.env.MAJORLASER_ZELFTEST;
const LIJST = (TEST && process.env.MAJORLASER_LIJST) || "https://api.github.com/repos/JesseBoontje/Major-laser/releases?per_page=30";
const huidig = () => (TEST && process.env.MAJORLASER_VERSIE) || app.getVersion();
const nummer = (v) => Number(String(v).split(".").pop()) || 0;
const BUNDEL = path.resolve(process.execPath, "../../.."); // .../Major Laser.app
const NIEUW = path.join(path.dirname(BUNDEL), ".Major Laser nieuw.app");
const OUD = path.join(path.dirname(BUNDEL), ".Major Laser oud.app");
const weg = (p) => fs.rmSync(p, { recursive: true, force: true });
let klaar = false;

async function nieuwste() {
  const r = await net.fetch(LIJST, { headers: { accept: "application/vnd.github+json" }, cache: "no-store" });
  if (!r.ok) throw new Error(`lijst ${r.status}`);
  return (await r.json())
    .filter((x) => !x.draft && !x.prerelease && /^mac-1\.0\.\d+$/.test(x.tag_name))
    .sort((a, b) => nummer(b.tag_name) - nummer(a.tag_name))[0];
}

// Kan het programma zichzelf vervangen? Niet vanuit het downloadbestand of een alleen-lezen map.
function vervangbaar() {
  if (!BUNDEL.endsWith(".app") || /AppTranslocation|^\/Volumes\//.test(BUNDEL)) return false;
  try { fs.accessSync(path.dirname(BUNDEL), fs.constants.W_OK); return true; } catch { return false; }
}

async function haalOp(bestand) {
  const map = fs.mkdtempSync(path.join(os.tmpdir(), "majorlaser-"));
  try {
    const zip = path.join(map, "nieuw.zip");
    const r = await net.fetch(bestand.browser_download_url, { cache: "no-store" });
    if (!r.ok) throw new Error(`download ${r.status}`);
    await pipeline(Readable.fromWeb(r.body), fs.createWriteStream(zip));
    const som = crypto.createHash("sha256");
    await pipeline(fs.createReadStream(zip), som);
    if (`sha256:${som.digest("hex")}` !== bestand.digest) throw new Error("download klopt niet");
    execFileSync("/usr/bin/ditto", ["-x", "-k", zip, map]);
    const uit = path.join(map, "Major Laser.app");
    execFileSync("/usr/bin/codesign", ["--verify", "--deep", "--strict", uit]);
    weg(NIEUW);
    execFileSync("/usr/bin/ditto", [uit, NIEUW]);
  } finally { weg(map); }
}

async function zoekUpdate(venster) {
  if (process.platform !== "darwin" || !app.isPackaged) return "niet van toepassing";
  const uitgave = await nieuwste();
  if (!uitgave || nummer(uitgave.tag_name) <= nummer(huidig())) return "bij";
  const zip = uitgave.assets.find((a) => a.name === "Major-Laser-mac.zip");
  if (!zip) return "bij";
  if (!vervangbaar()) {
    if (TEST) return "melden";
    const { response } = await dialog.showMessageBox(venster, {
      message: "Er is een nieuwe versie van Major Laser",
      detail: "Sleep het programma naar Programma's, dan werkt het voortaan zichzelf bij.",
      buttons: ["Downloaden", "Later"], cancelId: 1,
    });
    if (response === 0) shell.openExternal(uitgave.assets.find((a) => a.name.endsWith(".dmg"))?.browser_download_url || uitgave.html_url);
    return "melden";
  }
  await haalOp(zip);
  klaar = true;
  return "klaar";
}

// Bij het afsluiten: oude versie opzij, nieuwe op zijn plek. Lukt dat niet, dan blijft de oude staan.
function installeer() {
  if (!klaar) return;
  klaar = false;
  try {
    weg(OUD);
    fs.renameSync(BUNDEL, OUD);
    try { fs.renameSync(NIEUW, BUNDEL); }
    catch (e) { fs.renameSync(OUD, BUNDEL); throw e; }
    weg(OUD);
  } catch (e) { console.error("Bijwerken lukte niet:", e); }
}

module.exports = { zoekUpdate, installeer };
