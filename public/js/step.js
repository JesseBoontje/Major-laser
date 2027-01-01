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

// STL (tekstvorm of binair) zelf lezen: alleen driehoeken. Gelijke hoekpunten samenvoegen.
export function leesStl(buffer) {
  const b = new DataView(buffer), ruw = [];
  const n = buffer.byteLength >= 84 ? b.getUint32(80, true) : 0;
  if (n && 84 + n * 50 === buffer.byteLength) {
    for (let t = 0; t < n; t++) for (let h = 0; h < 3; h++) for (let k = 0; k < 3; k++) ruw.push(b.getFloat32(84 + t * 50 + 12 + h * 12 + k * 4, true));
  } else {
    for (const m of new TextDecoder().decode(buffer).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) ruw.push(+m[1], +m[2], +m[3]);
  }
  if (ruw.length < 9 || ruw.length % 9 || !ruw.every(Number.isFinite)) throw new Error("Dit STL-bestand kan niet gelezen worden.");
  const punten = [], index = [], gezien = new Map();
  for (let i = 0; i < ruw.length; i += 3) {
    const s = `${ruw[i]},${ruw[i + 1]},${ruw[i + 2]}`;
    let nr = gezien.get(s);
    if (nr === undefined) { nr = punten.length / 3; gezien.set(s, nr); punten.push(ruw[i], ruw[i + 1], ruw[i + 2]); }
    index.push(nr);
  }
  return [{ naam: "Model", punten: Float32Array.from(punten), index: Uint32Array.from(index), vlakken: [[0, index.length / 3 - 1]] }];
}
