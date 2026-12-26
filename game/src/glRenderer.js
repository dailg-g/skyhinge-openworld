// Pure WebGL2 cinematic renderer for SKYHINGE V4.2:
// Soft non-striped sun sky, 3-band cel shading (min 0.56) + masonry micro-grain + Fresnel rim,
// selective smooth-normal ink outlines (skips slabs & far gates), 18 baked mesa hulls,
// strictly-gated dual-tone flip arcs, slim dual-color wingtip ribbons, and 20 atlas routes.

import { PALETTE, SKY_MOODS } from './config.js';
import { computeBridgeAnchors, computeSlabTransform, isMesaFlipping, mesaLocalToWorld, mesaModelMatrix } from './hingeFold.js';
import {
  buildAbutmentMesh, buildAirshipMesh, buildBirdMesh, buildCloudPuffMesh, buildGateMesh,
  buildGliderMesh, buildHingeMesh, buildHorizonSpireMesh, buildMesaHullMesh, buildMillRotorMesh,
  buildOrreryRingsMesh, buildSeedMesh, buildSlabMesh, buildTravelerMesh, buildUnitDiscMesh,
} from './meshBuilder.js';
import { v3Cross, v3Norm, v3Sub } from './random.js';

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader err');
  return sh;
}

function makeProgram(gl, vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link err');
  return p;
}

function mat4Persp(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov * 0.5), nf = 1 / (near - far);
  return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
}

function mat4Look(eye, target) {
  const z = v3Norm(v3Sub(eye, target));
  const x = v3Norm(v3Cross([0, 1, 0], z));
  const y = v3Cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0,
    -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]),
    -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
    -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]), 1,
  ]);
}

function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  }
  return o;
}

function mat4TRS(pos, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1) {
  const cy = Math.cos(yaw), syw = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  return new Float32Array([
    (cy * cr + syw * sp * sr) * sx, cp * sr * sx, (-syw * cr + cy * sp * sr) * sx, 0,
    (-cy * sr + syw * sp * cr) * sy, cp * cr * sy, (syw * sr + cy * sp * cr) * sy, 0,
    (syw * cp) * sz, -sp * sz, (cy * cp) * sz, 0,
    pos[0], pos[1], pos[2], 1,
  ]);
}

const mat3Of = (m) => new Float32Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]);

const SKY_VS = `#version 300 es
precision highp float;
const vec2 P[3] = vec2[3](vec2(-1.0,-1.0), vec2(3.0,-1.0), vec2(-1.0,3.0));
out vec2 vUv;
void main() { vUv = P[gl_VertexID]; gl_Position = vec4(P[gl_VertexID], 0.9999, 1.0); }`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uCamRight, uCamUp, uCamFwd, uZenith, uMid, uHorizon, uNadir, uSunDir, uSunDisc, uMoonDir;
uniform float uTanHalfFov, uAspect, uDawnDim, uDuskAmt;
out vec4 fragColor;
void main() {
  vec3 dir = normalize(uCamFwd + uCamRight * (vUv.x * uAspect * uTanHalfFov) + uCamUp * (vUv.y * uTanHalfFov));
  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  vec3 col = mix(uNadir, uHorizon, smoothstep(0.18, 0.46, h));
  col = mix(col, uMid, smoothstep(0.45, 0.62, h));
  col = mix(col, uZenith, smoothstep(0.58, 0.88, h));
  float hBand = pow(clamp(1.0 - abs(dir.y + 0.01) * 3.8, 0.0, 1.0), 2.3);
  col = mix(col, uHorizon, hBand * 0.34);
  // Subtle ringed crescent moon high in clear sky (ethereal in MORNING/DAWN, luminous in DUSK!)
  vec3 md = normalize(uMoonDir);
  float mdot = dot(dir, md);
  float mDisc = smoothstep(0.9968, 0.9974, mdot);
  float mCut = smoothstep(0.9972, 0.9978, dot(dir, normalize(md + vec3(-0.022, 0.018, 0.0))));
  float crescent = clamp(mDisc - mCut * 0.92, 0.0, 1.0);
  float mGlow = pow(clamp(mdot, 0.0, 1.0), 48.0) * mix(0.10, 0.22, uDuskAmt);
  vec3 mSide = normalize(cross(vec3(0.0, 1.0, 0.0), md));
  vec3 mUp = cross(md, mSide);
  vec2 mp = vec2(dot(dir - md, mSide), dot(dir - md, mUp));
  vec2 rp = vec2(mp.x * 0.92 + mp.y * 0.38, (mp.y * 0.92 - mp.x * 0.38) * 3.4);
  float ring = smoothstep(0.018, 0.008, abs(length(rp) - 0.115)) * smoothstep(0.985, 0.996, mdot);
  vec3 moonCol = mix(vec3(0.84, 0.93, 0.99), vec3(0.76, 0.96, 0.94), uDuskAmt);
  col += moonCol * mGlow;
  col = mix(col, moonCol, clamp(crescent * mix(0.38, 0.86, uDuskAmt) + ring * mix(0.24, 0.56, uDuskAmt), 0.0, 0.92));
  // Fine soft circular pin-point dusk stars (zero blocky squares!)
  if (uDuskAmt > 0.5 && dir.y > 0.08) {
    vec2 suv = vec2(atan(dir.z, dir.x), dir.y) * 62.0;
    vec2 sg = floor(suv);
    vec2 gf = fract(suv) - 0.5;
    float sh = fract(sin(dot(sg, vec2(127.1, 311.7))) * 43758.5453);
    if (sh > 0.935) {
      vec2 jitter = vec2(fract(sh * 17.3) - 0.5, fract(sh * 31.7) - 0.5) * 0.46;
      float dotS = smoothstep(0.085, 0.015, length(gf - jitter));
      float fade = smoothstep(0.08, 0.28, dir.y) * smoothstep(0.992, 0.972, mdot);
      col += vec3(0.92, 0.96, 1.0) * dotS * fade * 0.85;
    }
  }
  // Clean smooth glowing sun halo (strictly no stripes, no blowout!)
  float sdot = dot(dir, normalize(uSunDir));
  float broadHalo = pow(clamp(sdot * 0.5 + 0.5, 0.0, 1.0), 9.0) * mix(0.16, 0.12, uDawnDim);
  float innerHalo = pow(clamp(sdot, 0.0, 1.0), 28.0) * mix(0.24, 0.16, uDawnDim);
  float disc = smoothstep(0.9942, 0.9968, sdot);
  col += uSunDisc * (broadHalo + innerHalo);
  col = mix(col, uSunDisc * mix(1.05, 0.96, uDawnDim), disc * mix(0.88, 0.72, uDawnDim));
  fragColor = vec4(col, 1.0);
}`;

const MAIN_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec3 aCol;
layout(location=3) in float aEmi;
uniform mat4 uVP, uModel;
uniform mat3 uNrmMat;
out vec3 vNrm, vCol, vWorld;
out float vEmi;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorld = wp.xyz;
  vNrm = normalize(uNrmMat * aNrm);
  vCol = aCol;
  vEmi = aEmi;
  gl_Position = uVP * wp;
}`;

