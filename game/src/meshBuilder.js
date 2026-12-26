// Procedural V4.2 geometry builder: rugged 14-gon dual-sided mesas with baked ruins,
// non-conical obsidian/jade belly sanctuaries, crisp low-poly gates, and selective outline smoothing.

import { PALETTE } from './config.js';
import { v3Cross, v3Norm, v3Sub } from './random.js';

export const shade = (c, k) => [
  Math.min(1, Math.max(0, c[0] * k)),
  Math.min(1, Math.max(0, c[1] * k)),
  Math.min(1, Math.max(0, c[2] * k)),
];

const qKey = (x, y, z) => `${Math.round(x * 80)},${Math.round(y * 80)},${Math.round(z * 80)}`;

export class MeshBuilder {
  constructor() { this.pos = []; this.col = []; this.nrm = []; this.emi = []; this.out = []; }

  tri(a, b, c, color, emi = 0, outline = 1) {
    const n = v3Norm(v3Cross(v3Sub(b, a), v3Sub(c, a)));
    for (const v of [a, b, c]) {
      this.pos.push(v[0], v[1], v[2]);
      this.nrm.push(n[0], n[1], n[2]);
      this.col.push(color[0], color[1], color[2]);
      this.emi.push(emi);
      this.out.push(outline);
    }
  }

  quad(a, b, c, d, color, emi = 0, outline = 1) {
    this.tri(a, b, c, color, emi, outline);
    this.tri(a, c, d, color, emi, outline);
  }

  box(cx, cy, cz, sx, sy, sz, color, emi = 0, outline = 1, rotY = 0) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const cs = Math.cos(rotY), sn = Math.sin(rotY);
    const p = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    const v = [
      p(-hx, -hy, -hz), p(hx, -hy, -hz), p(hx, -hy, hz), p(-hx, -hy, hz),
      p(-hx, hy, -hz), p(hx, hy, -hz), p(hx, hy, hz), p(-hx, hy, hz),
    ];
    this.quad(v[4], v[7], v[6], v[5], color, emi, outline);
    this.quad(v[0], v[1], v[2], v[3], shade(color, 0.78), emi, outline);
    this.quad(v[3], v[2], v[6], v[7], shade(color, 0.95), emi, outline);
    this.quad(v[1], v[0], v[4], v[5], shade(color, 0.87), emi, outline);
    this.quad(v[2], v[1], v[5], v[6], shade(color, 0.91), emi, outline);
    this.quad(v[0], v[3], v[7], v[4], shade(color, 0.84), emi, outline);
  }

  prism(cx, y0, y1, rBot, rTop, segs, color, emi = 0, outline = 1, rot = 0, botCol = null, rim = null) {
    if (y1 < y0) { [y0, y1] = [y1, y0]; [rBot, rTop] = [rTop, rBot]; }
    const top = [], bot = [], cBot = botCol ?? shade(color, 0.85);
    for (let i = 0; i < segs; i++) {
      const a = rot + (i / segs) * Math.PI * 2;
      const rm = rim ? rim[i % rim.length] : 1;
      const ca = Math.cos(a) * rm, sa = Math.sin(a) * rm;
      bot.push([cx[0] + ca * rBot, y0, cx[1] + sa * rBot]);
      top.push([cx[0] + ca * rTop, y1, cx[1] + sa * rTop]);
    }
    const cT = [cx[0], y1, cx[1]], cB = [cx[0], y0, cx[1]];
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      // Outward CCW winding verified against +radial normal
      this.quad(bot[j], bot[i], top[i], top[j], shade(cBot, i % 2 ? 0.93 : 1.0), emi, outline);
      if (rTop > 0.001) this.tri(cT, top[j], top[i], color, emi, outline);
      if (rBot > 0.001) this.tri(cB, bot[i], bot[j], shade(cBot, 0.78), emi, outline);
    }
  }

  cone(cx, y0, y1, rad, segs, color, emi = 0, outline = 1, rot = 0) {
    const down = y1 < y0;
    const apex = [cx[0], y1, cx[1]], base = [cx[0], y0, cx[1]], ring = [];
    for (let i = 0; i < segs; i++) {
      const a = rot + (i / segs) * Math.PI * 2;
      ring.push([cx[0] + Math.cos(a) * rad, y0, cx[1] + Math.sin(a) * rad]);
    }
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const col = shade(color, i % 2 ? 0.91 : 1.0);
      if (down) {
        this.tri(ring[i], ring[j], apex, col, emi, outline);
        this.tri(base, ring[j], ring[i], shade(color, 0.80), emi, outline);
      } else {
        this.tri(ring[j], ring[i], apex, col, emi, outline);
        this.tri(base, ring[i], ring[j], shade(color, 0.78), emi, outline);
      }
    }
  }

  torus(cx, cy, cz, majorR, minorR, segMaj, segMin, color, emi = 0, outline = 1, plane = 'xz') {
    const pt = (u, v) => {
      const cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v), sv = Math.sin(v);
      const r = majorR + minorR * cv;
      if (plane === 'xy') return [cx + r * cu, cy + r * su, cz + minorR * sv];
      if (plane === 'yz') return [cx + minorR * sv, cy + r * cu, cz + r * su];
      return [cx + r * cu, cy + minorR * sv, cz + r * su];
    };
    for (let i = 0; i < segMaj; i++) {
      const u0 = (i / segMaj) * Math.PI * 2, u1 = ((i + 1) / segMaj) * Math.PI * 2;
      for (let j = 0; j < segMin; j++) {
        const v0 = (j / segMin) * Math.PI * 2, v1 = ((j + 1) / segMin) * Math.PI * 2;
        const a = pt(u0, v0), b = pt(u1, v0), c = pt(u1, v1), d = pt(u0, v1);
        const col = shade(color, j % 2 ? 0.91 : 1.0);
        if (plane === 'xz') this.quad(b, a, d, c, col, emi, outline);
        else this.quad(a, b, c, d, col, emi, outline);
      }
    }
  }

  octa(cx, cy, cz, rx, ry, rz, color, emi = 0, outline = 1) {
    const top = [cx, cy + ry, cz], bot = [cx, cy - ry, cz];
    const e = [cx + rx, cy, cz], w = [cx - rx, cy, cz], n = [cx, cy, cz - rz], s = [cx, cy, cz + rz];
    this.tri(top, s, e, shade(color, 1.06), emi, outline);
    this.tri(top, e, n, color, emi, outline);
    this.tri(top, n, w, shade(color, 0.93), emi, outline);
    this.tri(top, w, s, color, emi, outline);
    this.tri(bot, e, s, shade(color, 0.80), emi, outline);
    this.tri(bot, n, e, shade(color, 0.74), emi, outline);
    this.tri(bot, w, n, shade(color, 0.80), emi, outline);
    this.tri(bot, s, w, shade(color, 0.84), emi, outline);
  }

  arch(cx, cy, cz, span, h, thick, depth, color, yaw = 0, emi = 0, out = 1) {
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const tr = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    const half = span * 0.5;
    this.box(...tr(-half + thick * 0.5, h * 0.42, 0), thick, h * 0.84, depth, color, emi, out, yaw);
    this.box(...tr(half - thick * 0.5, h * 0.42, 0), thick, h * 0.84, depth, color, emi, out, yaw);
    this.box(...tr(0, h * 0.90, 0), span + 0.25, thick * 0.9, depth * 1.12, shade(color, 1.06), emi, out, yaw);
  }

  obelisk(cx, cy, cz, dirY, h, rad, col, tipCol, emi = 0.2, out = 1) {
    const y0 = dirY > 0 ? cy : cy - h * 0.78;
    const y1 = dirY > 0 ? cy + h * 0.78 : cy;
    this.prism([cx, cz], y0, y1, dirY > 0 ? rad : rad * 0.45, dirY > 0 ? rad * 0.45 : rad, 4, col, emi * 0.5, out, 0.4);
    if (dirY > 0) this.cone([cx, cz], y1, cy + h, rad * 0.48, 4, tipCol, emi, out, 0.4);
    else this.cone([cx, cz], y0, cy - h, rad * 0.48, 4, tipCol, emi, out, 0.4);
  }

  build() {
    const vCount = this.pos.length / 3;
    const smNrm = new Float32Array(this.nrm);
    // Performance rule: smooth normals ONLY for outline === 1 vertices!
    const avg = new Map();
    let hasOut = false;
    for (let i = 0; i < vCount; i++) {
      if (this.out[i] <= 0.5) continue;
      hasOut = true;
      const k = qKey(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      let acc = avg.get(k);
      if (!acc) { acc = [0, 0, 0]; avg.set(k, acc); }
      acc[0] += this.nrm[i * 3]; acc[1] += this.nrm[i * 3 + 1]; acc[2] += this.nrm[i * 3 + 2];
    }
    if (hasOut) {
      for (let i = 0; i < vCount; i++) {
        if (this.out[i] <= 0.5) continue;
        const acc = avg.get(qKey(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]));
        const l = Math.hypot(acc[0], acc[1], acc[2]) || 1;
        smNrm[i * 3] = acc[0] / l; smNrm[i * 3 + 1] = acc[1] / l; smNrm[i * 3 + 2] = acc[2] / l;
      }
    }
    return {
      positions: new Float32Array(this.pos),
      normals: new Float32Array(this.nrm),
      smoothNormals: smNrm,
      colors: new Float32Array(this.col),
      emissive: new Float32Array(this.emi),
      outline: new Float32Array(this.out),
      count: vCount,
    };
  }
}

