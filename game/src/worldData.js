// Pure deterministic generator for SKYHINGE.
// Exact counts verified for every seed:
// 6 mesas · 12 hinges · 24 sun-seeds · 48 ring-gates · 192 flip-slabs · 256 terraces.

import { COUNTS_TARGET, MESA_NAMES, MESA_SHORT, PHYSICS } from './config.js';
import { mulberry32, v3Norm } from './random.js';

const BASE_LAYOUT = [
  { kind: 'citadel', x: 0, y: 2, z: 66, radius: 22.0, axis: 0.46 },
  { kind: 'aqueduct', x: 64, y: 8, z: 32, radius: 18.2, axis: -0.78 },
  { kind: 'observatory', x: 60, y: 12, z: -42, radius: 18.6, axis: 0.56 },
  { kind: 'mill', x: 0, y: 6, z: -76, radius: 19.2, axis: -0.22 },
  { kind: 'orrery', x: -62, y: 14, z: -38, radius: 18.0, axis: 0.88 },
  { kind: 'spire', x: -64, y: 7, z: 34, radius: 18.5, axis: -0.52 },
];

const TERRACE_TOP_KINDS = ['house', 'arch', 'banner', 'pine', 'obelisk'];
const TERRACE_BELLY_KINDS = ['crystal', 'arch', 'obelisk', 'banner', 'shroom'];

function buildMesa(index, rng, jitter) {
  const b = BASE_LAYOUT[index];
  const jx = (rng() - 0.5) * jitter;
  const jy = (rng() - 0.5) * (jitter * 0.45);
  const jz = (rng() - 0.5) * jitter;
  const radius = b.radius + (rng() - 0.5) * (jitter > 0 ? 1.4 : 0);
  const axisAngle = b.axis + (rng() - 0.5) * (jitter > 0 ? 0.35 : 0);
  return {
    index,
    id: `mesa-${index}`,
    kind: b.kind,
    name: MESA_NAMES[index],
    short: MESA_SHORT[index],
    center: [b.x + jx, b.y + jy, b.z + jz],
    radius,
    thickness: 5.4,
    axisAngle,
    axis: [Math.cos(axisAngle), 0, Math.sin(axisAngle)],
    topY: PHYSICS.mesaTopY,
    bellyY: PHYSICS.mesaBellyY,
    initialFlip: 0,
  };
}

