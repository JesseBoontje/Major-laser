// Opslaan: altijd eerst op dit apparaat (raakt nooit kwijt), daarna in de database.
const LOKAAL = "majorlaser.";

export function lokaalLees(sleutel, standaard) {
  try { const v = localStorage.getItem(LOKAAL + sleutel); return v ? JSON.parse(v) : standaard; } catch { return standaard; }
}
export function lokaalSchrijf(sleutel, waarde) {
  try { localStorage.setItem(LOKAAL + sleutel, JSON.stringify(waarde)); } catch {}
}

async function api(pad, opties = {}) {
  const r = await fetch("/api/" + pad, { headers: { "content-type": "application/json" }, ...opties });
  if (!r.ok) throw new Error("Database niet bereikbaar");
  return r.json();
}

// Ontwerpen. Wat nog niet naar de database kon, staat in de lijst 'teVersturen'.
export async function ontwerpOpslaan(ontwerp) {
  ontwerp.bijgewerkt = Date.now();
  const alle = lokaalLees("ontwerpen", {}); alle[ontwerp.id] = ontwerp; lokaalSchrijf("ontwerpen", alle);
  const wacht = new Set(lokaalLees("teVersturen", [])); wacht.add(ontwerp.id); lokaalSchrijf("teVersturen", [...wacht]);
  return synchroniseer();
}
export async function synchroniseer() {
  const wacht = lokaalLees("teVersturen", []), alle = lokaalLees("ontwerpen", {}), over = [];
  for (const id of wacht) {
    const o = alle[id];
    if (!o) continue;
    try { await api("ontwerpen/" + id, { method: "PUT", body: JSON.stringify(o) }); }
    catch { over.push(id); }
  }
  lokaalSchrijf("teVersturen", over);
  return { opgeslagen: over.length === 0, wachtend: over.length };
}
export async function ontwerpenLijst() {
  const lokaal = Object.values(lokaalLees("ontwerpen", {}));
  try {
    const opServer = await api("ontwerpen");
    const map = new Map(lokaal.map((o) => [o.id, { id: o.id, naam: o.naam, bijgewerkt: o.bijgewerkt }]));
    for (const o of opServer) if (!map.has(o.id) || map.get(o.id).bijgewerkt < o.bijgewerkt) map.set(o.id, o);
    return [...map.values()].sort((a, b) => b.bijgewerkt - a.bijgewerkt);
  } catch {
    return lokaal.map((o) => ({ id: o.id, naam: o.naam, bijgewerkt: o.bijgewerkt })).sort((a, b) => b.bijgewerkt - a.bijgewerkt);
  }
}
export async function ontwerpOphalen(id) {
  const lokaal = lokaalLees("ontwerpen", {})[id];
  try {
    const o = await api("ontwerpen/" + id);
    if (!lokaal || o.bijgewerkt >= lokaal.bijgewerkt) return o;
  } catch {}
  return lokaal;
}
export async function ontwerpVerwijderen(id) {
  const alle = lokaalLees("ontwerpen", {}); delete alle[id]; lokaalSchrijf("ontwerpen", alle);
  lokaalSchrijf("teVersturen", lokaalLees("teVersturen", []).filter((x) => x !== id));
  try { await api("ontwerpen/" + id, { method: "DELETE" }); } catch {}
}
export async function logboekToevoegen(regel) {
  const wacht = lokaalLees("logWacht", []); wacht.push(regel); lokaalSchrijf("logWacht", wacht);
  const over = [];
  for (const r of wacht) { try { await api("logboek", { method: "POST", body: JSON.stringify(r) }); } catch { over.push(r); } }
  lokaalSchrijf("logWacht", over);
}
export async function logboekLijst() { try { return await api("logboek"); } catch { return lokaalLees("logWacht", []); } }
