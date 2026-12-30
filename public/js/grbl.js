// Verbinding met een GRBL-machine (laser of frees) via USB (Web Serial, alleen Chrome/Edge op een computer).
const RX_BUFFER = 120; // GRBL heeft 128 tekens buffer; iets marge.

export class Grbl extends EventTarget {
  constructor() {
    super();
    this.poort = null; this.schrijver = null; this.lezer = null;
    this.status = { staat: "Niet verbonden", mpos: [0, 0, 0], wpos: [0, 0, 0], wco: [0, 0, 0] };
    this.zacht = false; // frees: eerst stilstaan, dan pas uit (anders raakt de positie kwijt)
    this.instellingen = {};
    this.wachtrij = []; this.verstuurd = []; this.totaal = 0; this.klaar = 0;
    this.bezig = false; this.pollTimer = null; this.buffer = "";
  }
  get verbonden() { return !!this.poort; }
  meld(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }

  async verbind(nepPoort) {
    if (!nepPoort && !("serial" in navigator)) throw new Error("Deze browser kan niet via USB met de laser praten. Gebruik Chrome of Edge op de laptop.");
    this.proef = !!nepPoort;
    const poort = nepPoort || (await navigator.serial.requestPort());
    await poort.open({ baudRate: 115200 });
    this.poort = poort;
    this.schrijver = poort.writable.getWriter();
    this.leesLus();
    poort.addEventListener?.("disconnect", () => this.verbreek());
    await new Promise((r) => setTimeout(r, 300));
    await this.stuurDirect("\r\n\r\n");
    this.pollTimer = setInterval(() => this.realtime("?"), 250);
    this.vraagInstellingen();
    this.meld("verbonden");
  }

  async verbreek() {
    clearInterval(this.pollTimer); this.pollTimer = null;
    try { this.lezer && (await this.lezer.cancel()); } catch {}
    try { this.schrijver && this.schrijver.releaseLock(); } catch {}
    try { this.poort && (await this.poort.close()); } catch {}
    this.poort = null; this.schrijver = null; this.lezer = null;
    const wasBezig = this.bezig;
    this.wachtrij = []; this.verstuurd = []; this.bezig = false;
    if (wasBezig) this.meld("gestopt", { wasBezig, storing: "De verbinding met de machine viel weg." });
    this.status = { ...this.status, staat: "Niet verbonden" };
    this.meld("status", this.status); this.meld("verbroken");
  }

  async leesLus() {
    const dec = new TextDecoder();
    while (this.poort && this.poort.readable) {
      this.lezer = this.poort.readable.getReader();
      try {
        for (;;) {
          const { value, done } = await this.lezer.read();
          if (done) break;
          this.buffer += dec.decode(value, { stream: true });
          let i;
          while ((i = this.buffer.indexOf("\n")) >= 0) {
            const regel = this.buffer.slice(0, i).trim(); this.buffer = this.buffer.slice(i + 1);
            if (regel) this.verwerk(regel);
          }
        }
      } catch { break; } finally { try { this.lezer.releaseLock(); } catch {} }
    }
  }

  verwerk(regel) {
    if (regel.startsWith("<")) return this.leesStatus(regel);
    if (regel === "ok" || regel.startsWith("error")) {
      this.verstuurd.shift();
      // Een geweigerde regel tijdens een taak: niet doorgaan met de rest.
      if (regel.startsWith("error") && this.bezig) return this.storing(`De machine weigerde een opdracht (${regel}). De taak is gestopt.`);
      if (this.bezig) { this.klaar++; this.meld("voortgang", { klaar: this.klaar, totaal: this.totaal }); }
      if (regel.startsWith("error")) this.meld("melding", { soort: "fout", tekst: `Laser meldt ${regel}` });
      this.pomp();
      return;
    }
    const m = /^\$(\d+)=([\d.]+)/.exec(regel);
    if (m) { this.instellingen[m[1]] = parseFloat(m[2]); this.meld("instellingen", this.instellingen); return; }
    if (regel.startsWith("ALARM")) {
      if (this.bezig) return this.storing("De machine staat in alarm. De taak is gestopt. Controleer de positie en tik op Ontgrendelen.");
      this.wachtrij = [];
      this.meld("melding", { soort: "fout", tekst: "De machine staat in alarm. Tik op Ontgrendelen." });
    }
    if (regel.startsWith("Grbl")) {
      // Onverwacht opnieuw opgestart (stroom of kabel): de taak is dan weg.
      if (this.bezig && this.klaar + this.verstuurd.length > 0) return this.storing("De machine is opnieuw opgestart. De taak is gestopt.");
      this.verstuurd = [];
    }
  }

