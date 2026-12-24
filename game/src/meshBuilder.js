// Procedural flat-shaded low-poly geometry builder with smooth normals for ink outlines.

import { PALETTE } from './config.js';
import { v3Cross, v3Norm, v3Sub } from './random.js';

function quantKey(x, y, z) {
  return `${Math.round(x * 100)},${Math.round(y * 100)},${Math.round(z * 100)}`;
}

export class MeshBuilder {
  constructor() {
    this.pos = [];
    this.col = [];
    this.nrm = [];
    this.emi = [];
    this.out = [];
  }

  tri(a, b, c, color, emissive = 0, outline = 1) {
    const ab = v3Sub(b, a);
    const ac = v3Sub(c, a);
    const n = v3Norm(v3Cross(ab, ac));
    const verts = [a, b, c];
    for (let i = 0; i < 3; i++) {
      this.pos.push(verts[i][0], verts[i][1], verts[i][2]);
      this.nrm.push(n[0], n[1], n[2]);
      this.col.push(color[0], color[1], color[2]);
      this.emi.push(emissive);
      this.out.push(outline);
    }
  }

  quad(a, b, c, d, color, emissive = 0, outline = 1) {
    this.tri(a, b, c, color, emissive, outline);
    this.tri(a, c, d, color, emissive, outline);
  }

  box(cx, cy, cz, sx, sy, sz, color, emissive = 0, outline = 1, rotY = 0) {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const cs = Math.cos(rotY);
    const sn = Math.sin(rotY);
    const p = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    const v = [
      p(-hx, -hy, -hz), p(hx, -hy, -hz), p(hx, -hy, hz), p(-hx, -hy, hz),
      p(-hx, hy, -hz), p(hx, hy, -hz), p(hx, hy, hz), p(-hx, hy, hz),
    ];
    this.quad(v[4], v[7], v[6], v[5], color, emissive, outline); // top
    this.quad(v[0], v[1], v[2], v[3], shade(color, 0.72), emissive, outline); // bot
    this.quad(v[3], v[2], v[6], v[7], shade(color, 0.94), emissive, outline); // +z
    this.quad(v[1], v[0], v[4], v[5], shade(color, 0.86), emissive, outline); // -z
    this.quad(v[2], v[1], v[5], v[6], shade(color, 0.90), emissive, outline); // +x
    this.quad(v[0], v[3], v[7], v[4], shade(color, 0.82), emissive, outline); // -x
  }

  prism(cx, y0, y1, rBot, rTop, segs, color, emissive = 0, outline = 1, rot = 0, botCol = null) {
    const top = [];
    const bot = [];
    const cBot = botCol ?? shade(color, 0.84);
    for (let i = 0; i < segs; i++) {
      const a = rot + (i / segs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      bot.push([cx[0] + ca * rBot, y0, cx[1] + sa * rBot]);
      top.push([cx[0] + ca * rTop, y1, cx[1] + sa * rTop]);
    }
    const cT = [cx[0], y1, cx[1]];
    const cB = [cx[0], y0, cx[1]];
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      const sideTint = i % 2 === 0 ? 1.0 : 0.93;
      this.quad(bot[i], bot[j], top[j], top[i], shade(cBot, sideTint), emissive, outline);
      if (rTop > 0.001) this.tri(cT, top[j], top[i], color, emissive, outline);
      if (rBot > 0.001) this.tri(cB, bot[i], bot[j], shade(cBot, 0.72), emissive, outline);
    }
  }

  cone(cx, y0, y1, rad, segs, color, emissive = 0, outline = 1, rot = 0) {
    const apex = [cx[0], y1, cx[1]];
    const ring = [];
    for (let i = 0; i < segs; i++) {
      const a = rot + (i / segs) * Math.PI * 2;
      ring.push([cx[0] + Math.cos(a) * rad, y0, cx[1] + Math.sin(a) * rad]);
    }
    const base = [cx[0], y0, cx[1]];
    for (let i = 0; i < segs; i++) {
      const j = (i + 1) % segs;
      this.tri(ring[i], ring[j], apex, shade(color, i % 2 === 0 ? 1 : 0.90), emissive, outline);
      this.tri(base, ring[j], ring[i], shade(color, 0.74), emissive, outline);
    }
  }

  torus(cx, cy, cz, majorR, minorR, segMaj, segMin, color, emissive = 0, outline = 1, plane = 'xz') {
    const ring = (u, v) => {
      const cu = Math.cos(u);
      const su = Math.sin(u);
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      const r = majorR + minorR * cv;
      if (plane === 'xy') return [cx + r * cu, cy + r * su, cz + minorR * sv];
      if (plane === 'yz') return [cx + minorR * sv, cy + r * cu, cz + r * su];
      return [cx + r * cu, cy + minorR * sv, cz + r * su];
    };
    for (let i = 0; i < segMaj; i++) {
      const u0 = (i / segMaj) * Math.PI * 2;
      const u1 = ((i + 1) / segMaj) * Math.PI * 2;
      for (let j = 0; j < segMin; j++) {
        const v0 = (j / segMin) * Math.PI * 2;
        const v1 = ((j + 1) / segMin) * Math.PI * 2;
        const a = ring(u0, v0);
        const b = ring(u1, v0);
        const c = ring(u1, v1);
        const d = ring(u0, v1);
        this.quad(a, b, c, d, shade(color, j % 2 === 0 ? 1 : 0.90), emissive, outline);
      }
    }
  }