// Bake static ruin prop directly into its parent mesa hull (outline = 0 for fast build & 18 draw calls!)
function bakeRuin(b, ruin) {
  const [x, y, z] = ruin.localPos;
  const s = ruin.scale;
  const dir = ruin.side === 'belly' ? -1 : 1;
  const yaw = ruin.yaw;
  const k = ruin.kind;
  if (k === 'house') {
    b.box(x, y + 0.85 * s * dir, z, 1.75 * s, 1.7 * s, 1.45 * s, PALETTE.ivory, 0, 0, yaw);
    b.cone([x, z], y + 1.65 * s * dir, y + 2.85 * s * dir, 1.4 * s, 4, PALETTE.terracotta, 0, 0, yaw + 0.78);
  } else if (k === 'arch') {
    const col = dir > 0 ? PALETTE.sandstone : PALETTE.obsidian;
    b.arch(x, dir > 0 ? y - 0.1 : y - 2.3 * s, z, 2.2 * s, 2.4 * s, 0.44 * s, 0.62 * s, col, yaw, dir > 0 ? 0 : 0.18, 0);
  } else if (k === 'banner') {
    b.box(x, y + 1.7 * s * dir, z, 0.16 * s, 3.5 * s, 0.16 * s, PALETTE.brassDark, 0, 0, yaw);
    b.box(x + Math.cos(yaw) * 0.55 * s, y + 2.65 * s * dir, z - Math.sin(yaw) * 0.55 * s, 1.05 * s, 0.68 * s, 0.12 * s, dir > 0 ? PALETTE.mustard : PALETTE.crystal, 0.32, 0, yaw);
  } else if (k === 'pine') {
    b.box(x, y + 0.45 * s * dir, z, 0.28 * s, 0.95 * s, 0.28 * s, PALETTE.cliffDark, 0, 0);
    b.cone([x, z], y + 0.85 * s * dir, y + 2.45 * s * dir, 1.08 * s, 5, PALETTE.pine, 0, 0);
    b.cone([x, z], y + 1.75 * s * dir, y + 3.35 * s * dir, 0.78 * s, 5, PALETTE.pineLight, 0, 0);
  } else if (k === 'obelisk') {
    b.obelisk(x, y, z, dir, 3.6 * s, 0.52 * s, dir > 0 ? PALETTE.ochre : PALETTE.cobaltDeep, dir > 0 ? PALETTE.mustard : PALETTE.crystal, dir > 0 ? 0.30 : 0.62, 0);
  } else if (k === 'lantern') {
    b.box(x, y + 1.0 * s * dir, z, 0.22 * s, 2.0 * s, 0.22 * s, PALETTE.brassDark, 0.05, 0);
    b.octa(x, y + 2.2 * s * dir, z, 0.38 * s, 0.46 * s, 0.38 * s, dir > 0 ? PALETTE.mustard : PALETTE.crystal, 0.88, 0);
  } else if (k === 'tower') {
    b.prism([x, z], y, y + 3.2 * s * dir, 0.95 * s, 0.72 * s, 6, PALETTE.sandstone, 0, 0, yaw);
    b.cone([x, z], y + 3.2 * s * dir, y + 4.4 * s * dir, 0.86 * s, 6, PALETTE.terracottaDeep, 0, 0, yaw);
  } else if (k === 'pillar') {
    b.prism([x, z], y + 0.1 * dir, y + 2.9 * s * dir, 0.44 * s, 0.38 * s, 6, PALETTE.cobalt, 0.14, 0, yaw);
    b.box(x, y + 2.95 * s * dir, z, 1.0 * s, 0.32 * s, 1.0 * s, PALETTE.jadeLight, 0.48, 0, yaw);
  } else if (k === 'crystal') {
    b.obelisk(x, y, z, dir, 2.9 * s, 0.48 * s, PALETTE.crystal, PALETTE.crystalViolet, 0.72, 0);
  } else {
    b.prism([x, z], y, y + 1.05 * s * dir, 0.28 * s, 0.20 * s, 5, PALETTE.indigoRock, 0.12, 0);
    b.prism([x, z], y + 1.0 * s * dir, y + 1.65 * s * dir, 0.96 * s, 0.36 * s, 6, PALETTE.crystalViolet, 0.56, 0);
  }
}

