// Deterministic postcard presets matching shots.json (?shot=...&seed=1).

import { computeSlabTransform, mesaLocalToWorld } from './hingeFold.js';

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
    // Cover wonder: Ochre Citadel (Mesa 0) caught at 48% mid-flip (~86 deg)!
    state.mood = 'MORNING';
    state.mode = 'FOOT';
    state.mesaState.forEach((ms) => {
      ms.flip = 0;
      ms.target = 0;
      ms.animActive = false;
    });
    state.mesaState[0].flip = 0.48;
    state.mesaState[0].target = 1;
    state.focusMesaIndex = 0;

    state.hingesLit.clear();
    state.hingesLit.add('hinge-0-top');
    state.hingesLit.add('hinge-1-top');
    state.hingesLit.add('hinge-5-top');
    state.seedsFound.clear();
    state.seedsFound.add('seed-0-top-0');
    state.seedsFound.add('seed-1-top-0');
    state.seedsFound.add('seed-5-top-0');
    state.seedsFound.add('seed-5-top-1');
    state.mesasVisited = new Set([0, 1, 5]);

    // Place traveler solidly on Bridge 5 slab 14 and glider solidly on Bridge 0 slab 17
    // (away from the steep mid-flip edge so both rest cleanly on nearly level stone!)
    const slTraveler = state.world.slabs[5 * 32 + 14];
    const trT = computeSlabTransform(state.world, state.mesaState, slTraveler);
    const m0 = state.world.mesas[0];
    state.player.pos = [trT.pos[0], trT.pos[1] + trT.sy * 0.56, trT.pos[2]];
    state.player.yaw = Math.atan2(m0.center[0] - trT.pos[0], m0.center[2] - trT.pos[2]);
    state.player.grounded = true;
    state.player.groundedClearance = 0;

    const slGlider = state.world.slabs[0 * 32 + 17];
    const trG = computeSlabTransform(state.world, state.mesaState, slGlider);
    state.glider.pos = [trG.pos[0], trG.pos[1] + trG.sy * 0.60 + 0.30, trG.pos[2]];
    state.glider.yaw = -0.85;
    state.glider.bank = 0.0;
    state.glider.pitch = 0.0;
    state.glider.thermal = 0.78;

    // 3/4 oblique view along hinge axis: fuller dual-ring & glowing belly crystal silhouette,
    // lifted slightly above the bottom prompt button!
    state.camera.pos = [22, 24, 128];
    state.camera.target = [1, 1, 62];
    state.camera.fov = (48 * Math.PI) / 180;
    state.forcedPrompt = '[E] PULL HINGE';
    state.displaySpeed = 0;
    return;
  }

  if (shotId === 'glide') {
    // Glider flight shot: carving between twin bronze ring-gates toward Terracotta Mill / Spire / Observatory
    state.mood = 'MORNING';
    state.mode = 'GLIDER';
    state.mesaState.forEach((ms) => {
      ms.flip = 0;
      ms.target = 0;
      ms.animActive = false;
    });
    state.mesaState[2].flip = 1; // Cobalt Observatory flipped to belly for dramatic contrast
    state.mesaState[4].flip = 0.0;
    state.hingesLit = new Set(['hinge-0-top', 'hinge-1-top', 'hinge-2-top', 'hinge-2-belly', 'hinge-3-top']);
    state.seedsFound = new Set(['seed-0-top-0', 'seed-0-top-1', 'seed-1-top-0', 'seed-2-top-0', 'seed-2-belly-0', 'seed-3-top-0', 'seed-4-top-0']);
    state.gatesPassed = new Set(['gate-route-2-0', 'gate-route-2-1', 'gate-route-3-0']);
    state.mesasVisited = new Set([0, 1, 2, 3, 4]);

    // Frame cleanly behind glider diving straight toward paired bronze ring-gates on bridge 2
    // with Terracotta Mill (3), Cobalt Observatory (2) and Brass Orrery (4) framed in safe margins!
    const g0 = state.world.gates[12]; // first gate on bridge 2 (Observatory -> Mill)
    const dirX = Math.sin(g0.yaw);
    const dirZ = Math.cos(g0.yaw);
    const rightX = Math.cos(g0.yaw);
    const rightZ = -Math.sin(g0.yaw);
    state.glider.pos = [g0.pos[0] - dirX * 19, g0.pos[1] + 1.1, g0.pos[2] - dirZ * 19];
    state.glider.yaw = g0.yaw;
    state.glider.pitch = -0.05;
    state.glider.bank = -0.18;
    state.glider.speed = 24;
    state.glider.thermal = 0.86;
    state.displaySpeed = 24; // 24 * 1.92 ≈ 46 KT
    state.player.pos = [...state.glider.pos];
    state.player.yaw = state.glider.yaw;
    state.focusMesaIndex = 3;

    // Build smooth golden wingtip wake behind glider
    for (let i = 16; i >= 0; i--) {
      const d = i * 1.15;
      const sway = Math.sin(i * 0.35) * 0.35;
      const px = state.glider.pos[0] - dirX * d + rightX * sway;
      const py = state.glider.pos[1] + 0.30 + i * 0.05;
      const pz = state.glider.pos[2] - dirZ * d + rightZ * sway;
      state.trails.push({
        l: [px - rightX * 2.9, py, pz - rightZ * 2.9],
        r: [px + rightX * 2.9, py, pz + rightZ * 2.9],
        age: i * 0.05,
      });
    }

    state.camera.pos = [state.glider.pos[0] - dirX * 12 + rightX * 3.8, state.glider.pos[1] + 3.8, state.glider.pos[2] - dirZ * 12 + rightZ * 3.8];
    state.camera.target = [g0.pos[0] + dirX * 16, g0.pos[1] - 0.8, g0.pos[2] + dirZ * 16];
    state.camera.fov = (52 * Math.PI) / 180;
    return;
  }

  if (shotId === 'belly') {
    // Dusk shadow-belly exploration: Quartz Spire (Mesa 5) flipped 180 deg to BELLY (steady state flip=1!)
    state.mood = 'DUSK';
    state.mode = 'FOOT';
    state.mesaState.forEach((ms) => {
      ms.flip = 0;
      ms.target = 0;
      ms.animActive = false;
    });
    state.mesaState[5].flip = 1.0;
    state.mesaState[5].target = 1.0;
    state.focusMesaIndex = 5;

    state.hingesLit = new Set(['hinge-0-top', 'hinge-1-top', 'hinge-2-top', 'hinge-4-top', 'hinge-5-top', 'hinge-5-belly']);
    // Actually keep belly hinge unlit so "[E] PULL HINGE" feels urgent and authentic!
    state.hingesLit.delete('hinge-5-belly');
    state.seedsFound = new Set(['seed-0-top-0', 'seed-0-top-1', 'seed-1-top-0', 'seed-2-top-0', 'seed-4-top-0', 'seed-5-top-0', 'seed-5-top-1']);
    state.mesasVisited = new Set([0, 1, 2, 4, 5]);

    const m5 = state.world.mesas[5];
    const hg = state.world.hinges.find((h) => h.id === 'hinge-5-belly');
    const hgW = mesaLocalToWorld(m5, 1.0, hg.localPos);

    // Stand grounded beside the crystal shrine & wind-hinge
    const sx = hgW[0] + 4.4;
    const sz = hgW[2] + 3.2;
    const sy = m5.center[1] + Math.abs(m5.bellyY);
    state.player.pos = [sx, sy, sz];
    state.player.yaw = Math.atan2(hgW[0] - sx, hgW[2] - sz);
    state.player.grounded = true;
    state.player.groundedClearance = 0;

    state.glider.pos = [m5.center[0] - 8.5, sy + 0.2, m5.center[2] + 8.5];
    state.glider.yaw = 0.8;
    state.glider.thermal = 0.65;

    // Clean south-west dusk vantage framing the striped setting sun, shrine, traveler & hinge
    state.camera.pos = [m5.center[0] + 10, sy + 9.5, m5.center[2] + 35];
    state.camera.target = [m5.center[0] - 4.5, sy + 5.6, m5.center[2] - 8];
    state.camera.fov = (50 * Math.PI) / 180;
    state.forcedPrompt = '[E] PULL HINGE';
    state.displaySpeed = 0;
    return;
  }

  if (shotId === 'atlas') {
    // Dawn panoramic completion atlas: all 6 mesas lit, alternating top/belly contrast, clean cloud sea
    state.mood = 'DAWN';
    state.mode = 'GLIDER';
    state.completed = true;
    state.showAtlasCard = true;
    state.showAtlasRoutes = true;
    state.mesaState.forEach((ms, i) => {
      ms.flip = i % 2 === 1 ? 1.0 : 0.0;
      ms.target = ms.flip;
      ms.animActive = false;
    });
    state.hingesLit = new Set(state.world.hinges.map((h) => h.id));
    state.seedsFound = new Set(state.world.seeds.map((s) => s.id));
    state.gatesPassed = new Set(state.world.gates.map((g) => g.id));
    state.mesasVisited = new Set([0, 1, 2, 3, 4, 5]);

    state.glider.pos = [0, 34, 8];
    state.glider.yaw = 0.4;
    state.glider.bank = 0.1;
    state.glider.pitch = 0;
    state.glider.thermal = 1.0;
    state.player.pos = [0, 34.4, 8];
    state.displaySpeed = 16;

    // Slightly elevated dawn angle centering all 6 mesas cleanly left of the postcard summary
    state.camera.pos = [26, 102, 206];
    state.camera.target = [26, 2, -6];
    state.camera.fov = (48 * Math.PI) / 180;
  }
}
