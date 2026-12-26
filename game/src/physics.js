// Locomotion (FOOT + Origami Thermal GLIDER), dynamic 18-mesa grounding & completion.

import { PHYSICS } from './config.js';
import { computeSlabTransform, mesaLocalToWorld, mesaUpSide, triggerMesaFlip } from './hingeFold.js';
import { clamp, lerpAngle } from './random.js';

const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

export function sampleSupport(state, x, z, refY) {
  let best = null;
  for (let i = 0; i < state.world.mesas.length; i++) {
    const m = state.world.mesas[i];
    const flip = state.mesaState[i].flip;
    const tilt = Math.abs(Math.cos(flip * Math.PI));
    if (dist2(x, z, m.center[0], m.center[2]) <= m.radius * (0.36 + 0.62 * tilt)) {
      const side = mesaUpSide(flip);
      const surfY = m.center[1] + Math.abs(side === 'top' ? m.topY : m.bellyY) * Math.max(0.28, tilt);
      if (refY >= surfY - 5.2 && (!best || surfY > best.y)) best = { y: surfY, kind: 'mesa', mesaIndex: i, side };
    }
  }
  let slabOff = 0;
  for (let b = 0; b < state.world.bridges.length; b++) {
    const br = state.world.bridges[b];
    const nSlabs = br.slabCount;
    const ma = state.world.mesas[br.fromMesa];
    const mb = state.world.mesas[br.toMesa];
    const ax = ma.center[0] + br.startLocal[0], az = ma.center[2] + br.startLocal[2];
    const bx = mb.center[0] + br.endLocal[0], bz = mb.center[2] + br.endLocal[2];
    const dx = bx - ax, dz = bz - az;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    if (dist2(x, z, ax + dx * t, az + dz * t) <= PHYSICS.slabWidth * 0.78) {
      const slot = Math.min(nSlabs - 1, Math.floor(t * nSlabs));
      const tr = computeSlabTransform(state.world, state.mesaState, state.world.slabs[slabOff + slot]);
      const surfY = tr.pos[1] + tr.sy * 0.52;
      if (refY >= surfY - 4.0 && (!best || surfY > best.y)) best = { y: surfY, kind: 'bridge', bridgeIndex: b, slot };
    }
    slabOff += nSlabs;
  }
  return best;
}

export function findNearestInteract(state) {
  const p = state.player.pos;
  let best = null;
  for (const h of state.world.hinges) {
    const wp = mesaLocalToWorld(state.world.mesas[h.mesaIndex], state.mesaState[h.mesaIndex].flip, h.localPos);
    const d = dist3(p, wp);
    if (d < PHYSICS.interactRange) {
      const lit = state.hingesLit.has(h.id);
      if (!best || (!lit && best.lit) || d < best.dist) best = { type: 'hinge', id: h.id, mesaIndex: h.mesaIndex, pos: wp, dist: d, lit };
    }
  }
  for (const s of state.world.seeds) {
    if (state.seedsFound.has(s.id)) continue;
    const wp = mesaLocalToWorld(state.world.mesas[s.mesaIndex], state.mesaState[s.mesaIndex].flip, s.localPos);
    const d = dist3(p, wp);
    if (d < PHYSICS.interactRange && (!best || d < best.dist)) best = { type: 'seed', id: s.id, mesaIndex: s.mesaIndex, pos: wp, dist: d, lit: false };
  }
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
  let idx = 0, best = Infinity;
  for (let i = 0; i < state.world.mesas.length; i++) {
    const d = dist3(p, state.world.mesas[i].center);
    if (d < best) { best = d; idx = i; }
  }
  return idx;
}

export function checkCompletion(state, audio) {
  if (state.completed) return;
  const c = state.world.counts;
  if (state.hingesLit.size >= c.hinges && state.seedsFound.size >= c.seeds) {
    state.completed = true;
    state.mood = 'DAWN';
    state.showAtlasCard = true;
    if (audio) audio.playVictory();
  }
}

