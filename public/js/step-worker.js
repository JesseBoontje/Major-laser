// STEP inlezen buiten het scherm om, zodat de app niet vastloopt.
/* global occtimportjs */
importScripts("/vendor/occt.js");
let lezer = null;
onmessage = async (e) => {
  try {
    lezer ||= occtimportjs({ locateFile: (n) => (n.endsWith(".wasm") ? "/vendor/occt.wasm" : n) });
    const occt = await lezer;
    // Lukt een vlak niet (dat gebeurt bij grote bolle vlakken), dan nog eens iets grover.
    let r;
    for (const [recht, hoek] of [[0.01, 0.3], [0.05, 0.5]]) {
      r = occt.ReadStepFile(new Uint8Array(e.data.buffer), { linearUnit: "millimeter", linearDeflectionType: "absolute_value", linearDeflection: recht, angularDeflection: hoek });
      if (r.success && r.meshes.length && r.meshes.every((m) => m.brep_faces.every((f) => f.last >= f.first))) break;
    }
    if (!r.success || !r.meshes.length) throw new Error("Dit STEP-bestand kan niet gelezen worden.");
    if (r.meshes.some((m) => m.brep_faces.some((f) => f.last < f.first))) throw new Error("Een deel van dit model kan niet gelezen worden. Bewaar het als STL en laad dat in.");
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