export function buildMesaHullMesh(mesa, mesaRuins = []) {
  const b = new MeshBuilder();
  const r = mesa.radius, rim = mesa.rim;

  // Rugged 14-gon non-saucer dual-sided hull + stepped cliff buttresses
  b.prism([0, 0], 0.0, mesa.topY, r * 1.04, r * 0.96, 14, PALETTE.sandstone, 0, 1, 0.08, PALETTE.cliffRock, rim);
  b.prism([0, 0], mesa.topY - 0.55, mesa.topY + 0.05, r * 0.99, r * 0.92, 14, PALETTE.terracotta, 0, 1, 0.08, PALETTE.terracottaDeep, rim);
  b.prism([0, 0], mesa.topY, mesa.topY + 0.14, r * 0.70, r * 0.66, 12, PALETTE.ivory, 0, 0, 0.12, PALETTE.sandDeep);

  // Obsidian-cobalt layered cliff belly (rich blue-violet, zero dead black!)
  b.prism([0, 0], mesa.bellyY, 0.0, r * 0.95, r * 1.04, 14, PALETTE.obsidian, 0.10, 1, 0.08, PALETTE.cobaltDeep, rim);
  b.prism([0, 0], mesa.bellyY - 0.10, mesa.bellyY + 0.58, r * 0.92, r * 0.98, 14, PALETTE.cobalt, 0.14, 1, 0.08, PALETTE.indigoRock, rim);
  b.torus(0, mesa.bellyY - 0.05, 0, r * 0.90, 0.24, 18, 4, PALETTE.crystal, 0.58, 0, 'xz');
  b.prism([0, 0], mesa.bellyY - 0.16, mesa.bellyY + 0.02, r * 0.66, r * 0.60, 10, PALETTE.jadeLight, 0.36, 0, 0.15, PALETTE.cobalt);

  // Peripheral jagged cliff crags breaking any disc silhouette
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + mesa.index * 0.4;
    const rad = r * (0.94 + (i % 3) * 0.045) * rim[i % rim.length];
    const h = 1.6 + (i % 3) * 1.25;
    b.box(Math.cos(a) * rad, -h * 0.18, Math.sin(a) * rad, 3.0 + (i % 2) * 1.4, h, 2.4, i % 2 ? PALETTE.cliffRock : PALETTE.indigoRock, i % 2 ? 0 : 0.08, 0, -a);
  }

  // Equatorial brass double hinge ring + gear teeth + twin trunnions
  b.torus(0, 0.55, 0, r * 1.09, 0.48, 22, 5, PALETTE.brass, 0.10, 1, 'xz');
  b.torus(0, -0.55, 0, r * 1.09, 0.48, 22, 5, PALETTE.brassDark, 0.05, 1, 'xz');
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    b.box(Math.cos(a) * (r * 1.15), 0, Math.sin(a) * (r * 1.15), 1.35, 1.48, 0.96, i % 2 ? PALETTE.brass : PALETTE.mustard, i % 3 === 0 ? 0.18 : 0, 0, -a);
  }
  const ax = mesa.axis[0], az = mesa.axis[2];
  for (const sgn of [-1, 1]) {
    b.box(ax * sgn * (r * 1.18), 0, az * sgn * (r * 1.18), 3.6, 2.3, 2.3, PALETTE.brass, 0.14, 1, -mesa.axisAngle);
    b.octa(ax * sgn * (r * 1.31), 0, az * sgn * (r * 1.31), 1.0, 1.0, 1.0, PALETTE.mustard, 0.55, 1);
  }

  // Delicate warm-gold & jade levitation pips hugging Tier 1 equatorial rings (clean hero silhouette, zero dark speckles!)
  if (mesa.tier === 1) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + mesa.index * 0.52;
      const sr = r * 1.135;
      const sy = (i % 2 === 0 ? 1 : -1) * 1.65;
      b.octa(Math.cos(a) * sr, sy, Math.sin(a) * sr, 0.36, 0.52, 0.36, i % 2 ? PALETTE.jadeLight : PALETTE.mustard, 0.62, 0);
    }
  }

  const ts = mesa.tier === 1 ? 1.0 : mesa.tier === 2 ? 0.78 : 0.64;
  buildHeroTop(b, mesa.kind, mesa.topY, ts);
  buildHeroBelly(b, mesa.kind, mesa.bellyY, ts);

  // Subtle biome edge accents (flags on mill, glowing spillways on aqueduct, floating crystal pips on spire)
  if (mesa.kind === 'mill') {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57 + 0.5;
      const fx = Math.cos(a) * (r * 0.84), fz = Math.sin(a) * (r * 0.84);
      b.box(fx, mesa.topY + 2.6, fz, 0.22, 5.2, 0.22, PALETTE.brassDark, 0, 0);
      b.box(fx + 0.9, mesa.topY + 4.3, fz, 1.7, 0.95, 0.14, PALETTE.terracotta, 0.22, 0);
    }
  } else if (mesa.kind === 'aqueduct') {
    for (const sgn of [-1, 1]) {
      b.box(sgn * r * 0.86, mesa.topY + 0.25, 0, 3.2, 0.5, 3.6, PALETTE.crystal, 0.68, 0);
    }
  } else if (mesa.kind === 'spire') {
    for (let i = 0; i < 3; i++) {
      const a = i * 2.09 + 0.8;
      b.octa(Math.cos(a) * (r * 0.62), mesa.topY + 6.5 + i * 1.6, Math.sin(a) * (r * 0.62), 0.75, 1.4, 0.75, PALETTE.crystal, 0.82, 0);
    }
  }

  for (const rn of mesaRuins) bakeRuin(b, rn);
  return b.build();
}

