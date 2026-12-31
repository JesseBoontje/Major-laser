// STEP inlezen buiten het scherm om, zodat de app niet vastloopt.
/* global occtimportjs */
importScripts("/vendor/occt.js");
let lezer = null;
onmessage = async (e) => {
  try {
    lezer ||= occtimportjs({ locateFile: (n) => (n.endsWith(".wasm") ? "/vendor/occt.wasm" : n) });
    const occt = await lezer;
    const r = occt.ReadStepFile(new Uint8Array(e.data.buffer), { linearUnit: "millimeter", linearDeflectionType: "absolute_value", linearDeflection: 0.002, angularDeflection: 0.05 });
    if (!r.success || !r.meshes.length) throw new Error("Dit STEP-bestand kan niet gelezen worden.");
    const delen = r.meshes.map((m) => ({
      naam: m.name || "Deel",
      punten: Float32Array.from(m.attributes.position.array),
      index: Uint32Array.from(m.index.array),
      vlakken: m.brep_faces.map((f) => [f.first, f.last]),
    }));
    postMessage({ id: e.data.id, delen }, delen.flatMap((d) => [d.punten.buffer, d.index.buffer]));
  } catch (fout) {
    postMessage({ id: e.data.id, fout: fout.message || String(fout) });
  }
};
