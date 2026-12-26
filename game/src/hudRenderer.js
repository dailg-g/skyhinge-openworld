// CORNERFOLD obsidian-brass flight-instrument HUD, dual-hemisphere flip compass,
// 18-mesa radar, cover masthead & atlas dossier with embedded cross-section diagram.

import { PHYSICS } from './config.js';
import { isMesaFlipping, mesaUpSide } from './hingeFold.js';
import { drawWorldMap } from './mapRenderer.js';
import { findNearestInteract, nearestMesaIndex } from './physics.js';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawPanel(ctx, x, y, w, h, r = 12) {
  rr(ctx, x, y, w, h, r);
  ctx.fillStyle = 'rgba(11, 18, 32, 0.88)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = 'rgba(235, 184, 72, 0.76)';
  ctx.stroke();
}

function drawCrossSectionDiagram(ctx, x, y, w, h) {
  rr(ctx, x, y, w, h, 10);
  ctx.fillStyle = 'rgba(18, 30, 52, 0.92)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(92, 235, 200, 0.38)';
  ctx.stroke();

  const cy = y + h * 0.50;
  // Left miniature island (SUNLIT TOP)
  const lx = x + 62;
  ctx.fillStyle = '#E05B38';
  ctx.fillRect(lx - 26, cy - 8, 52, 8);
  ctx.fillStyle = '#2A4E82';
  ctx.fillRect(lx - 24, cy, 48, 8);
  ctx.fillStyle = '#F4B924';
  ctx.fillRect(lx - 30, cy - 1.5, 60, 3);
  ctx.beginPath(); ctx.moveTo(lx - 10, cy - 8); ctx.lineTo(lx, cy - 22); ctx.lineTo(lx + 10, cy - 8); ctx.closePath();
  ctx.fillStyle = '#F4E9D2'; ctx.fill();
  // Right miniature island (JADE BELLY UP)
  const rx = x + w - 62;
  ctx.fillStyle = '#25B8A0';
  ctx.fillRect(rx - 26, cy - 8, 52, 8);
  ctx.fillStyle = '#9E3E28';
  ctx.fillRect(rx - 24, cy, 48, 8);
  ctx.fillStyle = '#F4B924';
  ctx.fillRect(rx - 30, cy - 1.5, 60, 3);
  ctx.beginPath(); ctx.moveTo(rx - 8, cy - 8); ctx.lineTo(rx, cy - 23); ctx.lineTo(rx + 8, cy - 8); ctx.closePath();
  ctx.fillStyle = '#5CEBC8'; ctx.fill();

  // Center 180° label + arrows
  ctx.font = '900 16px "Segoe UI", sans-serif';
  ctx.fillStyle = '#F4B924';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('⇄ 180° ⇄', x + w * 0.5, cy - 2);
  ctx.font = '800 9.5px "Segoe UI", sans-serif';
  ctx.fillStyle = '#FFD4BE';
  ctx.fillText('SUNLIT TOP', lx, y + h - 12);
  ctx.fillStyle = '#5CEBC8';
  ctx.fillText('JADE BELLY UP', rx, y + h - 12);
}