function buildHeroTop(b, kind, y, s) {
  if (kind === 'citadel') {
    b.box(0, y + 1.8 * s, 0, 12.2 * s, 3.6 * s, 12.2 * s, PALETTE.ochre);
    b.box(0, y + 3.7 * s, 0, 13.0 * s, 0.7 * s, 13.0 * s, PALETTE.terracotta);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.box(sx * 5.6 * s, y + 3.9 * s, sz * 5.6 * s, 2.7 * s, 6.8 * s, 2.7 * s, PALETTE.sandstone);
      b.cone([sx * 5.6 * s, sz * 5.6 * s], y + 7.2 * s, y + 10.2 * s, 2.15 * s, 4, PALETTE.terracotta, 0, 1, 0.785);
    }
    b.box(0, y + 7.8 * s, 0, 5.4 * s, 9.6 * s, 5.4 * s, PALETTE.ochre);
    b.box(0, y + 12.7 * s, 0, 6.0 * s, 0.9 * s, 6.0 * s, PALETTE.brass, 0.14);
    b.box(0, y + 14.0 * s, 0, 3.8 * s, 2.8 * s, 3.8 * s, PALETTE.ivory);
    b.cone([0, 0], y + 15.4 * s, y + 20.0 * s, 2.9 * s, 4, PALETTE.terracottaDeep, 0, 1, 0.785);
    b.box(0, y + 21.0 * s, 0, 0.3 * s, 3.2 * s, 0.3 * s, PALETTE.brass);
    b.box(1.15 * s, y + 21.8 * s, 0, 2.1 * s, 1.0 * s, 0.2 * s, PALETTE.mustard, 0.35);
  } else if (kind === 'aqueduct') {
    for (let i = -2; i <= 2; i++) {
      b.box(i * 3.8 * s, y + 3.6 * s, 0, 1.5 * s, 7.2 * s, 3.2 * s, PALETTE.sandstone);
      if (i < 2) {
        b.box((i * 3.8 + 1.9) * s, y + 6.6 * s, 0, 3.2 * s, 1.3 * s, 2.8 * s, PALETTE.jade);
        b.box((i * 3.8 + 1.9) * s, y + 3.4 * s, 0, 3.2 * s, 0.9 * s, 2.5 * s, PALETTE.sandDeep);
      }
    }
    b.box(0, y + 7.6 * s, 0, 18.2 * s, 1.1 * s, 3.5 * s, PALETTE.jadeLight, 0.16);
    b.box(0, y + 8.2 * s, 0, 16.8 * s, 0.45 * s, 2.1 * s, PALETTE.crystal, 0.55, 0);
    for (const sgn of [-1, 1]) {
      b.box(sgn * 8.6 * s, y + 5.7 * s, 0, 3.2 * s, 11.4 * s, 4.4 * s, PALETTE.ochre);
      b.cone([sgn * 8.6 * s, 0], y + 11.3 * s, y + 14.9 * s, 2.7 * s, 4, PALETTE.jade, 0, 1, 0.785);
    }
  } else if (kind === 'observatory') {
    b.prism([0, 0], y, y + 5.8 * s, 6.2 * s, 5.4 * s, 8, PALETTE.sandstone);
    b.torus(0, y + 5.9 * s, 0, 5.5 * s, 0.52 * s, 14, 4, PALETTE.brass, 0.12);
    b.prism([0, 0], y + 5.9 * s, y + 9.6 * s, 5.3 * s, 3.9 * s, 8, PALETTE.cobalt);
    b.prism([0, 0], y + 9.6 * s, y + 12.1 * s, 3.9 * s, 1.2 * s, 8, PALETTE.cobaltDeep);
    b.cone([0, 0], y + 12.1 * s, y + 14.8 * s, 1.2 * s, 8, PALETTE.brass, 0.24);
    b.box(2.8 * s, y + 10.2 * s, 2.6 * s, 1.5 * s, 1.5 * s, 7.6 * s, PALETTE.brass, 0.16, 1, -0.48);
    b.octa(4.6 * s, y + 10.2 * s, 5.9 * s, 0.7 * s, 0.7 * s, 0.35 * s, PALETTE.crystal, 0.80, 0);
  } else if (kind === 'mill') {
    b.prism([0, 0], y, y + 11.2 * s, 4.8 * s, 2.9 * s, 8, PALETTE.terracotta, 0, 1, 0.2, PALETTE.terracottaDeep);
    b.torus(0, y + 4.8 * s, 0, 4.2 * s, 0.34 * s, 12, 4, PALETTE.brass);
    b.cone([0, 0], y + 11.1 * s, y + 14.8 * s, 3.6 * s, 8, PALETTE.roofSlate);
    b.box(5.4 * s, y + 2.6 * s, -1.8 * s, 4.6 * s, 5.4 * s, 4.4 * s, PALETTE.sandstone);
    b.box(5.4 * s, y + 5.5 * s, -1.8 * s, 5.0 * s, 1.0 * s, 4.9 * s, PALETTE.ochre);
  } else if (kind === 'orrery') {
    b.prism([0, 0], y, y + 2.4 * s, 7.4 * s, 6.2 * s, 8, PALETTE.sandstone);
    b.prism([0, 0], y + 2.4 * s, y + 3.2 * s, 6.4 * s, 5.6 * s, 8, PALETTE.brass, 0.16);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.785;
      b.box(Math.cos(a) * 5.2 * s, y + 4.6 * s, Math.sin(a) * 5.2 * s, 1.2 * s, 4.0 * s, 1.2 * s, PALETTE.brassDark);
      b.octa(Math.cos(a) * 5.2 * s, y + 7.2 * s, Math.sin(a) * 5.2 * s, 0.72 * s, 1.0 * s, 0.72 * s, PALETTE.mustard, 0.65);
    }
    b.box(0, y + 5.4 * s, 0, 2.0 * s, 5.0 * s, 2.0 * s, PALETTE.brass);
  } else if (kind === 'bastion' || kind === 'watch' || kind === 'beacon') {
    b.prism([0, 0], y, y + 4.0 * s, 5.8 * s, 5.0 * s, 6, PALETTE.ochre);
    b.box(0, y + 7.5 * s, 0, 3.6 * s, 7.2 * s, 3.6 * s, kind === 'beacon' ? PALETTE.cobalt : PALETTE.sandstone);
    b.torus(0, y + 11.4 * s, 0, 2.6 * s, 0.35 * s, 12, 4, PALETTE.brass, 0.25);
    b.octa(0, y + 13.8 * s, 0, 1.3 * s, 2.0 * s, 1.3 * s, kind === 'beacon' ? PALETTE.crystal : PALETTE.mustard, 0.85);
  } else if (kind === 'cloister') {
    b.prism([0, 0], y, y + 2.6 * s, 6.4 * s, 5.6 * s, 8, PALETTE.sandstone);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.arch(Math.cos(a) * 4.4 * s, y + 2.4 * s, Math.sin(a) * 4.4 * s, 3.6 * s, 4.4 * s, 0.7 * s, 1.0 * s, PALETTE.ivory, -a + 1.57);
    }
    b.obelisk(0, y + 2.4 * s, 0, 1, 9.2 * s, 1.4 * s, PALETTE.jade, PALETTE.mustard, 0.35);
  } else {
    // Quartz Spire top: sculpted crystal towers + flying arches
    b.prism([0, 0], y, y + 3.2 * s, 5.2 * s, 4.1 * s, 6, PALETTE.sandstone, 0, 1, 0.15, PALETTE.ochre);
    b.obelisk(0, y + 2.8 * s, 0, 1, 13.8 * s, 2.8 * s, PALETTE.quartz, PALETTE.quartzWarm, 0.24);
    for (const [sx, sz, h, rad] of [[3.8, 2.1, 9.8, 1.6], [-3.6, 2.6, 11.0, 1.7], [2.4, -3.9, 8.6, 1.4], [-2.9, -3.4, 8.2, 1.5]]) {
      b.obelisk(sx * s, y, sz * s, 1, h * s, rad * s, PALETTE.quartzWarm, PALETTE.terracotta, 0.22);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.arch(Math.cos(a) * 4.4 * s, y, Math.sin(a) * 4.4 * s, 4.8 * s, 5.6 * s, 0.88 * s, 1.2 * s, PALETTE.sandstone, -a + 1.57);
    }
  }
}

