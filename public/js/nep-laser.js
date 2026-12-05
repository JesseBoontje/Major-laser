// Proefmodus: een nagebootste GRBL-laser, zodat alles zonder laser (ook op de iPhone) te testen is.
// Beweegt 5× sneller dan echt, zodat een test niet lang duurt.
export function maakNepPoort() {
  let ctrl, staat = "Idle", pos = [0, 0], wco = [0, 0], wacht = [], vast = false, bezigTot = 0;
  const SNEL = 5, zeg = (t) => ctrl && ctrl.enqueue(new TextEncoder().encode(t + "\r\n"));
  let feed = 1000, timer;
  const tik = () => {
    if (vast || Date.now() < bezigTot) return;
    const r = wacht.shift();
    if (!r) { if (staat === "Run" || staat === "Jog") staat = "Idle"; return; }
    const x = /X(-?[\d.]+)/.exec(r), y = /Y(-?[\d.]+)/.exec(r), fm = /F([\d.]+)/.exec(r);
    if (fm) feed = +fm[1];
    let doel = [...pos];
    if (r.startsWith("$J=G91")) { if (x) doel[0] += +x[1]; if (y) doel[1] += +y[1]; }
    else if (/^(G0|G1|\$J=G90)/.test(r)) { if (x) doel[0] = +x[1] + wco[0]; if (y) doel[1] = +y[1] + wco[1]; }
    const snelheid = r.startsWith("G0") ? 6000 : feed;
    const ms = (Math.hypot(doel[0] - pos[0], doel[1] - pos[1]) / snelheid) * 60000 / SNEL;
    bezigTot = Date.now() + ms; pos = doel;
    if (r.startsWith("G10 L20")) wco = [...pos];
    if (r.startsWith("G10 L2 ")) wco = [0, 0];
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
        if (ch === "?") zeg(`<${staat}|MPos:${pos[0].toFixed(3)},${pos[1].toFixed(3)},0.000|FS:${feed},0|WCO:${wco[0].toFixed(3)},${wco[1].toFixed(3)},0.000>`);
        else if (ch === "!") { vast = true; if (staat === "Run" || staat === "Jog") staat = "Hold"; }
        else if (ch === "~") { vast = false; if (staat === "Hold") staat = "Run"; }
        else if (ch === "\x18") { wacht = []; vast = false; bezigTot = 0; staat = "Idle"; zeg("Grbl 1.1h ['$' for help] (proefmodus)"); }
      }
      for (const r of t.split("\n").map((s) => s.replace(/[?!~\x18]/g, "").trim()).filter(Boolean)) {
        if (r === "$$") { zeg("$30=1000"); zeg("$32=1"); zeg("ok"); continue; }
        if (r.startsWith("$J")) staat = "Jog"; else if (/^[GM]/.test(r)) staat = "Run";
        wacht.push(r);
      }
    } }),
  };
}
