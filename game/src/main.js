// SKYHINGE entry module: game loop, state lifecycle, shot presets & read-only telemetry.

import { createAudio } from './audio.js';
import { createGLRenderer } from './glRenderer.js';
import { stepMesaFlips } from './hingeFold.js';
import { renderHUD } from './hudRenderer.js';
import { createInput } from './input.js';
import { callGlider, doInteract, flipNearestMesa, sampleSupport, stepPhysics, toggleGliderMode } from './physics.js';
import { clamp } from './random.js';
import { applyShotPreset } from './shots.js';
import { worldData } from './worldData.js';

function parseParams() {
  const sp = new URLSearchParams(window.location.search);
  const seed = Math.max(1, parseInt(sp.get('seed') || '1', 10) || 1);
  const shot = sp.get('shot') || '';
  return { seed, shot };
}

function createState(seed) {
  const world = worldData(seed);
  const m0 = world.mesas[0];
  const supY = m0.center[1] + m0.topY;
  return {
    seed,
    world,
    mood: 'MORNING',
    mode: 'FOOT',
    time: 0,
    frames: 0,
    shotId: '',
    frozen: false,
    completed: false,
    showAtlasCard: false,
    showAtlasRoutes: false,
    showBigMap: false,
    forcedPrompt: '',
    displaySpeed: null,
    focusMesaIndex: null,
    lastFlippedMesa: 0,
    mesaState: world.mesas.map(() => ({
      flip: 0,
      target: 0,
      animActive: false,
      animTime: 0,
      animFrom: 0,
      animTo: 0,
    })),
    hingesLit: new Set(),
    seedsFound: new Set(),
    gatesPassed: new Set(),
    mesasVisited: new Set([0]),
    trails: [],
    trailTimer: 0,
    player: {
      pos: [m0.center[0] - 4, supY, m0.center[2] + 12],
      yaw: Math.PI,
      vy: 0,
      speed: 0,
      walkPhase: 0,
      grounded: true,
      groundedClearance: 0,
      coyote: 0.14,
      mesaIndex: 0,
    },
    glider: {
      pos: [m0.center[0] + 9, supY + 0.25, m0.center[2] + 10],
      yaw: Math.PI * 0.9,
      vy: 0,
      speed: 0,
      bank: 0,
      pitch: 0,
      thermal: 0.72,
    },
    camera: {
      pos: [m0.center[0], supY + 14, m0.center[2] + 34],
      target: [m0.center[0], supY + 4, m0.center[2]],
      yaw: 0,
      pitch: 0.32,
      dist: 28,
      fov: (52 * Math.PI) / 180,
    },
  };
}

function updateFollowCamera(state, inp, dt) {
  if (state.frozen) return;
  const cam = state.camera;
  cam.yaw -= inp.orbitDX * 0.0055;
  cam.pitch = clamp(cam.pitch + inp.orbitDY * 0.0045, 0.08, 1.15);
  cam.dist = clamp(cam.dist + inp.wheelDelta * 0.025, 12, 74);

  const isGlide = state.mode === 'GLIDER';
  const focus = isGlide ? state.glider.pos : state.player.pos;
  const targetYaw = isGlide ? state.glider.yaw + Math.PI : cam.yaw;
  if (isGlide) cam.yaw += ((targetYaw - cam.yaw + Math.PI * 3) % (Math.PI * 2) - Math.PI) * clamp(dt * 2.8, 0, 1);

  const d = isGlide ? Math.max(17, cam.dist * 0.85) : cam.dist;
  const h = isGlide ? 6.5 : 3.5 + Math.sin(cam.pitch) * d;
  const r = isGlide ? d * 0.95 : Math.cos(cam.pitch) * d;

  const desired = [
    focus[0] + Math.sin(cam.yaw) * r,
    focus[1] + h,
    focus[2] + Math.cos(cam.yaw) * r,
  ];
  const desiredT = [focus[0], focus[1] + (isGlide ? 1.2 : 2.6), focus[2]];
  const k = clamp(dt * 7.5, 0, 1);
  for (let i = 0; i < 3; i++) {
    cam.pos[i] += (desired[i] - cam.pos[i]) * k;
    cam.target[i] += (desiredT[i] - cam.target[i]) * k;
  }
}