// Multi-tier sapphire-obsidian stepped altar + glowing jade colonnade + floating brass rune rings
// + faceted crystal obelisk + emerald spring spire (ZERO giant plastic cones!)
function buildHeroBelly(b, kind, y, s) {
  // 3 stepped sapphire-obsidian terraces extending along -Y with luminous jade step bands
  b.prism([0, 0], y - 1.5 * s, y + 0.1, 9.2 * s, 10.2 * s, 8, PALETTE.obsidian, 0.28, 1, 0.2, PALETTE.cobaltDeep);
  b.torus(0, y - 1.52 * s, 0, 9.6 * s, 0.20 * s, 16, 4, PALETTE.crystal, 0.80, 0, 'xz');
  b.prism([0, 0], y - 2.9 * s, y - 1.5 * s, 7.2 * s, 8.2 * s, 8, PALETTE.cobalt, 0.34, 1, 0.2, PALETTE.indigoRock);
  b.torus(0, y - 2.92 * s, 0, 7.6 * s, 0.18 * s, 16, 4, PALETTE.jadeLight, 0.78, 0, 'xz');
  b.prism([0, 0], y - 4.1 * s, y - 2.9 * s, 5.0 * s, 6.0 * s, 8, PALETTE.jadeLight, 0.56, 1, 0.2, PALETTE.cobalt);

  // Glowing emerald colonnade arcade ring
  const colN = kind === 'spire' || kind === 'citadel' ? 6 : 4;
  for (let i = 0; i < colN; i++) {
    const a = (i / colN) * Math.PI * 2 + 0.26;
    const cx = Math.cos(a) * 6.4 * s, cz = Math.sin(a) * 6.4 * s;
    b.prism([cx, cz], y - 9.2 * s, y - 2.6 * s, 0.62 * s, 0.85 * s, 6, PALETTE.indigoRock, 0.38, 0);
    b.box(cx, y - 9.5 * s, cz, 1.55 * s, 0.56 * s, 1.55 * s, PALETTE.crystal, 0.82, 0, -a);
    b.arch(Math.cos(a + Math.PI / colN) * 6.0 * s, y - 8.6 * s, Math.sin(a + Math.PI / colN) * 6.0 * s, 4.4 * s, 5.6 * s, 0.55 * s, 0.72 * s, PALETTE.cobalt, -(a + Math.PI / colN) + 1.57, 0.36, 0);
  }

  // Central emerald spring column + faceted luminous crystal obelisk
  const coreH = (kind === 'spire' ? 16.5 : kind === 'citadel' ? 15.2 : 13.4) * s;
  b.prism([0, 0], y - coreH * 0.45, y - 3.6 * s, 2.3 * s, 2.8 * s, 6, PALETTE.cobalt, 0.42);
  b.obelisk(0, y - 3.6 * s, 0, -1, coreH - 3.6 * s, 2.15 * s, PALETTE.crystal, PALETTE.crystalViolet, 0.88);

  // Non-intersecting waist brass rune ring (r=4.1*s clears colonnade at r=6.0-6.4!) + hovering crown halo above spire apex
  b.torus(0, y - 7.8 * s, 0, 4.1 * s, 0.30 * s, 18, 4, PALETTE.brass, 0.45, 0, 'xz');
  b.torus(0, y - 7.8 * s, 0, 4.1 * s, 0.13 * s, 18, 4, PALETTE.mustard, 0.88, 0, 'xz');
  b.torus(0, y - (coreH + 1.0) * s, 0, 2.5 * s, 0.20 * s, 16, 4, PALETTE.crystal, 0.84, 0, 'xz');
  b.torus(0, y - (coreH + 2.2) * s, 0, 1.45 * s, 0.14 * s, 12, 4, PALETTE.mustard, 0.90, 0, 'xz');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.octa(Math.cos(a) * 4.55 * s, y - 7.8 * s, Math.sin(a) * 4.55 * s, 0.38 * s, 0.52 * s, 0.38 * s, PALETTE.mustard, 0.88, 0);
  }
}

