// Controle: draait de app en is de database bereikbaar?
export async function onRequestGet({ env }) {
  try {
    const r = await env.DB.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table'").first();
    return Response.json({ ok: true, database: true, tabellen: r.n });
  } catch (e) {
    return Response.json({ ok: true, database: false }, { status: 503 });
  }
}
