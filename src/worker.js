// Major Laser – server: levert de app-bestanden en de API.
import indexHtml from "../public/index.html";
import stylesCss from "../public/styles.css";
import appJs from "../public/app.js";
import swJs from "../public/sw.js";
import manifest from "../public/manifest.webmanifest";
import icon192 from "../public/icons/icon-192.png";
import icon512 from "../public/icons/icon-512.png";
import iconMask from "../public/icons/icon-maskable-512.png";
import appleIcon from "../public/icons/apple-touch-icon.png";

const BESTANDEN = {
  "/": [indexHtml, "text/html; charset=utf-8"],
  "/index.html": [indexHtml, "text/html; charset=utf-8"],
  "/styles.css": [stylesCss, "text/css; charset=utf-8"],
  "/app.js": [appJs, "text/javascript; charset=utf-8"],
  "/sw.js": [swJs, "text/javascript; charset=utf-8"],
  "/manifest.webmanifest": [manifest, "application/manifest+json"],
  "/icons/icon-192.png": [icon192, "image/png"],
  "/icons/icon-512.png": [icon512, "image/png"],
  "/icons/icon-maskable-512.png": [iconMask, "image/png"],
  "/icons/apple-touch-icon.png": [appleIcon, "image/png"],
};

async function status(env) {
  try {
    const r = await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name NOT LIKE '\\_%' ESCAPE '\\'").first();
    return Response.json({ ok: true, database: true, tabellen: r.n });
  } catch {
    return Response.json({ ok: true, database: false }, { status: 503 });
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/status") return status(env);
    if (url.pathname.startsWith("/api/")) return Response.json({ fout: "Onbekend" }, { status: 404 });
    const b = BESTANDEN[url.pathname] || BESTANDEN["/"];
    return new Response(b[0], {
      headers: { "content-type": b[1], "cache-control": url.pathname === "/sw.js" ? "no-cache" : "public, max-age=60" },
    });
  },
};
