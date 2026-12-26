// Pure deterministic generator for SKYHINGE V4.2.
// Exact counts for every seed >= 1:
// 18 mesas · 36 hinges · 72 sun-seeds · 128 ring-gates · 640 flip-slabs · 1,440 ruins.

import { BRIDGE_PAIRS, COUNTS_TARGET, MESA_DEFS, PHYSICS } from './config.js';
import { rotateAroundAxis } from './hingeFold.js';
import { mulberry32, v3Norm } from './random.js';

const RUIN_TOP_KINDS = ['house', 'arch', 'banner', 'pine', 'obelisk', 'lantern', 'tower'];
const RUIN_BELLY_KINDS = ['crystal', 'arch', 'obelisk', 'banner', 'shroom', 'lantern', 'pillar'];

function buildMesa(index, rng, jitter) {
  const [kind, name, short, x, y, z, radius, axis, tier] = MESA_DEFS[index];
  const jx = (rng() - 0.5) * jitter;
  const jy = (rng() - 0.5) * jitter * 0.4;
  const jz = (rng() - 0.5) * jitter;
  const r = radius + (jitter > 0 ? (rng() - 0.5) * 1.1 : 0);
  const axisAngle = axis + (jitter > 0 ? (rng() - 0.5) * 0.25 : 0);
  // Deterministic 14-vertex rugged cliff silhouette radii
  const rim = [];
  for (let i = 0; i < 14; i++) {
    const wave = Math.sin(i * 2.1 + index * 1.7) * 0.065 + (rng() - 0.5) * 0.08;
    rim.push(1.0 + wave);
  }
  return {
    index,
    id: `mesa-${index}`,
    kind,
    name,
    short,
    tier,
    center: [x + jx, y + jy, z + jz],
    radius: r,
    thickness: tier === 1 ? 6.8 : tier === 2 ? 5.6 : 4.8,
    axisAngle,
    axis: [Math.cos(axisAngle), 0, Math.sin(axisAngle)],
    topY: PHYSICS.mesaTopY,
    bellyY: PHYSICS.mesaBellyY,
    rim,
    initialFlip: 0,
  };
}

