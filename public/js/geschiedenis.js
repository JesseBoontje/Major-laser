// Ongedaan maken: tot 30 stappen terug en weer vooruit.
// Lange teksten (foto's) worden één keer bewaard en daarna alleen aangewezen, anders loopt het geheugen vol.
export class Geschiedenis {
  constructor(max = 30) { this.max = max; this.groot = []; this.leeg(); }
  leeg() { this.stappen = []; this.i = -1; this.groot = []; }
  pak(o) {
    return JSON.stringify(o, (k, v) => {
      if (k === "bijgewerkt") return undefined;
      if (typeof v !== "string" || v.length < 2000) return v;
      let n = this.groot.indexOf(v); if (n < 0) n = this.groot.push(v) - 1;
      return "@groot:" + n;
    });
  }
  uit(s) { return JSON.parse(s, (k, v) => (typeof v === "string" && v.startsWith("@groot:") ? this.groot[+v.slice(7)] : v)); }
  // Na elke wijziging. Zonder verschil komt er geen stap bij.
  neem(o) {
    const s = this.pak(o);
    if (s === this.stappen[this.i]) return;
    this.stappen.length = this.i + 1;
    this.stappen.push(s);
    if (this.stappen.length > this.max + 1) this.stappen.shift();
    this.i = this.stappen.length - 1;
  }
  get kanTerug() { return this.i > 0; }
  get kanVooruit() { return this.i < this.stappen.length - 1; }
  terug() { return this.kanTerug ? this.uit(this.stappen[--this.i]) : null; }
  vooruit() { return this.kanVooruit ? this.uit(this.stappen[++this.i]) : null; }
}
