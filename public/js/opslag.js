// Opslaan: altijd eerst op dit apparaat (raakt nooit kwijt), daarna in de database.
// Wie is ingelogd: leeg is de eigenaar. Ieder ander krijgt een eigen vak op dit apparaat, zodat niets door elkaar loopt.
const WIE = (() => { try { return localStorage.getItem("majorlaser.wie") || ""; } catch { return ""; } })();
const LOKAAL = "majorlaser." + (WIE ? WIE + "." : "");
export const eigenaar = !WIE;
// Iemand anders dan de vorige keer? Dan de app opnieuw laden met zijn eigen spullen.
export function zetWie(d) {
  const nieuw = d && d.eigenaar === false ? d.email : "";
  if (!d || !d.email || nieuw === WIE) return false;
  try { localStorage.setItem("majorlaser.wie", nieuw); } catch { return false; }
  location.reload();
  return true;
}

export function lokaalLees(sleutel, standaard) {
  try { const v = localStorage.getItem(LOKAAL + sleutel); return v ? JSON.parse(v) : standaard; } catch { return standaard; }
}
export function lokaalSchrijf(sleutel, waarde) {
  try { localStorage.setItem(LOKAAL + sleutel, JSON.stringify(waarde)); return true; } catch { return false; }
}

async function api(pad, opties = {}) {
  const r = await fetch("/api/" + pad, { headers: { "content-type": "application/json" }, ...opties });
  if (r.status === 401) window.dispatchEvent(new Event("niet-ingelogd"));
  if (!r.ok) throw new Error("Database niet bereikbaar");
  return r.json();
}

