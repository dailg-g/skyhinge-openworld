// Procedural Web Audio soundscape (no external files, safe when muted or headless).

export function createAudio() {
  let ctx = null;
  let unlocked = false;

  function ensure() {
    if (unlocked) return ctx;
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    try {
      ctx = new AC();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      unlocked = true;
    } catch {
      ctx = null;
    }
    return ctx;
  }

  function tone(freq, dur, type = 'triangle', gainPeak = 0.08, endFreq = null) {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + dur);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  return {
    unlock: ensure,
    playStep: () => tone(120, 0.06, 'sine', 0.025, 70),
    playJump: () => tone(210, 0.14, 'triangle', 0.045, 410),
    playChime: () => tone(523.25, 0.28, 'sine', 0.05, 783.99),
    playSeed: () => {
      tone(587.33, 0.26, 'sine', 0.065, 880);
      setTimeout(() => tone(1046.5, 0.34, 'triangle', 0.045), 75);
    },
    playHinge: () => {
      tone(98, 0.65, 'sawtooth', 0.055, 62);
      tone(196, 0.85, 'triangle', 0.05, 293.66);
    },
    playGate: () => {
      tone(440, 0.24, 'triangle', 0.06, 659.25);
      setTimeout(() => tone(659.25, 0.32, 'sine', 0.05, 987.77), 55);
    },
    playGlideStart: () => tone(260, 0.36, 'sine', 0.05, 520),
    playVictory: () => {
      [261.63, 329.63, 392.0, 523.25, 659.25].forEach((f, i) => {
        setTimeout(() => tone(f, 0.85, 'triangle', 0.055), i * 110);
      });
    },
  };
}