  octa(cx, cy, cz, rx, ry, rz, color, emissive = 0, outline = 1) {
    const top = [cx, cy + ry, cz];
    const bot = [cx, cy - ry, cz];
    const e = [cx + rx, cy, cz];
    const w = [cx - rx, cy, cz];
    const n = [cx, cy, cz - rz];
    const s = [cx, cy, cz + rz];
    const hi = shade(color, 1.06);
    const lo = shade(color, 0.78);
    this.tri(top, s, e, hi, emissive, outline);
    this.tri(top, e, n, color, emissive, outline);
    this.tri(top, n, w, shade(color, 0.92), emissive, outline);
    this.tri(top, w, s, color, emissive, outline);
    this.tri(bot, e, s, lo, emissive, outline);
    this.tri(bot, n, e, shade(color, 0.72), emissive, outline);
    this.tri(bot, w, n, lo, emissive, outline);
    this.tri(bot, s, w, shade(color, 0.80), emissive, outline);
  }

  arch(cx, cy, cz, span, height, thick, depth, color, yaw = 0, emissive = 0) {
    const cs = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const tr = (x, y, z) => [cx + x * cs + z * sn, cy + y, cz - x * sn + z * cs];
    const pillarW = thick;
    const half = span * 0.5;
    this.box(...tr(-half + pillarW * 0.5, height * 0.42, 0), pillarW, height * 0.84, depth, color, emissive, 1, yaw);
    this.box(...tr(half - pillarW * 0.5, height * 0.42, 0), pillarW, height * 0.84, depth, color, emissive, 1, yaw);
    this.box(...tr(0, height * 0.90, 0), span + 0.3, thick * 0.95, depth * 1.12, shade(color, 1.06), emissive, 1, yaw);
  }

  crystalCluster(cx, cy, cz, dirY, scale, color, emissive = 0.75) {
    const s = scale;
    const h1 = 3.2 * s * dirY;
    const h2 = 2.0 * s * dirY;
    const h3 = 1.6 * s * dirY;
    if (dirY > 0) {
      this.cone([cx, cz], cy - 0.15, cy + h1, 0.65 * s, 5, color, emissive, 1, 0.2);
      this.cone([cx + 0.72 * s, cz + 0.32 * s], cy - 0.15, cy + h2, 0.44 * s, 5, shade(color, 0.92), emissive * 0.9, 1, 0.9);
      this.cone([cx - 0.68 * s, cz - 0.38 * s], cy - 0.15, cy + h3, 0.38 * s, 5, PALETTE.crystalViolet, emissive * 0.8, 1, 1.6);
    } else {
      this.cone([cx, cz], cy + 0.15, cy + h1, 0.65 * s, 5, color, emissive, 1, 0.2);
      this.cone([cx + 0.72 * s, cz + 0.32 * s], cy + 0.15, cy + h2, 0.44 * s, 5, shade(color, 0.92), emissive * 0.9, 1, 0.9);
      this.cone([cx - 0.68 * s, cz - 0.38 * s], cy + 0.15, cy + h3, 0.38 * s, 5, PALETTE.crystalViolet, emissive * 0.8, 1, 1.6);
    }
  }

