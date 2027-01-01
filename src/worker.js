// Major Laser – server: levert de app-bestanden en de API.
import { poort } from "./inloggen.js";
import { toegang } from "./mcp-toegang.js";
import { mcp } from "./mcp.js";
import indexHtml from "../public/index.html";
import stylesCss from "../public/styles.css";
import appJs from "../public/app.js";
import swJs from "../public/sw.js";
import geoJs from "../public/js/geo.js";
import gcodeJs from "../public/js/gcode.js";
import grblJs from "../public/js/grbl.js";
import opslagJs from "../public/js/opslag.js";
import nepJs from "../public/js/nep-laser.js";
import inlogJs from "../public/js/inlog.js";
import proefkaartJs from "../public/js/proefkaart.js";
import tekstJs from "../public/js/tekst.js";
import fotoJs from "../public/js/foto.js";
import omtrekJs from "../public/js/omtrek.js";
import freesJs from "../public/js/frees.js";
import bolJs from "../public/js/bol.js";
import dashboardJs from "../public/js/dashboard.js";
import clipperJs from "../public/js/clipper.js";
import opentypeJs from "../public/js/opentype.js";
import GeschiedenisJs from "../public/js/geschiedenis.js";
import DubbelJs from "../public/js/dubbel.js";
import StapVensterJs from "../public/js/stap-venster.js";
import SnijbreedteJs from "../public/js/snijbreedte.js";
import SpeelJs from "../public/js/speel.js";
import SpeelVensterJs from "../public/js/speel-venster.js";
import NulpuntJs from "../public/js/nulpunt.js";
import NestJs from "../public/js/nest.js";
import DxfJs from "../public/js/dxf.js";
import StepJs from "../public/js/step.js";
import StepWorkerJs from "../public/js/step-worker.js";
import StepLijnenJs from "../public/js/step-lijnen.js";
import StepVensterJs from "../public/js/step-venster.js";
import Kijk3dJs from "../public/js/kijk3d.js";
import occtJs from "../public/vendor/occt.js";
// STEP lezen: ingepakt (brotli), anders is de Worker te groot. Los uploaden als bestand lukt niet vanuit Claude.
import occtWasm from "../public/vendor/occt.wasm.br";
import font0 from "../public/fonts/allerta-stencil-latin-400-normal.woff";
import font1 from "../public/fonts/ibm-plex-sans-latin-400-normal.woff";
import font2 from "../public/fonts/ibm-plex-sans-latin-700-normal.woff";
import font500 from "../public/fonts/ibm-plex-sans-latin-500-normal.woff";
import font600 from "../public/fonts/ibm-plex-sans-latin-600-normal.woff";
import font3 from "../public/fonts/oswald-latin-400-normal.woff";
import font4 from "../public/fonts/pacifico-latin-400-normal.woff";
import font5 from "../public/fonts/roboto-slab-latin-700-normal.woff";
import berkJpg from "../public/img/berk.jpg";
import eikJpg from "../public/img/eik.jpg";
import manifest from "../public/manifest.webmanifest";
import icon192 from "../public/icons/icon-192.png";
import icon512 from "../public/icons/icon-512.png";
import iconMask from "../public/icons/icon-maskable-512.png";
import appleIcon from "../public/icons/apple-touch-icon.png";

