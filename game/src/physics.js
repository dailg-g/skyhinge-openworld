// Player locomotion (FOOT + Origami Thermal GLIDER), grounding, interaction & completion.

import { PHYSICS } from './config.js';
import { computeSlabTransform, mesaLocalToWorld, mesaUpSide, triggerMesaFlip } from './hingeFold.js';
import { clamp, lerpAngle } from './random.js';

function dist3(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function dist2(ax, az, bx, bz) {
  return Math.hypot(ax - bx, az - bz);
}

// Find walking support surface under (x, z) near reference height refY
export function sampleSupport(state, x, z, refY) {
  let best = null;

  // Check all 6 mesas: whichever face (top or belly) is currently upright
  for (let i = 0; i < state.world.mesas.length; i++) {
    const m = state.world.mesas[i];
    const flip = state.mesaState[i].flip;
    const d = dist2(x, z, m.center[0], m.center[2]);
    const tilt = Math.abs(Math.cos(flip * Math.PI));
    const effectiveR = m.radius * (0.35 + 0.63 * tilt);
    if (d <= effectiveR) {
      const side = mesaUpSide(flip);
      const localTop = side === 'top' ? m.topY : m.bellyY;
      const surfaceY = m.center[1] + Math.abs(localTop) * Math.max(0.28, tilt);
      if (refY >= surfaceY - 4.8 && (!best || surfaceY > best.y)) {
        best = { y: surfaceY, kind: 'mesa', mesaIndex: i, side };
      }
    }
  }

  // Check 6 inter-mesa flip-slab bridges (192 articulated slabs)
  for (let b = 0; b < state.world.bridges.length; b++) {
    const br = state.world.bridges[b];
    const ma = state.world.mesas[br.fromMesa];
    const mb = state.world.mesas[br.toMesa];
    const ax = ma.center[0] + br.startLocal[0];
    const az = ma.center[2] + br.startLocal[2];
    const bx = mb.center[0] + br.endLocal[0];
    const bz = mb.center[2] + br.endLocal[2];
    const dx = bx - ax;
    const dz = bz - az;
    const len2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / len2, 0, 1);
    const px = ax + dx * t;
    const pz = az + dz * t;
    const lateral = dist2(x, z, px, pz);
    if (lateral <= PHYSICS.slabWidth * 0.72) {
      const slot = Math.min(31, Math.floor(t * 32));
      const slab = state.world.slabs[b * 32 + slot];
      const tr = computeSlabTransform(state.world, state.mesaState, slab);
      const surfaceY = tr.pos[1] + tr.sy * 0.52;
      if (refY >= surfaceY - 3.6 && (!best || surfaceY > best.y)) {
        best = { y: surfaceY, kind: 'bridge', bridgeIndex: b, slot };
      }
    }
  }

  return best;
}

export function findNearestInteract(state) {
  const p = state.player.pos;
  let best = null;

  // Check 12 wind-hinges (only those on currently upright side or near rim during mid-flip)
  for (const h of state.world.hinges) {
    const flip = state.mesaState[h.mesaIndex].flip;
    const wp = mesaLocalToWorld(state.world.mesas[h.mesaIndex], flip, h.localPos);
    const d = dist3(p, wp);
    if (d < PHYSICS.interactRange) {
      const lit = state.hingesLit.has(h.id);
      if (!best || (!lit && best.lit) || d < best.dist) {
        best = { type: 'hinge', id: h.id, mesaIndex: h.mesaIndex, pos: wp, dist: d, lit };
      }
    }
  }

  // Check 24 sun-seeds
  for (const s of state.world.seeds) {
    if (state.seedsFound.has(s.id)) continue;
    const flip = state.mesaState[s.mesaIndex].flip;
    const wp = mesaLocalToWorld(state.world.mesas[s.mesaIndex], flip, s.localPos);
    const d = dist3(p, wp);
    if (d < PHYSICS.interactRange && (!best || d < best.dist)) {
      best = { type: 'seed', id: s.id, mesaIndex: s.mesaIndex, pos: wp, dist: d, lit: false };
    }
  }

  // Check glider boarding
  if (state.mode === 'FOOT') {
    const dg = dist3(p, state.glider.pos);
    if (dg < PHYSICS.gliderBoardRange && (!best || dg < best.dist - 0.8)) {
      best = { type: 'glider', id: 'glider', pos: [...state.glider.pos], dist: dg, lit: false };
    }
  }

  return best;
}

export function nearestMesaIndex(state) {
  const p = state.mode === 'GLIDER' ? state.glider.pos : state.player.pos;
  let idx = 0;
  let best = Infinity;
  for (let i = 0; i < state.world.mesas.length; i++) {
    const c = state.world.mesas[i].center;
    const d = dist3(p, c);
    if (d < best) {
      best = d;
      idx = i;
    }
  }
  return idx;
}