  build() {
    const vCount = this.pos.length / 3;
    const avg = new Map();
    for (let i = 0; i < vCount; i++) {
      const k = quantKey(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      let acc = avg.get(k);
      if (!acc) {
        acc = [0, 0, 0];
        avg.set(k, acc);
      }
      acc[0] += this.nrm[i * 3];
      acc[1] += this.nrm[i * 3 + 1];
      acc[2] += this.nrm[i * 3 + 2];
    }
    const smNrm = new Float32Array(vCount * 3);
    for (let i = 0; i < vCount; i++) {
      const k = quantKey(this.pos[i * 3], this.pos[i * 3 + 1], this.pos[i * 3 + 2]);
      const acc = avg.get(k);
      const l = Math.hypot(acc[0], acc[1], acc[2]) || 1;
      smNrm[i * 3] = acc[0] / l;
      smNrm[i * 3 + 1] = acc[1] / l;
      smNrm[i * 3 + 2] = acc[2] / l;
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

export function shade(c, k) {
  return [
    Math.min(1, Math.max(0, c[0] * k)),
    Math.min(1, Math.max(0, c[1] * k)),
    Math.min(1, Math.max(0, c[2] * k)),
  ];
}

// Build dual-sided mesa body + equatorial brass hinge ring with gear teeth and trunnions
export function buildMesaHullMesh(mesa) {
  const b = new MeshBuilder();
  const r = mesa.radius;
  const segs = 12;

  // Sunlit top plateau (ochre/sandstone + terracotta rim)
  b.prism([0, 0], 0.0, mesa.topY, r * 1.03, r * 0.96, segs, PALETTE.sandstone, 0, 1, 0.12, PALETTE.ochre);
  b.prism([0, 0], mesa.topY - 0.55, mesa.topY + 0.04, r * 0.99, r * 0.92, segs, PALETTE.terracotta, 0, 1, 0.12, PALETTE.terracottaDeep);
  // Inner courtyard plaza disc
  b.prism([0, 0], mesa.topY, mesa.topY + 0.14, r * 0.72, r * 0.68, segs, PALETTE.ivory, 0, 0, 0.12, PALETTE.sandDeep);

  // Shadowed belly rocky carapace (cobalt + indigo strata + luminous jade terraces)
  b.prism([0, 0], mesa.bellyY, 0.0, r * 0.96, r * 1.03, segs, PALETTE.cobalt, 0.08, 1, 0.12, PALETTE.indigoRock);
  b.prism([0, 0], mesa.bellyY - 0.10, mesa.bellyY + 0.58, r * 0.93, r * 0.99, segs, PALETTE.cobaltDeep, 0.12, 1, 0.12, PALETTE.cobalt);
  // Crisp outer glowing jade trim ring so belly reads clearly in both flip and dusk shots
  b.torus(0, mesa.bellyY - 0.04, 0, r * 0.91, 0.26, 20, 4, PALETTE.crystal, 0.55, 0, 'xz');
  // Glowing jade sanctum ring inset on belly
  b.prism([0, 0], mesa.bellyY - 0.16, mesa.bellyY + 0.02, r * 0.68, r * 0.62, segs, PALETTE.jadeLight, 0.44, 0, 0.12, PALETTE.cobalt);
  // Stepped crystal walkway ring on belly
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    b.box(Math.cos(a) * (r * 0.44), mesa.bellyY - 0.18, Math.sin(a) * (r * 0.44), 3.6, 0.28, 1.8, PALETTE.crystal, 0.46, 0, -a);
  }

  // Equatorial brass hinge double-ring
  b.torus(0, 0.52, 0, r * 1.09, 0.52, 24, 6, PALETTE.brass, 0.08, 1, 'xz');
  b.torus(0, -0.52, 0, r * 1.09, 0.52, 24, 6, PALETTE.brassDark, 0.04, 1, 'xz');

  // Brass gear teeth around the equator
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const gx = Math.cos(a) * (r * 1.15);
    const gz = Math.sin(a) * (r * 1.15);
    b.box(gx, 0, gz, 1.35, 1.45, 0.95, i % 2 === 0 ? PALETTE.mustard : PALETTE.brass, i % 4 === 0 ? 0.15 : 0, 1, -a);
  }

  // Two heavy axial trunnion pivots aligned with mesa.axis
  const ax = mesa.axis[0];
  const az = mesa.axis[2];
  for (const sgn of [-1, 1]) {
    b.box(ax * sgn * (r * 1.18), 0, az * sgn * (r * 1.18), 3.4, 2.2, 2.2, PALETTE.brass, 0.10, 1, -mesa.axisAngle);
    b.octa(ax * sgn * (r * 1.30), 0, az * sgn * (r * 1.30), 0.95, 0.95, 0.95, PALETTE.mustard, 0.45, 1);
  }

  // Build unique sunlit-top hero landmark + unique shadow-belly cavern temple
  buildHeroTopLandmark(b, mesa.kind, mesa.topY);
  buildHeroBellyLandmark(b, mesa.kind, mesa.bellyY);

  return b.build();
}

function buildHeroTopLandmark(b, kind, y) {
  if (kind === 'citadel') {
    // Ochre stepped fortress + 4 corner turrets + tall clock bell-tower
    b.box(0, y + 1.6, 0, 11.4, 3.4, 11.4, PALETTE.ochre);
    b.box(0, y + 3.45, 0, 12.1, 0.65, 12.1, PALETTE.terracotta);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        b.box(sx * 5.2, y + 3.6, sz * 5.2, 2.6, 6.2, 2.6, PALETTE.sandstone);
        b.cone([sx * 5.2, sz * 5.2], y + 6.6, y + 9.2, 2.0, 4, PALETTE.terracotta, 0, 1, Math.PI * 0.25);
      }
    }
    b.box(0, y + 7.2, 0, 5.2, 9.0, 5.2, PALETTE.ochre);
    b.box(0, y + 11.8, 0, 5.8, 0.9, 5.8, PALETTE.brass, 0.1);
    b.box(0, y + 13.0, 0, 3.6, 2.6, 3.6, PALETTE.ivory);
    b.octa(0, y + 13.0, 1.88, 0.85, 0.85, 0.2, PALETTE.mustard, 0.55, 0);
    b.cone([0, 0], y + 14.3, y + 18.8, 2.75, 4, PALETTE.terracottaDeep, 0, 1, Math.PI * 0.25);
    b.box(0, y + 19.8, 0, 0.28, 3.2, 0.28, PALETTE.brass);
    b.box(1.1, y + 20.6, 0, 2.1, 1.0, 0.18, PALETTE.mustard, 0.2);
  } else if (kind === 'aqueduct') {
    // Double-tier jade aqueduct arcade + gate towers
    for (let i = -2; i <= 2; i++) {
      const px = i * 3.8;
      b.box(px, y + 3.5, 0, 1.5, 7.2, 3.2, PALETTE.sandstone);
      if (i < 2) {
        b.box(px + 1.9, y + 6.6, 0, 3.2, 1.3, 2.8, PALETTE.jade);
        b.box(px + 1.9, y + 3.4, 0, 3.2, 0.9, 2.5, PALETTE.sandDeep);
      }
    }
    b.box(0, y + 7.55, 0, 18.2, 1.1, 3.5, PALETTE.jadeLight, 0.12);
    b.box(0, y + 8.15, 0, 16.8, 0.45, 2.1, PALETTE.crystal, 0.45, 0);
    for (const sgn of [-1, 1]) {
      b.box(sgn * 8.6, y + 5.6, 0, 3.2, 11.4, 4.4, PALETTE.ochre);
      b.cone([sgn * 8.6, 0], y + 11.2, y + 14.8, 2.7, 4, PALETTE.jade, 0, 1, Math.PI * 0.25);
    }
  } else if (kind === 'observatory') {
    // Octagonal cobalt observatory dome + tilted brass telescope
    b.prism([0, 0], y - 0.1, y + 5.8, 6.2, 5.4, 8, PALETTE.sandstone);
    b.torus(0, y + 5.9, 0, 5.5, 0.55, 16, 5, PALETTE.brass, 0.1);
    b.prism([0, 0], y + 5.9, y + 9.4, 5.3, 3.9, 8, PALETTE.cobalt);
    b.prism([0, 0], y + 9.4, y + 11.9, 3.9, 1.2, 8, PALETTE.cobaltDeep);
    b.cone([0, 0], y + 11.9, y + 14.6, 1.2, 8, PALETTE.brass, 0.2);
    // Telescope barrel
    b.box(2.8, y + 10.2, 2.6, 1.6, 1.6, 7.6, PALETTE.brass, 0.12, 1, -0.48);
    b.octa(4.6, y + 10.2, 5.9, 0.72, 0.72, 0.35, PALETTE.crystal, 0.75, 0);
    b.arch(0, y, 7.2, 5.2, 4.6, 1.0, 1.4, PALETTE.cobalt, 0);
  } else if (kind === 'mill') {
    // Terracotta windmill tower + silo (animated rotor rendered separately)
    b.prism([0, 0], y - 0.1, y + 11.2, 4.8, 2.9, 8, PALETTE.terracotta, 0, 1, 0.2, PALETTE.terracottaDeep);
    b.torus(0, y + 4.8, 0, 4.2, 0.35, 12, 4, PALETTE.brass);
    b.cone([0, 0], y + 11.1, y + 14.8, 3.6, 8, PALETTE.roofSlate);
    b.box(5.4, y + 2.6, -1.8, 4.6, 5.4, 4.4, PALETTE.sandstone);
    b.box(5.4, y + 5.5, -1.8, 5.0, 1.0, 4.9, PALETTE.ochre);
    b.box(-4.8, y + 2.0, 2.6, 3.4, 4.2, 3.4, PALETTE.ivory);
    b.cone([-4.8, 2.6], y + 4.0, y + 6.4, 2.6, 4, PALETTE.terracotta, 0, 1, Math.PI * 0.25);
  } else if (kind === 'orrery') {
    // Brass sundial platform + pedestals (animated triple gimbal rings rendered separately)
    b.prism([0, 0], y - 0.1, y + 2.4, 7.4, 6.2, 8, PALETTE.sandstone);
    b.prism([0, 0], y + 2.4, y + 3.2, 6.4, 5.6, 8, PALETTE.brass, 0.12);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      b.box(Math.cos(a) * 5.2, y + 4.6, Math.sin(a) * 5.2, 1.2, 4.0, 1.2, PALETTE.brassDark);
      b.octa(Math.cos(a) * 5.2, y + 7.2, Math.sin(a) * 5.2, 0.72, 1.0, 0.72, PALETTE.mustard, 0.55);
    }
    b.box(0, y + 5.4, 0, 2.0, 5.0, 2.0, PALETTE.brass);
  } else {
    // Quartz Spire: sculpted cluster of pale rose-quartz prisms + flying arches
    b.prism([0, 0], y - 0.1, y + 3.2, 5.2, 4.1, 6, PALETTE.sandstone, 0, 1, 0.15, PALETTE.ochre);
    b.prism([0, 0], y + 2.8, y + 15.0, 3.6, 1.0, 6, PALETTE.quartz, 0.14, 1, 0.15, PALETTE.quartzWarm);
    b.cone([0, 0], y + 15.0, y + 16.2, 1.0, 6, PALETTE.quartzWarm, 0.18, 1, 0.15);
    const subs = [
      [3.8, 2.1, 10.2, 1.9], [-3.6, 2.6, 11.4, 2.0], [2.4, -3.9, 8.8, 1.7], [-2.9, -3.4, 8.4, 1.75],
    ];
    for (const [sx, sz, h, rad] of subs) {
      b.prism([sx, sz], y - 0.1, y + h, rad, 0.45, 6, PALETTE.quartzWarm, 0.18, 1, 0.4, PALETTE.terracotta);
    }
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      b.arch(Math.cos(a) * 4.4, y, Math.sin(a) * 4.4, 4.8, 5.8, 0.9, 1.2, PALETTE.sandstone, -a + Math.PI * 0.5);
    }
  }
}