const MAIN_FS = `#version 300 es
precision highp float;
in vec3 vNrm, vCol, vWorld;
in float vEmi;
uniform vec3 uCamPos, uSunDir, uSunCol, uAmbWarm, uAmbCool, uFogCol, uTint, uCloudShadow, uCloudMid;
uniform float uFogDensity, uSoftCloud, uFogBoost;
out vec4 fragColor;
void main() {
  vec3 n = normalize(vNrm);
  float ndl = dot(n, normalize(uSunDir));
  float dist = length(uCamPos - vWorld);
  vec3 col;
  if (uSoftCloud > 0.5) {
    float g = clamp(ndl * 0.35 + n.y * 0.55 + 0.35, 0.0, 1.0);
    col = mix(uCloudShadow, uCloudMid, smoothstep(0.0, 0.55, g));
    col = mix(col, uTint, smoothstep(0.48, 0.95, g));
    float fog = 1.0 - exp(-pow(dist * uFogDensity * 1.15, 1.32));
    col = mix(col, uFogCol, clamp(fog, 0.0, 0.88));
  } else {
    // Subtle world-space stone stratification micro-grain
    float grain = 0.96 + 0.04 * sin(vWorld.y * 2.7 + sin(vWorld.x * 0.55 + vWorld.z * 0.55) * 1.8);
    // 3-band crisp cel lighting with shadow floor >= 0.58 & restrained sunlit highlights (zero blowout!)
    float cel = ndl > 0.42 ? 1.02 : (ndl > -0.06 ? 0.80 : 0.58);
    vec3 fill = mix(uAmbCool, uAmbWarm, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 lit = vCol * uTint * grain * (fill * 0.58 + uSunCol * cel * 0.60);
    // Strong warm/cool Fresnel rim light separating silhouettes from sky & cliffs
    vec3 viewDir = normalize(uCamPos - vWorld);
    float fres = pow(clamp(1.0 - max(dot(n, viewDir), 0.0), 0.0, 1.0), 2.3);
    vec3 rimCol = mix(uAmbCool * 1.25, uSunCol * 1.15, clamp(dot(-viewDir, normalize(uSunDir)) * 0.5 + 0.5, 0.0, 1.0));
    lit += rimCol * fres * 0.38;
    // Gentle jade underside bounce
    lit += vec3(0.24, 0.82, 0.72) * clamp(-n.y, 0.0, 1.0) * 0.16;
    col = mix(lit, vCol * uTint * 1.16, clamp(vEmi, 0.0, 0.94));
    float fog = 1.0 - exp(-pow(dist * uFogDensity * uFogBoost, 1.32));
    if (uFogBoost > 1.5) fog = max(fog, 0.52);
    col = mix(col, uFogCol, clamp(fog, 0.0, 0.88));
  }
  fragColor = vec4(col, 1.0);
}`;

const OUTLINE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aSmNrm;
layout(location=2) in float aOut;
uniform mat4 uVP, uModel;
uniform vec3 uCamPos;
uniform float uOutScale;
out float vFade;
void main() {
  vec4 wp = uModel * vec4(aPos, 1.0);
  float d = length(uCamPos - wp.xyz);
  float fade = aOut * (1.0 - smoothstep(95.0, 195.0, d));
  float width = clamp(0.05 + d * 0.0012, 0.05, 0.21) * fade * uOutScale;
  vec3 wn = normalize(mat3(uModel) * aSmNrm);
  vFade = fade;
  gl_Position = uVP * vec4(wp.xyz + wn * width, 1.0);
}`;

const OUTLINE_FS = `#version 300 es
precision highp float;
in float vFade;
uniform vec3 uInkCol, uFogCol;
out vec4 fragColor;
void main() { if (vFade < 0.05) discard; fragColor = vec4(mix(uFogCol, uInkCol, vFade * 0.86), 1.0); }`;

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uVP, uModel;
out vec2 vLocal;
void main() { vLocal = aPos.xz; gl_Position = uVP * uModel * vec4(aPos, 1.0); }`;

