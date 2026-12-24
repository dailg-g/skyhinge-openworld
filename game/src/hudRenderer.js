// Canvas 2D poster HUD, flip inclinometer, airspeed gauge, context prompt & atlas completion card.

import { PALETTE, PHYSICS, SKY_MOODS } from './config.js';
import { isMesaFlipping, mesaUpSide } from './hingeFold.js';
import { drawWorldMap } from './mapRenderer.js';
import { findNearestInteract, nearestMesaIndex } from './physics.js';

function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function renderHUD(canvas, state) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const mood = SKY_MOODS[state.mood] || SKY_MOODS.MORNING;
  const dark = mood.darkHud;
  const panelBg = dark ? 'rgba(18, 29, 49, 0.86)' : 'rgba(246, 238, 220, 0.86)';
  const ink = dark ? '#F6E8CC' : PALETTE.inkHex;
  const stroke = dark ? 'rgba(242, 183, 5, 0.50)' : PALETTE.inkHex;
  const muted = dark ? 'rgba(198, 222, 214, 0.78)' : 'rgba(44, 30, 22, 0.68)';

  const pad = 14;

  // 1. Top-center banner (compact crisp banner on cover so 3D island breathes freely)
  const isCover = state.shotId === 'hinge';
  if (isCover) {
    const bw = 468;
    const bh = 54;
    const bx = (W - bw) * 0.5;
    const by = 12;
    rrect(ctx, bx, by, bw, bh, 12);
    ctx.fillStyle = 'rgba(246, 238, 220, 0.90)';
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillStyle = PALETTE.inkHex;
    ctx.fillText('SKYHINGE', W * 0.5 - 122, by + 23);
    ctx.font = '800 9.5px "Segoe UI", sans-serif';
    ctx.fillStyle = PALETTE.terracottaHex;
    ctx.fillText('FLIP ANY ISLAND · BELLY BECOMES GROUND', W * 0.5 + 88, by + 21);
    ctx.font = '800 9.5px "Segoe UI", sans-serif';
    ctx.fillStyle = PALETTE.jadeHex;
    ctx.fillText('6 MESAS · 12 HINGES · 24 SEEDS · 48 GATES · 192 SLABS · 256 TERRACES', W * 0.5, by + 42);
  } else if (!state.showAtlasCard) {
    const bw = 326;
    const bh = 36;
    const bx = (W - bw) * 0.5;
    const by = 12;
    rrect(ctx, bx, by, bw, bh, 18);
    ctx.fillStyle = panelBg;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = stroke;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 17px "Segoe UI", sans-serif';
    ctx.fillStyle = ink;
    ctx.fillText('SKYHINGE', W * 0.5 - 64, by + bh * 0.5 + 1);
    ctx.font = '700 10.5px "Segoe UI", sans-serif';
    ctx.fillStyle = dark ? '#5FE3C2' : PALETTE.jadeHex;
    ctx.fillText('6 · 12 · 24 · 48 · 192 · 256', W * 0.5 + 54, by + bh * 0.5 + 1);
  }

  // 2. Top-left instrument counters (hidden on completion / atlas postcard!)
  if (!state.showAtlasCard) {
    const lw = 206;
    const lh = 118;
    rrect(ctx, pad, pad, lw, lh, 12);
    ctx.fillStyle = panelBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    const rows = [
      ['HINGES', `${state.hingesLit.size}/12`, '#F2B705'],
      ['SEEDS', `${state.seedsFound.size}/24`, PALETTE.terracottaHex],
      ['MESAS', `${state.mesasVisited.size}/6`, dark ? '#5FE3C2' : PALETTE.jadeHex],
      ['MODE', state.mode === 'GLIDER' ? 'GLIDER [V]' : 'FOOT [V]', dark ? '#5FE3C2' : PALETTE.cobaltHex],
    ];
    rows.forEach(([label, val, accent], i) => {
      const ry = pad + 21 + i * 25.5;
      ctx.font = '800 10.5px "Segoe UI", sans-serif';
      ctx.fillStyle = muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, pad + 12, ry);
      ctx.font = '900 18.5px "Segoe UI", sans-serif';
      ctx.fillStyle = i === 3 ? accent : ink;
      ctx.textAlign = 'right';
      ctx.fillText(val, pad + lw - 12, ry);
      if (i < 3) {
        ctx.fillStyle = accent;
        ctx.fillRect(pad + 12, ry + 10.5, lw - 24, 2);
      }
    });
  }

  // 3. Top-right WORLD MAP + spacious 2-row legend
  const mapW = 228;
  const mapH = 184;
  if (!state.showAtlasCard) {
    drawWorldMap(ctx, state, { x: W - mapW - pad, y: pad, w: mapW, h: mapH }, dark, false);
  }

  // 4. Right-side vertical postcard summary card on completion / atlas shot
  if (state.showAtlasCard) {
    const cw = 304;
    const ch = H - 84;
    const cx = W - cw - 30;
    const cy = 42;
    rrect(ctx, cx, cy, cw, ch, 18);
    ctx.fillStyle = 'rgba(246, 238, 220, 0.93)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = PALETTE.inkHex;
    ctx.stroke();

    // Inner brass frame
    rrect(ctx, cx + 10, cy + 10, cw - 20, ch - 20, 12);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#B88B28';
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 12px "Segoe UI", sans-serif';
    ctx.fillStyle = PALETTE.jadeHex;
    ctx.fillText('SKY ATLAS COMPLETE', cx + cw * 0.5, cy + 44);

    ctx.font = '900 42px "Segoe UI", sans-serif';
    ctx.fillStyle = PALETTE.inkHex;
    ctx.fillText('SKYHINGE', cx + cw * 0.5, cy + 92);

    ctx.font = '800 16px "Segoe UI", sans-serif';
    ctx.fillStyle = PALETTE.terracottaHex;
    ctx.fillText('BOTH SIDES LIT', cx + cw * 0.5, cy + 128);

    // Decorative gold divider
    ctx.fillStyle = '#F2B705';
    ctx.fillRect(cx + 42, cy + 154, cw - 84, 3);

    const stats = [
      ['MESAS SURVEYED', '6 / 6'],
      ['WIND-HINGES LIT', `${state.hingesLit.size} / 12`],
      ['SUN-SEEDS FOUND', `${state.seedsFound.size} / 24`],
      ['BRONZE RING-GATES', `${state.world.counts.gates}`],
      ['FLIP-SLAB BRIDGE', `${state.world.counts.slabs}`],
      ['TERRACE FEATURES', `${state.world.counts.terraces}`],
    ];
    stats.forEach(([k, v], i) => {
      const sy = cy + 196 + i * 52;
      ctx.font = '800 11px "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(44,30,22,0.68)';
      ctx.textAlign = 'left';
      ctx.fillText(k, cx + 30, sy);
      ctx.font = '900 26px "Segoe UI", sans-serif';
      ctx.fillStyle = i < 3 ? PALETTE.terracottaHex : PALETTE.cobaltHex;
      ctx.textAlign = 'right';
      ctx.fillText(v, cx + cw - 30, sy);
      ctx.fillStyle = 'rgba(44,30,22,0.12)';
      ctx.fillRect(cx + 30, sy + 20, cw - 60, 1.5);
    });

    // Buttons
    const b1y = cy + ch - 134;
    rrect(ctx, cx + 28, b1y, cw - 56, 44, 10);
    ctx.fillStyle = PALETTE.terracottaHex;
    ctx.fill();
    ctx.font = '800 14px "Segoe UI", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.fillText('KEEP FLYING  [ENTER]', cx + cw * 0.5, b1y + 22);

    const b2y = cy + ch - 78;
    rrect(ctx, cx + 28, b2y, cw - 56, 40, 10);
    ctx.fillStyle = PALETTE.cobaltHex;
    ctx.fill();
    ctx.fillStyle = '#F6E8CC';
    ctx.fillText('NEW SKY  [R]', cx + cw * 0.5, b2y + 20);
  }

  // 5. Bottom-right flip inclinometer & airspeed gauge
  if (!state.showAtlasCard) {
    const rw = 374;
    const rh = 116;
    const rx = W - rw - pad;
    const ry = H - rh - pad;
    rrect(ctx, rx, ry, rw, rh, 12);
    ctx.fillStyle = panelBg;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = stroke;
    ctx.stroke();

    const mIdx = state.focusMesaIndex !== undefined && state.focusMesaIndex !== null
      ? state.focusMesaIndex
      : nearestMesaIndex(state);
    const ms = state.mesaState[mIdx];
    const flipPct = Math.round(ms.flip * 100);
    const flipping = isMesaFlipping(ms.flip);
    const sideLabel = flipping ? `FLIP ${flipPct}%` : (mesaUpSide(ms.flip) === 'belly' ? 'BELLY' : 'TOP');
    const knots = Math.round((state.displaySpeed !== null ? state.displaySpeed : state.player.speed) * PHYSICS.speedToKt);

    // Semi-circular inclinometer dial
    const dialX = rx + 50;
    const dialY = ry + 50;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 26, Math.PI, 0, false);
    ctx.lineWidth = 5;
    ctx.strokeStyle = dark ? 'rgba(95,227,194,0.32)' : 'rgba(44,30,22,0.20)';
    ctx.stroke();

    const ang = Math.PI + ms.flip * Math.PI;
    ctx.beginPath();
    ctx.moveTo(dialX, dialY);
    ctx.lineTo(dialX + Math.cos(ang) * 24, dialY + Math.sin(ang) * 24);
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = flipping ? '#F2B705' : (mesaUpSide(ms.flip) === 'belly' ? '#5FE3C2' : PALETTE.terracottaHex);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(dialX, dialY, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();

    // Text readouts
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = '800 10.5px "Segoe UI", sans-serif';
    ctx.fillStyle = muted;
    ctx.fillText(state.world.mesas[mIdx].short, rx + 92, ry + 25);

    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillStyle = flipping ? '#F2B705' : (mesaUpSide(ms.flip) === 'belly' ? (dark ? '#5FE3C2' : PALETTE.jadeHex) : ink);
    ctx.fillText(sideLabel, rx + 92, ry + 50);

    ctx.font = '900 19px "Segoe UI", sans-serif';
    ctx.fillStyle = PALETTE.terracottaHex;
    ctx.textAlign = 'right';
    ctx.fillText(`${knots} KT`, rx + rw - 14, ry + 26);

    // Thermal bar
    const barX = rx + 14;
    const barY = ry + 73;
    const barW = rw - 28;
    rrect(ctx, barX, barY, barW, 8, 4);
    ctx.fillStyle = dark ? 'rgba(255,255,255,0.14)' : 'rgba(44,30,22,0.16)';
    ctx.fill();
    rrect(ctx, barX, barY, Math.max(4, barW * state.glider.thermal), 8, 4);
    ctx.fillStyle = state.mode === 'GLIDER' ? '#5FE3C2' : '#F2B705';
    ctx.fill();

    ctx.font = '800 10.5px "Segoe UI", sans-serif';
    ctx.fillStyle = dark ? 'rgba(246, 232, 204, 0.88)' : PALETTE.inkHex;
    ctx.textAlign = 'center';
    ctx.fillText('[E] PULL · [F] FLIP · [V] GLIDE · [G] CALL · [TAB] MAP · [R] RESET', rx + rw * 0.5, ry + 98);
  }

  // 6. Bottom-center contextual action prompt button
  const promptText = state.showAtlasCard ? '' : (state.forcedPrompt || (() => {
    if (state.mode !== 'FOOT') return '';
    const near = findNearestInteract(state);
    if (!near) return '';
    if (near.type === 'hinge') return near.lit ? '[E] FLIP MESA' : '[E] PULL HINGE';
    if (near.type === 'seed') return '[E] TAKE SEED';
    if (near.type === 'glider') return '[V] BOARD GLIDER';
    return '';
  })());

  if (promptText) {
    const pw = Math.max(216, promptText.length * 14 + 44);
    const ph = 44;
    const px = (W - pw) * 0.5;
    const py = H - ph - 22;
    rrect(ctx, px, py, pw, ph, 22);
    ctx.fillStyle = '#F2B705';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = PALETTE.inkHex;
    ctx.stroke();
    ctx.font = '900 17px "Segoe UI", sans-serif';
    ctx.fillStyle = PALETTE.inkHex;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(promptText, W * 0.5, py + ph * 0.5 + 1);
  }

  // 7. Enlarged TAB map overlay
  if (state.showBigMap && !state.showAtlasCard) {
    drawWorldMap(ctx, state, { x: W * 0.5 - 280, y: H * 0.5 - 220, w: 560, h: 440 }, dark, true);
  }
}