const JS = "text/javascript; charset=utf-8";
const BESTANDEN = {
  "/": [indexHtml, "text/html; charset=utf-8"],
  "/index.html": [indexHtml, "text/html; charset=utf-8"],
  "/styles.css": [stylesCss, "text/css; charset=utf-8"],
  "/app.js": [appJs, JS],
  "/sw.js": [swJs, JS],
  "/js/geo.js": [geoJs, JS],
  "/js/gcode.js": [gcodeJs, JS],
  "/js/grbl.js": [grblJs, JS],
  "/js/opslag.js": [opslagJs, JS],
  "/js/nep-laser.js": [nepJs, JS],
  "/js/inlog.js": [inlogJs, JS],
  "/js/proefkaart.js": [proefkaartJs, JS],
  "/js/tekst.js": [tekstJs, JS],
  "/js/foto.js": [fotoJs, JS],
  "/js/omtrek.js": [omtrekJs, JS],
  "/js/frees.js": [freesJs, JS],
  "/js/bol.js": [bolJs, JS],
  "/js/dashboard.js": [dashboardJs, JS],
  "/js/clipper.js": [clipperJs, JS],
  "/js/opentype.js": [opentypeJs, JS],
  "/js/geschiedenis.js": [GeschiedenisJs, JS],
  "/js/dubbel.js": [DubbelJs, JS],
  "/js/stap-venster.js": [StapVensterJs, JS],
  "/js/snijbreedte.js": [SnijbreedteJs, JS],
  "/js/speel.js": [SpeelJs, JS],
  "/js/speel-venster.js": [SpeelVensterJs, JS],
  "/js/nulpunt.js": [NulpuntJs, JS],
  "/js/nest.js": [NestJs, JS],
  "/js/dxf.js": [DxfJs, JS],
  "/js/step.js": [StepJs, JS],
  "/js/step-worker.js": [StepWorkerJs, JS],
  "/js/step-lijnen.js": [StepLijnenJs, JS],
  "/js/step-venster.js": [StepVensterJs, JS],
  "/js/kijk3d.js": [Kijk3dJs, JS],
  "/vendor/occt.js": [occtJs, JS],
  "/img/berk.jpg": [berkJpg, "image/jpeg"],
  "/img/eik.jpg": [eikJpg, "image/jpeg"],
  "/fonts/allerta-stencil-latin-400-normal.woff": [font0, "font/woff"],
  "/fonts/ibm-plex-sans-latin-400-normal.woff": [font1, "font/woff"],
  "/fonts/ibm-plex-sans-latin-700-normal.woff": [font2, "font/woff"],
  "/fonts/ibm-plex-sans-latin-500-normal.woff": [font500, "font/woff"],
  "/fonts/ibm-plex-sans-latin-600-normal.woff": [font600, "font/woff"],
  "/fonts/oswald-latin-400-normal.woff": [font3, "font/woff"],
  "/fonts/pacifico-latin-400-normal.woff": [font4, "font/woff"],
  "/fonts/roboto-slab-latin-700-normal.woff": [font5, "font/woff"],
  "/manifest.webmanifest": [manifest, "application/manifest+json"],
  "/icons/icon-192.png": [icon192, "image/png"],
  "/icons/icon-512.png": [icon512, "image/png"],
  "/icons/icon-maskable-512.png": [iconMask, "image/png"],
  "/icons/apple-touch-icon.png": [appleIcon, "image/png"],
};

const json = (d, status = 200) => Response.json(d, { status });
const MAX = 5_000_000;