export function doInteract(state, audio) {
  const t = findNearestInteract(state);
  if (!t) return false;
  if (t.type === 'seed') {
    state.seedsFound.add(t.id);
    if (audio) audio.playSeed();
    checkCompletion(state, audio);
    return true;
  }
  if (t.type === 'hinge') {
    state.hingesLit.add(t.id);
    state.mesasVisited.add(t.mesaIndex);
    triggerMesaFlip(state, t.mesaIndex);
    if (audio) audio.playHinge();
    checkCompletion(state, audio);
    return true;
  }
  if (t.type === 'glider') { toggleGliderMode(state, audio); return true; }
  return false;
}

export function flipNearestMesa(state, audio) {
  const ok = triggerMesaFlip(state, nearestMesaIndex(state));
  if (ok && audio) audio.playHinge();
  return ok;
}

export function callGlider(state, audio) {
  const p = state.player.pos, f = state.player.yaw;
  state.glider.pos[0] = p[0] + Math.sin(f) * 3.8;
  state.glider.pos[2] = p[2] + Math.cos(f) * 3.8;
  const sup = sampleSupport(state, state.glider.pos[0], state.glider.pos[2], p[1] + 4);
  state.glider.pos[1] = (sup ? sup.y : p[1]) + 0.30;
  state.glider.yaw = f;
  state.glider.speed = 0;
  if (audio) audio.playChime();
}

export function toggleGliderMode(state, audio) {
  if (state.mode === 'FOOT') {
    state.mode = 'GLIDER';
    if (dist3(state.player.pos, state.glider.pos) > 12) callGlider(state, null);
    state.glider.pos[1] = Math.max(state.glider.pos[1], state.player.pos[1] + 3.0);
    state.glider.yaw = state.player.yaw;
    state.glider.speed = Math.max(PHYSICS.gliderBaseSpeed * 0.78, state.glider.speed);
    state.glider.thermal = Math.max(state.glider.thermal, 0.62);
    if (audio) audio.playGlideStart();
  } else {
    state.mode = 'FOOT';
    state.player.pos[0] = state.glider.pos[0];
    state.player.pos[2] = state.glider.pos[2];
    const sup = sampleSupport(state, state.player.pos[0], state.player.pos[2], state.glider.pos[1] + 3);
    state.player.pos[1] = sup ? sup.y : state.glider.pos[1] - 0.8;
    state.player.vy = 0;
    state.glider.speed = 0;
    if (audio) audio.playStep();
  }
}