const SHADOW_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
uniform vec3 uColor;
uniform float uAlpha;
out vec4 fragColor;
void main() { float a = smoothstep(1.0, 0.16, length(vLocal)) * uAlpha; if (a < 0.01) discard; fragColor = vec4(uColor, a); }`;

const FX_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
uniform mat4 uVP;
out vec4 vCol;
void main() { vCol = aCol; gl_Position = uVP * vec4(aPos, 1.0); }`;

const FX_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 fragColor;
void main() { fragColor = vCol; }`;

function uploadMesh(gl, data) {
  const mk = (arr, loc, size) => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  };
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  mk(data.positions, 0, 3); mk(data.normals, 1, 3); mk(data.colors, 2, 3); mk(data.emissive, 3, 1);

  const outVao = gl.createVertexArray();
  gl.bindVertexArray(outVao);
  mk(data.positions, 0, 3); mk(data.smoothNormals, 1, 3); mk(data.outline, 2, 1);
  gl.bindVertexArray(null);
  return { vao, outVao, count: data.count };
}

function uploadDisc(gl, data) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);
  return { vao, count: data.count };
}

function pushTri(buf, a, b, c, ca, cb = ca, cc = ca) {
  buf.push(
    a[0], a[1], a[2], ca[0], ca[1], ca[2], ca[3],
    b[0], b[1], b[2], cb[0], cb[1], cb[2], cb[3],
    c[0], c[1], c[2], cc[0], cc[1], cc[2], cc[3]
  );
}

export function createGLRenderer(canvas, world) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('WebGL2 unavailable');

  const skyProg = makeProgram(gl, SKY_VS, SKY_FS);
  const mainProg = makeProgram(gl, MAIN_VS, MAIN_FS);
  const outProg = makeProgram(gl, OUTLINE_VS, OUTLINE_FS);
  const shadowProg = makeProgram(gl, SHADOW_VS, SHADOW_FS);
  const fxProg = makeProgram(gl, FX_VS, FX_FS);

  const skyVao = gl.createVertexArray();
  const fxVao = gl.createVertexArray();
  const fxBuf = gl.createBuffer();
  gl.bindVertexArray(fxVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
  gl.bindVertexArray(null);

  const U = (p, names) => Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(p, n)]));
  const uSky = U(skyProg, ['uCamRight', 'uCamUp', 'uCamFwd', 'uTanHalfFov', 'uAspect', 'uZenith', 'uMid', 'uHorizon', 'uNadir', 'uSunDir', 'uSunDisc', 'uMoonDir', 'uDawnDim', 'uDuskAmt']);
  const uMain = U(mainProg, ['uVP', 'uModel', 'uNrmMat', 'uCamPos', 'uSunDir', 'uSunCol', 'uAmbWarm', 'uAmbCool', 'uFogCol', 'uFogDensity', 'uTint', 'uCloudShadow', 'uCloudMid', 'uSoftCloud', 'uFogBoost']);
  const uOut = U(outProg, ['uVP', 'uModel', 'uCamPos', 'uOutScale', 'uInkCol', 'uFogCol']);
  const uShad = U(shadowProg, ['uVP', 'uModel', 'uColor', 'uAlpha']);
  const uFx = U(fxProg, ['uVP']);

  let meshes = null;
  function buildWorldMeshes(w) {
    const byMesa = Array.from({ length: w.mesas.length }, () => []);
    for (const rn of w.ruins) byMesa[rn.mesaIndex].push(rn);
    meshes = {
      mesas: w.mesas.map((m, i) => uploadMesh(gl, buildMesaHullMesh(m, byMesa[i]))),
      millRotor: uploadMesh(gl, buildMillRotorMesh()),
      orreryRings: uploadMesh(gl, buildOrreryRingsMesh()),
      slab: uploadMesh(gl, buildSlabMesh()),
      abutment: uploadMesh(gl, buildAbutmentMesh()),
      hingeOff: uploadMesh(gl, buildHingeMesh(false)),
      hingeLit: uploadMesh(gl, buildHingeMesh(true)),
      seed: uploadMesh(gl, buildSeedMesh()),
      gateRoute: uploadMesh(gl, buildGateMesh(false)),
      gateThermal: uploadMesh(gl, buildGateMesh(true)),
      traveler: uploadMesh(gl, buildTravelerMesh()),
      glider: uploadMesh(gl, buildGliderMesh()),
      cloud: uploadMesh(gl, buildCloudPuffMesh()),
      bird: uploadMesh(gl, buildBirdMesh()),
      spire0: uploadMesh(gl, buildHorizonSpireMesh(0)),
      spire1: uploadMesh(gl, buildHorizonSpireMesh(1)),
      airship: uploadMesh(gl, buildAirshipMesh()),
      disc: uploadDisc(gl, buildUnitDiscMesh()),
    };
  }
  buildWorldMeshes(world);

  function render(state) {
    const w = canvas.width, h = canvas.height;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.06, 0.09, 0.16, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    const mood = SKY_MOODS[state.mood] || SKY_MOODS.MORNING;
    const aspect = w / Math.max(1, h);
    const fov = state.camera.fov || (54 * Math.PI) / 180;
    const eye = state.camera.pos, target = state.camera.target;
    const fwd = v3Norm(v3Sub(target, eye));
    const right = v3Norm(v3Cross(fwd, [0, 1, 0]));
    const up = v3Cross(right, fwd);
    const vp = mat4Mul(mat4Persp(fov, aspect, 0.6, 1080), mat4Look(eye, target));

    // 1. Sky backdrop
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
    gl.useProgram(skyProg);
    gl.uniform3fv(uSky.uCamRight, right); gl.uniform3fv(uSky.uCamUp, up); gl.uniform3fv(uSky.uCamFwd, fwd);
    gl.uniform1f(uSky.uTanHalfFov, Math.tan(fov * 0.5)); gl.uniform1f(uSky.uAspect, aspect);
    gl.uniform3fv(uSky.uZenith, mood.zenith); gl.uniform3fv(uSky.uMid, mood.mid);
    gl.uniform3fv(uSky.uHorizon, mood.horizon); gl.uniform3fv(uSky.uNadir, mood.nadir);
    gl.uniform3fv(uSky.uSunDir, mood.sunDir); gl.uniform3fv(uSky.uSunDisc, mood.sunDisc);
    const moonDir = state.mood === 'DUSK' ? [0.36, 0.28, -0.89] : (state.shotId === 'glide' ? [0.88, 0.24, -0.40] : [0.34, 0.30, 0.89]);
    gl.uniform3fv(uSky.uMoonDir, moonDir);
    gl.uniform1f(uSky.uDawnDim, state.mood === 'DAWN' ? 1.0 : 0.0);
    gl.uniform1f(uSky.uDuskAmt, state.mood === 'DUSK' ? 1.0 : 0.0);
    gl.bindVertexArray(skyVao); gl.drawArrays(gl.TRIANGLES, 0, 3);

    const drawList = [], shadowList = [], time = state.time;
    const mesaMats = [];
    for (let i = 0; i < state.world.mesas.length; i++) {
      const m = state.world.mesas[i];
      const mMat = mesaModelMatrix(m, state.mesaState[i].flip);
      mesaMats.push(mMat);
      drawList.push({ mesh: meshes.mesas[i], mat: mMat, tint: [1, 1, 1], outline: true, outScale: 0.56 });
      const ts = m.tier === 1 ? 1.0 : m.tier === 2 ? 0.78 : 0.64;
      if (m.kind === 'mill') {
        drawList.push({ mesh: meshes.millRotor, mat: mat4Mul(mMat, mat4TRS([0, m.topY + 9.2 * ts, 4.15 * ts], 0, 0, time * 1.15, ts, ts, ts)), tint: [1, 1, 1], outline: false });
      } else if (m.kind === 'orrery') {
        drawList.push({ mesh: meshes.orreryRings, mat: mat4Mul(mMat, mat4TRS([0, m.topY + 8.4 * ts, 0], time * 0.55, 0.25, time * 0.28, ts, ts, ts)), tint: [1, 1, 1], outline: false });
      }
    }

    for (const hg of state.world.hinges) {
      const lit = state.hingesLit.has(hg.id);
      const roll = hg.side === 'belly' ? Math.PI : 0;
      const mMat = mesaMats[hg.mesaIndex];
      drawList.push({ mesh: lit ? meshes.hingeLit : meshes.hingeOff, mat: mat4Mul(mMat, mat4TRS(hg.localPos, hg.yaw, 0, roll, 1, 1, 1)), tint: [1, 1, 1], outline: true, outScale: 0.65 });
      shadowList.push({ mat: mat4Mul(mMat, mat4TRS([hg.localPos[0], hg.localPos[1] + (hg.side === 'belly' ? -0.14 : 0.14), hg.localPos[2]], 0, 0, roll, 2.7, 1, 2.7)), alpha: 0.34 });
    }

    for (const sd of state.world.seeds) {
      if (state.seedsFound.has(sd.id)) continue;
      const dir = sd.side === 'belly' ? -1 : 1;
      const bob = Math.sin(time * 2.4 + sd.index * 0.9) * 0.35;
      drawList.push({ mesh: meshes.seed, mat: mat4Mul(mesaMats[sd.mesaIndex], mat4TRS([sd.localPos[0], sd.localPos[1] + bob * dir, sd.localPos[2]], time * 1.4 + sd.index, 0, dir < 0 ? Math.PI : 0, 1, 1, 1)), tint: [1, 1, 1], outline: false });
    }

    // 20 bridge pairs -> solid stone abutments ONLY on level/resting mesa ends (never poking into tilted disks!)
    for (let b = 0; b < state.world.bridges.length; b++) {
      const anc = computeBridgeAnchors(state.world, state.mesaState, b);
      if (!isMesaFlipping(anc.fa)) {
        const sPos = [anc.start[0] + anc.br.dir[0] * 1.85, anc.start[1] + 0.08, anc.start[2] + anc.br.dir[2] * 1.85];
        drawList.push({ mesh: meshes.abutment, mat: mat4TRS(sPos, anc.br.yaw), tint: [1, 1, 1], outline: false });
      }
      if (!isMesaFlipping(anc.fb)) {
        const ePos = [anc.end[0] - anc.br.dir[0] * 1.85, anc.end[1] + 0.08, anc.end[2] - anc.br.dir[2] * 1.85];
        drawList.push({ mesh: meshes.abutment, mat: mat4TRS(ePos, anc.br.yaw + Math.PI), tint: [1, 1, 1], outline: false });
      }
    }
    for (const sl of state.world.slabs) {
      const tr = computeSlabTransform(state.world, state.mesaState, sl);
      drawList.push({ mesh: meshes.slab, mat: mat4TRS(tr.pos, tr.yaw, tr.pitch, tr.roll, tr.sx, tr.sy, tr.sz), tint: [1, 1, 1], outline: false });
    }

    // 128 gates (skips outlines; eliminate edge-cropped, wire-ball & edge-on clutter on frozen postcards!)
    const gateScale = state.showAtlasRoutes ? 0.70 : 1.0;
    const hideH1 = new Set(['gate-thermal-5', 'gate-thermal-6', 'gate-thermal-8', 'gate-route-11-3', 'gate-route-11-4']);
    const hideG2 = new Set(['gate-thermal-2', 'gate-thermal-26', 'gate-thermal-27']);
    const hideB3 = new Set(['gate-thermal-11', 'gate-thermal-15', 'gate-thermal-16', 'gate-route-5-3', 'gate-route-10-0', 'gate-route-10-1', 'gate-route-10-2', 'gate-route-10-3']);
    const hideA4 = new Set(['gate-route-16-4', 'gate-route-12-3', 'gate-route-12-4']);
    for (const gt of state.world.gates) {
      const dCam = Math.hypot(gt.pos[0] - eye[0], gt.pos[1] - eye[1], gt.pos[2] - eye[2]);
      if ((state.shotId === 'hinge' || state.shotId === 'belly') && dCam < 56) continue;
      if (state.shotId === 'hinge' && (hideH1.has(gt.id) || gt.bridgeIndex === 0 || gt.bridgeIndex === 5 || gt.bridgeIndex === 18 || gt.bridgeIndex === 19 || (gt.group === 'thermal' && gt.index % 3 !== 0))) continue;
      if (state.shotId === 'belly' && (hideB3.has(gt.id) || gt.bridgeIndex === 4 || gt.bridgeIndex === 5 || (gt.group === 'route' && gt.index % 2 === 1))) continue;
      if (state.shotId === 'glide' && gt.id !== 'gate-thermal-0' && gt.id !== 'gate-thermal-1' && (hideG2.has(gt.id) || gt.bridgeIndex === 19 || gt.bridgeIndex === 1 || gt.bridgeIndex === 7 || dCam < 54)) continue;
      if (state.shotId === 'atlas' && (gt.group === 'thermal' || hideA4.has(gt.id))) continue;
      const isThermal = gt.group === 'thermal';
      const passed = state.gatesPassed.has(gt.id);
      const r = gt.radius * gateScale;
      drawList.push({
        mesh: isThermal ? meshes.gateThermal : meshes.gateRoute,
        mat: mat4TRS(gt.pos, gt.yaw, passed ? 0.25 : 0, time * (isThermal ? 0.35 : 0.12), r, r, r),
        tint: passed ? [1.10, 1.12, 0.94] : [1, 1, 1], outline: false,
      });
    }

    // 4-layer clouds + distant cloud anvil towers
    for (const cl of state.world.clouds) {
      const driftX = Math.sin(time * 0.04 * cl.speed + cl.rot) * 6.0;
      drawList.push({ mesh: meshes.cloud, mat: mat4TRS([cl.x + driftX, cl.y, cl.z], cl.rot, 0, 0, cl.sx, cl.sy, cl.sz), tint: mood.cloudTop, outline: false, softCloud: true });
    }

    // Distant sky-spire horizon silhouettes with strong aerial perspective fog fade (skipped on atlas overview)
    if (state.shotId !== 'atlas') {
      for (const sp of state.world.horizonSpires) {
        drawList.push({
          mesh: sp.kind ? meshes.spire1 : meshes.spire0,
          mat: mat4TRS([sp.x, sp.y, sp.z], sp.yaw, 0, 0, sp.scale, sp.scale, sp.scale),
          tint: state.mood === 'DUSK' ? [0.84, 0.78, 0.94] : [0.94, 0.96, 1.0],
          outline: false, fogBoost: 2.4,
        });
      }
    }

    // 6 cruising ancient wind-bark airships + soft cloud exhaust wisps
    const shipTrails = [];
    for (const sh of state.world.airships) {
      const ang = time * sh.speed + sh.phase;
      const sx = sh.x + Math.cos(ang) * sh.orbitR * 0.45;
      const sz = sh.z + Math.sin(ang) * sh.orbitR * 0.45;
      const sy = sh.y + Math.sin(time * 0.65 + sh.phase) * 1.4;
      drawList.push({
        mesh: meshes.airship,
        mat: mat4TRS([sx, sy, sz], sh.yaw, Math.sin(time * 0.5 + sh.phase) * 0.04, 0, sh.scale, sh.scale, sh.scale),
        tint: [1, 1, 1], outline: false,
      });
      shipTrails.push({ sx, sy, sz, yaw: sh.yaw, s: sh.scale });
    }

    // 42 V-formation migrating birds
    for (const bd of state.world.birds) {
      const a = bd.phase + time * bd.speed;
      const bx = Math.cos(a) * bd.radius, bz = Math.sin(a) * bd.radius;
      const by = bd.height + Math.sin(time * 1.4 + bd.phase * 3) * 1.8;
      drawList.push({ mesh: meshes.bird, mat: mat4TRS([bx, by, bz], -a, Math.sin(time * 7 + bd.phase * 5) * 0.24, 0, bd.scale, bd.scale, bd.scale), tint: mood.birdColor, outline: false });
    }

    // Glider & Traveler
    const g = state.glider;
    drawList.push({ mesh: meshes.glider, mat: mat4TRS(g.pos, g.yaw, g.pitch, g.bank, 1.05, 1.05, 1.05), tint: [1, 1, 1], outline: true, outScale: 0.72 });
    const p = state.player;
    if (state.mode === 'FOOT') {
      const bob = p.grounded && p.speed > 0.5 ? Math.abs(Math.sin(p.walkPhase)) * 0.2 : 0;
      const pSc = state.shotId === 'hinge' ? 1.50 : 1.24;
      drawList.push({ mesh: meshes.traveler, mat: mat4TRS([p.pos[0], p.pos[1] + bob, p.pos[2]], p.yaw, 0, 0, pSc, pSc, pSc), tint: [1, 1, 1], outline: true, outScale: 0.88 });
      const sc = Math.max(0.45, 1 - p.groundedClearance * 0.08);
      shadowList.push({ mat: mat4TRS([p.pos[0], p.pos[1] - p.groundedClearance + 0.08, p.pos[2]], 0, 0, 0, 1.95 * sc, 1, 1.95 * sc), alpha: 0.48 * sc });
      shadowList.push({ mat: mat4TRS([g.pos[0], g.pos[1] - 0.18, g.pos[2]], g.yaw, 0, 0, 3.8, 1, 2.5), alpha: 0.40 });
    } else {
      const px = g.pos[0] - Math.sin(g.yaw) * 0.18, pz = g.pos[2] - Math.cos(g.yaw) * 0.18;
      drawList.push({ mesh: meshes.traveler, mat: mat4TRS([px, g.pos[1] + 0.26, pz], g.yaw, g.pitch - 0.24, g.bank, 0.84, 0.84, 0.84), tint: [1, 1, 1], outline: true, outScale: 0.78 });
    }

    // 2. Main cel-shaded pass
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    gl.useProgram(mainProg);
    gl.uniformMatrix4fv(uMain.uVP, false, vp);
    gl.uniform3fv(uMain.uCamPos, eye); gl.uniform3fv(uMain.uSunDir, mood.sunDir);
    gl.uniform3fv(uMain.uSunCol, mood.sunColor); gl.uniform3fv(uMain.uAmbWarm, mood.ambientWarm);
    gl.uniform3fv(uMain.uAmbCool, mood.ambientCool); gl.uniform3fv(uMain.uFogCol, mood.fogColor);
    gl.uniform3fv(uMain.uCloudShadow, mood.cloudShadow); gl.uniform3fv(uMain.uCloudMid, mood.cloudMid);
    gl.uniform1f(uMain.uFogDensity, mood.fogDensity);
    for (const item of drawList) {
      gl.uniformMatrix4fv(uMain.uModel, false, item.mat);
      gl.uniformMatrix3fv(uMain.uNrmMat, false, mat3Of(item.mat));
      gl.uniform3fv(uMain.uTint, item.tint);
      gl.uniform1f(uMain.uSoftCloud, item.softCloud ? 1 : 0);
      gl.uniform1f(uMain.uFogBoost, item.fogBoost ?? 1.0);
      gl.bindVertexArray(item.mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, item.mesh.count);
    }

    // 3. Selective ink outline pass (only hero mesas, hinges, traveler, glider)
    gl.cullFace(gl.FRONT);
    gl.useProgram(outProg);
    gl.uniformMatrix4fv(uOut.uVP, false, vp); gl.uniform3fv(uOut.uCamPos, eye);
    gl.uniform3fv(uOut.uInkCol, PALETTE.ink); gl.uniform3fv(uOut.uFogCol, mood.fogColor);
    for (const item of drawList) {
      if (!item.outline) continue;
      gl.uniform1f(uOut.uOutScale, item.outScale ?? 1.0);
      gl.uniformMatrix4fv(uOut.uModel, false, item.mat);
      gl.bindVertexArray(item.mesh.outVao);
      gl.drawArrays(gl.TRIANGLES, 0, item.mesh.count);
    }
    gl.cullFace(gl.BACK);

    // 4. Grounded contact shadows
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -2); gl.disable(gl.CULL_FACE);
    gl.useProgram(shadowProg); gl.uniformMatrix4fv(uShad.uVP, false, vp); gl.uniform3fv(uShad.uColor, PALETTE.ink);
    gl.bindVertexArray(meshes.disc.vao);
    for (const sh of shadowList) {
      gl.uniformMatrix4fv(uShad.uModel, false, sh.mat); gl.uniform1f(uShad.uAlpha, sh.alpha);
      gl.drawArrays(gl.TRIANGLES, 0, meshes.disc.count);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 5. Dynamic FX: slim dual-tone flip arcs (strictly while flipping) + slim dual-color ribbons + 20 atlas routes
    const fxVerts = [];
    for (let i = 0; i < state.world.mesas.length; i++) {
      const ms = state.mesaState[i];
      if (!isMesaFlipping(ms.flip)) continue;
      const m = state.world.mesas[i];
      // Safety: never draw arc film when camera is inside the arc envelope
      const dCam = Math.hypot(eye[0] - m.center[0], eye[1] - m.center[1], eye[2] - m.center[2]);
      if (dCam < m.radius * 1.48) continue;
      const pulse = Math.sin(ms.flip * Math.PI);
      const segs = 36, rArc = m.radius * 1.24, wArc = 0.56;
      for (const sgn of [-1, 1]) {
        for (let s = 0; s < segs; s++) {
          const u0 = s / segs, u1 = (s + 1) / segs;
          const a0 = u0 * Math.PI * 1.55 + time * 1.0 + sgn * 0.9;
          const a1 = u1 * Math.PI * 1.55 + time * 1.0 + sgn * 0.9;
          const pt = (a, dr) => [m.center[0] + Math.cos(a) * (rArc + dr), m.center[1] + Math.sin(a) * (rArc + dr) * 0.44 * sgn, m.center[2] + Math.sin(a) * (rArc + dr)];
          const f0 = Math.sin(u0 * Math.PI) * pulse, f1 = Math.sin(u1 * Math.PI) * pulse;
          const c0 = sgn > 0 ? [0.99, 0.78, 0.22, f0 * 0.62] : [0.28, 0.92, 0.78, f0 * 0.54];
          const c1 = sgn > 0 ? [0.99, 0.78, 0.22, f1 * 0.62] : [0.28, 0.92, 0.78, f1 * 0.54];
          const p0a = pt(a0, 0), p0b = pt(a0, wArc), p1a = pt(a1, 0), p1b = pt(a1, wArc);
          pushTri(fxVerts, p0a, p1a, p1b, c0, c1, c1);
          pushTri(fxVerts, p0a, p1b, p0b, c0, c1, c0);
        }
      }
    }

    // Heroic golden tether wind-silk from cartographer's staff to flipping Mesa 0 trunnion on cover shot!
    if (state.shotId === 'hinge' && isMesaFlipping(state.mesaState[0].flip)) {
      const m0 = state.world.mesas[0];
      const staff = [p.pos[0] + Math.cos(p.yaw) * 0.9, p.pos[1] + 3.8, p.pos[2] - Math.sin(p.yaw) * 0.9];
      const trun = [m0.center[0] + m0.axis[0] * (m0.radius * 1.24), m0.center[1] + 0.4, m0.center[2] + m0.axis[2] * (m0.radius * 1.24)];
      const segs = 26;
      for (let s = 0; s < segs; s++) {
        const u0 = s / segs, u1 = (s + 1) / segs;
        const arc = (u) => [
          staff[0] + (trun[0] - staff[0]) * u,
          staff[1] + (trun[1] - staff[1]) * u + Math.sin(u * Math.PI) * 5.2,
          staff[2] + (trun[2] - staff[2]) * u,
        ];
        const a = arc(u0), b = arc(u1), w0 = 0.08 + Math.sin(u0 * Math.PI) * 0.14, w1 = 0.08 + Math.sin(u1 * Math.PI) * 0.14;
        const c0 = [1.0, 0.84, 0.28, Math.sin(u0 * Math.PI) * 0.72 + 0.16];
        const c1 = [0.62, 0.98, 0.86, Math.sin(u1 * Math.PI) * 0.62 + 0.14];
        pushTri(fxVerts, [a[0], a[1] - w0, a[2]], [b[0], b[1] - w1, b[2]], [b[0], b[1] + w1, b[2]], c0, c1, c1);
        pushTri(fxVerts, [a[0], a[1] - w0, a[2]], [b[0], b[1] + w1, b[2]], [a[0], a[1] + w0, a[2]], c0, c1, c0);
      }
    }

    if (state.trails.length >= 2) {
      for (let i = 0; i < state.trails.length - 1; i++) {
        const t0 = state.trails[i], t1 = state.trails[i + 1];
        const u0 = i / (state.trails.length - 1), u1 = (i + 1) / (state.trails.length - 1);
        const a0 = Math.pow(u0, 0.9) * 0.68 * Math.max(0, 1 - t0.age / 1.8);
        const a1 = Math.pow(u1, 0.9) * 0.68 * Math.max(0, 1 - t1.age / 1.8);
        const hw0 = 0.045 + u0 * 0.058, hw1 = 0.045 + u1 * 0.058;
        const c0 = [0.62, 0.97, 0.95, a0], c1 = [1.0, 0.96, 0.78, a1];
        for (const side of ['l', 'r']) {
          const p0 = t0[side], p1 = t1[side];
          pushTri(fxVerts, [p0[0], p0[1] - hw0, p0[2]], [p1[0], p1[1] - hw1, p1[2]], [p1[0], p1[1] + hw1, p1[2]], c0, c1, c1);
          pushTri(fxVerts, [p0[0], p0[1] - hw0, p0[2]], [p1[0], p1[1] + hw1, p1[2]], [p0[0], p0[1] + hw0, p0[2]], c0, c1, c0);
          pushTri(fxVerts, [p0[0] - hw0, p0[1], p0[2]], [p1[0] - hw1, p1[1], p1[2]], [p1[0] + hw1, p1[1], p1[2]], c0, c1, c1);
          pushTri(fxVerts, [p0[0] - hw0, p0[1], p0[2]], [p1[0] + hw1, p1[1], p1[2]], [p0[0] + hw0, p0[1], p0[2]], c0, c1, c0);
        }
      }
    }

    if (state.completed || state.showAtlasRoutes) {
      for (const br of state.world.bridges) {
        const a = state.world.mesas[br.fromMesa].center, b = state.world.mesas[br.toMesa].center;
        const dx = b[0] - a[0], dz = b[2] - a[2], dl = Math.hypot(dx, dz) || 1;
        const px = (-dz / dl) * 0.46, pz = (dx / dl) * 0.46;
        const segs = 12, col = br.cross ? [0.35, 0.92, 0.78, 0.56] : [0.99, 0.80, 0.24, 0.54];
        for (let s = 0; s < segs; s++) {
          const u0 = s / segs, u1 = (s + 1) / segs;
          const p0 = [a[0] + dx * u0, a[1] + (b[1] - a[1]) * u0 + 14 + Math.sin(u0 * Math.PI) * (br.cross ? 18 : 9), a[2] + dz * u0];
          const p1 = [a[0] + dx * u1, a[1] + (b[1] - a[1]) * u1 + 14 + Math.sin(u1 * Math.PI) * (br.cross ? 18 : 9), a[2] + dz * u1];
          pushTri(fxVerts, [p0[0] - px, p0[1], p0[2] - pz], [p1[0] - px, p1[1], p1[2] - pz], [p1[0] + px, p1[1], p1[2] + pz], col);
          pushTri(fxVerts, [p0[0] - px, p0[1], p0[2] - pz], [p1[0] + px, p1[1], p1[2] + pz], [p0[0] + px, p0[1], p0[2] + pz], col);
        }
      }
    }

    // Cliff waterfalls & glowing jade spring cascades pouring vertically into cloud sea
    for (const wf of state.world.waterfalls) {
      const m = state.world.mesas[wf.mesaIndex];
      const flip = state.mesaState[wf.mesaIndex].flip;
      const topPos = mesaLocalToWorld(m, flip, wf.localPos);
      // Skip waterfalls buried deep beneath the opposite hull face
      if (wf.side === 'top' && flip > 0.78) continue;
      if (wf.side === 'belly' && flip < 0.22) continue;
      const segs = 7, hw = wf.width * 0.5;
      const colTop = wf.side === 'belly' ? [0.40, 0.98, 0.86, 0.76] : [0.92, 0.98, 1.0, 0.74];
      const colMid = wf.side === 'belly' ? [0.22, 0.88, 0.80, 0.44] : [0.60, 0.86, 0.98, 0.42];
      const colBot = [colMid[0], colMid[1], colMid[2], 0.0];
      for (let s = 0; s < segs; s++) {
        const u0 = s / segs, u1 = (s + 1) / segs;
        const y0 = topPos[1] - u0 * wf.drop, y1 = topPos[1] - u1 * wf.drop;
        const w0 = hw * (1 + u0 * 0.75), w1 = hw * (1 + u1 * 0.75);
        const c0 = u0 < 0.35 ? colTop : (u0 < 0.7 ? colMid : colBot);
        const c1 = u1 < 0.35 ? colMid : colBot;
        // Crossed double planes so waterfall reads full from any camera angle
        pushTri(fxVerts, [topPos[0] - w0, y0, topPos[2]], [topPos[0] - w1, y1, topPos[2]], [topPos[0] + w1, y1, topPos[2]], c0, c1, c1);
        pushTri(fxVerts, [topPos[0] - w0, y0, topPos[2]], [topPos[0] + w1, y1, topPos[2]], [topPos[0] + w0, y0, topPos[2]], c0, c1, c0);
        pushTri(fxVerts, [topPos[0], y0, topPos[2] - w0], [topPos[0], y1, topPos[2] - w1], [topPos[0], y1, topPos[2] + w1], c0, c1, c1);
        pushTri(fxVerts, [topPos[0], y0, topPos[2] - w0], [topPos[0], y1, topPos[2] + w1], [topPos[0], y0, topPos[2] + w0], c0, c1, c0);
      }
    }

    // Subtle soft cloud wake wisps trailing behind each sky-galleon
    for (const st of shipTrails) {
      const fx = Math.sin(st.yaw), fz = Math.cos(st.yaw);
      const a0 = [st.sx - fx * 3.8 * st.s, st.sy - 0.8 * st.s, st.sz - fz * 3.8 * st.s];
      const a1 = [st.sx - fx * 15 * st.s, st.sy - 0.3 * st.s, st.sz - fz * 15 * st.s];
      const c0 = [0.96, 0.98, 1.0, 0.32], c1 = [0.96, 0.98, 1.0, 0.0];
      pushTri(fxVerts, [a0[0], a0[1] - 0.55, a0[2]], [a1[0], a1[1] - 1.2, a1[2]], [a1[0], a1[1] + 1.2, a1[2]], c0, c1, c1);
      pushTri(fxVerts, [a0[0], a0[1] - 0.55, a0[2]], [a1[0], a1[1] + 1.2, a1[2]], [a0[0], a0[1] + 0.55, a0[2]], c0, c1, c0);
    }

    // Subtle flowing high-sky wind-stream filaments (skip WS4/WS5 on dusk belly shot so sun stays 100% pure!)
    if (state.shotId !== 'atlas') {
      for (let wi = 0; wi < state.world.windStreams.length; wi++) {
        if (state.shotId === 'belly' && (wi === 4 || wi === 5)) continue;
        const ws = state.world.windStreams[wi];
        const dx = Math.sin(ws.yaw), dz = Math.cos(ws.yaw);
        const segs = 14;
        for (let s = 0; s < segs; s++) {
          const u0 = s / segs - 0.5, u1 = (s + 1) / segs - 0.5;
          const pt = (u) => [
            ws.cx + dx * u * ws.len,
            ws.cy + Math.sin(u * Math.PI * 2 + time * 0.9 + ws.phase) * ws.amp,
            ws.cz + dz * u * ws.len,
          ];
          const p0 = pt(u0), p1 = pt(u1), hw = 0.20;
          const al0 = Math.sin((u0 + 0.5) * Math.PI) * 0.22;
          const al1 = Math.sin((u1 + 0.5) * Math.PI) * 0.22;
          const tint = state.mood === 'DUSK' ? [0.98, 0.86, 0.78] : [0.90, 0.98, 0.98];
          const c0 = [tint[0], tint[1], tint[2], al0], c1 = [tint[0], tint[1], tint[2], al1];
          pushTri(fxVerts, [p0[0], p0[1] - hw, p0[2]], [p1[0], p1[1] - hw, p1[2]], [p1[0], p1[1] + hw, p1[2]], c0, c1, c1);
          pushTri(fxVerts, [p0[0], p0[1] - hw, p0[2]], [p1[0], p1[1] + hw, p1[2]], [p0[0], p0[1] + hw, p0[2]], c0, c1, c0);
        }
      }
    }

    if (fxVerts.length > 0) {
      gl.useProgram(fxProg); gl.uniformMatrix4fv(uFx.uVP, false, vp);
      gl.bindVertexArray(fxVao); gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(fxVerts), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, fxVerts.length / 7);
    }
    gl.bindVertexArray(null); gl.depthMask(true); gl.disable(gl.BLEND); gl.enable(gl.CULL_FACE);
  }

  return { render, rebuild: buildWorldMeshes, mesaLocalToWorld };
}