async function api(request, env, pad) {
  const m = request.method;
  if (pad === "status") {
    try {
      const r = await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE '\\_%' ESCAPE '\\'").first();
      return json({ ok: true, database: true, tabellen: r.n });
    } catch { return json({ ok: true, database: false }, 503); }
  }
  if (pad === "ontwerpen" && m === "GET") {
    const r = await env.DB.prepare("SELECT id, naam, bijgewerkt, json_extract(data, '$.soort') AS soort FROM ontwerpen ORDER BY bijgewerkt DESC LIMIT 500").all();
    return json(r.results);
  }
  const o = /^ontwerpen\/([\w-]{1,40})$/.exec(pad);
  if (o) {
    const id = o[1];
    if (m === "GET") {
      const r = await env.DB.prepare("SELECT data FROM ontwerpen WHERE id = ?").bind(id).first();
      return r ? new Response(r.data, { headers: { "content-type": "application/json" } }) : json({ fout: "Niet gevonden" }, 404);
    }
    if (m === "PUT") {
      const tekst = await request.text();
      if (tekst.length > MAX) return json({ fout: "Ontwerp te groot" }, 413);
      let d; try { d = JSON.parse(tekst); } catch { return json({ fout: "Ongeldig" }, 400); }
      const naam = String(d.naam || "Naamloos").slice(0, 120), tijd = Number(d.bijgewerkt) || Date.now();
      // Nooit een nieuwere versie overschrijven met een oudere.
      await env.DB.prepare("INSERT INTO ontwerpen (id, naam, data, bijgewerkt) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET naam = ?2, data = ?3, bijgewerkt = ?4 WHERE excluded.bijgewerkt >= ontwerpen.bijgewerkt")
        .bind(id, naam, tekst, tijd).run();
      return json({ ok: true });
    }
    if (m === "DELETE") { await env.DB.prepare("DELETE FROM ontwerpen WHERE id = ?").bind(id).run(); return json({ ok: true }); }
  }
  // Materialen, proefkaarten, machines en frezen: lijst, opslaan, wissen.
  const v = /^(materialen|proefkaarten|machines|frezen)(?:\/([\w-]{1,40}))?$/.exec(pad);
  if (v) {
    const tabel = v[1], id = v[2];
    if (!id && m === "GET") {
      const r = await env.DB.prepare(`SELECT data FROM ${tabel} ORDER BY bijgewerkt DESC LIMIT 500`).all();
      return json(r.results.map((x) => JSON.parse(x.data)));
    }
    if (id && m === "PUT") {
      const tekst = await request.text();
      if (tekst.length > 1_500_000) return json({ fout: "Te groot" }, 413);
      let d; try { d = JSON.parse(tekst); } catch { return json({ fout: "Ongeldig" }, 400); }
      const tijd = Number(d.bijgewerkt) || Date.now();
      if (tabel !== "proefkaarten")
        await env.DB.prepare(`INSERT INTO ${tabel} (id, naam, data, bijgewerkt) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET naam = ?2, data = ?3, bijgewerkt = ?4 WHERE excluded.bijgewerkt >= ${tabel}.bijgewerkt`)
          .bind(id, String(d.naam || "Naamloos").slice(0, 120), tekst, tijd).run();
      else
        await env.DB.prepare("INSERT INTO proefkaarten (id, nummer, data, bijgewerkt) VALUES (?1, ?2, ?3, ?4) ON CONFLICT(id) DO UPDATE SET nummer = ?2, data = ?3, bijgewerkt = ?4 WHERE excluded.bijgewerkt >= proefkaarten.bijgewerkt")
          .bind(id, Number(d.nummer) || 0, tekst, tijd).run();
      return json({ ok: true });
    }
    if (id && m === "DELETE") { await env.DB.prepare(`DELETE FROM ${tabel} WHERE id = ?`).bind(id).run(); return json({ ok: true }); }
  }
  if (pad === "logboek" && m === "GET") {
    const r = await env.DB.prepare("SELECT data FROM logboek ORDER BY tijd DESC LIMIT 500").all();
    return json(r.results.map((x) => JSON.parse(x.data)));
  }
  if (pad === "logboek" && m === "POST") {
    const tekst = await request.text();
    if (tekst.length > 20000) return json({ fout: "Te groot" }, 413);
    let d; try { d = JSON.parse(tekst); } catch { return json({ fout: "Ongeldig" }, 400); }
    const id = String(d.id || crypto.randomUUID()).slice(0, 40);
    await env.DB.prepare("INSERT OR IGNORE INTO logboek (id, tijd, materiaal, data) VALUES (?, ?, ?, ?)").bind(id, Number(d.tijd) || Date.now(), d.materiaal || null, tekst).run();
    return json({ ok: true });
  }
  return json({ fout: "Onbekend" }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        const pad = url.pathname.slice(5);
        return (await poort(request, env, pad)) || (await api(request, env, pad));
      }
      catch { return json({ fout: "Er ging iets mis op de server" }, 500); }
    }
    // Koppeling met Claude.
    if (url.pathname === "/mcp") return mcp(request, env, api);
    const t = await toegang(request, env);
    if (t) return t;
    if (url.pathname === "/vendor/occt.wasm") return new Response(occtWasm, { encodeBody: "manual", headers: { "content-type": "application/wasm", "content-encoding": "br", "cache-control": "public, max-age=3600" } });
    const b = BESTANDEN[url.pathname] || BESTANDEN["/"];
    return new Response(b[0], {
      headers: { "content-type": b[1], "cache-control": url.pathname === "/sw.js" ? "no-cache" : "public, max-age=60" },
    });
  },
};