export function buildMillRotorMesh() {
  const b = new MeshBuilder();
  b.box(0, 0, 0, 1.2, 1.2, 1.8, PALETTE.brass);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2, cs = Math.cos(a), sn = Math.sin(a);
    b.tri([0, 0, 0.6], [cs * 8.2, sn * 8.2, 0.6], [cs * 7.8 - sn * 2.1, sn * 7.8 + cs * 2.1, 0.85], PALETTE.sail, 0.12);
    b.tri([0, 0, 0.6], [cs * 7.8 - sn * 2.1, sn * 7.8 + cs * 2.1, 0.85], [cs * 1.4 - sn * 1.4, sn * 1.4 + cs * 1.4, 0.65], PALETTE.terracotta, 0.08);
  }
  return b.build();
}

export function buildOrreryRingsMesh() {
  const b = new MeshBuilder();
  b.octa(0, 0, 0, 1.5, 1.5, 1.5, PALETTE.mustard, 0.88);
  b.torus(0, 0, 0, 4.2, 0.30, 14, 4, PALETTE.brass, 0.30, 0, 'xy');
  b.torus(0, 0, 0, 3.3, 0.24, 12, 4, PALETTE.mustard, 0.45, 0, 'yz');
  b.torus(0, 0, 0, 5.1, 0.22, 14, 4, PALETTE.crystal, 0.62, 0, 'xz');
  return b.build();
}

export function buildSlabMesh() {
  const b = new MeshBuilder();
  b.box(0, 0, 0, 1.0, 1.0, 1.0, shade(PALETTE.cliffRock, 0.96), 0, 0);
  b.box(0, 0.50, 0, 0.86, 0.14, 0.82, shade(PALETTE.sandDeep, 0.96), 0, 0);
  b.box(-0.50, 0.06, 0, 0.09, 0.84, 0.46, PALETTE.brassDark, 0.10, 0);
  b.box(0.50, 0.06, 0, 0.09, 0.84, 0.46, PALETTE.brassDark, 0.10, 0);
  return b.build();
}

export function buildAbutmentMesh() {
  const b = new MeshBuilder();
  b.box(0, -1.05, 0, 6.2, 2.75, 4.4, shade(PALETTE.sandDeep, 0.92), 0, 0);
  b.box(0, 0.24, 0, 5.8, 0.42, 4.2, shade(PALETTE.sandstone, 0.96), 0, 0);
  for (const sgn of [-1, 1]) {
    b.box(sgn * 2.55, 0.95, 0.25, 0.95, 1.65, 2.2, PALETTE.sandstone, 0, 0);
    b.box(sgn * 2.55, 1.86, 0.25, 1.12, 0.26, 2.38, PALETTE.brass, 0.18, 0);
  }
  return b.build();
}

export function buildHingeMesh(lit) {
  const b = new MeshBuilder();
  b.prism([0, 0], -0.25, 0.85, 2.2, 1.8, 6, PALETTE.brassDark);
  b.box(-0.95, 2.4, 0, 0.52, 3.5, 0.72, PALETTE.brass);
  b.box(0.95, 2.4, 0, 0.52, 3.5, 0.72, PALETTE.brass);
  b.torus(0, 3.4, 0, 1.15, 0.28, 10, 4, lit ? PALETTE.mustard : PALETTE.terracotta, lit ? 0.65 : 0.18, 0, 'xy');
  b.octa(0, 3.6, 0, 0.78, 1.45, 0.78, lit ? PALETTE.mustard : PALETTE.crystal, lit ? 0.95 : 0.58);
  b.box(0, 5.2, 0, 0.35, 2.2, 0.35, PALETTE.brass, lit ? 0.42 : 0.0);
  if (lit) b.octa(0, 7.6, 0, 0.68, 2.8, 0.68, PALETTE.mustard, 1.0, 0);
  return b.build();
}

