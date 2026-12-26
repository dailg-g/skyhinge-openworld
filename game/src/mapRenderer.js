// 18-mesa 3-ring north-up star-chart radar & enlarged TAB atlas map.

import { isMesaFlipping, mesaUpSide } from './hingeFold.js';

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

export function drawWorldMap(ctx, state, rect, enlarged = false) {
  const { x, y, w, h } = rect;
  ctx.save();
  rr(ctx, x, y, w, h, enlarged ? 16 : 12);
  ctx.fillStyle = 'rgba(11, 18, 32, 0.88)';
  ctx.fill();
  ctx.lineWidth = enlarged ? 2.2 : 1.5;
  ctx.strokeStyle = 'rgba(235, 184, 72, 0.72)';
  ctx.stroke();

  ctx.font = enlarged ? '800 17px "Segoe UI", sans-serif' : '800 11px "Segoe UI", sans-serif';
  ctx.fillStyle = '#F4E9D2';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(enlarged ? '18-MESA SKY ATLAS — NORTH UP' : 'ARCHIPELAGO RADAR', x + 12, y + (enlarged ? 22 : 15));
  ctx.textAlign = 'right';
  ctx.fillStyle = '#E05B38';
  ctx.fillText('N ↑', x + w - 12, y + (enlarged ? 22 : 15));

  const legH = enlarged ? 48 : 36;
  const padT = enlarged ? 38 : 26;
  const padX = enlarged ? 22 : 10;
  const mx = x + padX, my = y + padT, mw = w - padX * 2, mh = h - padT - legH - 6;

  rr(ctx, mx, my, mw, mh, 8);
  ctx.fillStyle = 'rgba(18, 30, 52, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(92, 235, 200, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  const cx = mx + mw * 0.5, cy = my + mh * 0.5;
  const scale = Math.min(mw, mh) / 364;
  const proj = (wx, wz) => [cx + wx * scale, cy + wz * scale];

  // Concentric radar rings
  ctx.strokeStyle = 'rgba(235, 184, 72, 0.14)';
  ctx.lineWidth = 1;
  for (const r of [84, 134, 168]) {
    ctx.beginPath(); ctx.arc(cx, cy, r * scale, 0, Math.PI * 2); ctx.stroke();
  }

  // 20 inter-mesa bridges
  for (const br of state.world.bridges) {
    const a = state.world.mesas[br.fromMesa].center;
    const b = state.world.mesas[br.toMesa].center;
    const [ax, ay] = proj(a[0], a[2]), [bx, by] = proj(b[0], b[2]);
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
    ctx.strokeStyle = state.completed ? 'rgba(244,185,36,0.88)' : (br.cross ? 'rgba(92,235,200,0.45)' : 'rgba(200,220,235,0.34)');
    ctx.lineWidth = br.cross ? (enlarged ? 2.2 : 1.4) : (enlarged ? 1.8 : 1.1);
    ctx.stroke();
  }

  // 128 gate micro-dots
  for (const gt of state.world.gates) {
    const [gx, gy] = proj(gt.pos[0], gt.pos[2]);
    ctx.fillStyle = gt.group === 'thermal' ? 'rgba(92,235,200,0.72)' : 'rgba(244,185,36,0.68)';
    ctx.fillRect(gx - 0.9, gy - 0.9, 1.8, 1.8);
  }

  // 18 tiered islands (size reflects radius, color shows TOP/BELLY/FLIPPING)
  for (let i = 0; i < state.world.mesas.length; i++) {
    const m = state.world.mesas[i];
    const [px, py] = proj(m.center[0], m.center[2]);
    const flip = state.mesaState[i].flip;
    const flipping = isMesaFlipping(flip);
    const belly = mesaUpSide(flip) === 'belly';
    const rad = Math.max(enlarged ? 6.5 : 3.2, m.radius * scale * 0.96);
    ctx.beginPath(); ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fillStyle = flipping ? '#F4B924' : (belly ? '#25B8A0' : '#E05B38');
    ctx.fill();
    ctx.lineWidth = flipping ? 2.0 : 1.1;
    ctx.strokeStyle = flipping ? '#FFFFFF' : (belly ? '#A8FFF0' : '#FFD4BE');
    ctx.stroke();
    if (enlarged && m.tier <= 2) {
      ctx.font = '700 9.5px "Segoe UI", sans-serif';
      ctx.fillStyle = '#F4E9D2'; ctx.textAlign = 'center';
      ctx.fillText(m.short, px, py + rad + 9);
    }
  }

  // Glider diamond
  const [gx, gy] = proj(state.glider.pos[0], state.glider.pos[2]);
  ctx.save(); ctx.translate(gx, gy);
  ctx.fillStyle = '#5CEBC8'; ctx.strokeStyle = '#0B1220'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, -4.2); ctx.lineTo(3.8, 0); ctx.lineTo(0, 4.2); ctx.lineTo(-3.8, 0); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();

  // Player arrow (~1.3x enlarged for clear heading legibility)
  const [px, py] = proj(state.player.pos[0], state.player.pos[2]);
  ctx.save(); ctx.translate(px, py); ctx.rotate(-state.player.yaw + Math.PI);
  ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#0B1220'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(0, -7.2); ctx.lineTo(5.0, 5.4); ctx.lineTo(0, 2.3); ctx.lineTo(-5.0, 5.4); ctx.closePath();
  ctx.fill(); ctx.stroke(); ctx.restore();

  // Clean 2-row legend
  const rows = [
    [['TOP', '#E05B38', 'c'], ['BELLY', '#25B8A0', 'c'], ['FLIP', '#F4B924', 'c']],
    [['GATE', '#F4B924', 's'], ['GLIDER', '#5CEBC8', 'd'], ['YOU', '#FFFFFF', 'a']],
  ];
  const ly0 = my + mh + (enlarged ? 15 : 12);
  const colW = (w - 18) / 3;
  ctx.font = enlarged ? '700 11px "Segoe UI", sans-serif' : '700 9px "Segoe UI", sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  rows.forEach((items, ri) => {
    const ry = ly0 + ri * (enlarged ? 19 : 15);
    items.forEach(([label, color, shape], idx) => {
      const lx = x + 12 + idx * colW;
      ctx.save(); ctx.translate(lx + 4, ry);
      ctx.fillStyle = color;
      if (shape === 'c') { ctx.beginPath(); ctx.arc(0, 0, 3.2, 0, Math.PI * 2); ctx.fill(); }
      else if (shape === 's') { ctx.fillRect(-2.5, -2.5, 5, 5); }
      else if (shape === 'd') { ctx.beginPath(); ctx.moveTo(0, -3.5); ctx.lineTo(3.2, 0); ctx.lineTo(0, 3.5); ctx.lineTo(-3.2, 0); ctx.closePath(); ctx.fill(); }
      else { ctx.beginPath(); ctx.moveTo(0, -3.8); ctx.lineTo(3, 3.2); ctx.lineTo(-3, 3.2); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = '#DCE6F2';
      ctx.fillText(label, lx + 12, ry + 0.5);
    });
  });
  ctx.restore();
}
