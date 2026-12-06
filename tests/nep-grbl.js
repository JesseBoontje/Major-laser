// Nep-laser voor tests: gedraagt zich als GRBL 1.1.
(() => {
  const ontvangen = []; window.__ontvangen = ontvangen;
  let ctrl, staat = "Idle", pos = [0, 0], wco = [0, 0], wacht = [], vasthouden = false;
  const zeg = (t) => ctrl && ctrl.enqueue(new TextEncoder().encode(t + "\r\n"));
  setInterval(() => {
    if (vasthouden) return;
    const r = wacht.shift();
    if (!r) { if (staat === "Run" || staat === "Jog") staat = "Idle"; return; }
    const x = /X(-?[\d.]+)/.exec(r), y = /Y(-?[\d.]+)/.exec(r);
    if (r.startsWith("$J=G91")) { if (x) pos[0] += +x[1]; if (y) pos[1] += +y[1]; }
    else if (/^(G0|G1|\$J=G90)/.test(r)) { if (x) pos[0] = +x[1] + wco[0]; if (y) pos[1] = +y[1] + wco[1]; }
    if (r.startsWith("G10 L20")) wco = [...pos];
    if (r.startsWith("G10 L2")) wco = [0, 0];
    zeg("ok");
  }, 5);
  const poort = {
    async open() {},
    async close() {},
    readable: new ReadableStream({ start(c) { ctrl = c; } }),
    writable: new WritableStream({ write(chunk) {
      const t = new TextDecoder().decode(chunk);
      for (const ch of t) {
        if (ch === "?") { zeg(`<${staat}|MPos:${pos[0].toFixed(3)},${pos[1].toFixed(3)},0.000|FS:0,0|WCO:${wco[0]},${wco[1]},0>`); continue; }
        if (ch === "!") { vasthouden = true; staat = "Hold"; continue; }
        if (ch === "~") { vasthouden = false; staat = "Run"; continue; }
        if (ch === "\x18") { wacht = []; vasthouden = false; staat = "Idle"; zeg("Grbl 1.1h ['$' for help]"); continue; }
      }
      for (const r of t.split("\n").map((s) => s.replace(/[?!~\x18]/g, "").trim()).filter(Boolean)) {
        ontvangen.push(r);
        if (r === "$$") { zeg("$30=1000"); zeg("$32=1"); zeg("ok"); continue; }
        staat = r.startsWith("$J") ? "Jog" : r.startsWith("G") || r.startsWith("M") ? "Run" : staat;
        wacht.push(r);
      }
    } }),
  };
  Object.defineProperty(navigator, "serial", { value: { requestPort: async () => poort } });
})();