export function worldData(seed = 1) {
  const cleanSeed = Math.max(1, Math.floor(Number(seed) || 1));
  const rng = mulberry32(cleanSeed * 7919 + 104729);
  const jitter = cleanSeed === 1 ? 0 : 7.5;

  const mesas = [];
  for (let i = 0; i < COUNTS_TARGET.mesas; i++) {
    mesas.push(buildMesa(i, rng, jitter));
  }

  // 12 hinges: 1 top + 1 belly per mesa
  const hinges = [];
  for (let i = 0; i < mesas.length; i++) {
    const m = mesas[i];
    const topAngle = (i * 1.15 + 0.55) % (Math.PI * 2);
    const bellyAngle = (topAngle + Math.PI * 0.85) % (Math.PI * 2);
    const dist = m.radius * 0.54;
    hinges.push({
      id: `hinge-${i}-top`,
      index: hinges.length,
      mesaIndex: i,
      side: 'top',
      localPos: [Math.cos(topAngle) * dist, m.topY, Math.sin(topAngle) * dist],
      yaw: topAngle + Math.PI * 0.5,
    });
    hinges.push({
      id: `hinge-${i}-belly`,
      index: hinges.length,
      mesaIndex: i,
      side: 'belly',
      localPos: [Math.cos(bellyAngle) * dist, m.bellyY, Math.sin(bellyAngle) * dist],
      yaw: bellyAngle + Math.PI * 0.5,
    });
  }

  // 24 sun-seeds: 2 top + 2 belly per mesa
  const seeds = [];
  for (let i = 0; i < mesas.length; i++) {
    const m = mesas[i];
    const baseA = i * 0.92 + 1.4;
    for (let s = 0; s < 2; s++) {
      const aTop = baseA + s * 2.35;
      const rTop = m.radius * (s === 0 ? 0.62 : 0.42);
      seeds.push({
        id: `seed-${i}-top-${s}`,
        index: seeds.length,
        mesaIndex: i,
        side: 'top',
        localPos: [Math.cos(aTop) * rTop, m.topY + 1.9, Math.sin(aTop) * rTop],
      });
      const aBel = baseA + 0.9 + s * 2.5;
      const rBel = m.radius * (s === 0 ? 0.60 : 0.44);
      seeds.push({
        id: `seed-${i}-belly-${s}`,
        index: seeds.length,
        mesaIndex: i,
        side: 'belly',
        localPos: [Math.cos(aBel) * rBel, m.bellyY - 1.9, Math.sin(aBel) * rBel],
      });
    }
  }

  // 6 inter-mesa flip-slab bridges × 32 slabs = 192 slabs
  const bridges = [];
  const slabs = [];
  for (let b = 0; b < mesas.length; b++) {
    const aIdx = b;
    const bIdx = (b + 1) % mesas.length;
    const ma = mesas[aIdx];
    const mb = mesas[bIdx];
    const dir = v3Norm([
      mb.center[0] - ma.center[0],
      0,
      mb.center[2] - ma.center[2],
    ]);
    const perp = [-dir[2], 0, dir[0]];
    const startLocal = [dir[0] * (ma.radius * 0.88), 0, dir[2] * (ma.radius * 0.88)];
    const endLocal = [-dir[0] * (mb.radius * 0.88), 0, -dir[2] * (mb.radius * 0.88)];
    const startWorld = [ma.center[0] + startLocal[0], ma.center[1], ma.center[2] + startLocal[2]];
    const endWorld = [mb.center[0] + endLocal[0], mb.center[1], mb.center[2] + endLocal[2]];
    const span = Math.hypot(endWorld[0] - startWorld[0], endWorld[2] - startWorld[2]);
    const yaw = Math.atan2(dir[0], dir[2]);
    bridges.push({
      id: `bridge-${b}`,
      index: b,
      fromMesa: aIdx,
      toMesa: bIdx,
      startLocal,
      endLocal,
      dir,
      perp,
      yaw,
      span,
      slabCount: 32,
    });
    for (let s = 0; s < 32; s++) {
      const t = (s + 0.5) / 32;
      slabs.push({
        id: `slab-${b}-${s}`,
        index: slabs.length,
        bridgeIndex: b,
        slot: s,
        t,
        length: Math.max(0.95, (span / 32) * 1.04),
        width: PHYSICS.slabWidth + (s % 4 === 0 ? 0.55 : 0),
      });
    }
  }

  // 48 ring-gates: 36 paired inter-mesa route gates (6×6) + 12 high-altitude thermal rings
  const gates = [];
  for (let b = 0; b < bridges.length; b++) {
    const br = bridges[b];
    const ma = mesas[br.fromMesa];
    const mb = mesas[br.toMesa];
    for (let g = 0; g < 6; g++) {
      const t = 0.14 + (g / 5) * 0.72;
      const arch = Math.sin(t * Math.PI);
      const px = ma.center[0] + br.startLocal[0] + (mb.center[0] + br.endLocal[0] - (ma.center[0] + br.startLocal[0])) * t;
      const pz = ma.center[2] + br.startLocal[2] + (mb.center[2] + br.endLocal[2] - (ma.center[2] + br.startLocal[2])) * t;
      const baseY = ma.center[1] * (1 - t) + mb.center[1] * t;
      const py = baseY + 8.5 + arch * 14.0 + (g % 2 === 0 ? 0 : 2.2);
      const lateral = (g - 2.5) * 1.1;
      gates.push({
        id: `gate-route-${b}-${g}`,
        index: gates.length,
        group: 'route',
        bridgeIndex: b,
        pos: [px + br.perp[0] * lateral, py, pz + br.perp[2] * lateral],
        yaw: br.yaw,
        radius: 4.3,
      });
    }
  }
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2 + 0.25;
    const rad = k % 2 === 0 ? 40 : 104;
    const py = k % 2 === 0 ? 34 + (k % 3) * 4 : 26 + ((k + 1) % 3) * 4;
    gates.push({
      id: `gate-thermal-${k}`,
      index: gates.length,
      group: 'thermal',
      bridgeIndex: -1,
      pos: [Math.cos(a) * rad, py, Math.sin(a) * rad],
      yaw: a + Math.PI * 0.5,
      radius: 4.8,
    });
  }

  // 256 terraces: independent low-poly props separated from the 6 hero landmarks
  const terraces = [];
  const perMesa = [43, 43, 43, 43, 42, 42];
  for (let i = 0; i < mesas.length; i++) {
    const m = mesas[i];
    const total = perMesa[i];
    const topCount = Math.ceil(total * 0.56);
    for (let k = 0; k < total; k++) {
      const isTop = k < topCount;
      const side = isTop ? 'top' : 'belly';
      const idxOnSide = isTop ? k : k - topCount;
      const sideTotal = isTop ? topCount : total - topCount;
      const ringT = idxOnSide / Math.max(1, sideTotal);
      const spiralAngle = ringT * Math.PI * 2 * (isTop ? 2.0 : 1.7) + i * 0.77 + (rng() - 0.5) * 0.22;
      const minR = m.radius * (isTop ? 0.44 : 0.38);
      const maxR = m.radius * 0.87;
      const dist = minR + ((idxOnSide % 3) / 2.2) * (maxR - minR) * 0.75 + rng() * 1.8;
      let lx = Math.cos(spiralAngle) * dist;
      let lz = Math.sin(spiralAngle) * dist;
      // Keep terraces slightly clear of hinges
      for (const h of hinges) {
        if (h.mesaIndex === i && h.side === side) {
          const dx = lx - h.localPos[0];
          const dz = lz - h.localPos[2];
          if (Math.hypot(dx, dz) < 4.2) {
            const push = 4.5 / (Math.hypot(dx, dz) || 1);
            lx = h.localPos[0] + dx * push;
            lz = h.localPos[2] + dz * push;
          }
        }
      }
      const list = isTop ? TERRACE_TOP_KINDS : TERRACE_BELLY_KINDS;
      const kind = list[(idxOnSide + i) % list.length];
      const scale = 0.72 + rng() * 0.62;
      terraces.push({
        id: `terrace-${i}-${k}`,
        index: terraces.length,
        mesaIndex: i,
        side,
        kind,
        localPos: [lx, isTop ? m.topY : m.bellyY, lz],
        yaw: spiralAngle + Math.PI * 0.5 + (rng() - 0.5) * 0.6,
        scale,
      });
    }
  }

  // Deterministic cloud sea puffs & soaring birds (purely visual ambience)
  const clouds = [];
  for (let i = 0; i < 42; i++) {
    const a = (i / 42) * Math.PI * 2 + rng() * 0.14;
    const rad = i < 16 ? 20 + rng() * 78 : 102 + rng() * 165;
    clouds.push({
      x: Math.cos(a) * rad,
      y: -34 - rng() * 14 + (i < 16 ? -4 : 5),
      z: Math.sin(a) * rad,
      sx: 22 + rng() * 30,
      sy: 2.0 + rng() * 2.4,
      sz: 17 + rng() * 24,
      rot: rng() * Math.PI * 2,
      speed: 0.4 + rng() * 0.8,
    });
  }

  const birds = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    birds.push({
      radius: 42 + rng() * 68,
      height: 22 + rng() * 28,
      phase: a,
      speed: 0.12 + rng() * 0.12,
      scale: 0.85 + rng() * 0.55,
    });
  }

  const counts = {
    mesas: mesas.length,
    hinges: hinges.length,
    seeds: seeds.length,
    gates: gates.length,
    slabs: slabs.length,
    terraces: terraces.length,
  };

  for (const [k, v] of Object.entries(COUNTS_TARGET)) {
    if (counts[k] !== v) {
      throw new Error(`worldData(${cleanSeed}): expected ${k}=${v}, got ${counts[k]}`);
    }
  }

  return {
    seed: cleanSeed,
    mesas,
    hinges,
    seeds,
    bridges,
    slabs,
    gates,
    terraces,
    clouds,
    birds,
    counts,
  };
}