export function buildSeedMesh() {
  const b = new MeshBuilder();
  b.octa(0, 0, 0, 0.95, 1.32, 0.95, PALETTE.mustard, 0.92, 0);
  b.torus(0, 0, 0, 1.56, 0.13, 12, 4, PALETTE.ivory, 0.68, 0, 'xy');
  b.torus(0, 0, 0, 1.38, 0.11, 10, 4, PALETTE.crystal, 0.65, 0, 'yz');
  return b.build();
}

// Slim octagonal bronze winged gate (torus(8,4) + torus(10,3) + bronze wing pylons)
export function buildGateMesh(isThermal) {
  const b = new MeshBuilder();
  const frameCol = isThermal ? PALETTE.jadeLight : PALETTE.brass;
  const glowCol = isThermal ? PALETTE.crystal : PALETTE.mustard;
  b.torus(0, 0, 0, 1.0, 0.068, 8, 4, frameCol, 0.30, 0, 'xy');
  b.torus(0, 0, 0, 0.88, 0.036, 10, 3, glowCol, 0.90, 0, 'xy');
  for (const sgn of [-1, 1]) {
    b.box(sgn * 1.12, 0, 0, 0.18, 0.72, 0.22, frameCol, 0.24, 0);
    b.tri([sgn * 1.18, 0.36, 0], [sgn * 1.50, 0.68, 0], [sgn * 1.18, -0.24, 0], glowCol, 0.72, 0);
    b.tri([sgn * 1.18, 0.36, 0], [sgn * 1.18, -0.24, 0], [sgn * 1.50, 0.68, 0], shade(glowCol, 0.85), 0.60, 0);
  }
  b.octa(0, 1.10, 0, 0.10, 0.16, 0.09, glowCol, 0.92, 0);
  b.octa(0, -1.10, 0, 0.10, 0.16, 0.09, glowCol, 0.92, 0);
  return b.build();
}

export function buildTravelerMesh() {
  const b = new MeshBuilder();
  b.box(-0.24, 0.30, 0, 0.29, 0.60, 0.36, PALETTE.ink);
  b.box(0.24, 0.30, 0, 0.29, 0.60, 0.36, PALETTE.ink);
  b.prism([0, 0], 0.58, 1.58, 0.50, 0.40, 6, PALETTE.jadeLight, 0.18);
  b.box(0, 1.48, 0, 0.92, 0.18, 0.72, PALETTE.ivory, 0.22);
  b.box(0, 1.18, -0.44, 0.64, 0.72, 0.38, PALETTE.sandstone, 0.10);
  // Vivid double-sided terracotta hero cape
  b.tri([-0.50, 1.56, -0.20], [0.50, 1.56, -0.20], [0.80, 0.50, -0.86], PALETTE.terracotta, 0.30);
  b.tri([-0.50, 1.56, -0.20], [0.80, 0.50, -0.86], [-0.80, 0.50, -0.86], PALETTE.terracotta, 0.24);
  b.tri([-0.50, 1.56, -0.20], [0.80, 0.50, -0.86], [0.50, 1.56, -0.20], PALETTE.terracotta, 0.28);
  b.tri([-0.50, 1.56, -0.20], [-0.80, 0.50, -0.86], [0.80, 0.50, -0.86], PALETTE.terracottaDeep, 0.22);
  b.tri([-0.52, 1.56, -0.22], [0.52, 1.56, -0.22], [0.0, 1.18, -0.62], PALETTE.mustard, 0.34);
  b.tri([-0.52, 1.56, -0.22], [0.0, 1.18, -0.62], [0.52, 1.56, -0.22], PALETTE.mustard, 0.30);
  b.octa(0, 1.90, 0, 0.40, 0.44, 0.40, PALETTE.ivory, 0.18);
  b.cone([0, -0.05], 1.74, 2.58, 0.56, 6, PALETTE.mustard, 0.24);
  b.box(0, 1.92, 0.36, 0.54, 0.20, 0.18, PALETTE.crystal, 0.94);
  b.box(0.62, 1.28, 0.18, 0.11, 2.40, 0.11, PALETTE.brass, 0.16);
  b.octa(0.62, 2.56, 0.18, 0.24, 0.32, 0.24, PALETTE.mustard, 0.96);
  return b.build();
}

export function buildGliderMesh() {
  const b = new MeshBuilder();
  // Solid thick origami delta wings (never vanishes edge-on!)
  const wedge = (x0, y0, z0, x1, y1, z1, x2, y2, z2, th, topCol, botCol, emi = 0.26) => {
    const t0 = [x0, y0 + th, z0], t1 = [x1, y1 + th, z1], t2 = [x2, y2 + th, z2];
    const d0 = [x0, y0 - th, z0], d1 = [x1, y1 - th, z1], d2 = [x2, y2 - th, z2];
    b.tri(t0, t2, t1, topCol, emi, 1);
    b.tri(d0, d1, d2, botCol, emi * 0.7, 0);
    b.quad(t0, t1, d1, d0, shade(topCol, 0.88), emi * 0.8, 0);
    b.quad(t1, t2, d2, d1, shade(topCol, 0.82), emi * 0.8, 0);
    b.quad(t2, t0, d0, d2, shade(topCol, 0.86), emi * 0.8, 0);
  };
  // Slim central brass fuselage keel
  b.box(0, 0.20, 0.15, 0.76, 0.34, 4.1, PALETTE.brass, 0.20);
  // Wide ivory sail wings
  wedge(0, 0.46, 2.35, -3.75, 0.80, -1.45, 0, 0.56, -1.55, 0.08, PALETTE.sail, PALETTE.ivory, 0.30);
  wedge(0, 0.46, 2.35, 0, 0.56, -1.55, 3.75, 0.80, -1.45, 0.08, PALETTE.sail, PALETTE.ivory, 0.30);
  // Bold terracotta swept tips
  wedge(-2.15, 0.66, 0.15, -3.85, 0.86, -1.55, -2.55, 0.64, -1.95, 0.09, PALETTE.terracotta, PALETTE.terracottaDeep, 0.34);
  wedge(2.15, 0.66, 0.15, 2.55, 0.64, -1.95, 3.85, 0.86, -1.55, 0.09, PALETTE.terracotta, PALETTE.terracottaDeep, 0.34);
  // Sleek jade dorsal spine & compact twin canted tail fins
  b.box(0, 0.56, -0.15, 0.36, 0.20, 3.0, PALETTE.jadeLight, 0.36, 0);
  b.box(-0.78, 0.86, -1.45, 0.12, 0.72, 1.18, PALETTE.jadeLight, 0.36, 0, 0.28);
  b.box(0.78, 0.86, -1.45, 0.12, 0.72, 1.18, PALETTE.jadeLight, 0.36, 0, -0.28);
  // Glowing brass nose crystal & skids
  b.octa(0, 0.30, 2.42, 0.38, 0.32, 0.52, PALETTE.mustard, 0.94);
  b.box(-0.62, -0.18, 0, 0.16, 0.14, 2.6, PALETTE.brassDark, 0.10, 0);
  b.box(0.62, -0.18, 0, 0.16, 0.14, 2.6, PALETTE.brassDark, 0.10, 0);
  return b.build();
}