// Ontwerpen. Wat nog niet naar de database kon, staat in de lijst 'teVersturen'.
export async function ontwerpOpslaan(ontwerp) {
  ontwerp.bijgewerkt = Date.now();
  const wacht = new Set(lokaalLees("teVersturen", [])); wacht.add(ontwerp.id);
  const alle = lokaalLees("ontwerpen", {}); alle[ontwerp.id] = ontwerp;
  let past = lokaalSchrijf("ontwerpen", alle);
  if (!past) {
    // Vol: ontwerpen die al in de database staan hoeven hier niet bewaard te blijven.
    for (const o of Object.values(alle).sort((a, b) => a.bijgewerkt - b.bijgewerkt)) {
      if (wacht.has(o.id)) continue;
      try { const s = await api("ontwerpen/" + o.id); if (!(s.bijgewerkt >= o.bijgewerkt)) continue; } catch { continue; }
      delete alle[o.id];
      if ((past = lokaalSchrijf("ontwerpen", alle))) break;
    }
  }
  if (past) { lokaalSchrijf("teVersturen", [...wacht]); return synchroniseer(); }
  // Past echt niet op dit apparaat: dan rechtstreeks naar de database.
  try { await api("ontwerpen/" + ontwerp.id, { method: "PUT", body: JSON.stringify(ontwerp) }); return { opgeslagen: true, wachtend: 0 }; }
  catch { return { opgeslagen: false, vol: true, wachtend: 1 }; }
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
// Het 3D-bestand dat via de koppeling bij een ontwerp is gezet.
export async function ontwerpBestand(o) {
  const stukken = [];
  for (let nr = 0; nr < o.bestand.stukken; nr++) {
    const r = await fetch(`/api/ontwerp-bestand/${o.id}/${nr}`);
    if (!r.ok) throw new Error("Het bestand kon niet worden opgehaald. Is er internet?");
    stukken.push(await r.blob());
  }
  return new File(stukken, o.bestand.naam);
}
export async function ontwerpenLijst() {
  const lokaal = Object.values(lokaalLees("ontwerpen", {}));
  try {
    const opServer = await api("ontwerpen");
    // Op een ander apparaat gewist (niet in de database en niets meer te versturen): niet tonen.
    const wacht = new Set(lokaalLees("teVersturen", [])), opDb = new Set(opServer.map((o) => o.id));
    const hier = lokaal.filter((o) => opServer.length >= 500 || opDb.has(o.id) || wacht.has(o.id));
    const map = new Map(hier.map((o) => [o.id, { id: o.id, naam: o.naam, bijgewerkt: o.bijgewerkt, soort: o.soort }]));
    for (const o of opServer) if (!map.has(o.id) || map.get(o.id).bijgewerkt < o.bijgewerkt) map.set(o.id, o);
    return [...map.values()].sort((a, b) => b.bijgewerkt - a.bijgewerkt);
  } catch {
    return lokaal.map((o) => ({ id: o.id, naam: o.naam, bijgewerkt: o.bijgewerkt, soort: o.soort })).sort((a, b) => b.bijgewerkt - a.bijgewerkt);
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
// Alleen de eigenaar.
async function beheer(pad, method, body) {
  const r = await fetch("/api/" + pad, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.fout || "Dat lukte niet.");
  return d;
}
export const mensenLijst = () => beheer("mensen", "GET");
export const mensErbij = (email) => beheer("mensen", "POST", { email });
export const mensWeg = (email) => beheer("mensen", "DELETE", { email });
export const stuurKopie = (id, email) => beheer("stuur", "POST", { id, email });
export async function logboekToevoegen(regel) {
  const wacht = lokaalLees("logWacht", []); wacht.push(regel); lokaalSchrijf("logWacht", wacht);
  const over = [];
  for (const r of wacht) { try { await api("logboek", { method: "POST", body: JSON.stringify(r) }); } catch { over.push(r); } }
  lokaalSchrijf("logWacht", over);
}
export async function logboekLijst() { try { return await api("logboek"); } catch { return lokaalLees("logWacht", []); } }

// Verzamelingen (materialen, proefkaarten): eerst op dit apparaat, dan naar de database.
export function verzameling(naam) {
  const lees = () => lokaalLees(naam, {}), schrijf = (d) => lokaalSchrijf(naam, d);
  const wachtSleutel = naam + "Wacht";
  async function sync() {
    const alle = lees(), over = [];
    for (const id of lokaalLees(wachtSleutel, [])) {
      try {
        if (alle[id]) await api(`${naam}/${id}`, { method: "PUT", body: JSON.stringify(alle[id]) });
        else await api(`${naam}/${id}`, { method: "DELETE" });
      } catch { over.push(id); }
    }
    lokaalSchrijf(wachtSleutel, over);
  }
  const markeer = (id) => { const w = new Set(lokaalLees(wachtSleutel, [])); w.add(id); lokaalSchrijf(wachtSleutel, [...w]); };
  return {
    async lijst() {
      await sync();
      const alle = lees();
      try {
        const server = await api(naam), wacht = new Set(lokaalLees(wachtSleutel, []));
        for (const o of server) if (!wacht.has(o.id) && (!alle[o.id] || alle[o.id].bijgewerkt < o.bijgewerkt)) alle[o.id] = o;
        // Op een ander apparaat gewist en hier niet meer in de wacht: ook hier weg.
        // De server geeft er hooguit 500; bij een volle lijst weten we niet wat er ontbreekt.
        if (server.length < 500) { const ids = new Set(server.map((o) => o.id)); for (const id of Object.keys(alle)) if (!ids.has(id) && !wacht.has(id)) delete alle[id]; }
        schrijf(alle);
      } catch {}
      return Object.values(alle).sort((a, b) => b.bijgewerkt - a.bijgewerkt);
    },
    lokaal() { return Object.values(lees()).sort((a, b) => b.bijgewerkt - a.bijgewerkt); },
    async opslaan(o) { o.bijgewerkt = Date.now(); const alle = lees(); alle[o.id] = o; schrijf(alle); markeer(o.id); await sync(); return o; },
    async verwijder(id) { const alle = lees(); delete alle[id]; schrijf(alle); markeer(id); await sync(); },
  };
}
