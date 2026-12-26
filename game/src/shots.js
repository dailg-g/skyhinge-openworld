// Deterministic V4.2 postcard presets mathematically cleared of all occluders & flip arcs.

import { computeSlabTransform } from './hingeFold.js';

function xformGliderPoint(g, lx, ly, lz) {
  const cy = Math.cos(g.yaw), syw = Math.sin(g.yaw);
  const cp = Math.cos(g.pitch), sp = Math.sin(g.pitch);
  const cr = Math.cos(g.bank), sr = Math.sin(g.bank);
  const m00 = cy * cr + syw * sp * sr, m01 = cp * sr, m02 = -syw * cr + cy * sp * sr;
  const m10 = -cy * sr + syw * sp * cr, m11 = cp * cr, m12 = syw * sr + cy * sp * cr;
  const m20 = syw * cp, m21 = -sp, m22 = cy * cp;
  const x = lx * 1.05, y = ly * 1.05, z = lz * 1.05;
  return [
    g.pos[0] + x * m00 + y * m10 + z * m20,
    g.pos[1] + x * m01 + y * m11 + z * m21,
    g.pos[2] + x * m02 + y * m12 + z * m22,
  ];
}

export function applyShotPreset(state, shotId) {
  state.shotId = shotId;
  state.frozen = true;
  state.showAtlasCard = false;
  state.showAtlasRoutes = false;
  state.forcedPrompt = '';
  state.displaySpeed = null;
  state.focusMesaIndex = null;
  state.trails.length = 0;

  if (shotId === 'hinge') {
    // 1. Cover: Ochre Citadel (M0, axis=-2.52) at flip=0.43 (77 deg) -> vivid warm fortress x jade underworld!
    state.mood = 'MORNING';
    state.mode = 'FOOT';
    state.mesaState.forEach((ms) => { ms.flip = 0; ms.target = 0; ms.animActive = false; });
    state.mesaState[0].flip = 0.43;
    state.mesaState[0].target = 1;
    state.mesaState[1].flip = 1.0;
    state.mesaState[6].flip = 0.0;
    state.focusMesaIndex = 0;

    state.hingesLit = new Set(['hinge-0-top', 'hinge-1-top', 'hinge-1-belly', 'hinge-5-top', 'hinge-6-top']);
    state.seedsFound = new Set(['seed-0-top-0', 'seed-1-top-0', 'seed-1-belly-0', 'seed-5-top-0', 'seed-5-top-1', 'seed-6-top-0']);
    state.mesasVisited = new Set([0, 1, 5, 6, 11]);

    // Red-cloak traveler enlarged in clear foreground slab 12 of Bridge 5 pulling Mesa 0 via golden wind-silk!
    const m0 = state.world.mesas[0];
    const sl = computeSlabTransform(state.world, state.mesaState, state.world.slabs[5 * 32 + 12]);
    state.player.pos = [sl.pos[0], sl.pos[1] + sl.sy * 0.5, sl.pos[2]];
    state.player.yaw = Math.atan2(m0.center[0] - state.player.pos[0], m0.center[2] - state.player.pos[2]);
    state.player.grounded = true;
    state.player.groundedClearance = 0;

    const m5 = state.world.mesas[5];
    state.glider.pos = [m5.center[0] + 13.5, m5.center[1] + m5.topY + 0.35, m5.center[2] + 9.0];
    state.glider.yaw = state.player.yaw - 0.15;
    state.glider.bank = -0.04; state.glider.pitch = 0.06; state.glider.thermal = 0.86;

    state.camera.pos = [-46, 22, 6];
    state.camera.target = [-2, 11, 66];
    state.camera.fov = (56 * Math.PI) / 180;
    state.displaySpeed = 0;
    return;
  }

  if (shotId === 'glide') {
    // 2. Open high-sky corridor (y=58, >30m clear of Bridge 19!) aimed dead-center through thermal gates 0 & 1!
    state.mood = 'MORNING';
    state.mode = 'GLIDER';
    state.mesaState.forEach((ms) => { ms.flip = 0; ms.target = 0; ms.animActive = false; });
    state.mesaState[1].flip = 0.38;
    state.mesaState[1].target = 1;
    state.mesaState[2].flip = 1.0;
    state.focusMesaIndex = 1;

    // Monotonic narrative progression: 5/36 -> 6/36 hinges, 6/72 -> 8/72 seeds!
    state.hingesLit = new Set(['hinge-0-top', 'hinge-1-top', 'hinge-2-top', 'hinge-2-belly', 'hinge-5-top', 'hinge-6-top']);
    state.seedsFound = new Set(['seed-0-top-0', 'seed-1-top-0', 'seed-2-top-0', 'seed-2-belly-0', 'seed-5-top-0', 'seed-5-top-1', 'seed-6-top-0', 'seed-7-top-0']);
    state.gatesPassed = new Set(['gate-route-0-1', 'gate-route-1-2', 'gate-route-2-0', 'gate-thermal-4', 'gate-thermal-8']);
    state.mesasVisited = new Set([0, 1, 2, 3, 4, 5, 7]);

    const g = state.glider;
    g.pos = [-20.0, 68.0, -18.0];
    const dx = 98.0, dy = -10.0, dz = 8.0;
    const hLen = Math.hypot(dx, dz);
    g.yaw = Math.atan2(dx, dz); // ~1.4893
    g.pitch = Math.atan2(-dy, hLen); // ~0.1014
    g.bank = -0.10;
    g.speed = 44.8; // * 1.92 ≈ 86 KT
    g.thermal = 0.92;
    state.displaySpeed = 44.8;
    state.player.pos = [...g.pos];
    state.player.yaw = g.yaw;

    const fx = Math.sin(g.yaw) * Math.cos(g.pitch);
    const fy = -Math.sin(g.pitch);
    const fz = Math.cos(g.yaw) * Math.cos(g.pitch);
    const tipL = xformGliderPoint(g, -3.80, 0.84, -1.52);
    const tipR = xformGliderPoint(g, 3.80, 0.84, -1.52);
    for (let i = 16; i >= 0; i--) {
      const u = i / 16, d = i * 0.65;
      state.trails.push({
        l: [tipL[0] - fx * d, tipL[1] - fy * d + u * 0.25, tipL[2] - fz * d],
        r: [tipR[0] - fx * d, tipR[1] - fy * d + u * 0.25, tipR[2] - fz * d],
        age: i * 0.025,
      });
    }

    state.camera.pos = [g.pos[0] - fx * 18.5, g.pos[1] + 3.6, g.pos[2] - fz * 18.5];
    state.camera.target = [g.pos[0] + fx * 46.0, g.pos[1] + fy * 46.0 - 1.5, g.pos[2] + fz * 46.0];
    state.camera.fov = (56 * Math.PI) / 180;
    return;
  }

  if (shotId === 'belly') {
    // 3. Dusk shadow-belly sanctuary on M5 flipped 180 deg, cleared plaza & sun clear of top-left HUD!
    state.mood = 'DUSK';
    state.mode = 'FOOT';
    state.mesaState.forEach((ms) => { ms.flip = 0; ms.target = 0; ms.animActive = false; });
    state.mesaState[5].flip = 1.0;
    state.mesaState[5].target = 1.0;
    state.mesaState[0].flip = 0.43;
    state.mesaState[0].target = 1.0;
    state.mesaState[11].flip = 1.0;
    state.focusMesaIndex = 5;

    // Monotonic narrative progression: 6/36 -> 8/36 hinges, 8/72 -> 12/72 seeds!
    state.hingesLit = new Set(['hinge-0-top', 'hinge-1-top', 'hinge-2-top', 'hinge-2-belly', 'hinge-4-top', 'hinge-5-top', 'hinge-6-top', 'hinge-11-belly']);
    state.seedsFound = new Set([
      'seed-0-top-0', 'seed-0-top-1', 'seed-1-top-0', 'seed-2-top-0', 'seed-2-belly-0',
      'seed-4-top-0', 'seed-5-top-0', 'seed-5-top-1', 'seed-6-top-0', 'seed-7-top-0',
      'seed-11-belly-0', 'seed-11-belly-1',
    ]);
    state.mesasVisited = new Set([0, 1, 2, 4, 5, 6, 7, 11, 16]);

    const m5 = state.world.mesas[5];
    const sy = m5.center[1] + Math.abs(m5.bellyY);
    state.player.pos = [m5.center[0] + 0.0, sy, m5.center[2] + 13.6];
    state.player.yaw = Math.PI;
    state.player.grounded = true;
    state.player.groundedClearance = 0;

    state.glider.pos = [m5.center[0] - 16.0, sy + 0.36, m5.center[2] + 24.0];
    state.glider.yaw = 0.72; state.glider.bank = -0.05; state.glider.pitch = 0.1; state.glider.thermal = 0.76;

    state.camera.pos = [m5.center[0] - 4.2, sy + 8.8, m5.center[2] + 34.5];
    state.camera.target = [m5.center[0] + 4.5, sy + 7.6, m5.center[2] - 4.0];
    state.camera.fov = (54 * Math.PI) / 180;
    state.displaySpeed = 0;
    return;
  }

  if (shotId === 'atlas') {
    // 4. All 18 mesas distinctly legible inside left 70% frame, zero overlap, right dossier card clear!
    state.mood = 'DAWN';
    state.mode = 'GLIDER';
    state.completed = true;
    state.showAtlasCard = true;
    state.showAtlasRoutes = true;
    state.mesaState.forEach((ms, i) => {
      ms.flip = i % 3 === 1 ? 1.0 : i === 0 ? 0.38 : 0.0;
      ms.target = ms.flip;
      ms.animActive = false;
    });
    state.hingesLit = new Set(state.world.hinges.map((h) => h.id));
    state.seedsFound = new Set(state.world.seeds.map((s) => s.id));
    state.gatesPassed = new Set(state.world.gates.map((g) => g.id));
    state.mesasVisited = new Set(state.world.mesas.map((m) => m.index));

    state.glider.pos = [-18, 52, 22];
    state.glider.yaw = 0.48; state.glider.bank = 0.14; state.glider.pitch = 0.04; state.glider.thermal = 1.0;
    state.player.pos = [-18, 52.4, 22];
    state.displaySpeed = 42;

    state.camera.pos = [-46, 265, 290];
    state.camera.target = [44, -2, -18];
    state.camera.fov = (52 * Math.PI) / 180;
  }
}
