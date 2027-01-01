// Een 3D-bestand via de koppeling: Claude vraagt een eenmalige uploadlink en stuurt het bestand daarheen.
// De app rekent er het freeswerk van uit als het ontwerp de eerste keer geopend wordt.
import { maakLink, neemLink } from "./mcp-toegang.js";

const STUK = 900_000, MAX = 25_000_000, MINUTEN = 30;
const uid = () => crypto.randomUUID().replace(/-/g, "").slice(0, 10);

export async function uploadLink(env, origin, a) {
  const bestand = String(a.bestandsnaam || "").split(/[\\/]/).pop().slice(-100);
  const soort = /\.(step|stp|stl)$/i.exec(bestand);
  if (!soort) throw new Error("bestandsnaam moet eindigen op .step, .stp of .stl.");
  const sleutel = await maakLink(env, { naam: String(a.naam || bestand.slice(0, -soort[0].length) || "Model").slice(0, 80), bestand }, MINUTEN);
  const url = `${origin}/upload/${sleutel}`;
  return { url, doen: `curl -sS -T "${bestand}" "${url}"`, geldig: `${MINUTEN} minuten, één keer, tot ${MAX / 1e6} MB` };
}

// PUT of POST /upload/<sleutel> met de inhoud van het bestand. De sleutel is de toegang.
export async function upload(request, env) {
  const m = /^\/upload\/([0-9a-f]{64})$/.exec(new URL(request.url).pathname);
  const json = (d, status = 200) => Response.json(d, { status, headers: { "cache-control": "no-store" } });
  if (!m || (request.method !== "PUT" && request.method !== "POST")) return json({ fout: "Niet gevonden" }, 404);
  if (Number(request.headers.get("content-length")) > MAX) return json({ fout: "Het bestand is te groot (25 MB)." }, 413);
  const a = await neemLink(env, m[1]);
  if (!a) return json({ fout: "Deze link is al gebruikt of verlopen. Vraag een nieuwe." }, 403);
  const inhoud = new Uint8Array(await request.arrayBuffer());
  if (inhoud.length < 84 || inhoud.length > MAX) return json({ fout: "Het bestand is leeg of te groot (25 MB)." }, 400);
  const begin = new TextDecoder().decode(inhoud.subarray(0, 200)).trimStart();
  const stl = /\.stl$/i.test(a.bestand);
  const binair = stl && 84 + new DataView(inhoud.buffer).getUint32(80, true) * 50 === inhoud.length;
  if (stl ? !binair && !begin.startsWith("solid") : !begin.startsWith("ISO-10303")) return json({ fout: "Dit is geen STL- of STEP-bestand." }, 400);

  const id = uid(), ontwerp = uid();
  // Opruimen: bestanden waar geen ontwerp meer naar wijst (al uitgerekend of gewist).
  await env.DB.prepare("DELETE FROM bestanden WHERE id NOT IN (SELECT json_extract(data, '$.bestand.id') FROM ontwerpen WHERE json_extract(data, '$.bestand.id') IS NOT NULL)").run();
  for (let nr = 0, van = 0; van < inhoud.length; nr++, van += STUK)
    await env.DB.prepare("INSERT INTO bestanden (id, nr, data) VALUES (?, ?, ?)").bind(id, nr, inhoud.slice(van, van + STUK)).run();
  const o = { id: ontwerp, soort: "frees", naam: a.naam, hout: { w: 100, h: 100, dikte: 10, klem: 0, soort: "" }, werkgebied: { w: 100, h: 100 }, vormen: [], bewerkingen: [],
    lagen: [{ id: "t", naam: "Tekening", kleur: "#23272D", modus: "lijn", vermogen: 0, snelheid: 1000, passes: 1, interval: 0.1, aan: true }],
    bestand: { id, naam: a.bestand, stukken: Math.ceil(inhoud.length / STUK) }, bijgewerkt: Date.now() };
  await env.DB.prepare("INSERT INTO ontwerpen (id, naam, data, bijgewerkt) VALUES (?, ?, ?, ?)").bind(o.id, o.naam, JSON.stringify(o), o.bijgewerkt).run();
  return json({ ok: true, ontwerp: o.id, naam: o.naam, klaar: "Staat bij Ontwerpen. De app rekent het freeswerk uit bij het openen." });
}

// Voor de app: één stuk van het bestand bij een eigen ontwerp.
export async function stuk(env, ontwerpId, nr) {
  const o = await env.DB.prepare("SELECT json_extract(data, '$.bestand.id') AS id FROM ontwerpen WHERE id = ?").bind(ontwerpId).first();
  const r = o?.id && (await env.DB.prepare("SELECT data FROM bestanden WHERE id = ? AND nr = ?").bind(o.id, nr).first());
  return r ? new Response(new Uint8Array(r.data), { headers: { "content-type": "application/octet-stream", "cache-control": "no-store" } }) : Response.json({ fout: "Niet gevonden" }, { status: 404 });
}