  leesStatus(r) {
    const delen = r.slice(1, -1).split("|");
    const s = { ...this.status, staat: delen[0].split(":")[0], sub: delen[0].split(":")[1] };
    for (const d of delen.slice(1)) {
      const [k, v] = d.split(":"); const n = (v || "").split(",").map(Number);
      if (k === "MPos") s.mpos = n; if (k === "WPos") s.wpos = n; if (k === "WCO") s.wco = n;
      if (k === "MPos") s.wpos = n.map((v, i) => v - (s.wco[i] || 0));
      if (k === "WPos") s.mpos = n.map((v, i) => v + (s.wco[i] || 0));
    }
    this.status = s; this.meld("status", s);
    if (this.bezig && !this.wachtrij.length && !this.verstuurd.length && s.staat === "Idle") {
      this.bezig = false; this.meld("klaar");
    }
  }

  async stuurDirect(t) { if (this.schrijver) await this.schrijver.write(new TextEncoder().encode(t)); }
  realtime(c) { return this.stuurDirect(c).catch(() => {}); }

  pomp() {
    let ruimte = RX_BUFFER - this.verstuurd.reduce((a, b) => a + b, 0);
    while (this.wachtrij.length && this.wachtrij[0].length + 1 <= ruimte) {
      const r = this.wachtrij.shift(); this.verstuurd.push(r.length + 1); ruimte -= r.length + 1;
      this.stuurDirect(r + "\n");
    }
  }
  opdracht(regels) {
    if (!this.verbonden) throw new Error("De laser is niet verbonden.");
    for (const r of [].concat(regels)) { const s = r.split(";")[0].trim(); if (s) this.wachtrij.push(s); }
    this.pomp();
  }
  vraagInstellingen() { this.opdracht("$$"); }

  // Taak: regels één voor één naar de laser, met voortgang.
  startTaak(regels) {
    if (this.bezig) throw new Error("Er loopt al een taak.");
    if (this.status.staat !== "Idle") throw new Error(`De laser is niet klaar (${this.status.staat}).`);
    const r = regels.map((x) => x.split(";")[0].trim()).filter(Boolean);
    this.totaal = r.length; this.klaar = 0; this.bezig = true;
    this.meld("voortgang", { klaar: 0, totaal: this.totaal });
    this.opdracht(r);
  }
  async uit() {
    await this.realtime("!");
    if (this.zacht) for (let i = 0; i < 40 && !(this.status.staat === "Hold" && this.status.sub === "0") && !["Idle", "Alarm"].includes(this.status.staat); i++) await new Promise((r) => setTimeout(r, 25));
    await this.realtime("\x18");
  }
  // Storing tijdens een taak: alles weg, machine stil en uit.
  async storing(tekst) {
    if (!this.bezig) return;
    this.wachtrij = []; this.verstuurd = []; this.bezig = false;
    await this.uit();
    this.meld("gestopt", { wasBezig: true, storing: tekst });
    this.meld("melding", { soort: "fout", tekst });
  }
  pauze() { this.realtime("!"); }
  verder() { this.realtime("~"); }
  // Stop: alles weg, laser direct uit (zachte reset).
  async stop() {
    this.wachtrij = []; this.verstuurd = []; const wasBezig = this.bezig; this.bezig = false;
    await this.uit();
    this.meld("gestopt", { wasBezig });
  }
  ontgrendel() { this.opdracht("$X"); }
  verschuif(dx, dy, snelheid = 3000) { this.opdracht(`$J=G91 G21 X${dx} Y${dy} F${snelheid}`); }
  gaNaar(x, y, snelheid = 3000) { this.opdracht(`$J=G90 G21 X${x} Y${y} F${snelheid}`); }
  hoogte(dz, snelheid = 300) { this.opdracht(`$J=G91 G21 Z${dz} F${snelheid}`); }
  nulpuntZ() { this.opdracht("G10 L20 P1 Z0"); }
  nulpuntHier() { this.opdracht("G10 L20 P1 X0 Y0"); }
  nulpuntMachine() { this.opdracht("G10 L2 P1 X0 Y0"); }
}
