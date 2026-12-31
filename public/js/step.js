// Een STEP-bestand omzetten naar delen met driehoeken. Het zware onderdeel laadt pas bij het eerste gebruik.
let werker = null, teller = 0;
const wachten = new Map();

export function leesStep(buffer) {
  if (!werker) {
    werker = new Worker("/js/step-worker.js");
    werker.onmessage = (e) => {
      const w = wachten.get(e.data.id); if (!w) return; wachten.delete(e.data.id);
      e.data.fout ? w.nee(new Error(e.data.fout)) : w.ja(e.data.delen);
    };
    werker.onerror = () => { for (const w of wachten.values()) w.nee(new Error("Het onderdeel om STEP te lezen is niet geladen. Is er internet?")); wachten.clear(); werker = null; };
  }
  return new Promise((ja, nee) => {
    const id = ++teller; wachten.set(id, { ja, nee });
    werker.postMessage({ id, buffer }, [buffer]);
  });
}