function buildHeroBellyLandmark(b, kind, y) {
  // Inverted luminous jade & cobalt cavern temple extending along -Y (becomes sunlit +Y when flipped!)
  b.prism([0, 0], y - 2.0, y + 0.15, 7.2, 8.4, 8, PALETTE.cobalt, 0.16);
  b.prism([0, 0], y - 3.6, y - 2.0, 5.4, 6.8, 8, PALETTE.jadeLight, 0.42);
  b.torus(0, y - 2.05, 0, 7.3, 0.28, 16, 4, PALETTE.crystal, 0.65, 0, 'xz');

  if (kind === 'citadel') {
    b.box(0, y - 6.8, 0, 5.6, 6.8, 5.6, PALETTE.cobalt);
    b.cone([0, 0], y - 10.2, y - 17.5, 3.6, 6, PALETTE.crystal, 0.72);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      b.crystalCluster(Math.cos(a) * 5.6, y, Math.sin(a) * 5.6, -1, 1.45, PALETTE.crystal, 0.72);
    }
  } else if (kind === 'aqueduct') {
    for (let i = -2; i <= 2; i++) {
      b.box(i * 3.5, y - 5.2, 0, 1.4, 7.0, 2.8, PALETTE.cobalt);
      b.cone([i * 3.5, 0], y - 8.6, y - 12.2, 1.0, 5, PALETTE.crystal, 0.75);
    }
    b.box(0, y - 4.1, 0, 15.2, 0.9, 2.4, PALETTE.crystal, 0.65, 0);
  } else if (kind === 'observatory') {
    b.octa(0, y - 8.4, 0, 4.2, 4.8, 4.2, PALETTE.crystalViolet, 0.58);
    b.torus(0, y - 8.4, 0, 6.2, 0.45, 16, 5, PALETTE.crystal, 0.72, 1, 'xz');
    b.torus(0, y - 8.4, 0, 5.4, 0.35, 16, 5, PALETTE.mustard, 0.45, 1, 'xy');
  } else if (kind === 'mill') {
    b.prism([0, 0], y - 9.8, y - 1.2, 3.2, 4.6, 8, PALETTE.cobaltDeep);
    b.cone([0, 0], y - 9.8, y - 14.0, 3.4, 8, PALETTE.crystal, 0.62);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      b.crystalCluster(Math.cos(a) * 5.2, y - 0.5, Math.sin(a) * 5.2, -1, 1.2, PALETTE.crystal, 0.7);
    }
  } else if (kind === 'orrery') {
    b.octa(0, y - 7.8, 0, 2.8, 5.6, 2.8, PALETTE.crystal, 0.78);
    b.torus(0, y - 6.8, 0, 6.6, 0.48, 18, 5, PALETTE.brass, 0.3);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      b.cone([Math.cos(a) * 5.8, Math.sin(a) * 5.8], y - 0.2, y - 7.8, 1.1, 4, PALETTE.crystalViolet, 0.62);
    }
  } else {
    // Quartz Spire belly: towering crystal shrine sanctuary with sunken wide brass halo (zero clipping!)
    b.cone([0, 0], y - 0.8, y - 16.4, 3.0, 6, PALETTE.crystal, 0.82);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      b.cone([Math.cos(a) * 4.05, Math.sin(a) * 4.05], y - 0.4, y - (8.8 + (i % 2) * 3.0), 1.32, 5, i % 2 === 0 ? PALETTE.crystalViolet : PALETTE.crystal, 0.72);
    }
    b.torus(0, y - 2.25, 0, 9.25, 0.20, 28, 6, PALETTE.brass, 0.42, 0, 'xz');
    b.torus(0, y - 2.25, 0, 9.25, 0.08, 28, 4, PALETTE.mustard, 0.82, 0, 'xz');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.35;
      b.octa(Math.cos(a) * 9.58, y - 2.25, Math.sin(a) * 9.58, 0.32, 0.32, 0.32, PALETTE.mustard, 0.82, 0);
    }
    // Stepped glowing altar pad around shrine (tucked cleanly inside outer ring)
    b.prism([0, 0], y - 1.2, y - 0.1, 7.6, 8.2, 8, PALETTE.indigoRock, 0.22);
  }
}

