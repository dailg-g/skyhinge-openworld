// Pure WebGL2 low-poly poster renderer:
// 1. Striped-sun gradient sky shader (MORNING / DUSK / DAWN)
// 2. 3-band cel-shaded low-poly shader with warm/cool fill, emissive & distance fog
// 3. Distance-faded front-culled ink outline pass using smooth vertex normals
// 4. Soft grounded contact shadows + mid-flip golden hinge arcs + glider ribbons + dawn atlas routes

import { PALETTE, SKY_MOODS } from './config.js';
import { computeBridgeAnchors, computeSlabTransform, isMesaFlipping, mesaLocalToWorld, mesaModelMatrix } from './hingeFold.js';
import {
  buildAbutmentMesh,
  buildBirdMesh,
  buildCloudPuffMesh,
  buildGateMesh,
  buildGliderMesh,
  buildHingeMesh,
  buildMesaHullMesh,
  buildMillRotorMesh,
  buildOrreryRingsMesh,
  buildSeedMesh,
  buildSlabMesh,
  buildTerraceMeshes,
  buildTravelerMesh,
  buildUnitDiscMesh,
} from './meshBuilder.js';
import { v3Cross, v3Norm, v3Sub } from './random.js';

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(sh) || 'shader compile error');
  }
  return sh;
}

function makeProgram(gl, vs, fs) {
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, vs));
  gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(prog) || 'program link error');
  }
  return prog;
}

function mat4Perspective(fov, aspect, near, far) {
  const f = 1 / Math.tan(fov * 0.5);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(eye, target, up = [0, 1, 0]) {
  const z = v3Norm(v3Sub(eye, target));
  const x = v3Norm(v3Cross(up, z));
  const y = v3Cross(z, x);
  return new Float32Array([
    x[0], y[0], z[0], 0,
    x[1], y[1], z[1], 0,
    x[2], y[2], z[2], 0,
    -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]),
    -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
    -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]),
    1,
  ]);
}

function mat4Mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return o;
}

function mat4TRS(pos, yaw = 0, pitch = 0, roll = 0, sx = 1, sy = 1, sz = 1) {
  const cy = Math.cos(yaw), syw = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // R = Ry(yaw) * Rx(pitch) * Rz(roll)
  const m00 = cy * cr + syw * sp * sr;
  const m01 = cp * sr;
  const m02 = -syw * cr + cy * sp * sr;
  const m10 = -cy * sr + syw * sp * cr;
  const m11 = cp * cr;
  const m12 = syw * sr + cy * sp * cr;
  const m20 = syw * cp;
  const m21 = -sp;
  const m22 = cy * cp;
  return new Float32Array([
    m00 * sx, m01 * sx, m02 * sx, 0,
    m10 * sy, m11 * sy, m12 * sy, 0,
    m20 * sz, m21 * sz, m22 * sz, 0,
    pos[0], pos[1], pos[2], 1,
  ]);
}

function mat3FromMat4(m) {
  return new Float32Array([
    m[0], m[1], m[2],
    m[4], m[5], m[6],
    m[8], m[9], m[10],
  ]);
}

const SKY_VS = `#version 300 es
precision highp float;
const vec2 P[3] = vec2[3](vec2(-1.0,-1.0), vec2(3.0,-1.0), vec2(-1.0,3.0));
out vec2 vUv;
void main() {
  vUv = P[gl_VertexID];
  gl_Position = vec4(P[gl_VertexID], 0.9999, 1.0);
}`;