export function worldData(seed = 1) {
  const cleanSeed = Math.max(1, Math.floor(Number(seed) || 1));
  const rng = mulberry32(cleanSeed * 7919 + 104729);
  const jitter = cleanSeed === 1 ? 0 : 4.8;

  const mesas = [];
  for (let i = 0; i < COUNTS_TARGET.mesas; i++) mesas.push(buildMesa(i, rng, jitter));

  // 36 hinges: 1 top + 1 belly per mesa
  const hinges = [];
  for (let i = 0; i < mesas.length; i++) {
    const m = mesas[i];
    const topA = (i * 1.13 + 0.58) % (Math.PI * 2);
    const belA = (topA + Math.PI * 0.86) % (Math.PI * 2);
    const d = m.radius * 0.58;
    hinges.push({
      id: `hinge-${i}-top`, index: hinges.length, mesaIndex: i, side: 'top',
      localPos: [Math.cos(topA) * d, m.topY, Math.sin(topA) * d], yaw: topA + Math.PI * 0.5,
    });
    hinges.push({
      id: `hinge-${i}-belly`, index: hinges.length, mesaIndex: i, side: 'belly',
      localPos: [Math.cos(belA) * d, m.bellyY, Math.sin(belA) * d], yaw: belA + Math.PI * 0.5,
    });
  }

  // 72 sun-seeds: 2 top + 2 belly per mesa
  const seeds = [];
  for (let i = 0; i < mesas.length; i++) {
    const m = mesas[i];
    const baseA = i * 0.89 + 1.35;
    for (let s = 0; s < 2; s++) {
      const aT = baseA + s * 2.4;
      const rT = m.radius * (s === 0 ? 0.66 : 0.48);
      seeds.push({
        id: `seed-${i}-top-${s}`, index: seeds.length, mesaIndex: i, side: 'top',
        localPos: [Math.cos(aT) * rT, m.topY + 1.9, Math.sin(aT) * rT],
      });
      const aB = baseA + 0.95 + s * 2.45;
      const rB = m.radius * (s === 0 ? 0.68 : 0.59);
      seeds.push({
        id: `seed-${i}-belly-${s}`, index: seeds.length, mesaIndex: i, side: 'belly',
        localPos: [Math.cos(aB) * rB, m.bellyY - 1.9, Math.sin(aB) * rB],
      });
    }
  }

  // 20 articulated bridges × 32 slabs = 640 slabs
  const bridges = [];
  const slabs = [];
  for (let b = 0; b < BRIDGE_PAIRS.length; b++) {
    const [aIdx, bIdx] = BRIDGE_PAIRS[b];
    const ma = mesas[aIdx];
    const mb = mesas[bIdx];
    const dir = v3Norm([mb.center[0] - ma.center[0], 0, mb.center[2] - ma.center[2]]);
    const perp = [-dir[2], 0, dir[0]];
    const startLocal = [dir[0] * (ma.radius * 0.88), 0, dir[2] * (ma.radius * 0.88)];
    const endLocal = [-dir[0] * (mb.radius * 0.88), 0, -dir[2] * (mb.radius * 0.88)];
    const sx = ma.center[0] + startLocal[0], sz = ma.center[2] + startLocal[2];
    const ex = mb.center[0] + endLocal[0], ez = mb.center[2] + endLocal[2];
    const span = Math.hypot(ex - sx, ez - sz);
    const yaw = Math.atan2(dir[0], dir[2]);
    bridges.push({ id: `bridge-${b}`, index: b, fromMesa: aIdx, toMesa: bIdx, startLocal, endLocal, dir, perp, yaw, span, slabCount: 32, cross: b >= 18 });
    for (let s = 0; s < 32; s++) {
      slabs.push({
        id: `slab-${b}-${s}`, index: slabs.length, bridgeIndex: b, slot: s,
        t: (s + 0.5) / 32,
        length: Math.max(1.12, (span / 32) * 1.18),
        width: PHYSICS.slabWidth + (s % 4 === 0 ? 0.55 : 0),
      });
    }
  }

  // 128 gates: 20 bridges × 5 route gates (100) + 28 multi-altitude thermal gates
  const gates = [];
  for (let b = 0; b < bridges.length; b++) {
    const br = bridges[b];
    const ma = mesas[br.fromMesa];
    const mb = mesas[br.toMesa];
    for (let g = 0; g < 5; g++) {
      const t = 0.16 + (g / 4) * 0.68;
      const arch = Math.sin(t * Math.PI);
      const px = (ma.center[0] + br.startLocal[0]) * (1 - t) + (mb.center[0] + br.endLocal[0]) * t;
      const pz = (ma.center[2] + br.startLocal[2]) * (1 - t) + (mb.center[2] + br.endLocal[2]) * t;
      const py = ma.center[1] * (1 - t) + mb.center[1] * t + 9.5 + arch * (br.cross ? 22 : 12.5) + (g % 2) * 2.0;
      const lat = (g - 2) * 0.9;
      gates.push({
        id: `gate-route-${b}-${g}`, index: gates.length, group: 'route', bridgeIndex: b,
        pos: [px + br.perp[0] * lat, py, pz + br.perp[2] * lat], yaw: br.yaw, radius: 3.1,
      });
    }
  }
  // Thermal 0 & 1 lie squarely on the open high-sky glide corridor (-20,68,-18) -> (78,58,-10), 44m apart!
  const heroCorridor = [
    { pos: [5.78, 65.37, -15.90], yaw: 1.4893 },
    { pos: [49.41, 60.92, -12.33], yaw: 1.4893 },
  ];
  for (let k = 0; k < 28; k++) {
    if (k < 2) {
      gates.push({
        id: `gate-thermal-${k}`, index: gates.length, group: 'thermal', bridgeIndex: -1,
        pos: [heroCorridor[k].pos[0] + (rng() - 0.5) * jitter * 0.4, heroCorridor[k].pos[1], heroCorridor[k].pos[2] + (rng() - 0.5) * jitter * 0.4],
        yaw: heroCorridor[k].yaw, radius: 3.8,
      });
    } else {
      const idx = k - 2;
      const a = (idx / 26) * Math.PI * 2 + 0.22;
      const ring = idx % 3;
      const rad = ring === 0 ? 52 : ring === 1 ? 104 : 152;
      const py = ring === 0 ? 38 + (idx % 4) * 5 : ring === 1 ? 18 + (idx % 5) * 9 : 8 + (idx % 4) * 11;
      gates.push({
        id: `gate-thermal-${k}`, index: gates.length, group: 'thermal', bridgeIndex: -1,
        pos: [Math.cos(a) * rad, py, Math.sin(a) * rad], yaw: a + Math.PI * 0.5, radius: 3.4,
      });
    }
  }

  // 1,440 ruins: 80 per mesa (44 top + 36 belly), baked into each mesa hull for 18 draw calls!
  const ruins = [];
  for (let i = 0; i < mesas.length; i++) {
    const m = mesas[i];
    const topN = 44;
    for (let k = 0; k < 80; k++) {
      const isTop = k < topN;
      const side = isTop ? 'top' : 'belly';
      const idx = isTop ? k : k - topN;
      const total = isTop ? topN : 36;
      const ring = idx % 3;
      const ang = (idx / total) * Math.PI * 2 * (ring === 0 ? 1.0 : ring === 1 ? 2.0 : 3.0) + i * 0.83 + (rng() - 0.5) * 0.28;
      const rMin = m.radius * (isTop ? 0.36 : 0.42);
      const rMax = m.radius * 0.88;
      const dist = rMin + (ring / 2) * (rMax - rMin) * 0.84 + rng() * (rMax - rMin) * 0.16;
      let lx = Math.cos(ang) * dist;
      let lz = Math.sin(ang) * dist;
      // Keep clear of hinges
      for (const h of hinges) {
        if (h.mesaIndex === i && h.side === side) {
          const dx = lx - h.localPos[0], dz = lz - h.localPos[2];
          const hd = Math.hypot(dx, dz);
          if (hd < 3.8) {
            const p = 4.2 / (hd || 1);
            lx = h.localPos[0] + dx * p;
            lz = h.localPos[2] + dz * p;
          }
        }
      }
      // Keep Quartz Spire (M5) belly front plaza clear using true post-180°-flip world coordinates!
      if (cleanSeed === 1 && i === 5 && side === 'belly') {
        const wr = rotateAroundAxis([lx, m.bellyY, lz], m.axis, Math.PI);
        if (wr[2] > 1.5 && Math.abs(wr[0]) < 14.5) {
          const back = rotateAroundAxis([(wr[0] < 0 ? -1 : 1) * (15.0 + rng() * 2.8), wr[1], wr[2] - 8.0], m.axis, -Math.PI);
          lx = back[0]; lz = back[2];
        }
      }
      const list = isTop ? RUIN_TOP_KINDS : RUIN_BELLY_KINDS;
      const kind = list[(idx + i * 2) % list.length];
      const tierS = m.tier === 1 ? 1.0 : m.tier === 2 ? 0.86 : 0.78;
      const scale = (0.62 + rng() * 0.56) * tierS;
      ruins.push({
        id: `ruin-${i}-${k}`, index: ruins.length, mesaIndex: i, side, kind,
        localPos: [lx, isTop ? m.topY : m.bellyY, lz],
        yaw: ang + Math.PI * 0.5 + (rng() - 0.5) * 0.55,
        scale,
      });
    }
  }

  // 3-layer multi-altitude soft cloud sea
  const clouds = [];
  for (let i = 0; i < 66; i++) {
    const layer = i < 24 ? 0 : i < 48 ? 1 : 2;
    const a = (i / (layer === 0 ? 24 : layer === 1 ? 24 : 18)) * Math.PI * 2 + rng() * 0.35;
    const rad = layer === 0 ? 30 + rng() * 140 : layer === 1 ? 115 + rng() * 165 : 180 + rng() * 190;
    const y = layer === 0 ? -42 - rng() * 14 : layer === 1 ? -28 - rng() * 18 : -10 - rng() * 20;
    clouds.push({
      x: Math.cos(a) * rad, y, z: Math.sin(a) * rad,
      sx: 28 + rng() * 44, sy: 2.2 + rng() * 2.8, sz: 22 + rng() * 32,
      rot: rng() * Math.PI * 2, speed: 0.3 + rng() * 0.6, layer,
    });
  }

  const birds = [];
  for (let i = 0; i < 28; i++) {
    birds.push({
      radius: 48 + rng() * 115,
      height: 18 + rng() * 46,
      phase: (i / 28) * Math.PI * 2,
      speed: 0.09 + rng() * 0.11,
      scale: 0.8 + rng() * 0.65,
    });
  }

  const counts = {
    mesas: mesas.length,
    hinges: hinges.length,
    seeds: seeds.length,
    gates: gates.length,
    slabs: slabs.length,
    ruins: ruins.length,
  };
  for (const [k, v] of Object.entries(COUNTS_TARGET)) {
    if (counts[k] !== v) throw new Error(`worldData(${cleanSeed}): expected ${k}=${v}, got ${counts[k]}`);
  }

  return { seed: cleanSeed, mesas, hinges, seeds, bridges, slabs, gates, ruins, clouds, birds, counts };
}