export function buildMillRotorMesh() {
  const b = new MeshBuilder();
  b.box(0, 0, 0, 1.2, 1.2, 1.8, PALETTE.brass);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const cs = Math.cos(a);
    const sn = Math.sin(a);
    const cx = cs * 4.4;
    const cy = sn * 4.4;
    b.tri([0, 0, 0.6], [cs * 8.2, sn * 8.2, 0.6], [cs * 7.8 - sn * 2.1, sn * 7.8 + cs * 2.1, 0.85], PALETTE.sail, 0.08);
    b.tri([0, 0, 0.6], [cs * 7.8 - sn * 2.1, sn * 7.8 + cs * 2.1, 0.85], [cs * 1.4 - sn * 1.4, sn * 1.4 + cs * 1.4, 0.65], PALETTE.terracotta, 0.05);
    b.box(cx, cy, 0.55, 0.42, 0.42, 0.42, PALETTE.brassDark);
  }
  return b.build();
}

export function buildOrreryRingsMesh() {
  const b = new MeshBuilder();
  b.octa(0, 0, 0, 1.5, 1.5, 1.5, PALETTE.mustard, 0.82);
  b.torus(0, 0, 0, 4.2, 0.30, 18, 5, PALETTE.brass, 0.25, 1, 'xy');
  b.torus(0, 0, 0, 3.3, 0.24, 16, 5, PALETTE.mustard, 0.35, 1, 'yz');
  b.torus(0, 0, 0, 5.1, 0.22, 20, 5, PALETTE.crystal, 0.55, 1, 'xz');
  return b.build();
}