function bootstrap() {
  const glCanvas = document.getElementById('gl');
  const hudCanvas = document.getElementById('hud');
  const { seed: initialSeed, shot: initialShot } = parseParams();

  let state = createState(initialSeed);
  const audio = createAudio();
  const renderer = createGLRenderer(glCanvas, state.world);

  function resetWorld(nextSeed) {
    state = createState(nextSeed);
    renderer.rebuild(state.world);
    if (audio) audio.playChime();
  }

  const input = createInput(glCanvas, {
    onUserGesture: () => audio.unlock(),
    onInteract: () => {
      state.frozen = false;
      state.forcedPrompt = '';
      state.displaySpeed = null;
      doInteract(state, audio);
    },
    onFlip: () => {
      state.frozen = false;
      state.forcedPrompt = '';
      state.displaySpeed = null;
      flipNearestMesa(state, audio);
    },
    onToggleGlider: () => {
      state.frozen = false;
      state.forcedPrompt = '';
      state.displaySpeed = null;
      toggleGliderMode(state, audio);
    },
    onCallGlider: () => {
      state.frozen = false;
      state.forcedPrompt = '';
      callGlider(state, audio);
    },
    onToggleMap: () => {
      state.showBigMap = !state.showBigMap;
    },
    onReset: () => {
      resetWorld(state.seed + 1);
    },
    onEnter: () => {
      if (state.showAtlasCard) {
        state.showAtlasCard = false;
        state.frozen = false;
        state.mode = 'GLIDER';
        state.displaySpeed = null;
      }
    },
  });

  if (initialShot && ['hinge', 'glide', 'belly', 'atlas'].includes(initialShot)) {
    applyShotPreset(state, initialShot);
  } else {
    // Ensure initial player grounding check
    const sup = sampleSupport(state, state.player.pos[0], state.player.pos[2], state.player.pos[1] + 2);
    if (sup) state.player.pos[1] = sup.y;
  }

  function resize() {
    const w = Math.max(320, window.innerWidth || 1280);
    const h = Math.max(240, window.innerHeight || 720);
    if (glCanvas.width !== w || glCanvas.height !== h) {
      glCanvas.width = w;
      glCanvas.height = h;
      hudCanvas.width = w;
      hudCanvas.height = h;
    }
  }
  window.addEventListener('resize', resize);
  resize();

  // Read-only telemetry interface for inspection & automated E2E verification
  window.__SKYHINGE_DEBUG__ = Object.freeze({
    getTelemetry() {
      return {
        seed: state.seed,
        shotId: state.shotId,
        mood: state.mood,
        mode: state.mode,
        frozen: state.frozen,
        completed: state.completed,
        frames: state.frames,
        hingesLit: state.hingesLit.size,
        seedsFound: state.seedsFound.size,
        mesasVisited: state.mesasVisited.size,
        gatesPassed: state.gatesPassed.size,
        slabsCount: state.world.counts.slabs,
        terracesCount: state.world.counts.terraces,
        counts: { ...state.world.counts },
        flipState: state.mesaState.map((m) => Number(m.flip.toFixed(4))),
        speed: Number(state.player.speed.toFixed(3)),
        playerPos: state.player.pos.map((v) => Number(v.toFixed(3))),
        gliderPos: state.glider.pos.map((v) => Number(v.toFixed(3))),
        grounded: state.player.grounded,
        groundedClearance: Number(state.player.groundedClearance.toFixed(3)),
        camera: {
          pos: state.camera.pos.map((v) => Number(v.toFixed(2))),
          target: state.camera.target.map((v) => Number(v.toFixed(2))),
        },
      };
    },
  });

  let lastTs = performance.now();
  function frame(now) {
    const dt = clamp((now - lastTs) / 1000, 0.001, 0.05);
    lastTs = now;
    const inp = input.sample();
    const moving = inp.forward || inp.back || inp.left || inp.right || inp.jump || inp.orbitDX !== 0 || inp.orbitDY !== 0;

    if (!state.frozen) {
      state.time += dt;
      stepMesaFlips(state, dt);
      stepPhysics(state, inp, dt, audio);
      updateFollowCamera(state, inp, dt);
    } else if (moving && !initialShot) {
      state.frozen = false;
    } else {
      // Subtle ambient animation on frozen live frame is kept gentle; shots remain deterministic
      state.time = initialShot ? 0.35 : state.time + dt * 0.4;
    }

    renderer.render(state);
    renderHUD(hudCanvas, state);
    state.frames += 1;
    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
}

bootstrap();
