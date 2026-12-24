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

    // Place traveler & glider heroically on the open south-east terrace of Quartz Spire (Mesa 5),
    // unobstructed rule-of-thirds view across Bridge 5 straight at mid-flip Ochre Citadel!
    const m0 = state.world.mesas[0];
    const m5 = state.world.mesas[5];
    const ry = m5.center[1] + m5.topY;
    state.player.pos = [m5.center[0] + 14.2, ry, m5.center[2] + 7.4];
    state.player.yaw = Math.atan2(m0.center[0] - state.player.pos[0], m0.center[2] - state.player.pos[2]);
    state.player.grounded = true;
    state.player.groundedClearance = 0;

    // Park glider clearly on the open terracotta deck beside the traveler (5.1m separation, fully inside frame!)
    state.glider.pos = [m5.center[0] + 10.2, ry + 0.34, m5.center[2] + 10.4];
    state.glider.yaw = state.player.yaw - 0.14;
    state.glider.bank = -0.05;
    state.glider.pitch = 0.08;
    state.glider.thermal = 0.82;

    // Slightly wider elevated rule-of-thirds vantage: full traveler + glider in lower-left deck,
    // full rotating Ochre Citadel centered-right, Aqueduct & Observatory behind!
    state.camera.pos = [m5.center[0] - 4.0, ry + 11.2, m5.center[2] + 16.4];
    state.camera.target = [-2.5, 6.2, 56.0];
    state.camera.fov = (56 * Math.PI) / 180;
    state.forcedPrompt = '[E] PULL HINGE';
    state.displaySpeed = 0;
    return;
  }

  if (shotId === 'glide') {
    // Glider flight shot: high over-the-shoulder chase view framing ivory wings & terracotta tips
    // cleanly against crisp blue-cyan sky, graceful dual wingtip ribbons, spaced bronze ring-gates ahead!
    state.mood = 'MORNING';
    state.mode = 'GLIDER';
    state.mesaState.forEach((ms) => {
      ms.flip = 0;
      ms.target = 0;
      ms.animActive = false;
    });
    state.mesaState[2].flip = 1; // Cobalt Observatory flipped to belly for contrast
    state.hingesLit = new Set(['hinge-0-top', 'hinge-1-top', 'hinge-2-top', 'hinge-2-belly', 'hinge-3-top']);
    state.seedsFound = new Set(['seed-0-top-0', 'seed-0-top-1', 'seed-1-top-0', 'seed-2-top-0', 'seed-2-belly-0', 'seed-3-top-0', 'seed-4-top-0']);
    state.gatesPassed = new Set(['gate-route-2-0', 'gate-route-2-1', 'gate-route-3-0']);
    state.mesasVisited = new Set([0, 1, 2, 3, 4]);

    const gYaw = 2.02;
    const dirX = Math.sin(gYaw);
    const dirZ = Math.cos(gYaw);
    const rightX = Math.cos(gYaw);
    const rightZ = -Math.sin(gYaw);
    state.glider.pos = [-28.0, 42.0, 12.0];
    state.glider.yaw = gYaw;
    state.glider.pitch = 0.02;
    state.glider.bank = -0.18;
    state.glider.speed = 24;
    state.glider.thermal = 0.88;
    state.displaySpeed = 24; // 24 * 1.92 ≈ 46 KT
    state.player.pos = [...state.glider.pos];
    state.player.yaw = gYaw;
    state.focusMesaIndex = 2;

    // Exact wingtip transform matching glRenderer mat4TRS (Ry * Rx * Rz * scale(1.05))
    const cy = Math.cos(gYaw), syw = Math.sin(gYaw);
    const cp = Math.cos(state.glider.pitch), sp = Math.sin(state.glider.pitch);
    const cr = Math.cos(state.glider.bank), sr = Math.sin(state.glider.bank);
    const m00 = cy * cr + syw * sp * sr, m01 = cp * sr, m02 = -syw * cr + cy * sp * sr;
    const m10 = -cy * sr + syw * sp * cr, m11 = cp * cr, m12 = syw * sr + cy * sp * cr;
    const m20 = syw * cp, m21 = -sp, m22 = cy * cp;
    const xform = (lx, ly, lz) => {
      const x = lx * 1.05, y = ly * 1.05, z = lz * 1.05;
      return [
        state.glider.pos[0] + x * m00 + y * m10 + z * m20,
        state.glider.pos[1] + x * m01 + y * m11 + z * m21,
        state.glider.pos[2] + x * m02 + y * m12 + z * m22,
      ];
    };
    const tipL = xform(-3.8, 0.82, -1.2);
    const tipR = xform(3.8, 0.82, -1.2);
    for (let i = 24; i >= 0; i--) {
      const d = i * 0.92;
      const sway = Math.sin(i * 0.22) * 0.22 + (i * i) * 0.004;
      const drop = i * 0.05;
      state.trails.push({
        l: [tipL[0] - dirX * d + rightX * sway, tipL[1] + drop, tipL[2] - dirZ * d + rightZ * sway],
        r: [tipR[0] - dirX * d + rightX * sway, tipR[1] + drop, tipR[2] - dirZ * d + rightZ * sway],
        age: i * 0.030,
      });
    }

    // Elevated symmetric chase camera showcasing upper origami delta wings & dual trailing golden ribbons!
    state.camera.pos = [
      state.glider.pos[0] - dirX * 14.5 - rightX * 0.6,
      state.glider.pos[1] + 5.6,
      state.glider.pos[2] - dirZ * 14.5 - rightZ * 0.6,
    ];
    state.camera.target = [
      state.glider.pos[0] + dirX * 32.0,
      state.glider.pos[1] - 4.0,
      state.glider.pos[2] + dirZ * 32.0,
    ];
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

    state.hingesLit = new Set(['hinge-0-top', 'hinge-1-top', 'hinge-2-top', 'hinge-4-top', 'hinge-5-top']);
    state.seedsFound = new Set(['seed-0-top-0', 'seed-0-top-1', 'seed-1-top-0', 'seed-2-top-0', 'seed-4-top-0', 'seed-5-top-0', 'seed-5-top-1']);
    state.mesasVisited = new Set([0, 1, 2, 4, 5]);

    const m5 = state.world.mesas[5];
    const hg = state.world.hinges.find((h) => h.id === 'hinge-5-belly');
    const hgW = mesaLocalToWorld(m5, 1.0, hg.localPos);

    // Position hero clearly on open blue stone left of the arch pillars & separated from both seeds!
    const sy = m5.center[1] + Math.abs(m5.bellyY);
    state.player.pos = [m5.center[0] + 0.8, sy, m5.center[2] + 11.4];
    state.player.yaw = Math.atan2(hgW[0] - state.player.pos[0], hgW[2] - state.player.pos[2]);
    state.player.grounded = true;
    state.player.groundedClearance = 0;

    // Park glider clearly on the left-foreground plateau catching dusk rim light (never behind HUD!)
    state.glider.pos = [m5.center[0] - 9.4, sy + 0.34, m5.center[2] + 9.2];
    state.glider.yaw = 0.85;
    state.glider.bank = -0.06;
    state.glider.pitch = 0.12;
    state.glider.thermal = 0.68;

    // Clean dusk vantage: frames striped sun (free of birds), thermal ring clear of top-left HUD,
    // glowing jade crystal spire with wide halo ring, grounded props & crisp hero!
    state.camera.pos = [m5.center[0] + 0.4, sy + 7.8, m5.center[2] + 31.6];
    state.camera.target = [m5.center[0] - 1.2, sy + 5.2, m5.center[2] - 8.0];
    state.camera.fov = (50 * Math.PI) / 180;
    state.forcedPrompt = '[E] PULL HINGE';
    state.displaySpeed = 0;
    return;
  }

  if (shotId === 'atlas') {
    // Dawn panoramic completion atlas: all 6 mesas lit, alternating top/belly contrast, clean dawn horizon & cloud sea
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

    // Lower dawn postcard angle revealing azure-lavender-peach horizon gradient & soft cloud blanket
    state.camera.pos = [32, 62, 226];
    state.camera.target = [30, 18, -12];
    state.camera.fov = (46 * Math.PI) / 180;
  }
}