export function doInteract(state, audio) {
  const target = findNearestInteract(state);
  if (!target) return false;
  if (target.type === 'seed') {
    state.seedsFound.add(target.id);
    if (audio) audio.playSeed();
    checkCompletion(state, audio);
    return true;
  }
  if (target.type === 'hinge') {
    state.hingesLit.add(target.id);
    state.mesasVisited.add(target.mesaIndex);
    triggerMesaFlip(state, target.mesaIndex);
    if (audio) audio.playHinge();
    checkCompletion(state, audio);
    return true;
  }
  if (target.type === 'glider') {
    toggleGliderMode(state, audio);
    return true;
  }
  return false;
}

export function flipNearestMesa(state, audio) {
  const idx = nearestMesaIndex(state);
  const ok = triggerMesaFlip(state, idx);
  if (ok && audio) audio.playHinge();
  return ok;
}

export function callGlider(state, audio) {
  const p = state.player.pos;
  const f = state.player.yaw;
  state.glider.pos[0] = p[0] + Math.sin(f) * 3.8;
  state.glider.pos[2] = p[2] + Math.cos(f) * 3.8;
  const sup = sampleSupport(state, state.glider.pos[0], state.glider.pos[2], p[1] + 4);
  state.glider.pos[1] = (sup ? sup.y : p[1]) + 0.25;
  state.glider.yaw = f;
  state.glider.speed = 0;
  if (audio) audio.playChime();
}

export function toggleGliderMode(state, audio) {
  if (state.mode === 'FOOT') {
    state.mode = 'GLIDER';
    if (dist3(state.player.pos, state.glider.pos) > 10) callGlider(state, null);
    state.glider.pos[1] = Math.max(state.glider.pos[1], state.player.pos[1] + 2.8);
    state.glider.yaw = state.player.yaw;
    state.glider.speed = Math.max(PHYSICS.gliderBaseSpeed * 0.72, state.glider.speed);
    state.glider.thermal = Math.max(state.glider.thermal, 0.55);
    if (audio) audio.playGlideStart();
  } else {
    state.mode = 'FOOT';
    state.player.pos[0] = state.glider.pos[0];
    state.player.pos[2] = state.glider.pos[2];
    const sup = sampleSupport(state, state.player.pos[0], state.player.pos[2], state.glider.pos[1] + 2);
    state.player.pos[1] = sup ? sup.y : state.glider.pos[1] - 0.8;
    state.player.vy = 0;
    state.glider.speed = 0;
    if (audio) audio.playStep();
  }
}

export function checkCompletion(state, audio) {
  if (state.completed) return;
  if (state.hingesLit.size >= 12 && state.seedsFound.size >= 24) {
    state.completed = true;
    state.mood = 'DAWN';
    state.showAtlasCard = true;
    if (audio) audio.playVictory();
  }
}