export function renderHUD(canvas, state) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  const c = state.world.counts;
  const statsLine = `${c.mesas} MESAS · ${c.hinges} HINGES · ${c.seeds} SEEDS · ${c.gates} GATES · ${c.slabs} SLABS · ${c.ruins.toLocaleString()} RUINS`;
  const pad = 14;
  const isCover = state.shotId === 'hinge';
  const topY = isCover ? 82 : 58;

  // 1. Floating 66px cover masthead OR full-unit top-center pill for shots 2/3 & live play
  if (isCover) {
    drawPanel(ctx, pad, 10, W - pad * 2, 66, 14);
    ctx.save();
    ctx.translate(42, 43);
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(14, 0); ctx.lineTo(0, 0); ctx.lineTo(-14, 0); ctx.closePath();
    ctx.fillStyle = '#E05B38'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(14, 0); ctx.lineTo(-14, 0); ctx.closePath();
    ctx.fillStyle = '#25B8A0'; ctx.fill();
    ctx.strokeStyle = '#F4B924'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(14, 0); ctx.lineTo(0, 16); ctx.lineTo(-14, 0); ctx.closePath(); ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = '900 36px "Segoe UI", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('SKYHINGE', 66, 46);
    ctx.font = '800 10px "Segoe UI", sans-serif';
    ctx.fillStyle = '#F4B924';
    ctx.fillText('FLIP ANY ISLAND 180° — SHADOWED UNDERWORLD BECOMES SUNLIT GROUND · BRIDGES TWIST LIVE', 67, 63);

    ctx.font = '800 11.5px "Segoe UI", sans-serif';
    const pw = Math.ceil(ctx.measureText(statsLine).width) + 28;
    const px = W - pad - 14 - pw, py = 27;
    rr(ctx, px, py, pw, 32, 16);
    ctx.fillStyle = 'rgba(18, 42, 52, 0.90)'; ctx.fill();
    ctx.lineWidth = 1.5; ctx.strokeStyle = '#5CEBC8'; ctx.stroke();
    ctx.fillStyle = '#5CEBC8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(statsLine, px + pw * 0.5, py + 16.5);
  } else if (!state.showAtlasCard) {
    const pillText = `SKYHINGE  |  ${statsLine}`;
    ctx.font = '800 11.5px "Segoe UI", sans-serif';
    const pw = Math.ceil(ctx.measureText(pillText).width) + 34;
    drawPanel(ctx, (W - pw) * 0.5, 11, pw, 34, 17);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('SKYHINGE', (W - pw) * 0.5 + 48, 28.5);
    ctx.fillStyle = '#5CEBC8';
    ctx.fillText(`|  ${statsLine}`, (W - pw) * 0.5 + pw * 0.5 + 32, 28.5);
  }

  // 2. Top-left counters with dark-trough proportional progress bars
  if (!state.showAtlasCard) {
    const lw = 216, lh = 132;
    drawPanel(ctx, pad, topY, lw, lh, 12);
    const items = [
      ['HINGES', `${state.hingesLit.size}/${c.hinges}`, state.hingesLit.size / c.hinges, '#F4B924'],
      ['SEEDS', `${state.seedsFound.size}/${c.seeds}`, state.seedsFound.size / c.seeds, '#E05B38'],
      ['MESAS', `${state.mesasVisited.size}/${c.mesas}`, state.mesasVisited.size / c.mesas, '#5CEBC8'],
      ['MODE', state.mode === 'GLIDER' ? 'GLIDER [V]' : 'FOOT [V]', null, state.mode === 'GLIDER' ? '#5CEBC8' : '#F4B924'],
    ];
    items.forEach(([label, val, ratio, col], i) => {
      const ry = topY + 20 + i * 29;
      ctx.font = '800 10.5px "Segoe UI", sans-serif';
      ctx.fillStyle = '#A8B8CE'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      ctx.fillText(label, pad + 14, ry);
      ctx.font = i === 3 ? '900 17px "Segoe UI", sans-serif' : '900 22px "Segoe UI", sans-serif';
      ctx.fillStyle = i === 3 ? col : '#FFFFFF'; ctx.textAlign = 'right';
      ctx.fillText(val, pad + lw - 14, ry);
      if (ratio !== null) {
        const bx = pad + 14, by = ry + 11.5, bw = lw - 28;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(bx, by, bw, 4);
        ctx.fillStyle = col;
        ctx.fillRect(bx, by, Math.max(4, bw * Math.min(1, ratio)), 4);
      }
    });
  }

  // 3. Top-right 18-mesa radar
  if (!state.showAtlasCard) {
    drawWorldMap(ctx, state, { x: W - 224 - pad, y: topY, w: 224, h: 196 }, false);
  }

  // 4. Right-side 18-MESA ARCHIPELAGO DOSSIER card (shot 4 / completion)
  if (state.showAtlasCard) {
    const cw = 336, ch = H - 44, cx = W - cw - 20, cy = 22;
    drawPanel(ctx, cx, cy, cw, ch, 16);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '800 11px "Segoe UI", sans-serif';
    ctx.fillStyle = '#5CEBC8';
    ctx.fillText('18-MESA ARCHIPELAGO DOSSIER', cx + cw * 0.5, cy + 28);
    ctx.font = '900 36px "Segoe UI", sans-serif';
    ctx.fillStyle = '#FFFFFF';
    ctx.fillText('SKYHINGE', cx + cw * 0.5, cy + 64);

    drawCrossSectionDiagram(ctx, cx + 18, cy + 88, cw - 36, 92);

    const rows = [
      ['FLOATING MESAS', `${c.mesas}`, '#E05B38'],
      ['WIND-HINGES LIT', `${state.hingesLit.size} / ${c.hinges}`, '#F4B924'],
      ['SUN-SEEDS FOUND', `${state.seedsFound.size} / ${c.seeds}`, '#F4B924'],
      ['BRONZE & THERMAL GATES', `${c.gates}`, '#5CEBC8'],
      ['ARTICULATED BRIDGE SLABS', `${c.slabs}`, '#5CEBC8'],
      ['BAKED ARCHIPELAGO RUINS', c.ruins.toLocaleString(), '#FFFFFF'],
    ];
    rows.forEach(([k, v, col], i) => {
      const sy = cy + 216 + i * 54;
      ctx.font = '800 10.5px "Segoe UI", sans-serif';
      ctx.fillStyle = '#A8B8CE'; ctx.textAlign = 'left';
      ctx.fillText(k, cx + 24, sy);
      ctx.font = '900 28px "Segoe UI", sans-serif';
      ctx.fillStyle = col; ctx.textAlign = 'right';
      ctx.fillText(v, cx + cw - 24, sy);
      ctx.fillStyle = 'rgba(235, 184, 72, 0.20)';
      ctx.fillRect(cx + 24, sy + 22, cw - 48, 1.2);
    });

    const b1y = cy + ch - 118;
    rr(ctx, cx + 22, b1y, cw - 44, 42, 10);
    ctx.fillStyle = '#E05B38'; ctx.fill();
    ctx.font = '800 14px "Segoe UI", sans-serif'; ctx.fillStyle = '#FFFFFF'; ctx.textAlign = 'center';
    ctx.fillText('KEEP FLYING  [ENTER]', cx + cw * 0.5, b1y + 21);
    const b2y = cy + ch - 66;
    rr(ctx, cx + 22, b2y, cw - 44, 40, 10);
    ctx.fillStyle = '#25B8A0'; ctx.fill();
    ctx.fillStyle = '#0B1220';
    ctx.fillText('NEXT SEED  [R]', cx + cw * 0.5, b2y + 20);
  }

  // 5. Bottom-right dual-hemisphere mechanical flip compass
  if (!state.showAtlasCard) {
    const rw = 374, rh = 122, rx = W - rw - pad, ry = H - rh - pad;
    drawPanel(ctx, rx, ry, rw, rh, 12);

    const mIdx = state.focusMesaIndex !== null && state.focusMesaIndex !== undefined ? state.focusMesaIndex : nearestMesaIndex(state);
    const ms = state.mesaState[mIdx];
    const flipDeg = Math.round(ms.flip * 180);
    const flipping = isMesaFlipping(ms.flip);
    const belly = mesaUpSide(ms.flip) === 'belly';
    const sideLabel = flipping ? `FLIP ${flipDeg}°` : (belly ? 'BELLY 180°' : 'TOP 0°');
    const knots = Math.round((state.displaySpeed !== null ? state.displaySpeed : state.player.speed) * PHYSICS.speedToKt);
    const altM = Math.round(1120 + (state.mode === 'GLIDER' ? state.glider.pos[1] : state.player.pos[1]) * 4.2);

    // Dual-hemisphere rotating compass disc (crimson TOP / emerald BELLY)
    const dx = rx + 52, dy = ry + 48, dr = 30;
    ctx.save(); ctx.translate(dx, dy); ctx.rotate(ms.flip * Math.PI);
    ctx.beginPath(); ctx.arc(0, 0, dr, Math.PI, 0, false); ctx.closePath();
    ctx.fillStyle = '#E05B38'; ctx.fill();
    ctx.beginPath(); ctx.arc(0, 0, dr, 0, Math.PI, false); ctx.closePath();
    ctx.fillStyle = '#25B8A0'; ctx.fill();
    ctx.lineWidth = 2.4; ctx.strokeStyle = '#F4B924';
    ctx.beginPath(); ctx.arc(0, 0, dr, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-dr, 0); ctx.lineTo(dr, 0); ctx.strokeStyle = '#0B1220'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.restore();
    ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.moveTo(dx, dy - dr - 6); ctx.lineTo(dx - 5, dy - dr + 1); ctx.lineTo(dx + 5, dy - dr + 1); ctx.closePath(); ctx.fill();

    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = '800 10.5px "Segoe UI", sans-serif'; ctx.fillStyle = '#A8B8CE';
    ctx.fillText(state.world.mesas[mIdx].short, rx + 96, ry + 24);
    ctx.font = '900 24px "Segoe UI", sans-serif';
    ctx.fillStyle = flipping ? '#F4B924' : (belly ? '#5CEBC8' : '#FFD4BE');
    ctx.fillText(sideLabel, rx + 96, ry + 50);

    ctx.textAlign = 'right';
    ctx.font = '900 22px "Segoe UI", sans-serif'; ctx.fillStyle = '#F4B924';
    ctx.fillText(`${knots} KT`, rx + rw - 14, ry + 28);
    ctx.font = '800 13px "Segoe UI", sans-serif'; ctx.fillStyle = '#5CEBC8';
    ctx.fillText(`ALT ${altM.toLocaleString()}M`, rx + rw - 14, ry + 54);

    // Thermal bar
    const bx = rx + 14, by = ry + 84, bw = rw - 28;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    rr(ctx, bx, by, bw, 7, 3.5); ctx.fill();
    rr(ctx, bx, by, Math.max(6, bw * state.glider.thermal), 7, 3.5);
    ctx.fillStyle = state.mode === 'GLIDER' ? '#5CEBC8' : '#F4B924'; ctx.fill();

    ctx.font = '800 10px "Segoe UI", sans-serif'; ctx.fillStyle = '#DCE6F2'; ctx.textAlign = 'center';
    ctx.fillText('[E] PULL · [F] FLIP · [V] GLIDE · [G] CALL · [TAB] MAP · [R] RESET', rx + rw * 0.5, ry + 106);
  }

  // 6. Contextual prompt (strictly suppressed when state.frozen === true!)
  if (!state.frozen && !state.showAtlasCard && state.mode === 'FOOT') {
    const near = findNearestInteract(state);
    const txt = near ? (near.type === 'hinge' ? (near.lit ? '[E] FLIP MESA' : '[E] PULL HINGE') : near.type === 'seed' ? '[E] TAKE SEED' : '[V] BOARD GLIDER') : '';
    if (txt) {
      const pw = Math.max(206, txt.length * 13 + 38), ph = 42, px = (W - pw) * 0.5, py = H - ph - 20;
      rr(ctx, px, py, pw, ph, 21);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.92)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = '#F4B924'; ctx.stroke();
      ctx.font = '900 16px "Segoe UI", sans-serif'; ctx.fillStyle = '#F4B924';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(txt, W * 0.5, py + ph * 0.5 + 1);
    }
  }

  if (state.showBigMap && !state.showAtlasCard) {
    drawWorldMap(ctx, state, { x: W * 0.5 - 300, y: H * 0.5 - 235, w: 600, h: 470 }, true);
  }
}