export function buildCloudPuffMesh() {
  const b = new MeshBuilder();
  const top = [1, 1, 1], rim = [0.94, 0.96, 0.98];
  b.prism([0, 0], -0.45, 0.42, 1.12, 0.92, 9, top, 0, 0, 0.1, rim);
  b.prism([0.50, 0.22], -0.12, 0.88, 0.65, 0.45, 7, top, 0, 0, 0.35, rim);
  b.prism([-0.48, -0.18], -0.16, 0.74, 0.60, 0.42, 7, top, 0, 0, 0.65, rim);
  return b.build();
}

export function buildBirdMesh() {
  const b = new MeshBuilder();
  b.tri([0, 0, 0.45], [-1.3, 0.26, -0.35], [0, 0.05, -0.25], PALETTE.ink, 0, 0);
  b.tri([0, 0, 0.45], [0, 0.05, -0.25], [1.3, 0.26, -0.35], PALETTE.ink, 0, 0);
  return b.build();
}

export function buildUnitDiscMesh() {
  const b = new MeshBuilder();
  for (let i = 0; i < 12; i++) {
    const a0 = (i / 12) * Math.PI * 2, a1 = ((i + 1) / 12) * Math.PI * 2;
    b.tri([0, 0, 0], [Math.cos(a1), 0, Math.sin(a1)], [Math.cos(a0), 0, Math.sin(a0)], PALETTE.ink, 0, 0);
  }
  return b.build();
}

// Distant floating horizon sky-spire peak silhouettes (outline=0, blends into atmospheric fog)
export function buildHorizonSpireMesh(kind) {
  const b = new MeshBuilder();
  b.prism([0, 0], -0.1, 0.25, 1.0, 0.78, 7, PALETTE.sandstone, 0.04, 0, 0.2, PALETTE.indigoRock);
  b.cone([0, 0], -0.08, -1.65, 0.96, 7, PALETTE.cobaltDeep, 0.08, 0, 0.2);
  if (kind === 0) {
    b.cone([0, 0], 0.24, 2.05, 0.68, 6, PALETTE.cliffRock, 0.04, 0, 0.4);
    b.cone([0.52, -0.22], 0.16, 1.25, 0.36, 5, PALETTE.obsidian, 0.06, 0, 0.1);
  } else {
    b.prism([-0.28, 0], 0.20, 1.35, 0.42, 0.24, 6, PALETTE.cliffRock, 0.04, 0, 0.3);
    b.prism([0.36, 0.14], 0.20, 1.75, 0.38, 0.18, 6, PALETTE.indigoRock, 0.06, 0, 0.6);
    b.arch(0.04, 0.75, 0.06, 0.85, 0.65, 0.12, 0.16, PALETTE.sandDeep, 0.2, 0.08, 0);
  }
  return b.build();
}

// Ancient wind-bark sky-galleon (wood/brass hull + billowing ivory sails + jade float core + terracotta pennant)
export function buildAirshipMesh() {
  const b = new MeshBuilder();
  b.box(0, 0, 0, 2.0, 1.15, 7.6, PALETTE.cliffRock, 0.08, 0);
  b.box(0, 0.68, -0.4, 2.25, 0.36, 6.2, PALETTE.brass, 0.16, 0);
  b.cone([0, 3.8], -0.4, 0.5, 1.1, 4, PALETTE.brass, 0.18, 0, 0.785);
  b.box(0, 1.15, -2.6, 1.9, 1.0, 2.1, PALETTE.terracottaDeep, 0.14, 0);
  // Central mast + billowing ivory main sail + side outrigger sails
  b.box(0, 3.8, 0.4, 0.26, 6.4, 0.26, PALETTE.brassDark, 0.10, 0);
  b.tri([0, 6.8, 0.6], [0, 1.8, 0.6], [0, 3.6, 3.4], PALETTE.sail, 0.26, 0);
  b.tri([0, 6.8, 0.6], [0, 3.6, 3.4], [0, 1.8, 0.6], PALETTE.ivory, 0.20, 0);
  for (const sgn of [-1, 1]) {
    b.tri([sgn * 0.95, 2.8, -0.2], [sgn * 3.8, 4.2, -1.6], [sgn * 2.8, 1.6, -1.9], PALETTE.sail, 0.24, 0);
    b.tri([sgn * 0.95, 2.8, -0.2], [sgn * 2.8, 1.6, -1.9], [sgn * 3.8, 4.2, -1.6], PALETTE.ivory, 0.18, 0);
  }
  // Terracotta stern pennant & glowing jade levitation crystal underneath
  b.box(0, 6.4, -0.8, 0.12, 0.68, 2.1, PALETTE.terracotta, 0.34, 0);
  b.octa(0, -1.25, 0.2, 0.82, 0.92, 1.4, PALETTE.crystal, 0.86, 0);
  return b.build();
}