const SKY_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec3 uCamRight, uCamUp, uCamFwd;
uniform float uTanHalfFov, uAspect;
uniform vec3 uZenith, uMid, uHorizon, uNadir, uSunDir, uSunDisc;
out vec4 fragColor;
void main() {
  vec3 dir = normalize(uCamFwd + uCamRight * (vUv.x * uAspect * uTanHalfFov) + uCamUp * (vUv.y * uTanHalfFov));
  float h = clamp(dir.y * 0.5 + 0.5, 0.0, 1.0);
  // Multi-band sky gradient extending richly below horizon so dawn overview never looks flat
  float lowBlend = smoothstep(0.16, 0.45, h);
  float band1 = smoothstep(0.42, 0.58, h);
  float band2 = smoothstep(0.56, 0.84, h);
  vec3 col = mix(uNadir, uHorizon, lowBlend);
  col = mix(col, uMid, band1);
  col = mix(col, uZenith, band2);
  // Subtle warm atmospheric haze band near horizon
  float glow = pow(clamp(1.0 - abs(dir.y + 0.02) * 3.2, 0.0, 1.0), 2.1);
  col = mix(col, uHorizon, glow * 0.36);
  // Soft directional dawn/sun glow scattering
  float sdot = dot(dir, normalize(uSunDir));
  float broadHalo = pow(clamp(sdot * 0.5 + 0.5, 0.0, 1.0), 7.0) * 0.13;
  col += uSunDisc * broadHalo;
  // Striped paper-cut sun disc
  float disc = smoothstep(0.9905, 0.9922, sdot);
  float halo = smoothstep(0.91, 0.995, sdot) * 0.24;
  float stripe = smoothstep(0.36, 0.50, fract((dir.y - uSunDir.y) * 42.0));
  float cut = mix(1.0, stripe, smoothstep(0.05, -0.06, dir.y - uSunDir.y) * 0.85);
  col += uSunDisc * halo;
  col = mix(col, uSunDisc, disc * cut);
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
uniform vec3 uCamPos, uSunDir, uSunCol, uAmbWarm, uAmbCool, uFogCol, uTint, uCloudShadow;
uniform float uFogDensity, uAlpha, uSoftCloud;
out vec4 fragColor;
void main() {
  vec3 n = normalize(vNrm);
  float ndl = dot(n, normalize(uSunDir));
  vec3 col;
  float dist = length(uCamPos - vWorld);
  if (uSoftCloud > 0.5) {
    // Silky zero-speckle cloud shading: gentle continuous ivory-to-mist gradient
    float soft = smoothstep(-0.65, 0.85, ndl * 0.45 + n.y * 0.65);
    col = mix(uCloudShadow, uTint, soft);
    float fog = 1.0 - exp(-pow(dist * uFogDensity * 1.18, 1.32));
    col = mix(col, uFogCol, clamp(fog, 0.0, 0.90));
  } else {
    // 3-band stylized cel shading with clean shadow readability
    float cel = ndl > 0.42 ? 1.08 : (ndl > -0.05 ? 0.85 : 0.62);
    vec3 fill = mix(uAmbCool, uAmbWarm, clamp(n.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 lit = vCol * uTint * (fill * 0.54 + uSunCol * cel * 0.62);
    // Restrained underside jade bounce so flipped bellies shimmer without tinting pale quartz green
    float upBounce = clamp(-n.y, 0.0, 1.0) * 0.11;
    lit += vec3(0.24, 0.72, 0.66) * upBounce * (0.4 + 0.6 * (1.0 - max(ndl, 0.0)));
    // Rim bounce from sky / crystal sea
    float rim = pow(clamp(1.0 - max(dot(n, normalize(uCamPos - vWorld)), 0.0), 0.0, 1.0), 3.0);
    lit += uAmbCool * rim * 0.18;
    // Blend crisp emissive channels (crystals, lit hinges, sun-seeds, gates)
    col = mix(lit, vCol * uTint * 1.18, clamp(vEmi, 0.0, 0.92));
    // Atmospheric distance fog
    float fog = 1.0 - exp(-pow(dist * uFogDensity, 1.38));
    col = mix(col, uFogCol, clamp(fog, 0.0, 0.86));
  }
  fragColor = vec4(col, uAlpha);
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
  float fade = aOut * (1.0 - smoothstep(105.0, 215.0, d));
  float width = clamp(0.055 + d * 0.0014, 0.06, 0.24) * fade * uOutScale;
  vec3 wn = normalize(mat3(uModel) * aSmNrm);
  vec4 extr = vec4(wp.xyz + wn * width, 1.0);
  vFade = fade;
  gl_Position = uVP * extr;
}`;

const OUTLINE_FS = `#version 300 es
precision highp float;
in float vFade;
uniform vec3 uInkCol, uFogCol;
out vec4 fragColor;
void main() {
  if (vFade < 0.05) discard;
  fragColor = vec4(mix(uFogCol, uInkCol, vFade * 0.92), 1.0);
}`;

const SHADOW_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uVP, uModel;
out vec2 vLocal;
void main() {
  vLocal = aPos.xz;
  gl_Position = uVP * uModel * vec4(aPos, 1.0);
}`;

const SHADOW_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
uniform vec3 uColor;
uniform float uAlpha;
out vec4 fragColor;
void main() {
  float r = length(vLocal);
  float a = smoothstep(1.0, 0.18, r) * uAlpha;
  if (a < 0.01) discard;
  fragColor = vec4(uColor, a);
}`;

const FX_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aCol;
uniform mat4 uVP;
out vec4 vCol;
void main() {
  vCol = aCol;
  gl_Position = uVP * vec4(aPos, 1.0);
}`;

const FX_FS = `#version 300 es
precision highp float;
in vec4 vCol;
out vec4 fragColor;
void main() {
  fragColor = vCol;
}`;

function uploadMesh(gl, data) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const mk = (arr, loc, size) => {
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, arr, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
    return buf;
  };
  mk(data.positions, 0, 3);
  mk(data.normals, 1, 3);
  mk(data.colors, 2, 3);
  mk(data.emissive, 3, 1);

  const outVao = gl.createVertexArray();
  gl.bindVertexArray(outVao);
  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const smBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, smBuf);
  gl.bufferData(gl.ARRAY_BUFFER, data.smoothNormals, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
  const flBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, flBuf);
  gl.bufferData(gl.ARRAY_BUFFER, data.outline, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 0, 0);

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

function pushTri(buf, a, b, c, colA, colB = colA, colC = colA) {
  buf.push(
    a[0], a[1], a[2], colA[0], colA[1], colA[2], colA[3],
    b[0], b[1], b[2], colB[0], colB[1], colB[2], colB[3],
    c[0], c[1], c[2], colC[0], colC[1], colC[2], colC[3]
  );
}

export function createGLRenderer(canvas, world) {
  const gl = canvas.getContext('webgl2', {
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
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
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
  gl.bindVertexArray(null);

  // Cache uniform locations
  const uSky = {
    right: gl.getUniformLocation(skyProg, 'uCamRight'),
    up: gl.getUniformLocation(skyProg, 'uCamUp'),
    fwd: gl.getUniformLocation(skyProg, 'uCamFwd'),
    tan: gl.getUniformLocation(skyProg, 'uTanHalfFov'),
    aspect: gl.getUniformLocation(skyProg, 'uAspect'),
    zenith: gl.getUniformLocation(skyProg, 'uZenith'),
    mid: gl.getUniformLocation(skyProg, 'uMid'),
    horizon: gl.getUniformLocation(skyProg, 'uHorizon'),
    nadir: gl.getUniformLocation(skyProg, 'uNadir'),
    sunDir: gl.getUniformLocation(skyProg, 'uSunDir'),
    sunDisc: gl.getUniformLocation(skyProg, 'uSunDisc'),
  };
  const uMain = {
    vp: gl.getUniformLocation(mainProg, 'uVP'),
    model: gl.getUniformLocation(mainProg, 'uModel'),
    nrm: gl.getUniformLocation(mainProg, 'uNrmMat'),
    cam: gl.getUniformLocation(mainProg, 'uCamPos'),
    sunDir: gl.getUniformLocation(mainProg, 'uSunDir'),
    sunCol: gl.getUniformLocation(mainProg, 'uSunCol'),
    ambWarm: gl.getUniformLocation(mainProg, 'uAmbWarm'),
    ambCool: gl.getUniformLocation(mainProg, 'uAmbCool'),
    fogCol: gl.getUniformLocation(mainProg, 'uFogCol'),
    fogDensity: gl.getUniformLocation(mainProg, 'uFogDensity'),
    tint: gl.getUniformLocation(mainProg, 'uTint'),
    cloudShadow: gl.getUniformLocation(mainProg, 'uCloudShadow'),
    softCloud: gl.getUniformLocation(mainProg, 'uSoftCloud'),
    alpha: gl.getUniformLocation(mainProg, 'uAlpha'),
  };
  const uOut = {
    vp: gl.getUniformLocation(outProg, 'uVP'),
    model: gl.getUniformLocation(outProg, 'uModel'),
    cam: gl.getUniformLocation(outProg, 'uCamPos'),
    outScale: gl.getUniformLocation(outProg, 'uOutScale'),
    ink: gl.getUniformLocation(outProg, 'uInkCol'),
    fog: gl.getUniformLocation(outProg, 'uFogCol'),
  };
  const uShad = {
    vp: gl.getUniformLocation(shadowProg, 'uVP'),
    model: gl.getUniformLocation(shadowProg, 'uModel'),
    col: gl.getUniformLocation(shadowProg, 'uColor'),
    alpha: gl.getUniformLocation(shadowProg, 'uAlpha'),
  };
  const uFx = {
    vp: gl.getUniformLocation(fxProg, 'uVP'),
  };

  let meshes = null;
  function buildWorldMeshes(w) {
    const tRaw = buildTerraceMeshes();
    const terraces = {};
    for (const [k, v] of Object.entries(tRaw)) terraces[k] = uploadMesh(gl, v);
    meshes = {
      mesas: w.mesas.map((m) => uploadMesh(gl, buildMesaHullMesh(m))),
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
      terraces,
      disc: uploadDisc(gl, buildUnitDiscMesh()),
    };
  }

  buildWorldMeshes(world);

  function render(state) {
    const w = canvas.width;
    const h = canvas.height;
    // Dedicated magazine masthead band on frozen cover shot so zero 3D geometry touches header text!
    const mastheadH = state.shotId === 'hinge' ? 86 : 0;
    const viewH = Math.max(1, h - mastheadH);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0.969, 0.937, 0.878, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.viewport(0, 0, w, viewH);

    const mood = SKY_MOODS[state.mood] || SKY_MOODS.MORNING;
    const aspect = w / viewH;
    const fov = state.camera.fov || (52 * Math.PI) / 180;
    const eye = state.camera.pos;
    const target = state.camera.target;
    const fwd = v3Norm(v3Sub(target, eye));
    const right = v3Norm(v3Cross(fwd, [0, 1, 0]));
    const up = v3Cross(right, fwd);
    const proj = mat4Perspective(fov, aspect, 0.5, 620);
    const view = mat4LookAt(eye, target);
    const vp = mat4Mul(proj, view);

    // 1. Sky backdrop (striped sun disc + gradient sky)
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.useProgram(skyProg);
    gl.uniform3fv(uSky.right, right);
    gl.uniform3fv(uSky.up, up);
    gl.uniform3fv(uSky.fwd, fwd);
    gl.uniform1f(uSky.tan, Math.tan(fov * 0.5));
    gl.uniform1f(uSky.aspect, aspect);
    gl.uniform3fv(uSky.zenith, mood.zenith);
    gl.uniform3fv(uSky.mid, mood.mid);
    gl.uniform3fv(uSky.horizon, mood.horizon);
    gl.uniform3fv(uSky.nadir, mood.nadir || mood.horizon);
    gl.uniform3fv(uSky.sunDir, mood.sunDir);
    gl.uniform3fv(uSky.sunDisc, mood.sunDisc);
    gl.bindVertexArray(skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Prepare draw queue
    const drawList = [];
    const shadowList = [];
    const time = state.time;

    // 6 mesas + animated rotors/orrery + 12 hinges + 24 seeds + 256 terraces
    const mesaMats = [];
    for (let i = 0; i < state.world.mesas.length; i++) {
      const m = state.world.mesas[i];
      const flip = state.mesaState[i].flip;
      const mMat = mesaModelMatrix(m, flip);
      mesaMats.push(mMat);
      drawList.push({ mesh: meshes.mesas[i], mat: mMat, tint: [1, 1, 1], outline: true, outScale: 0.84 });

      if (m.kind === 'mill') {
        const local = mat4TRS([0, m.topY + 9.2, 4.15], 0, 0, time * 1.15, 1, 1, 1);
        drawList.push({ mesh: meshes.millRotor, mat: mat4Mul(mMat, local), tint: [1, 1, 1], outline: true, outScale: 0.78 });
      } else if (m.kind === 'orrery') {
        const local = mat4TRS([0, m.topY + 8.4, 0], time * 0.55, 0.25, time * 0.28, 1, 1, 1);
        drawList.push({ mesh: meshes.orreryRings, mat: mat4Mul(mMat, local), tint: [1, 1, 1], outline: true, outScale: 0.75 });
      }
    }

    // 12 hinges
    for (const hg of state.world.hinges) {
      const mMat = mesaMats[hg.mesaIndex];
      const lit = state.hingesLit.has(hg.id);
      const roll = hg.side === 'belly' ? Math.PI : 0;
      const local = mat4TRS(hg.localPos, hg.yaw, 0, roll, 1, 1, 1);
      drawList.push({
        mesh: lit ? meshes.hingeLit : meshes.hingeOff,
        mat: mat4Mul(mMat, local),
        tint: [1, 1, 1],
        outline: true,
      });
      // Contact shadow slightly off the surface
      const shOff = hg.side === 'belly' ? -0.14 : 0.14;
      const shLocal = mat4TRS([hg.localPos[0], hg.localPos[1] + shOff, hg.localPos[2]], 0, 0, roll, 2.7, 1, 2.7);
      shadowList.push({ mat: mat4Mul(mMat, shLocal), alpha: 0.34 });
    }

    // 24 sun-seeds
    for (const sd of state.world.seeds) {
      if (state.seedsFound.has(sd.id)) continue;
      const mMat = mesaMats[sd.mesaIndex];
      const bob = Math.sin(time * 2.4 + sd.index * 0.9) * 0.35;
      const dir = sd.side === 'belly' ? -1 : 1;
      const local = mat4TRS(
        [sd.localPos[0], sd.localPos[1] + bob * dir, sd.localPos[2]],
        time * 1.4 + sd.index,
        0,
        sd.side === 'belly' ? Math.PI : 0,
        1, 1, 1
      );
      drawList.push({ mesh: meshes.seed, mat: mat4Mul(mMat, local), tint: [1, 1, 1], outline: false });
      const mesa = state.world.mesas[sd.mesaIndex];
      const surfY = sd.side === 'belly' ? mesa.bellyY - 0.12 : mesa.topY + 0.12;
      const shLocal = mat4TRS([sd.localPos[0], surfY, sd.localPos[2]], 0, 0, sd.side === 'belly' ? Math.PI : 0, 1.35, 1, 1.35);
      shadowList.push({ mat: mat4Mul(mMat, shLocal), alpha: 0.28 });
    }

    // 256 terraces + soft grounded AO contact shadows for every prop & stone pillar!
    const terraceShadowRad = { house: 1.85, arch: 1.95, banner: 0.85, pine: 1.55, obelisk: 1.56, crystal: 1.45, shroom: 1.25 };
    const isDusk = state.mood === 'DUSK';
    for (const tr of state.world.terraces) {
      // On frozen hero/belly postcards, clear only single foreground props overlapping hero/deck
      if (state.shotId === 'hinge' && (tr.id === 'terrace-5-5' || tr.id === 'terrace-5-17')) continue;
      if (state.shotId === 'belly' && (tr.id === 'terrace-5-24' || tr.id === 'terrace-5-26' || tr.id === 'terrace-5-34' || tr.id === 'terrace-5-36')) continue;
      const mMat = mesaMats[tr.mesaIndex];
      const roll = tr.side === 'belly' ? Math.PI : 0;
      const local = mat4TRS(tr.localPos, tr.yaw, 0, roll, tr.scale, tr.scale, tr.scale);
      drawList.push({
        mesh: meshes.terraces[tr.kind],
        mat: mat4Mul(mMat, local),
        tint: [1, 1, 1],
        outline: tr.kind !== 'crystal',
        outScale: 0.65,
      });
      const shOff = tr.side === 'belly' ? -0.10 : 0.10;
      const sr = (terraceShadowRad[tr.kind] || 1.2) * tr.scale;
      const baseAlpha = tr.kind === 'banner' ? 0.24 : (tr.kind === 'obelisk' ? 0.44 : 0.36);
      const shLocal = mat4TRS([tr.localPos[0], tr.localPos[1] + shOff, tr.localPos[2]], tr.yaw, 0, roll, sr, 1, sr * (tr.kind === 'arch' ? 0.68 : 0.92));
      shadowList.push({ mat: mat4Mul(mMat, shLocal), alpha: Math.min(0.66, isDusk ? baseAlpha * 1.42 : baseAlpha) });
    }

    // 12 solid stone-masonry bridgehead piers anchoring every bridge strictly into its mesa edges
    for (let b = 0; b < state.world.bridges.length; b++) {
      const anc = computeBridgeAnchors(state.world, state.mesaState, b);
      // Push piers slightly outward along bridge so deck sits seamlessly atop plinth inside mesa rim
      const sPos = [anc.start[0] + anc.br.dir[0] * 1.85, anc.start[1] + 0.08, anc.start[2] + anc.br.dir[2] * 1.85];
      const ePos = [anc.end[0] - anc.br.dir[0] * 1.85, anc.end[1] + 0.08, anc.end[2] - anc.br.dir[2] * 1.85];
      drawList.push({ mesh: meshes.abutment, mat: mat4TRS(sPos, anc.br.yaw, 0, 0, 1, 1, 1), tint: [1, 1, 1], outline: true, outScale: 0.50 });
      drawList.push({ mesh: meshes.abutment, mat: mat4TRS(ePos, anc.br.yaw + Math.PI, 0, 0, 1, 1, 1), tint: [1, 1, 1], outline: true, outScale: 0.50 });
    }

    // 192 flip-slabs (softened outline prevents aliasing moire on distant bridges!)
    for (const sl of state.world.slabs) {
      const tr = computeSlabTransform(state.world, state.mesaState, sl);
      drawList.push({
        mesh: meshes.slab,
        mat: mat4TRS(tr.pos, tr.yaw, tr.pitch, tr.roll, tr.sx, tr.sy, tr.sz),
        tint: [1, 1, 1],
        outline: true,
        outScale: 0.36,
      });
    }

    // 48 ring-gates (subtly scaled down in panoramic atlas overview for crisp legibility;
    // on frozen hero/belly postcards, skip only lens-crowding foreground/HUD-overlapping rings)
    const gateScale = state.showAtlasRoutes ? 0.78 : 1.0;
    const hideHingeGates = new Set([
      'gate-thermal-2', 'gate-thermal-3', 'gate-thermal-10',
      'gate-route-2-1', 'gate-route-2-4', 'gate-route-2-5',
      'gate-route-0-0', 'gate-route-0-1', 'gate-route-0-2', 'gate-route-0-4', 'gate-route-0-5',
    ]);
    const hideBellyGates = new Set(['gate-thermal-5', 'gate-route-5-0', 'gate-route-2-3']);
    for (const gt of state.world.gates) {
      if (state.shotId === 'hinge' && (gt.bridgeIndex === 5 || hideHingeGates.has(gt.id))) continue;
      if (state.shotId === 'belly' && (gt.bridgeIndex === 4 || hideBellyGates.has(gt.id))) continue;
      const passed = state.gatesPassed.has(gt.id);
      const isThermal = gt.group === 'thermal';
      const spin = passed ? 0.35 : 0;
      const r = gt.radius * gateScale;
      drawList.push({
        mesh: isThermal ? meshes.gateThermal : meshes.gateRoute,
        mat: mat4TRS(gt.pos, gt.yaw, spin, time * (isThermal ? 0.4 : 0.15), r, r, r),
        tint: passed ? [1.10, 1.12, 0.94] : [1, 1, 1],
        outline: true,
        outScale: state.showAtlasRoutes ? 0.38 : 0.52,
      });
    }

    // Clouds (soft zero-speckle pillow layers, dedicated smooth cloud shader!)
    for (const cl of state.world.clouds) {
      const driftX = Math.sin(time * 0.04 * cl.speed + cl.rot) * 6.0;
      drawList.push({
        mesh: meshes.cloud,
        mat: mat4TRS([cl.x + driftX, cl.y, cl.z], cl.rot, 0, 0, cl.sx, cl.sy, cl.sz),
        tint: mood.cloudTop,
        outline: false,
        softCloud: true,
      });
    }

    // Soaring silhouette birds (skip any bird crossing directly across the dusk sun disc!)
    const sNorm = v3Norm(mood.sunDir);
    for (const bd of state.world.birds) {
      const a = bd.phase + time * bd.speed;
      const bx = Math.cos(a) * bd.radius;
      const bz = Math.sin(a) * bd.radius;
      const by = bd.height + Math.sin(time * 1.4 + bd.phase * 3) * 1.8;
      if (state.mood === 'DUSK') {
        const bDir = v3Norm(v3Sub([bx, by, bz], eye));
        if (bDir[0] * sNorm[0] + bDir[1] * sNorm[1] + bDir[2] * sNorm[2] > 0.955) continue;
      }
      const flap = Math.sin(time * 7.0 + bd.phase * 5) * 0.25;
      drawList.push({
        mesh: meshes.bird,
        mat: mat4TRS([bx, by, bz], -a, flap, 0, bd.scale, bd.scale, bd.scale),
        tint: mood.birdColor,
        outline: false,
      });
    }

    // Glider
    const g = state.glider;
    drawList.push({
      mesh: meshes.glider,
      mat: mat4TRS(g.pos, g.yaw, g.pitch, g.bank, 1.05, 1.05, 1.05),
      tint: [1, 1, 1],
      outline: true,
    });
    if (state.mode === 'FOOT') {
      shadowList.push({ mat: mat4TRS([g.pos[0], g.pos[1] - 0.18, g.pos[2]], g.yaw, 0, 0, 3.8, 1, 2.5), alpha: 0.40 });
    }

    // Traveler (hidden inside glider cockpit during flight or rendered seated)
    const p = state.player;
    if (state.mode === 'FOOT') {
      const bob = p.grounded && p.speed > 0.5 ? Math.abs(Math.sin(p.walkPhase)) * 0.20 : 0;
      const pScale = 1.18;
      drawList.push({
        mesh: meshes.traveler,
        mat: mat4TRS([p.pos[0], p.pos[1] + bob, p.pos[2]], p.yaw, 0, 0, pScale, pScale, pScale),
        tint: [1, 1, 1],
        outline: true,
        outScale: 0.95,
      });
      const sc = Math.max(0.45, 1.0 - p.groundedClearance * 0.08);
      shadowList.push({
        mat: mat4TRS([p.pos[0], p.pos[1] - p.groundedClearance + 0.08, p.pos[2]], 0, 0, 0, (isDusk ? 1.98 : 1.75) * sc, 1, (isDusk ? 1.98 : 1.75) * sc),
        alpha: (isDusk ? 0.58 : 0.48) * sc,
      });
    } else {
      // Compact seated pilot torso on glider
      drawList.push({
        mesh: meshes.traveler,
        mat: mat4TRS([g.pos[0], g.pos[1] + 0.24, g.pos[2] - 0.08], g.yaw, g.pitch - 0.28, g.bank, 0.86, 0.86, 0.86),
        tint: [1, 1, 1],
        outline: true,
        outScale: 0.90,
      });
    }

    // 2. Main cel-shaded pass
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.useProgram(mainProg);
    gl.uniformMatrix4fv(uMain.vp, false, vp);
    gl.uniform3fv(uMain.cam, eye);
    gl.uniform3fv(uMain.sunDir, mood.sunDir);
    gl.uniform3fv(uMain.sunCol, mood.sunColor);
    gl.uniform3fv(uMain.ambWarm, mood.ambientWarm);
    gl.uniform3fv(uMain.ambCool, mood.ambientCool);
    gl.uniform3fv(uMain.fogCol, mood.fogColor);
    gl.uniform3fv(uMain.cloudShadow, mood.cloudShadow || mood.cloudSide);
    gl.uniform1f(uMain.fogDensity, mood.fogDensity);
    gl.uniform1f(uMain.alpha, 1.0);

    for (const item of drawList) {
      gl.uniformMatrix4fv(uMain.model, false, item.mat);
      gl.uniformMatrix3fv(uMain.nrm, false, mat3FromMat4(item.mat));
      gl.uniform3fv(uMain.tint, item.tint);
      gl.uniform1f(uMain.softCloud, item.softCloud ? 1.0 : 0.0);
      gl.bindVertexArray(item.mesh.vao);
      gl.drawArrays(gl.TRIANGLES, 0, item.mesh.count);
    }

    // 3. Front-face-culled ink outline pass
    gl.cullFace(gl.FRONT);
    gl.useProgram(outProg);
    gl.uniformMatrix4fv(uOut.vp, false, vp);
    gl.uniform3fv(uOut.cam, eye);
    gl.uniform3fv(uOut.ink, PALETTE.ink);
    gl.uniform3fv(uOut.fog, mood.fogColor);

    for (const item of drawList) {
      if (!item.outline) continue;
      gl.uniform1f(uOut.outScale, item.outScale ?? 1.0);
      gl.uniformMatrix4fv(uOut.model, false, item.mat);
      gl.bindVertexArray(item.mesh.outVao);
      gl.drawArrays(gl.TRIANGLES, 0, item.mesh.count);
    }
    gl.cullFace(gl.BACK);

    // 4. Soft grounded contact shadows
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -2);
    gl.disable(gl.CULL_FACE);
    gl.useProgram(shadowProg);
    gl.uniformMatrix4fv(uShad.vp, false, vp);
    gl.uniform3fv(uShad.col, PALETTE.ink);
    gl.bindVertexArray(meshes.disc.vao);
    for (const sh of shadowList) {
      gl.uniformMatrix4fv(uShad.model, false, sh.mat);
      gl.uniform1f(uShad.alpha, sh.alpha);
      gl.drawArrays(gl.TRIANGLES, 0, meshes.disc.count);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // 5. Dynamic FX: strictly gated mid-flip hinge arcs + glider golden ribbons + dawn atlas routes
    const fxVerts = [];

    // Mid-flip hinge energy arcs (STRICTLY hidden when flip === 0 or flip === 1!)
    for (let i = 0; i < state.world.mesas.length; i++) {
      const ms = state.mesaState[i];
      if (!isMesaFlipping(ms.flip)) continue;
      const m = state.world.mesas[i];
      const pulse = Math.sin(ms.flip * Math.PI);
      const segs = 28;
      const rArc = m.radius * 1.24;
      for (const tiltSign of [-1, 1]) {
        for (let s = 0; s < segs; s++) {
          const u0 = s / segs;
          const u1 = (s + 1) / segs;
          const a0 = u0 * Math.PI * 1.6 + time * 1.2 + tiltSign;
          const a1 = u1 * Math.PI * 1.6 + time * 1.2 + tiltSign;
          const p0a = [m.center[0] + Math.cos(a0) * rArc, m.center[1] + Math.sin(a0) * rArc * 0.48 * tiltSign, m.center[2] + Math.sin(a0) * rArc];
          const p0b = [m.center[0] + Math.cos(a0) * (rArc + 0.95), m.center[1] + Math.sin(a0) * (rArc + 0.95) * 0.48 * tiltSign, m.center[2] + Math.sin(a0) * (rArc + 0.95)];
          const p1a = [m.center[0] + Math.cos(a1) * rArc, m.center[1] + Math.sin(a1) * rArc * 0.48 * tiltSign, m.center[2] + Math.sin(a1) * rArc];
          const p1b = [m.center[0] + Math.cos(a1) * (rArc + 0.95), m.center[1] + Math.sin(a1) * (rArc + 0.95) * 0.48 * tiltSign, m.center[2] + Math.sin(a1) * (rArc + 0.95)];
          const fade0 = Math.sin(u0 * Math.PI) * pulse;
          const fade1 = Math.sin(u1 * Math.PI) * pulse;
          const c0 = tiltSign > 0 ? [0.99, 0.79, 0.16, fade0 * 0.78] : [0.37, 0.91, 0.78, fade0 * 0.65];
          const c1 = tiltSign > 0 ? [0.99, 0.79, 0.16, fade1 * 0.78] : [0.37, 0.91, 0.78, fade1 * 0.65];
          pushTri(fxVerts, p0a, p1a, p1b, c0, c1, c1);
          pushTri(fxVerts, p0a, p1b, p0b, c0, c1, c0);
        }
      }
      // Subtle sparks around trunnions while actively turning
      for (let k = 0; k < 10; k++) {
        const ka = (k / 10) * Math.PI * 2 + ms.flip * 5.0;
        const kr = m.radius * (1.28 + (k % 3) * 0.12);
        const cx = m.center[0] + Math.cos(ka) * kr;
        const cy = m.center[1] + Math.sin(ka * 2) * 3.8;
        const cz = m.center[2] + Math.sin(ka) * kr;
        const col = k % 2 === 0 ? [1.0, 0.86, 0.25, pulse * 0.85] : [0.40, 0.94, 0.80, pulse * 0.78];
        pushTri(fxVerts, [cx, cy + 0.65, cz], [cx - 0.45, cy, cz], [cx + 0.45, cy, cz], col);
        pushTri(fxVerts, [cx, cy - 0.65, cz], [cx + 0.45, cy, cz], [cx - 0.45, cy, cz], col);
      }
    }

    // Glider dual-sided golden wingtip airflow ribbons (crossed planes for full 3D visibility)
    if (state.trails.length >= 2) {
      for (let i = 0; i < state.trails.length - 1; i++) {
        const t0 = state.trails[i];
        const t1 = state.trails[i + 1];
        const u0 = i / (state.trails.length - 1);
        const u1 = (i + 1) / (state.trails.length - 1);
        const tipFade0 = u0 > 0.86 ? (1 - (u0 - 0.86) / 0.14) * 0.82 + 0.18 : 1.0;
        const tipFade1 = u1 > 0.86 ? (1 - (u1 - 0.86) / 0.14) * 0.82 + 0.18 : 1.0;
        const a0 = Math.pow(u0, 0.72) * 0.78 * tipFade0 * Math.max(0, 1 - t0.age / 1.8);
        const a1 = Math.pow(u1, 0.72) * 0.78 * tipFade1 * Math.max(0, 1 - t1.age / 1.8);
        const hw0 = 0.04 + u0 * 0.095;
        const hw1 = 0.04 + u1 * 0.095;
        const cl0 = [1.0, 0.84, 0.24, a0];
        const cl1 = [1.0, 0.92, 0.52, a1];
        // Vertical sheet + horizontal sheet on both left and right wingtips
        for (const side of ['l', 'r']) {
          const p0 = t0[side];
          const p1 = t1[side];
          pushTri(fxVerts, [p0[0], p0[1] - hw0, p0[2]], [p1[0], p1[1] - hw1, p1[2]], [p1[0], p1[1] + hw1, p1[2]], cl0, cl1, cl1);
          pushTri(fxVerts, [p0[0], p0[1] - hw0, p0[2]], [p1[0], p1[1] + hw1, p1[2]], [p0[0], p0[1] + hw0, p0[2]], cl0, cl1, cl0);
          pushTri(fxVerts, [p0[0] - hw0, p0[1], p0[2]], [p1[0] - hw1, p1[1], p1[2]], [p1[0] + hw1, p1[1], p1[2]], cl0, cl1, cl1);
          pushTri(fxVerts, [p0[0] - hw0, p0[1], p0[2]], [p1[0] + hw1, p1[1], p1[2]], [p0[0] + hw0, p0[1], p0[2]], cl0, cl1, cl0);
        }
      }
    }

    // Golden sky-atlas outer constellation loop connecting all 6 lit mesas (clean, uncluttered!)
    if (state.completed || state.showAtlasRoutes) {
      const n = state.world.mesas.length;
      for (let i = 0; i < n; i++) {
        const a = state.world.mesas[i].center;
        const b = state.world.mesas[(i + 1) % n].center;
        const segs = 22;
        for (let s = 0; s < segs; s++) {
          const u0 = s / segs;
          const u1 = (s + 1) / segs;
          const p0 = [
            a[0] + (b[0] - a[0]) * u0,
            a[1] + (b[1] - a[1]) * u0 + 18 + Math.sin(u0 * Math.PI) * 11,
            a[2] + (b[2] - a[2]) * u0,
          ];
          const p1 = [
            a[0] + (b[0] - a[0]) * u1,
            a[1] + (b[1] - a[1]) * u1 + 18 + Math.sin(u1 * Math.PI) * 11,
            a[2] + (b[2] - a[2]) * u1,
          ];
          const dx = b[0] - a[0];
          const dz = b[2] - a[2];
          const dl = Math.hypot(dx, dz) || 1;
          const px = (-dz / dl) * 0.68;
          const pz = (dx / dl) * 0.68;
          const col = [0.99, 0.82, 0.24, 0.72];
          pushTri(fxVerts, [p0[0] - px, p0[1], p0[2] - pz], [p1[0] - px, p1[1], p1[2] - pz], [p1[0] + px, p1[1], p1[2] + pz], col);
          pushTri(fxVerts, [p0[0] - px, p0[1], p0[2] - pz], [p1[0] + px, p1[1], p1[2] + pz], [p0[0] + px, p0[1], p0[2] + pz], col);
        }
      }
    }

    if (fxVerts.length > 0) {
      gl.useProgram(fxProg);
      gl.uniformMatrix4fv(uFx.vp, false, vp);
      gl.bindVertexArray(fxVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, fxBuf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(fxVerts), gl.DYNAMIC_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, fxVerts.length / 7);
    }

    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.enable(gl.CULL_FACE);
  }

  return { render, rebuild: buildWorldMeshes, mesaLocalToWorld };
}