export function buildSlabMesh() {
  const b = new MeshBuilder();
  b.box(0, 0, 0, 1.0, 1.0, 1.0, shade(PALETTE.sandstone, 0.88));
  b.box(0, 0.50, 0, 0.86, 0.14, 0.88, shade(PALETTE.ivory, 0.86), 0, 0);
  b.box(-0.50, 0.08, 0, 0.10, 0.90, 0.55, PALETTE.brass, 0.08);
  b.box(0.50, 0.08, 0, 0.10, 0.90, 0.55, PALETTE.brass, 0.08);
  return b.build();
}

// Solid stone-masonry bridgehead pier clasping each bridge end into its mesa rim (zero gap!)
export function buildAbutmentMesh() {
  const b = new MeshBuilder();
  // Embedded stone plinth cradling bridge deck & dipping cleanly into mesa thickness
  b.box(0, -1.05, 0, 6.2, 2.75, 4.4, shade(PALETTE.sandDeep, 0.92));
  b.box(0, 0.24, 0, 5.8, 0.42, 4.2, shade(PALETTE.sandstone, 0.96), 0, 0);
  // Twin stone parapet bollards flanking bridge threshold + brass caps
  for (const sgn of [-1, 1]) {
    b.box(sgn * 2.55, 0.95, 0.25, 0.95, 1.65, 2.2, PALETTE.sandstone);
    b.box(sgn * 2.55, 1.86, 0.25, 1.12, 0.26, 2.38, PALETTE.brass, 0.10);
  }
  return b.build();
}

export function buildHingeMesh(lit) {
  const b = new MeshBuilder();
  b.prism([0, 0], -0.25, 0.85, 2.2, 1.8, 6, PALETTE.brassDark);
  b.box(-0.95, 2.4, 0, 0.52, 3.5, 0.72, PALETTE.brass);
  b.box(0.95, 2.4, 0, 0.52, 3.5, 0.72, PALETTE.brass);
  b.torus(0, 3.4, 0, 1.15, 0.28, 12, 5, lit ? PALETTE.mustard : PALETTE.terracotta, lit ? 0.55 : 0.12, 1, 'xy');
  const coreCol = lit ? PALETTE.mustard : PALETTE.crystal;
  b.octa(0, 3.6, 0, 0.78, 1.45, 0.78, coreCol, lit ? 0.95 : 0.52);
  b.box(0, 5.2, 0, 0.35, 2.2, 0.35, PALETTE.brass, lit ? 0.35 : 0.0);
  if (lit) {
    // Clean upward beacon diamond (no messy strips!)
    b.octa(0, 7.6, 0, 0.65, 2.6, 0.65, PALETTE.mustard, 1.0, 0);
  }
  return b.build();
}

export function buildSeedMesh() {
  const b = new MeshBuilder();
  b.octa(0, 0, 0, 0.92, 1.28, 0.92, PALETTE.mustard, 0.92);
  b.torus(0, 0, 0, 1.55, 0.13, 14, 4, PALETTE.ivory, 0.65, 0, 'xy');
  b.torus(0, 0, 0, 1.38, 0.11, 12, 4, PALETTE.crystal, 0.60, 0, 'yz');
  return b.build();
}

