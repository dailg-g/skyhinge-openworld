// North-up WORLD MAP radar & enlarged TAB sky-atlas map with spacious 2-row legend.

import { PALETTE } from './config.js';
import { isMesaFlipping, mesaUpSide } from './hingeFold.js';

function roundRect(ctx, x, y, w, h, r) {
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

export function drawWorldMap(ctx, state, rect, dark, enlarged = false) {
  const { x, y, w, h } = rect;
  const bg = dark ? 'rgba(18, 29, 49, 0.88)' : 'rgba(246, 238, 220, 0.88)';
  const fg = dark ? '#F6E8CC' : PALETTE.inkHex;
  const sub = dark ? 'rgba(198, 222, 214, 0.82)' : 'rgba(44, 30, 22, 0.72)';
  const border = dark ? 'rgba(242, 183, 5, 0.52)' : PALETTE.inkHex;

  ctx.save();
  roundRect(ctx, x, y, w, h, enlarged ? 16 : 12);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = enlarged ? 2.5 : 2;
  ctx.strokeStyle = border;
  ctx.stroke();

  // Header
  ctx.font = enlarged ? '800 18px "Segoe UI", sans-serif' : '800 12px "Segoe UI", sans-serif';
  ctx.fillStyle = fg;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(enlarged ? 'SKY ATLAS — NORTH UP' : 'WORLD MAP', x + 12, y + (enlarged ? 22 : 16));
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.terracottaHex;
  ctx.fillText('N ↑', x + w - 12, y + (enlarged ? 22 : 16));

  // Plot area (reserves generous room at bottom for 2-row legend!)
  const legendH = enlarged ? 56 : 44;
  const padTop = enlarged ? 38 : 28;
  const padX = enlarged ? 28 : 14;
  const mapX = x + padX;
  const mapY = y + padTop;
  const mapW = w - padX * 2;
  const mapH = h - padTop - legendH - 6;

  roundRect(ctx, mapX, mapY, mapW, mapH, 10);
  ctx.fillStyle = dark ? 'rgba(12, 20, 36, 0.65)' : 'rgba(198, 222, 214, 0.42)';
  ctx.fill();
  ctx.strokeStyle = dark ? 'rgba(95, 227, 194, 0.25)' : 'rgba(44, 30, 22, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const cx = mapX + mapW * 0.5;
  const cy = mapY + mapH * 0.5;
  const span = 212;
  const scale = Math.min(mapW, mapH) / span;
  const proj = (wx, wz) => [cx + wx * scale, cy + wz * scale];

  // Subtle compass crosshairs
  ctx.strokeStyle = dark ? 'rgba(255,255,255,0.08)' : 'rgba(44,30,22,0.10)';
  ctx.beginPath();
  ctx.moveTo(cx, mapY + 6);
  ctx.lineTo(cx, mapY + mapH - 6);
  ctx.moveTo(mapX + 6, cy);
  ctx.lineTo(mapX + mapW - 6, cy);
  ctx.stroke();

  // Inter-mesa bridges & atlas routes
  for (const br of state.world.bridges) {
    const a = state.world.mesas[br.fromMesa].center;
    const b = state.world.mesas[br.toMesa].center;
    const [ax, ay] = proj(a[0], a[2]);
    const [bx, by] = proj(b[0], b[2]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.strokeStyle = state.completed ? 'rgba(242,183,5,0.92)' : (dark ? 'rgba(198,222,214,0.34)' : 'rgba(44,30,22,0.30)');
    ctx.lineWidth = state.completed ? 3 : 2;
    ctx.stroke();
  }

  // Ring-gates (small subtle dots)
  for (const gt of state.world.gates) {
    const [gx, gy] = proj(gt.pos[0], gt.pos[2]);
    ctx.beginPath();
    ctx.arc(gx, gy, enlarged ? 2.8 : 1.7, 0, Math.PI * 2);
    ctx.fillStyle = gt.group === 'thermal' ? '#5FE3C2' : '#D9A73E';
    ctx.fill();
  }

  // 6 Dual-sided mesas
  for (let i = 0; i < state.world.mesas.length; i++) {
    const m = state.world.mesas[i];
    const [mx, my] = proj(m.center[0], m.center[2]);
    const flip = state.mesaState[i].flip;
    const flipping = isMesaFlipping(flip);
    const side = mesaUpSide(flip);
    const rad = Math.max(enlarged ? 15 : 8, m.radius * scale * 0.92);
    ctx.beginPath();
    ctx.arc(mx, my, rad, 0, Math.PI * 2);
    ctx.fillStyle = side === 'belly' ? '#28466E' : '#D45B3E';
    ctx.fill();
    ctx.lineWidth = flipping ? 2.6 : 1.6;
    ctx.strokeStyle = flipping ? '#F2B705' : (side === 'belly' ? '#5FE3C2' : '#2C1E16');
    ctx.stroke();

    if (enlarged) {
      ctx.font = '700 11px "Segoe UI", sans-serif';
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.fillText(m.short, mx, my + rad + 12);
    }
  }

  // 12 Wind-hinges
  for (const hg of state.world.hinges) {
    const m = state.world.mesas[hg.mesaIndex];
    const [hx, hy] = proj(m.center[0] + hg.localPos[0] * 0.9, m.center[2] + hg.localPos[2] * 0.9);
    const lit = state.hingesLit.has(hg.id);
    ctx.fillStyle = lit ? '#F2B705' : (hg.side === 'belly' ? '#5FE3C2' : '#F6E8CC');
    ctx.strokeStyle = '#2C1E16';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(hx - 2.5, hy - 2.5, 5, 5);
    ctx.fill();
    ctx.stroke();
  }

  // Uncollected sun-seeds
  for (const sd of state.world.seeds) {
    if (state.seedsFound.has(sd.id)) continue;
    const m = state.world.mesas[sd.mesaIndex];
    const [sx, sy] = proj(m.center[0] + sd.localPos[0] * 0.85, m.center[2] + sd.localPos[2] * 0.85);
    ctx.beginPath();
    ctx.arc(sx, sy, enlarged ? 3.2 : 1.9, 0, Math.PI * 2);
    ctx.fillStyle = '#F2B705';
    ctx.fill();
  }

  // Glider marker (diamond)
  {
    const [gx, gy] = proj(state.glider.pos[0], state.glider.pos[2]);
    ctx.save();
    ctx.translate(gx, gy);
    ctx.fillStyle = '#1E847F';
    ctx.strokeStyle = '#F6E8CC';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -4.5);
    ctx.lineTo(4, 0);
    ctx.lineTo(0, 4.5);
    ctx.lineTo(-4, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Player directional arrow
  {
    const [px, py] = proj(state.player.pos[0], state.player.pos[2]);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-state.player.yaw + Math.PI);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#2C1E16';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.6, 5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.6, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Spacious 2-row legend underneath map box (zero crowding / zero clipping)
  const row1 = [
    { label: 'TOP', color: '#D45B3E', shape: 'dot' },
    { label: 'BELLY', color: '#28466E', shape: 'dot' },
    { label: 'HINGE', color: '#F2B705', shape: 'sq' },
    { label: 'GLIDER', color: '#1E847F', shape: 'dia' },
  ];
  const row2 = [
    { label: 'SEED', color: '#F2B705', shape: 'dot' },
    { label: 'GATE', color: '#5FE3C2', shape: 'ring' },
    { label: 'MESA', color: '#8A7968', shape: 'hex' },
    { label: 'YOU', color: '#FFFFFF', shape: 'arr' },
  ];
  const legY0 = mapY + mapH + (enlarged ? 18 : 14);
  const legY1 = legY0 + (enlarged ? 22 : 17);
  const colW = (w - 18) / 4;
  ctx.font = enlarged ? '700 12px "Segoe UI", sans-serif' : '700 9.5px "Segoe UI", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  const drawRow = (items, ry) => {
    items.forEach((it, idx) => {
      const lx = x + 11 + idx * colW;
      ctx.save();
      ctx.translate(lx + 4, ry);
      ctx.fillStyle = it.color;
      ctx.strokeStyle = dark ? '#F6E8CC' : '#2C1E16';
      ctx.lineWidth = 1.1;
      if (it.shape === 'dot') {
        ctx.beginPath();
        ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (it.shape === 'sq') {
        ctx.fillRect(-3.4, -3.4, 6.8, 6.8);
        ctx.strokeRect(-3.4, -3.4, 6.8, 6.8);
      } else if (it.shape === 'dia') {
        ctx.beginPath();
        ctx.moveTo(0, -4.4);
        ctx.lineTo(4.0, 0);
        ctx.lineTo(0, 4.4);
        ctx.lineTo(-4.0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (it.shape === 'ring') {
        ctx.beginPath();
        ctx.arc(0, 0, 3.8, 0, Math.PI * 2);
        ctx.strokeStyle = it.color;
        ctx.lineWidth = 1.8;
        ctx.stroke();
      } else if (it.shape === 'hex') {
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          if (k === 0) ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
          else ctx.lineTo(Math.cos(a) * 4, Math.sin(a) * 4);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.moveTo(0, -4.6);
        ctx.lineTo(3.8, 3.8);
        ctx.lineTo(0, 1.8);
        ctx.lineTo(-3.8, 3.8);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = sub;
      ctx.fillText(it.label, lx + 12, ry + 0.5);
    });
  };

  drawRow(row1, legY0);
  drawRow(row2, legY1);
  ctx.restore();
}
