// Proefmodus: een nagebootste GRBL-laser, zodat alles zonder laser (ook op de iPhone) te testen is.
// Beweegt 5× sneller dan echt, zodat een test niet lang duurt.
export function maakNepPoort({ frees = false } = {}) {
  let ctrl, staat = "Idle", pos = [0, 0, 0], wco = [0, 0, 0], stand = frees ? 0 : 1, wacht = [], vast = false, bezigTot = 0;
  // Beweging: van → naar tussen tijdstip t0 en bezigTot, zodat de positie geleidelijk verandert.
  let van = [0, 0, 0], t0 = 0, pauzeVanaf = 0;
  const nu = () => (vast ? pauzeVanaf : Date.now());
  const huidig = () => { const d = bezigTot - t0; if (d <= 0 || nu() >= bezigTot) return pos; const f = Math.max(0, (nu() - t0) / d); return van.map((v, i) => v + (pos[i] - v) * f); };
  const SNEL = 5, zeg = (t) => ctrl && ctrl.enqueue(new TextEncoder().encode(t + "\r\n"));
  let feed = 1000, timer;
  const tik = () => {
    if (vast || Date.now() < bezigTot) return;
    const r = wacht.shift();
    if (!r) { if (staat === "Run" || staat === "Jog") staat = "Idle"; return; }
    const x = /X(-?[\d.]+)/.exec(r), y = /Y(-?[\d.]+)/.exec(r), z = /Z(-?[\d.]+)/.exec(r), fm = /F([\d.]+)/.exec(r), p4 = /^G4 P([\d.]+)/.exec(r);
    if (fm) feed = +fm[1];
    let doel = [...pos];
    if (r.startsWith("$J=G91")) { if (x) doel[0] += +x[1]; if (y) doel[1] += +y[1]; if (z) doel[2] += +z[1]; }
    else if (/^(G0|G1|\$J=G90)/.test(r)) { if (x) doel[0] = +x[1] + wco[0]; if (y) doel[1] = +y[1] + wco[1]; if (z) doel[2] = +z[1] + wco[2]; }
    const snelheid = r.startsWith("G0") ? 6000 : feed;
    const ms = p4 ? (p4[1] * 1000) / SNEL : (Math.hypot(...doel.map((v, i) => v - pos[i])) / snelheid) * 60000 / SNEL;
    van = [...pos]; t0 = Date.now(); bezigTot = t0 + ms; pos = doel;
    if (r.startsWith("G10 L20")) wco = wco.map((v, i) => ([x, y, z][i] ? pos[i] : v));
    if (r.startsWith("G10 L2 ")) wco = [0, 0, 0];
    if (r === "$X" && staat === "Alarm") staat = "Idle";
    zeg("ok");
  };
  return {
    async open() { timer = setInterval(tik, 2); setTimeout(() => zeg("Grbl 1.1h ['$' for help] (proefmodus)"), 50); },
    async close() { clearInterval(timer); },
    readable: new ReadableStream({ start(c) { ctrl = c; } }),
    writable: new WritableStream({ write(chunk) {
      const t = new TextDecoder().decode(chunk);
      for (const ch of t) {
        if (ch === "?") { const h = huidig(); zeg(`<${staat === "Hold" ? "Hold:0" : staat}|MPos:${h.map((v) => v.toFixed(3))}|FS:${feed},0|WCO:${wco.map((v) => v.toFixed(3))}>`); }
        else if (ch === "!") { if (!vast) pauzeVanaf = Date.now(); vast = true; if (staat === "Run" || staat === "Jog") staat = "Hold"; }
        else if (ch === "~") { if (vast) { const d = Date.now() - pauzeVanaf; t0 += d; bezigTot += d; } vast = false; if (staat === "Hold") staat = "Run"; }
        else if (ch === "\x18") { pos = huidig(); wacht = []; vast = false; bezigTot = 0; staat = "Idle"; zeg("Grbl 1.1h ['$' for help] (proefmodus)"); }
      }
      for (const r of t.split("\n").map((s) => s.replace(/[?!~\x18]/g, "").trim()).filter(Boolean)) {
        if (r.startsWith("$32=")) { stand = +r.slice(4); zeg("ok"); continue; }
        if (r === "$$") { zeg(frees ? "$30=12000" : "$30=1000"); zeg("$32=" + stand); zeg("ok"); continue; }
        if (r.startsWith("$J")) staat = "Jog"; else if (/^[GM]/.test(r)) staat = "Run";
        wacht.push(r);
      }
    } }),
  };
}