export function buildGateMesh(isThermal) {
  const b = new MeshBuilder();
  const frameCol = isThermal ? PALETTE.jadeLight : PALETTE.brass;
  const glowCol = isThermal ? PALETTE.crystal : PALETTE.mustard;
  b.torus(0, 0, 0, 1.0, 0.064, 18, 5, frameCol, 0.22, 1, 'xy');
  b.torus(0, 0, 0, 0.90, 0.032, 18, 4, glowCol, 0.86, 0, 'xy');
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    b.octa(Math.cos(a) * 1.11, Math.sin(a) * 1.11, 0, 0.11, 0.11, 0.08, glowCol, 0.84, 1);
  }
  return b.build();
}

export function buildTravelerMesh() {
  const b = new MeshBuilder();
  // Boots (seated at y = 0)
  b.box(-0.24, 0.30, 0, 0.29, 0.60, 0.36, PALETTE.ink);
  b.box(0.24, 0.30, 0, 0.29, 0.60, 0.36, PALETTE.ink);
  // Bright jade tunic with warm ivory sash for high dusk contrast
  b.prism([0, 0], 0.58, 1.58, 0.50, 0.40, 6, PALETTE.jadeLight, 0.12);
  b.box(0, 1.48, 0, 0.92, 0.18, 0.72, PALETTE.ivory, 0.18);
  // Leather backpack
  b.box(0, 1.18, -0.44, 0.64, 0.72, 0.38, PALETTE.sandstone, 0.08);
  // Vivid terracotta hero cape (double-sided so neither front nor back is ever culled!)
  b.tri([-0.50, 1.56, -0.20], [0.50, 1.56, -0.20], [0.78, 0.54, -0.82], PALETTE.terracotta, 0.24);
  b.tri([-0.50, 1.56, -0.20], [0.78, 0.54, -0.82], [-0.78, 0.54, -0.82], PALETTE.terracotta, 0.18);
  b.tri([-0.50, 1.56, -0.20], [0.78, 0.54, -0.82], [0.50, 1.56, -0.20], PALETTE.terracotta, 0.20);
  b.tri([-0.50, 1.56, -0.20], [-0.78, 0.54, -0.82], [0.78, 0.54, -0.82], PALETTE.terracottaDeep, 0.16);
  b.tri([-0.52, 1.56, -0.22], [0.52, 1.56, -0.22], [0.0, 1.18, -0.62], PALETTE.mustard, 0.28);
  b.tri([-0.52, 1.56, -0.22], [0.0, 1.18, -0.62], [0.52, 1.56, -0.22], PALETTE.mustard, 0.24);
  // Head + warm-lit brass goggled hood
  b.octa(0, 1.90, 0, 0.40, 0.44, 0.40, PALETTE.ivory, 0.16);
  b.cone([0, -0.05], 1.74, 2.58, 0.56, 6, PALETTE.mustard, 0.20);
  b.box(0, 1.92, 0.36, 0.54, 0.20, 0.18, PALETTE.crystal, 0.92);
  // Surveying staff
  b.box(0.62, 1.28, 0.18, 0.11, 2.40, 0.11, PALETTE.brass, 0.12);
  b.octa(0.62, 2.56, 0.18, 0.24, 0.32, 0.24, PALETTE.mustard, 0.95);
  return b.build();
}

export function buildGliderMesh() {
  const b = new MeshBuilder();
  // Origami faceted delta wings — double-sided proper winding (+Y top AND -Y underside!)
  // so wings NEVER back-face cull into black ink shells from chase or ground angles!
  b.box(0, 0.18, 0, 0.72, 0.42, 3.6, PALETTE.brass, 0.14);
  // Left wing top (+Y normal) & underside (-Y normal)
  b.tri([0, 0.48, 1.8], [0, 0.56, -0.9], [-3.8, 0.82, -1.2], PALETTE.sail, 0.22);
  b.tri([0, 0.48, 1.8], [-3.8, 0.82, -1.2], [0, 0.56, -0.9], shade(PALETTE.ivory, 0.90), 0.14, 0);
  // Right wing top (+Y normal) & underside (-Y normal)
  b.tri([0, 0.48, 1.8], [3.8, 0.82, -1.2], [0, 0.56, -0.9], PALETTE.sail, 0.22);
  b.tri([0, 0.48, 1.8], [0, 0.56, -0.9], [3.8, 0.82, -1.2], shade(PALETTE.ivory, 0.90), 0.14, 0);
  // Bold terracotta wingtips (top + underside)
  b.tri([-3.8, 0.82, -1.2], [-2.95, 0.48, -1.80], [-1.85, 0.64, 0.08], PALETTE.terracotta, 0.24);
  b.tri([-3.8, 0.82, -1.2], [-1.85, 0.64, 0.08], [-2.95, 0.48, -1.80], PALETTE.terracottaDeep, 0.16, 0);
  b.tri([3.8, 0.82, -1.2], [1.85, 0.64, 0.08], [2.95, 0.48, -1.80], PALETTE.terracotta, 0.24);
  b.tri([3.8, 0.82, -1.2], [2.95, 0.48, -1.80], [1.85, 0.64, 0.08], PALETTE.terracottaDeep, 0.16, 0);
  // Gold leading-edge spars (aligned exactly along delta wing leading edges!)
  b.box(-1.90, 0.66, 0.30, 0.14, 0.12, 4.78, PALETTE.mustard, 0.30, 0, 0.9025);
  b.box(1.90, 0.66, 0.30, 0.14, 0.12, 4.78, PALETTE.mustard, 0.30, 0, -0.9025);
  // Tail fin (both sides!)
  b.tri([0, 0.35, -1.1], [0, 1.65, -2.0], [0, 0.35, -2.1], PALETTE.jadeLight, 0.26);
  b.tri([0, 0.35, -1.1], [0, 0.35, -2.1], [0, 1.65, -2.0], PALETTE.jade, 0.18, 0);
  // Nose crystal lamp
  b.octa(0, 0.30, 1.98, 0.34, 0.28, 0.46, PALETTE.mustard, 0.92);
  // Twin landing skids
  b.box(-0.56, -0.18, 0, 0.16, 0.14, 2.5, PALETTE.brassDark, 0.08);
  b.box(0.56, -0.18, 0, 0.16, 0.14, 2.5, PALETTE.brassDark, 0.08);
  return b.build();
}

