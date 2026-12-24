// Core 180-degree dual-sided mesa hinge kinematics & articulated flip-slab bridge solver.

import { PHYSICS } from './config.js';
import { clamp, easeInOutCubic, lerp } from './random.js';

// Rotate point p around unit axis u by angle rad (Rodrigues' formula)
export function rotateAroundAxis(p, u, angle) {
  if (Math.abs(angle) < 1e-6) return [p[0], p[1], p[2]];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = u[0] * p[0] + u[1] * p[1] + u[2] * p[2];
  const cx = u[1] * p[2] - u[2] * p[1];
  const cy = u[2] * p[0] - u[0] * p[2];
  const cz = u[0] * p[1] - u[1] * p[0];
  return [
    p[0] * c + cx * s + u[0] * dot * (1 - c),
    p[1] * c + cy * s + u[1] * dot * (1 - c),
    p[2] * c + cz * s + u[2] * dot * (1 - c),
  ];
}

export function isMesaFlipping(flipValue) {
  return flipValue > 0.008 && flipValue < 0.992;
}

export function mesaUpSide(flipValue) {
  return flipValue >= 0.5 ? 'belly' : 'top';
}

export function mesaFlipAngle(flipValue) {
  return clamp(flipValue, 0, 1) * Math.PI;
}

export function mesaLocalToWorld(mesa, flipValue, localPos) {
  const r = rotateAroundAxis(localPos, mesa.axis, mesaFlipAngle(flipValue));
  return [mesa.center[0] + r[0], mesa.center[1] + r[1], mesa.center[2] + r[2]];
}

export function mesaWorldToLocal(mesa, flipValue, worldPos) {
  const rel = [
    worldPos[0] - mesa.center[0],
    worldPos[1] - mesa.center[1],
    worldPos[2] - mesa.center[2],
  ];
  return rotateAroundAxis(rel, mesa.axis, -mesaFlipAngle(flipValue));
}

// Column-major 4x4 matrix translating to mesa.center and rotating around mesa.axis
export function mesaModelMatrix(mesa, flipValue) {
  const angle = mesaFlipAngle(flipValue);
  const [x, y, z] = mesa.axis;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  return new Float32Array([
    t * x * x + c, t * x * y + s * z, t * x * z - s * y, 0,
    t * x * y - s * z, t * y * y + c, t * y * z + s * x, 0,
    t * x * z + s * y, t * y * z - s * x, t * z * z + c, 0,
    mesa.center[0], mesa.center[1], mesa.center[2], 1,
  ]);
}

export function stepMesaFlips(state, dt) {
  for (let i = 0; i < state.world.mesas.length; i++) {
    const ms = state.mesaState[i];
    if (ms.animActive) {
      ms.animTime += dt;
      const u = clamp(ms.animTime / PHYSICS.flipDuration, 0, 1);
      ms.flip = lerp(ms.animFrom, ms.animTo, easeInOutCubic(u));
      if (u >= 1) {
        ms.flip = ms.animTo;
        ms.animActive = false;
      }
    }
  }
}

export function triggerMesaFlip(state, mesaIndex, targetFlip = null) {
  const ms = state.mesaState[mesaIndex];
  if (!ms) return false;
  const dest = targetFlip === null ? (ms.target >= 0.5 ? 0 : 1) : targetFlip;
  if (Math.abs(ms.flip - dest) < 0.005 && !ms.animActive) return false;
  ms.target = dest;
  ms.animFrom = ms.flip;
  ms.animTo = dest;
  ms.animTime = 0;
  ms.animActive = true;
  state.lastFlippedMesa = mesaIndex;
  return true;
}

// Compute articulated slab transform linking two rotating mesas.
// While a mesa turns, its bridge end glides smoothly toward the mesa's projected
// equatorial hinge silhouette so the span arcs cleanly instead of floating detached.
function anchorRadiusForFlip(mesa, dir, flipValue) {
  const restR = mesa.radius * 0.84;
  const angle = mesaFlipAngle(flipValue);
  const cosA = Math.abs(Math.cos(angle));
  const axisDot = Math.abs(dir[0] * mesa.axis[0] + dir[2] * mesa.axis[2]);
  const projFactor = Math.sqrt(Math.min(1, axisDot * axisDot + (1 - axisDot * axisDot) * cosA * cosA));
  return Math.max(mesa.thickness * 0.44, restR * projFactor - Math.sin(angle) * 0.9);
}

export function computeBridgeAnchors(world, mesaState, bridgeIndex) {
  const br = world.bridges[bridgeIndex];
  const ma = world.mesas[br.fromMesa];
  const mb = world.mesas[br.toMesa];
  const fa = mesaState[br.fromMesa].flip;
  const fb = mesaState[br.toMesa].flip;
  const aTilt = Math.sin(fa * Math.PI);
  const bTilt = Math.sin(fb * Math.PI);
  const ra = anchorRadiusForFlip(ma, br.dir, fa);
  const rb = anchorRadiusForFlip(mb, br.dir, fb);
  const start = [
    ma.center[0] + br.dir[0] * ra,
    ma.center[1] + (ma.topY - PHYSICS.slabThick * 0.36) * (1 - aTilt * 0.88),
    ma.center[2] + br.dir[2] * ra,
  ];
  const end = [
    mb.center[0] - br.dir[0] * rb,
    mb.center[1] + (mb.topY - PHYSICS.slabThick * 0.36) * (1 - bTilt * 0.88),
    mb.center[2] - br.dir[2] * rb,
  ];
  return { br, ma, mb, fa, fb, aTilt, bTilt, start, end };
}

export function computeSlabTransform(world, mesaState, slab) {
  const { br, aTilt, bTilt, start, end } = computeBridgeAnchors(world, mesaState, slab.bridgeIndex);
  const t = slab.t;
  const arch = Math.sin(t * Math.PI) * 1.55;
  const wave = (aTilt * (1 - t) + bTilt * t) * Math.sin(t * Math.PI * 2.0) * 0.50;
  const pos = [
    lerp(start[0], end[0], t),
    lerp(start[1], end[1], t) + arch + wave,
    lerp(start[2], end[2], t),
  ];
  const spanNow = Math.hypot(end[0] - start[0], end[2] - start[2]);
  const spanScale = clamp(spanNow / (br.span || 1), 0.72, 1.55);
  const flipRoll = (aTilt * (1 - t) - bTilt * t) * Math.sin(t * Math.PI) * 0.16;
  const pitch = Math.atan2(end[1] - start[1], Math.max(1, spanNow)) * 0.72;
  return {
    pos,
    yaw: br.yaw,
    pitch,
    roll: flipRoll,
    sx: slab.width,
    sy: PHYSICS.slabThick,
    sz: slab.length * spanScale,
  };
}
