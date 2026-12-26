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

  // 4-layer Miyazaki volumetric cloud sea kept safely below Tier-3 islets (y=-16..-12) so zero islands get buried!
  const clouds = [];
  for (let i = 0; i < 110; i++) {
    const layer = i < 30 ? 0 : i < 64 ? 1 : i < 90 ? 2 : 3;
    const countL = layer === 0 ? 30 : layer === 1 ? 34 : layer === 2 ? 26 : 20;
    const idxL = layer === 0 ? i : layer === 1 ? i - 30 : layer === 2 ? i - 64 : i - 90;
    const a = (idxL / countL) * Math.PI * 2 + rng() * 0.32;
    const rad = layer === 0 ? 30 + rng() * 165 : layer === 1 ? 115 + rng() * 185 : layer === 2 ? 255 + rng() * 155 : 135 + rng() * 165;
    const y = layer === 0 ? -50 - rng() * 12 : layer === 1 ? -34 - rng() * 12 : layer === 2 ? -28 - rng() * 16 : -22 + rng() * 8;
    clouds.push({
      x: Math.cos(a) * rad, y, z: Math.sin(a) * rad,
      sx: layer === 2 ? 28 + rng() * 32 : layer === 3 ? 24 + rng() * 24 : 30 + rng() * 44,
      sy: layer === 2 ? 9 + rng() * 11 : layer === 3 ? 1.8 + rng() * 1.1 : 2.6 + rng() * 2.8,
      sz: layer === 2 ? 22 + rng() * 24 : layer === 3 ? 11 + rng() * 8 : 22 + rng() * 34,
      rot: rng() * Math.PI * 2, speed: 0.25 + rng() * 0.55, layer,
    });
  }

  // 42 migrating sky-birds in 6 V-formation flocks
  const birds = [];
  for (let fl = 0; fl < 6; fl++) {
    const ba = (fl / 6) * Math.PI * 2 + 0.18, br = 68 + (fl % 3) * 42, bh = 24 + (fl % 4) * 11;
    const spd = 0.08 + (fl % 3) * 0.025;
    for (let k = 0; k < 7; k++) {
      const rank = Math.ceil(k / 2), side = k === 0 ? 0 : (k % 2 ? -1 : 1);
      birds.push({
        radius: br + rank * 3.2 * side,
        height: bh + rank * 0.9 + (side === 0 ? 0.4 : 0),
        phase: ba - rank * 0.042,
        speed: spd,
        scale: 0.78 + (k === 0 ? 0.35 : (fl % 2) * 0.18),
      });
    }
  }

  // 12 distant sky-spire horizon peaks arranged for atmospheric parallax without tangents, radar clipping, or dusk sun occlusion
  const horizonSpires = [
    { x: 300, y: -16, z: 100, scale: 28, yaw: 0.4, kind: 0 },
    { x: 260, y: -8, z: 285, scale: 34, yaw: 1.8, kind: 1 },
    { x: 120, y: -2, z: 345, scale: 30, yaw: 2.6, kind: 0 },
    { x: -20, y: -6, z: 330, scale: 26, yaw: 0.9, kind: 1 },
    { x: 225, y: 42, z: -310, scale: 36, yaw: 1.2, kind: 1 },
    { x: 310, y: 12, z: -110, scale: 34, yaw: 2.1, kind: 0 },
    { x: 290, y: 20, z: 235, scale: 32, yaw: 0.5, kind: 1 },
    { x: -120, y: -12, z: 318, scale: 28, yaw: 1.5, kind: 0 },
    { x: -280, y: 10, z: 260, scale: 32, yaw: 2.9, kind: 1 },
    { x: -268, y: 30, z: 84, scale: 30, yaw: 0.2, kind: 0 },
    { x: -332, y: 44, z: -48, scale: 34, yaw: 1.9, kind: 1 },
    { x: -316, y: -4, z: -212, scale: 30, yaw: 2.4, kind: 0 },
  ];

  // 24 cliff waterfalls & jade spring cascades (2 per Tier 1 & Tier 2 mesa: 1 top cloud-fall + 1 belly jade-fall)
  const waterfalls = [];
  for (let i = 0; i < 12; i++) {
    const m = mesas[i];
    const aTop = (i * 1.37 + 0.92) % (Math.PI * 2);
    const aBel = (aTop + Math.PI * 0.78) % (Math.PI * 2);
    waterfalls.push({
      mesaIndex: i, side: 'top',
      localPos: [Math.cos(aTop) * (m.radius * 0.98), m.topY - 0.1, Math.sin(aTop) * (m.radius * 0.98)],
      width: m.tier === 1 ? 3.0 : 2.1, drop: 28 + (i % 3) * 6,
    });
    waterfalls.push({
      mesaIndex: i, side: 'belly',
      localPos: [Math.cos(aBel) * (m.radius * 0.96), m.bellyY + 0.1, Math.sin(aBel) * (m.radius * 0.96)],
      width: m.tier === 1 ? 2.8 : 2.0, drop: 24 + (i % 3) * 5,
    });
  }

  // 6 cruising ancient wind-bark airships cleared from glider trails, radar corners, and atlas card edge (all H4 x < 66%)
  const airships = [
    { x: 104, y: 42, z: 74, orbitR: 12, yaw: 2.2, scale: 1.55, speed: 0.16, phase: 0.0 },
    { x: 14, y: 46, z: 132, orbitR: 10, yaw: 1.1, scale: 1.32, speed: 0.14, phase: 1.2 },
    { x: 132, y: 74, z: -81, orbitR: 12, yaw: 0.4, scale: 1.50, speed: 0.15, phase: 2.4 },
    { x: 118, y: 90, z: 42, orbitR: 10, yaw: 2.7, scale: 1.40, speed: 0.13, phase: 3.1 },
    { x: 54, y: 46, z: -131, orbitR: 12, yaw: -0.9, scale: 1.50, speed: 0.17, phase: 4.0 },
    { x: -164, y: 52, z: -72, orbitR: 14, yaw: 0.8, scale: 1.55, speed: 0.14, phase: 5.2 },
  ];

  // 8 subtle high-altitude wind-stream filaments
  const windStreams = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    const rad = 105 + (i % 3) * 38;
    windStreams.push({
      cx: Math.cos(a) * rad, cy: 28 + (i % 4) * 12, cz: Math.sin(a) * rad,
      yaw: a + Math.PI * 0.5, len: 46 + (i % 3) * 16, amp: 2.4 + (i % 2) * 1.4, phase: i * 1.1,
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

  return { seed: cleanSeed, mesas, hinges, seeds, bridges, slabs, gates, ruins, clouds, birds, horizonSpires, waterfalls, airships, windStreams, counts };
}