export function buildTerraceMeshes() {
  const house = new MeshBuilder();
  house.box(0, 0.85, 0, 1.8, 1.8, 1.5, PALETTE.ivory);
  house.cone([0, 0], 1.72, 2.95, 1.48, 4, PALETTE.terracotta, 0, 1, Math.PI * 0.25);
  const arch = new MeshBuilder();
  arch.arch(0, -0.15, 0, 2.2, 2.5, 0.48, 0.65, PALETTE.sandstone);
  const banner = new MeshBuilder();
  banner.box(0, 1.65, 0, 0.16, 3.6, 0.16, PALETTE.brassDark);
  banner.box(0.58, 2.65, 0, 1.15, 0.72, 0.12, PALETTE.mustard, 0.12);
  const pine = new MeshBuilder();
  pine.box(0, 0.45, 0, 0.32, 1.1, 0.32, PALETTE.ink);
  pine.cone([0, 0], 0.8, 2.4, 1.15, 6, PALETTE.pine);
  pine.cone([0, 0], 1.7, 3.4, 0.85, 6, PALETTE.pineLight);
  const obelisk = new MeshBuilder();
  obelisk.prism([0, 0], -0.2, 2.9, 0.55, 0.26, 4, PALETTE.ochre);
  obelisk.cone([0, 0], 2.9, 3.7, 0.26, 4, PALETTE.mustard, 0.35);
  const crystal = new MeshBuilder();
  crystal.crystalCluster(0, 0, 0, 1, 0.92, PALETTE.crystal, 0.76);
  const shroom = new MeshBuilder();
  shroom.prism([0, 0], -0.15, 1.1, 0.32, 0.24, 5, PALETTE.indigoRock);
  shroom.prism([0, 0], 1.0, 1.65, 1.12, 0.35, 6, PALETTE.crystalViolet, 0.62);
  return {
    house: house.build(),
    arch: arch.build(),
    banner: banner.build(),
    pine: pine.build(),
    obelisk: obelisk.build(),
    crystal: crystal.build(),
    shroom: shroom.build(),
  };
}

export function buildCloudPuffMesh() {
  const b = new MeshBuilder();
  // Soft wide layered pillow clouds (no outlines, uniform light colors for smooth cloud shader)
  const top = [1.0, 1.0, 1.0];
  const rim = [0.96, 0.97, 0.98];
  b.prism([0, 0], -0.45, 0.42, 1.08, 0.90, 10, top, 0.0, 0, 0.1, rim);
  b.prism([0.48, 0.20], -0.12, 0.86, 0.62, 0.44, 8, top, 0.0, 0, 0.35, rim);
  b.prism([-0.46, -0.16], -0.16, 0.72, 0.58, 0.40, 8, top, 0.0, 0, 0.65, rim);
  return b.build();
}

export function buildBirdMesh() {
  const b = new MeshBuilder();
  b.tri([0, 0, 0.45], [-1.25, 0.25, -0.35], [0, 0.05, -0.25], PALETTE.ink, 0, 0);
  b.tri([0, 0, 0.45], [0, 0.05, -0.25], [1.25, 0.25, -0.35], PALETTE.ink, 0, 0);
  return b.build();
}

export function buildUnitDiscMesh() {
  const b = new MeshBuilder();
  const segs = 14;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;
    b.tri([0, 0, 0], [Math.cos(a1), 0, Math.sin(a1)], [Math.cos(a0), 0, Math.sin(a0)], PALETTE.ink, 0, 0);
  }
  return b.build();
}