export function stepPhysics(state, input, dt, audio) {
  const cy = state.camera.yaw;
  const fx = -Math.sin(cy), fz = -Math.cos(cy);
  const rx = Math.cos(cy), rz = -Math.sin(cy);
  const ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const iz = (input.forward ? 1 : 0) - (input.back ? 1 : 0);
  const mag = Math.hypot(ix, iz);

  if (state.mode === 'FOOT') {
    const p = state.player;
    const speed = input.sprint ? PHYSICS.sprintSpeed : PHYSICS.walkSpeed;
    if (mag > 0.01) {
      const mx = (fx * iz + rx * ix) / mag;
      const mz = (fz * iz + rz * ix) / mag;
      p.pos[0] += mx * speed * dt;
      p.pos[2] += mz * speed * dt;
      p.yaw = lerpAngle(p.yaw, Math.atan2(mx, mz), clamp(dt * 12, 0, 1));
      p.speed = speed;
      p.walkPhase += dt * (input.sprint ? 12 : 8);
    } else {
      p.speed = Math.max(0, p.speed - 42 * dt);
    }
    p.coyote = p.grounded ? 0.14 : Math.max(0, p.coyote - dt);
    if (input.jump && p.coyote > 0) {
      p.vy = PHYSICS.jumpSpeed; p.grounded = false; p.coyote = 0;
      if (audio) audio.playJump();
    }
    p.vy -= PHYSICS.gravity * dt;
    p.pos[1] += p.vy * dt;
    const sup = sampleSupport(state, p.pos[0], p.pos[2], p.pos[1] + 2.2);
    if (sup && p.vy <= 0 && p.pos[1] <= sup.y + 0.18) {
      p.pos[1] = sup.y; p.vy = 0; p.grounded = true; p.groundedClearance = 0;
      if (sup.kind === 'mesa') { state.mesasVisited.add(sup.mesaIndex); p.mesaIndex = sup.mesaIndex; }
    } else {
      p.grounded = false;
      p.groundedClearance = sup ? Math.max(0, p.pos[1] - sup.y) : 99;
    }
    if (p.pos[1] < PHYSICS.cloudFloorY) {
      const m = state.world.mesas[p.mesaIndex || 0];
      p.pos = [m.center[0], m.center[1] + m.topY + 2.0, m.center[2] + 6];
      p.vy = 0; p.grounded = true;
    }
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
    const g = state.glider;
    if (ix !== 0) g.yaw -= ix * PHYSICS.gliderTurnRate * dt;
    const targetSpeed = input.sprint && g.thermal > 0.04
      ? PHYSICS.gliderBoostSpeed
      : PHYSICS.gliderBaseSpeed + (iz > 0 ? 7 : iz < 0 ? -8 : 0);
    g.speed += (targetSpeed - g.speed) * clamp(dt * 4, 0, 1);
    g.thermal = input.sprint && g.thermal > 0.04
      ? Math.max(0, g.thermal - dt * 0.22)
      : Math.min(1, g.thermal + dt * 0.04);
    const climb = (input.jump ? 1 : 0) - (input.descend ? 1 : 0);
    g.vy += (climb * PHYSICS.gliderClimbRate - g.vy) * clamp(dt * 5, 0, 1);
    g.bank += (-ix * 0.44 - g.bank) * clamp(dt * 6, 0, 1);
    g.pitch += (climb * 0.24 - g.pitch) * clamp(dt * 5, 0, 1);
    g.pos[0] += Math.sin(g.yaw) * g.speed * dt;
    g.pos[2] += Math.cos(g.yaw) * g.speed * dt;
    g.pos[1] = clamp(g.pos[1] + g.vy * dt, -22, 112);
    state.player.pos = [g.pos[0], g.pos[1] + 0.45, g.pos[2]];
    state.player.yaw = g.yaw;
    state.player.speed = g.speed;
    state.player.grounded = false;
    state.player.groundedClearance = 0;

    for (const gate of state.world.gates) {
      if (dist3(g.pos, gate.pos) < gate.radius + 2.0 && !state.gatesPassed.has(gate.id)) {
        state.gatesPassed.add(gate.id);
        g.thermal = 1.0;
        g.speed = Math.max(g.speed, 44);
        if (audio) audio.playGate();
      }
    }
    for (let i = 0; i < state.world.mesas.length; i++) {
      const m = state.world.mesas[i];
      if (dist2(g.pos[0], g.pos[2], m.center[0], m.center[2]) < m.radius * 1.15) state.mesasVisited.add(i);
    }
    state.trailTimer += dt;
    if (state.trailTimer >= 0.036) {
      state.trailTimer = 0;
      const rx2 = Math.cos(g.yaw), rz2 = -Math.sin(g.yaw);
      state.trails.push({
        l: [g.pos[0] - rx2 * 3.8, g.pos[1] + 0.72, g.pos[2] - rz2 * 3.8],
        r: [g.pos[0] + rx2 * 3.8, g.pos[1] + 0.72, g.pos[2] + rz2 * 3.8],
        age: 0,
      });
      if (state.trails.length > 36) state.trails.shift();
    }
  }
  for (let i = state.trails.length - 1; i >= 0; i--) {
    state.trails[i].age += dt;
    if (state.trails[i].age > 1.8) state.trails.splice(i, 1);
  }
}