export function stepPhysics(state, input, dt, audio) {
  const camYaw = state.camera.yaw;
  const fwdX = -Math.sin(camYaw);
  const fwdZ = -Math.cos(camYaw);
  const rightX = Math.cos(camYaw);
  const rightZ = -Math.sin(camYaw);

  const ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const iz = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
  const mag = Math.hypot(ix, iz);

  if (state.mode === 'FOOT') {
    const p = state.player;
    const speed = input.sprint ? PHYSICS.sprintSpeed : PHYSICS.walkSpeed;
    if (mag > 0.01) {
      const mx = (fwdX * iz + rightX * ix) / mag;
      const mz = (fwdZ * iz + rightZ * ix) / mag;
      p.pos[0] += mx * speed * dt;
      p.pos[2] += mz * speed * dt;
      p.yaw = lerpAngle(p.yaw, Math.atan2(mx, mz), clamp(dt * 12, 0, 1));
      p.speed = speed;
      p.walkPhase += dt * (input.sprint ? 12 : 8);
    } else {
      p.speed = Math.max(0, p.speed - 40 * dt);
    }

    if (p.grounded) p.coyote = 0.14;
    else p.coyote = Math.max(0, p.coyote - dt);

    if (input.jump && p.coyote > 0) {
      p.vy = PHYSICS.jumpSpeed;
      p.grounded = false;
      p.coyote = 0;
      if (audio) audio.playJump();
    }

    p.vy -= PHYSICS.gravity * dt;
    p.pos[1] += p.vy * dt;

    const sup = sampleSupport(state, p.pos[0], p.pos[2], p.pos[1] + 2.0);
    if (sup && p.vy <= 0 && p.pos[1] <= sup.y + 0.15) {
      p.pos[1] = sup.y;
      p.vy = 0;
      p.grounded = true;
      p.groundedClearance = 0;
      if (sup.kind === 'mesa') {
        state.mesasVisited.add(sup.mesaIndex);
        p.mesaIndex = sup.mesaIndex;
      }
    } else {
      p.grounded = false;
      p.groundedClearance = sup ? Math.max(0, p.pos[1] - sup.y) : 99;
    }

    // Gentle cloud-sea rescue back to last mesa
    if (p.pos[1] < PHYSICS.cloudFloorY) {
      const m = state.world.mesas[p.mesaIndex || 0];
      p.pos[0] = m.center[0];
      p.pos[1] = m.center[1] + m.topY + 2.0;
      p.pos[2] = m.center[2] + 6;
      p.vy = 0;
      p.grounded = true;
    }

    // Auto-collect sun-seeds walked right through
    for (const s of state.world.seeds) {
      if (state.seedsFound.has(s.id)) continue;
      const wp = mesaLocalToWorld(state.world.mesas[s.mesaIndex], state.mesaState[s.mesaIndex].flip, s.localPos);
      if (dist3(p.pos, wp) < PHYSICS.seedPickupRange) {
        state.seedsFound.add(s.id);
        if (audio) audio.playSeed();
        checkCompletion(state, audio);
      }
    }
  } else {
    // GLIDER flight mode
    const g = state.glider;
    if (ix !== 0) g.yaw -= ix * PHYSICS.gliderTurnRate * dt;
    const targetSpeed = input.sprint && g.thermal > 0.04
      ? PHYSICS.gliderBoostSpeed
      : PHYSICS.gliderBaseSpeed + (iz > 0 ? 5.5 : iz < 0 ? -7.0 : 0);
    g.speed += (targetSpeed - g.speed) * clamp(dt * 4, 0, 1);
    if (input.sprint && g.thermal > 0.04) g.thermal = Math.max(0, g.thermal - dt * 0.24);
    else g.thermal = Math.min(1, g.thermal + dt * 0.03);

    const climb = (input.jump ? 1 : 0) - (input.descend ? 1 : 0);
    g.vy += (climb * PHYSICS.gliderClimbRate - g.vy) * clamp(dt * 5, 0, 1);
    g.bank += (-ix * 0.42 - g.bank) * clamp(dt * 6, 0, 1);
    g.pitch += (climb * 0.24 - g.pitch) * clamp(dt * 5, 0, 1);

    g.pos[0] += Math.sin(g.yaw) * g.speed * dt;
    g.pos[2] += Math.cos(g.yaw) * g.speed * dt;
    g.pos[1] = clamp(g.pos[1] + g.vy * dt, -14, 96);

    // Keep player seated in glider
    state.player.pos[0] = g.pos[0];
    state.player.pos[1] = g.pos[1] + 0.45;
    state.player.pos[2] = g.pos[2];
    state.player.yaw = g.yaw;
    state.player.speed = g.speed;
    state.player.grounded = false;
    state.player.groundedClearance = 0;

    // Pass through any of 48 bronze ring-gates for thermal surge
    for (const gate of state.world.gates) {
      if (dist3(g.pos, gate.pos) < gate.radius + 1.8) {
        if (!state.gatesPassed.has(gate.id)) {
          state.gatesPassed.add(gate.id);
          g.thermal = 1.0;
          g.speed = Math.max(g.speed, 33);
          if (audio) audio.playGate();
        }
      }
    }

    // Track mesa visits while flying over
    for (let i = 0; i < state.world.mesas.length; i++) {
      const m = state.world.mesas[i];
      if (dist2(g.pos[0], g.pos[2], m.center[0], m.center[2]) < m.radius * 1.15) {
        state.mesasVisited.add(i);
      }
    }

    // Append golden wake trail points
    state.trailTimer += dt;
    if (state.trailTimer >= 0.04) {
      state.trailTimer = 0;
      const rightX2 = Math.cos(g.yaw);
      const rightZ2 = -Math.sin(g.yaw);
      state.trails.push({
        l: [g.pos[0] - rightX2 * 2.9, g.pos[1] + 0.6, g.pos[2] - rightZ2 * 2.9],
        r: [g.pos[0] + rightX2 * 2.9, g.pos[1] + 0.6, g.pos[2] + rightZ2 * 2.9],
        age: 0,
      });
      if (state.trails.length > 34) state.trails.shift();
    }
  }

  for (let i = state.trails.length - 1; i >= 0; i--) {
    state.trails[i].age += dt;
    if (state.trails[i].age > 1.8) state.trails.splice(i, 1);
  }
}
