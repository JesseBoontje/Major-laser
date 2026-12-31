// Een klein 3D-venster: draaien, zoomen, schuiven, assenkruis en een punt aantikken.
// Alles staat in de maten van de frees: wat je ziet is hoe het straks ligt, Z omhoog.
import { naarNul } from "./nulpunt.js";

const VS = `attribute vec3 p; attribute vec3 n; uniform vec3 r, u, t, c; uniform vec4 m; varying float licht;
void main(){ vec3 q = p - c; gl_Position = vec4((dot(r,q)+m.x)*m.z, (dot(u,q)+m.y)*m.w, -dot(t,q)*0.001, 1.0);
  licht = 0.55 + 0.45 * abs(dot(n, normalize(t + u*0.6 - r*0.4))); }`;
const FS = `precision mediump float; uniform vec3 kleur; uniform float vlak; varying float licht;
void main(){ gl_FragColor = vec4(kleur * mix(1.0, licht, vlak), 1.0); }`;
export const ZICHT = { boven: [0, 90], voor: [0, 0], rechts: [90, 0], schuin: [-30, 35] };

export function maakKijker(houder, { tik } = {}) {
  const gl3 = document.createElement("canvas"), boven = document.createElement("canvas");
  houder.append(gl3, boven);
  const gl = gl3.getContext("webgl", { antialias: true });
  if (!gl) throw new Error("Dit apparaat kan geen 3D tonen.");
  const prog = gl.createProgram();
  for (const [soort, tekst] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const s = gl.createShader(soort); gl.shaderSource(s, tekst); gl.compileShader(s); gl.attachShader(prog, s); }
  gl.linkProgram(prog); gl.useProgram(prog);
  const loc = (n) => gl.getUniformLocation(prog, n), ap = gl.getAttribLocation(prog, "p"), an = gl.getAttribLocation(prog, "n");
  const buf = { vlak: gl.createBuffer(), rand: gl.createBuffer() };
  let delen = [], stand = null, az = -30, el = 35, zoom = 1, pan = [0, 0], midden = [0, 0, 0], straal = 100;
  let aantalVlak = 0, aantalRand = 0, hoeken = []; // hoeken: {m: modelpunt, p: freesmaat}

  function vul() {
    const vlak = [], rand = [], min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9];
    hoeken = []; const gezien = new Set();
    for (const deel of delen) {
      const P = deel.punten, q = [];
      for (let i = 0; i < P.length; i += 3) {
        const w = naarNul([P[i], P[i + 1], P[i + 2]], stand); q.push(w);
        for (let k = 0; k < 3; k++) { min[k] = Math.min(min[k], w[k]); max[k] = Math.max(max[k], w[k]); }
      }
      for (const [van, tot] of deel.vlakken) {
        const randen = new Map();
        for (let t = van; t <= tot; t++) {
          const h = [deel.index[t * 3], deel.index[t * 3 + 1], deel.index[t * 3 + 2]], [a, b, c] = h.map((i) => q[i]);
          const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
          let n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
          for (const p of [a, b, c]) vlak.push(...p, ...n);
          for (let k = 0; k < 3; k++) { const e = [h[k], h[(k + 1) % 3]].sort((m, n) => m - n).join(); randen.set(e, (randen.get(e) || 0) + 1); }
        }
        // Een rand van een vlak hoort maar bij één driehoek.
        for (const [e, n] of randen) if (n === 1) for (const i of e.split(",").map(Number)) {
          rand.push(...q[i], 0, 0, 1);
          const s = q[i].map((v) => v.toFixed(2)).join();
          if (!gezien.has(s)) { gezien.add(s); hoeken.push({ m: [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], p: q[i] }); }
        }
      }
    }
    midden = min.map((v, i) => (v + max[i]) / 2); straal = Math.hypot(...max.map((v, i) => v - min[i])) / 2 || 1;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.vlak); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vlak), gl.STATIC_DRAW); aantalVlak = vlak.length / 6;
    gl.bindBuffer(gl.ARRAY_BUFFER, buf.rand); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(rand), gl.STATIC_DRAW); aantalRand = rand.length / 6;
  }
  function assen() {
    const a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
    return { r: [Math.cos(a), Math.sin(a), 0], u: [-Math.sin(a) * Math.sin(e), Math.cos(a) * Math.sin(e), Math.cos(e)], t: [Math.sin(a) * Math.cos(e), -Math.cos(a) * Math.cos(e), Math.sin(e)] };
  }
  const inpr = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function meet() { const w = houder.clientWidth || 300, h = houder.clientHeight || 300; return { w, h, s: (zoom * Math.min(w, h)) / (2.05 * straal) }; }
  function scherm(p, A = assen(), M = meet()) {
    const q = p.map((v, i) => v - midden[i]);
    return [M.w / 2 + (inpr(A.r, q) * M.s + pan[0]), M.h / 2 - (inpr(A.u, q) * M.s - pan[1]), inpr(A.t, q)];
  }
  function teken() {
    if (!stand) return;
    const M = meet(), A = assen(), dpr = Math.min(3, window.devicePixelRatio || 1);
    for (const c of [gl3, boven]) if (c.width !== Math.round(M.w * dpr) || c.height !== Math.round(M.h * dpr)) { c.width = Math.round(M.w * dpr); c.height = Math.round(M.h * dpr); }
    gl.viewport(0, 0, gl3.width, gl3.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    gl.uniform3fv(loc("r"), A.r); gl.uniform3fv(loc("u"), A.u); gl.uniform3fv(loc("t"), A.t.map((v) => v * (900 / straal))); gl.uniform3fv(loc("c"), midden);
    gl.uniform4f(loc("m"), pan[0] / M.s, -pan[1] / M.s, (2 * M.s) / M.w, (2 * M.s) / M.h);
    const bind = (b) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.enableVertexAttribArray(ap); gl.enableVertexAttribArray(an); gl.vertexAttribPointer(ap, 3, gl.FLOAT, false, 24, 0); gl.vertexAttribPointer(an, 3, gl.FLOAT, false, 24, 12); };
    bind(buf.vlak); gl.uniform3f(loc("kleur"), 0.9, 0.79, 0.58); gl.uniform1f(loc("vlak"), 1);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); gl.drawArrays(gl.TRIANGLES, 0, aantalVlak);
    bind(buf.rand); gl.uniform3f(loc("kleur"), 0.28, 0.2, 0.12); gl.uniform1f(loc("vlak"), 0); gl.drawArrays(gl.LINES, 0, aantalRand);
    const g = boven.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, M.w, M.h);
    const o = scherm([0, 0, 0], A, M), L = Math.min(M.w, M.h) * 0.17 / M.s;
    g.font = "700 15px 'IBM Plex Sans', sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.lineCap = "round";
    [["X", [L, 0, 0], "#1F5FC4"], ["Y", [0, L, 0], "#1E7A32"], ["Z", [0, 0, L], "#B84A0B"]].forEach(([naam, v, kleur]) => {
      const e = scherm(v, A, M), dx = e[0] - o[0], dy = e[1] - o[1], l = Math.hypot(dx, dy);
      if (l < 6) return;
      g.strokeStyle = g.fillStyle = kleur; g.lineWidth = 3; g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(e[0], e[1]); g.stroke();
      g.lineWidth = 4; g.strokeStyle = "#fff"; g.strokeText(naam, e[0] + (dx / l) * 11, e[1] + (dy / l) * 11); g.fillText(naam, e[0] + (dx / l) * 11, e[1] + (dy / l) * 11);
    });
    g.beginPath(); g.arc(o[0], o[1], 7, 0, 7); g.fillStyle = "#FF6A13"; g.fill(); g.lineWidth = 2.5; g.strokeStyle = "#fff"; g.stroke();
  }

  const vingers = new Map(); let begin = null;
  boven.addEventListener("pointerdown", (e) => { boven.setPointerCapture(e.pointerId); vingers.set(e.pointerId, [e.offsetX, e.offsetY]); begin = vingers.size === 1 ? [e.offsetX, e.offsetY] : null; });
  boven.addEventListener("pointermove", (e) => {
    const vorige = vingers.get(e.pointerId); if (!vorige) return;
    const nu = [e.offsetX, e.offsetY], ander = [...vingers].find(([id]) => id !== e.pointerId)?.[1];
    if (ander) {
      const d0 = Math.hypot(vorige[0] - ander[0], vorige[1] - ander[1]), d1 = Math.hypot(nu[0] - ander[0], nu[1] - ander[1]);
      if (d0 > 10) zoom = Math.min(20, Math.max(0.3, zoom * (d1 / d0)));
      pan[0] += (nu[0] - vorige[0]) / 2; pan[1] += (nu[1] - vorige[1]) / 2;
    } else if (!begin || Math.hypot(nu[0] - begin[0], nu[1] - begin[1]) > 6) {
      begin = null; az -= (nu[0] - vorige[0]) * 0.5; el = Math.min(90, Math.max(-90, el + (nu[1] - vorige[1]) * 0.5));
    }
    vingers.set(e.pointerId, nu); teken();
  });
  const los = (e) => {
    vingers.delete(e.pointerId);
    if (e.type !== "pointerup" || !begin || vingers.size) return;
    begin = null;
    const A = assen(), M = meet(); let beste = null;
    for (const h of hoeken) {
      const [x, y, d] = scherm(h.p, A, M), a = Math.hypot(x - e.offsetX, y - e.offsetY);
      if (a < 24 && (!beste || a < beste.a - 4 || (a < beste.a + 4 && d > beste.d))) beste = { a, d, h };
    }
    if (beste) tik?.(beste.h.m);
  };
  boven.addEventListener("pointerup", los); boven.addEventListener("pointercancel", los);
  boven.addEventListener("wheel", (e) => { e.preventDefault(); zoom = Math.min(20, Math.max(0.3, zoom * Math.exp(-e.deltaY * 0.001))); teken(); }, { passive: false });
  const ro = new ResizeObserver(teken); ro.observe(houder);
  return {
    zet(d, s) { delen = d; stand = s; vul(); teken(); },
    zicht(naam) { [az, el] = ZICHT[naam]; zoom = 1; pan = [0, 0]; teken(); },
    weg() { ro.disconnect(); gl.getExtension("WEBGL_lose_context")?.loseContext(); gl3.remove(); boven.remove(); },
    hoekOpScherm: (i) => scherm(hoeken[i].p),
  };
}
