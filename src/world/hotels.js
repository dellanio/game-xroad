import { STREET } from '../core/street.js';
import * as THREE from 'three';
import { ARCADE, BACK, CHUNK, CHUNKS, FRONT } from '../config.js';
import { NOISE, canvasTexture } from '../core/bake.js';
import { rng } from '../core/random.js';

// Art Deco hotels. A facade is a line on the ground (straight, with round corners) and everything on it, from window recess to
// ledge, is placed by distance along that line, height and depth. The same code bends around a corner without special cases.

export const GROUND_H = 4.5;
const FLOOR_H = 3.35, A = 2048;
const NAMES = ['BELVEDERE BAY', 'SOLANA', 'CORAL HOUSE', 'THE AVALINA', 'MARLOWE', 'PALOMA', 'OCEAN PEARL', 'CASA LUMEN', 'THE HALCYON', 'TIDEWAY', 'MIRADOR', 'LA CONCHA', 'STARLITE ROW', 'THE BREAKERS INN', 'VERANO', 'SEAGLASS'];
const SHOPS = ['CAFE', 'COLD DRINKS', 'BAR', 'GELATO', 'SURF SHOP', 'CUBAN COFFEE', 'DINER', 'SEAFOOD', 'JUICE', 'SOUVENIRS', 'TACOS', 'RECORDS'];
const NEON = ['#ff5a7a', '#27e0c4', '#ffd23f', '#46a6ff', '#ff8f3a', '#ffffff'];

/** 2048 atlas: 8 windows (top row), 4 shop fronts, 16 hotel names, 12 shop signs. */
function drawAtlas(g) {
  const r = rng(11); g.fillStyle = '#888'; g.fillRect(0, 0, A, A);
  for (let i = 0; i < 8; i++) { // windows, 256 x 320
    g.save(); g.translate(i * 256, 0); g.beginPath(); g.rect(0, 0, 256, 320); g.clip();
    const s = g.createLinearGradient(0, 0, 0, 320); s.addColorStop(0, '#18262f'); s.addColorStop(1, '#0c1216'); g.fillStyle = s; g.fillRect(0, 0, 256, 320);
    if (i % 4 === 1) { g.fillStyle = '#cfc8b6'; const h = 90 + r() * 150; for (let y = 8; y < h; y += 9) { g.fillStyle = `rgba(222,215,196,${0.75 + r() * 0.2})`; g.fillRect(12, y, 232, 6); } }
    else if (i % 4 === 2) for (const x of [0, 176]) for (let k = 0; k < 8; k++) { g.fillStyle = `rgba(${225 - k % 2 * 32},${214 - k % 2 * 34},${196 - k % 2 * 34},.92)`; g.fillRect(x + k * 10, 0, 10, 320); }
    else if (i % 4 === 3) { g.fillStyle = 'rgba(210,200,180,.8)'; g.fillRect(0, 0, 256, 60 + r() * 120); g.fillStyle = 'rgba(255,205,130,.35)'; g.beginPath(); g.arc(180, 220, 26, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(150,185,205,.10)'; g.beginPath(); g.moveTo(40, 0); g.lineTo(130, 0); g.lineTo(20, 320); g.lineTo(-70, 320); g.fill();
    g.fillStyle = '#e9e5da'; g.fillRect(0, 0, 256, 13); g.fillRect(0, 307, 256, 13); g.fillRect(0, 0, 13, 320); g.fillRect(243, 0, 13, 320); if (i < 4) { g.fillRect(0, 150, 256, 11); } else { g.fillRect(122, 0, 11, 320); g.fillRect(0, 96, 256, 8); }
    g.restore();
  }
  for (let i = 0; i < 4; i++) { // shop fronts, 512 x 384: glass, door, goods
    g.save(); g.translate(i * 512, 320); g.beginPath(); g.rect(0, 0, 512, 384); g.clip(); g.fillStyle = ['#e8dcc6', '#cfe5dc', '#efc9bd', '#e7e2d6'][i]; g.fillRect(0, 0, 512, 384);
    for (const [x, w] of [[18, 176], [318, 176]]) { const s = g.createLinearGradient(0, 40, 0, 330); s.addColorStop(0, '#2c4048'); s.addColorStop(1, '#141b1e'); g.fillStyle = s; g.fillRect(x, 46, w, 262); for (let k = 0; k < 16; k++) { g.fillStyle = `hsla(${r() * 360},55%,${35 + r() * 30}%,.75)`; g.fillRect(x + 8 + r() * (w - 40), 200 + Math.floor(r() * 3) * 34, 10 + r() * 20, 26); } g.fillStyle = 'rgba(255,214,150,.28)'; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + 30 + k * 58, 78, 15, 0, 7); g.fill(); } g.strokeStyle = '#f4f0e6'; g.lineWidth = 9; g.strokeRect(x, 46, w, 262); }
    g.fillStyle = ['#1f7f78', '#b8473a', '#2f5e8f', '#cf8a2e'][i]; g.fillRect(208, 40, 96, 330); g.fillStyle = '#172125'; g.fillRect(222, 58, 68, 190); g.fillStyle = '#e8d9a8'; g.fillRect(282, 210, 6, 40); g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, 366, 512, 18); g.restore();
  }
  g.fillStyle = '#000'; g.clearRect(0, 704, A, A - 704);
  NAMES.forEach((n, i) => { g.save(); g.translate((i % 2) * 1024, 704 + (i >> 1) * 128); const c = NEON[i % NEON.length]; g.font = `${i % 3 === 1 ? 'italic ' : ''}700 86px "Futura", "Century Gothic", "Trebuchet MS", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const w = g.measureText(n).width, k = Math.min(1, 960 / w); g.translate(512, 66); g.scale(k, 1); g.lineWidth = 14; g.strokeStyle = '#1d2b33'; g.lineJoin = 'round'; g.strokeText(n, 0, 0); g.fillStyle = c; g.fillText(n, 0, 0); g.lineWidth = 2.5; g.strokeStyle = 'rgba(255,255,255,.85)'; g.strokeText(n, 0, 0); g.restore(); });
  SHOPS.forEach((n, i) => { g.save(); g.translate((i % 4) * 512, 1728 + Math.floor(i / 4) * 104); g.fillStyle = ['#123c44', '#7a1f2b', '#f3ead3', '#1d3f73'][i % 4]; g.fillRect(4, 4, 504, 96); g.strokeStyle = i % 4 === 2 ? '#a5402f' : '#f3ead3'; g.lineWidth = 5; g.strokeRect(12, 12, 488, 80); g.font = '700 58px "Futura", "Century Gothic", "Trebuchet MS", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = i % 4 === 2 ? '#a5402f' : '#fff6df'; g.fillText(n, 256, 56, 460); g.restore(); });
}
const uvRect = (x, y, w, h) => [x / A, 1 - (y + h) / A, (x + w) / A, 1 - y / A];
const WINDOW = (i) => uvRect((i % 8) * 256 + 2, 2, 252, 316), SHOP = (i) => uvRect((i % 4) * 512 + 2, 322, 508, 380);
const NAME = (i) => uvRect((i % 2) * 1024, 704 + (i >> 1) * 128, 1024, 128), SIGN = (i) => uvRect((i % 4) * 512 + 4, 1732 + Math.floor(i / 4) * 104, 504, 96);

const PLASTER = 0, GLASS = 1, PRINT = 2, CLOTH = 3, CUT = 4;

class Wall {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; this.k = []; this.i = []; this.col = new THREE.Color(); }
  quad(a, b, c, d, kind, color, uv = [0, 0, 1, 1], shade = [1, 1, 1, 1], normals = null) {
    const s = this.p.length / 3, e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]; let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
    [a, b, c, d].forEach((v, k) => { this.p.push(...v); this.n.push(...(normals ? normals[k] : n)); this.c.push(color.r * shade[k], color.g * shade[k], color.b * shade[k]); this.k.push(kind); });
    this.u.push(uv[0], uv[1], uv[2], uv[1], uv[2], uv[3], uv[0], uv[3]); this.i.push(s, s + 1, s + 2, s, s + 2, s + 3);
  }
  build() { const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.Float32BufferAttribute(a, n); g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n, 3)); g.setAttribute('uv', f(this.u, 2)); g.setAttribute('color', f(this.c, 3)); g.setAttribute('aKind', f(this.k, 1)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}

/** Footprint line of a lot, from the back of one side, around the front, to the back of the other. Outward is to the right of travel. */
function footprint(z0, z1, front, radius0, radius1, sideDepth) {
  const pts = []; const push = (x, z, nx, nz) => pts.push({ x, z, nx, nz, s: pts.length ? pts.at(-1).s + Math.hypot(x - pts.at(-1).x, z - pts.at(-1).z) : 0 });
  // z1 side first (towards the camera when driving north), then the front, then z0
  push(front - sideDepth, z1, 0, 1); push(front - radius1, z1, 0, 1); if (radius1 > 0.05) for (let k = 1; k < 8; k++) { const a = (k / 8) * Math.PI / 2; push(front - radius1 + Math.sin(a) * radius1, z1 - radius1 + Math.cos(a) * radius1, Math.sin(a), Math.cos(a)); }
  push(front, z1 - radius1, 1, 0); push(front, z0 + radius0, 1, 0); if (radius0 > 0.05) for (let k = 1; k < 8; k++) { const a = (k / 8) * Math.PI / 2; push(front - radius0 + Math.cos(a) * radius0, z0 + radius0 - Math.sin(a) * radius0, Math.cos(a), -Math.sin(a)); }
  push(front - radius0, z0, 0, -1); push(front - sideDepth, z0, 0, -1);
  return pts;
}

class Facade {
  constructor(wall, line) { this.w = wall; this.line = line; this.len = line.at(-1).s; }
  /** Point at distance s, height y, depth d inwards. `side` picks the normal at sharp corners. */
  at(s, y, d, side = 1) { const L = this.line; let k = 0; while (k < L.length - 2 && (side > 0 ? s >= L[k + 1].s - 1e-6 : s > L[k + 1].s + 1e-6)) k++; const a = L[k], b = L[k + 1], t = Math.min(1, Math.max(0, (s - a.s) / Math.max(b.s - a.s, 1e-6))); const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; let nx = -dz / l, nz = dx / l;
    const cross = Math.abs(a.nx * b.nz - a.nz * b.nx); if (cross > 1e-3 && cross < 0.5) { nx = a.nx + (b.nx - a.nx) * t; nz = a.nz + (b.nz - a.nz) * t; const m = Math.hypot(nx, nz); nx /= m; nz /= m; } return { p: [a.x + dx * t - nx * d, y, a.z + dz * t - nz * d], n: [nx, 0, nz] }; }
  cuts(s0, s1) { const c = [s0]; for (const v of this.line) if (v.s > s0 + 1e-3 && v.s < s1 - 1e-3) c.push(v.s); c.push(s1); return c; }
  /** Wall piece parallel to the line. */
  face(s0, s1, y0, y1, d, kind, color, uv = [0, 0, 1, 1], lo = 1, hi = 1) {
    const c = this.cuts(s0, s1); for (let i = 0; i < c.length - 1; i++) { const a = this.at(c[i], y0, d, 1), b = this.at(c[i + 1], y0, d, -1), f0 = (c[i] - s0) / (s1 - s0), f1 = (c[i + 1] - s0) / (s1 - s0); this.w.quad(a.p, b.p, [b.p[0], y1, b.p[2]], [a.p[0], y1, a.p[2]], kind, color, [uv[0] + (uv[2] - uv[0]) * f0, uv[1], uv[0] + (uv[2] - uv[0]) * f1, uv[3]], [lo, lo, hi, hi], [a.n, b.n, b.n, a.n]); }
  }
  /** Horizontal piece between two depths; up or down. */
  shelf(s0, s1, y, d0, d1, up, color, shade = 1) { const c = this.cuts(s0, s1); for (let i = 0; i < c.length - 1; i++) { const a = this.at(c[i], y, d0, 1).p, b = this.at(c[i + 1], y, d0, -1).p, e = this.at(c[i + 1], y, d1, -1).p, f = this.at(c[i], y, d1, 1).p; if (up) this.w.quad(a, b, e, f, PLASTER, color, undefined, [shade, shade, shade, shade]); else this.w.quad(f, e, b, a, PLASTER, color, undefined, [shade, shade, shade, shade]); } }
  cheek(s, y0, y1, d0, d1, right, color, shade = 1) { const a = this.at(s, y0, d0, right ? -1 : 1).p, b = this.at(s, y0, d1, right ? -1 : 1).p, q = [[...a], [...b], [b[0], y1, b[2]], [a[0], y1, a[2]]]; if (!right) q.reverse(); this.w.quad(...q, PLASTER, color, undefined, [shade, shade, shade, shade]); }
  /** Ledge, band or fin: a block that stands out of the wall by `out`. */
  block(s0, s1, y0, y1, out, color, lo = 0.93) { this.face(s0, s1, y0, y1, -out, PLASTER, color, undefined, lo, 1); this.shelf(s0, s1, y1, -out, 0, true, color); this.shelf(s0, s1, y0, -out, 0, false, color, 0.62); this.cheek(s0, y0, y1, -out, 0, false, color, 0.9); this.cheek(s1, y0, y1, -out, 0, true, color, 0.9); }
  /** Wall from s0 to s1 with recessed windows at the given places. */
  storey(s0, s1, y0, y1, windows, sill, head, color, trim, rand, deep = 0.24) {
    if (!windows.length) return this.face(s0, s1, y0, y1, 0, PLASTER, color, undefined, 0.94, 0.97);
    this.face(s0, s1, y0, sill, 0, PLASTER, color, undefined, 0.92, 0.97); this.face(s0, s1, head, y1, 0, PLASTER, color, undefined, 0.97, 0.9);
    let s = s0; for (const [a, b] of windows) { if (a > s + 1e-3) this.face(s, a, sill, head, 0, PLASTER, color, undefined, 0.97, 0.97); s = b;
      this.face(a, b, sill, head, deep, GLASS, WHITE, WINDOW(Math.floor(rand() * 8)), 1, 1); this.shelf(a, b, sill, 0, deep, true, trim, 0.9); this.shelf(a, b, head, 0, deep, false, color, 0.45); this.cheek(a, sill, head, 0, deep, true, color, 0.7); this.cheek(b, sill, head, 0, deep, false, color, 0.7); this.block(a - 0.08, b + 0.08, sill - 0.12, sill, 0.10, trim); }
    if (s1 > s + 1e-3) this.face(s, s1, sill, head, 0, PLASTER, color, undefined, 0.97, 0.97);
  }
}
const WHITE = new THREE.Color(1, 1, 1);
const PALETTE = [['#f2a48f', '#fbeee2', '#d9785f'], ['#a9dcc6', '#fbfaf2', '#3f9f8c'], ['#8fcbe0', '#fdfcf6', '#2f7fae'], ['#f3dc94', '#fffaf0', '#d99b3a'], ['#f4f1e8', '#9fd4cb', '#e08b78'], ['#eeb3bd', '#fff6f0', '#b75a78'], ['#cbbfe3', '#fdfbff', '#7d6bb0'], ['#f6efe1', '#f0b39c', '#4aa39a'], ['#b9e0b8', '#fffdf4', '#dd7f64']];

function box(w, x0, x1, y0, y1, z0, z1, color, kind = PLASTER, top = 1) {
  const v = (x, y, z) => [x, y, z];
  w.quad(v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), kind, color, undefined, [0.93, 0.93, 1, 1]); w.quad(v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), kind, color);
  w.quad(v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), kind, color); w.quad(v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), kind, color); if (top) w.quad(v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), kind, color); w.quad(v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), kind, color, undefined, [0.55, 0.55, 0.55, 0.55]);
}
function cylinder(w, x, z, r, y0, y1, color, seg = 16, cap = true) { for (let i = 0; i < seg; i++) { const a = (i / seg) * 6.2832, b = ((i + 1) / seg) * 6.2832, A0 = [Math.cos(a), 0, -Math.sin(a)], B0 = [Math.cos(b), 0, -Math.sin(b)]; w.quad([x + A0[0] * r, y0, z + A0[2] * r], [x + B0[0] * r, y0, z + B0[2] * r], [x + B0[0] * r, y1, z + B0[2] * r], [x + A0[0] * r, y1, z + A0[2] * r], PLASTER, color, undefined, undefined, [A0, B0, B0, A0]); if (cap) w.quad([x, y1, z], [x + A0[0] * r, y1, z + A0[2] * r], [x + B0[0] * r, y1, z + B0[2] * r], [x, y1, z], PLASTER, color); } }

function hotel(w, z0, z1, id, rand) {
  const pal = PALETTE[(id * 4 + (id >> 2)) % PALETTE.length], main = new THREE.Color(pal[0]), trim = new THREE.Color(pal[1]), accent = new THREE.Color(pal[2]);
  const style = id % 5, storeys = rand.int(2, style === 2 ? 3 : 5), top = GROUND_H + storeys * FLOOR_H, parapet = top + 0.95, len = z1 - z0, front = FRONT + (style === 3 ? -0.0 : 0);
  const r1 = style === 1 || style === 4 ? 3.4 : 0.02, r0 = style === 4 ? 3.4 : 0.02, line = footprint(z0, z1, front, r0, r1, 7.2), F = new Facade(w, line), sA = 7.2 - r1, sB = F.len - (7.2 - r0); // stretch that faces the avenue
  const mid = (sA + sB) / 2, span = sB - sA;
  const tower = style === 2 || style === 0 ? 1 : 0, towerW = tower ? 3.6 : 0, fins = style === 2;
  // windows of one storey, the same on every floor
  const slots = []; const lay = (a, b, wide, gap) => { const n = Math.max(1, Math.floor((b - a + gap) / (wide + gap))), used = n * wide + (n - 1) * gap, s = a + (b - a - used) / 2; for (let i = 0; i < n; i++) slots.push([s + i * (wide + gap), s + i * (wide + gap) + wide]); };
  const wide = [1.5, 2.3, 1.35, 1.9, 2.1][style], gap = [1.15, 0.75, 0.95, 0.8, 0.5][style];
  if (tower) { lay(sA + 0.7, mid - towerW / 2 - 0.4, wide, gap); lay(mid + towerW / 2 + 0.4, sB - 0.7, wide, gap); } else { if (r1 > 1) slots.push([sA - r1 * 0 + 0.5, sA + r1 * 1.5708 - 0.3]); lay(sA + (r1 > 1 ? r1 * 1.5708 + 0.5 : 0.7), sB - (r0 > 1 ? r0 * 1.5708 + 0.5 : 0.7), wide, gap); if (r0 > 1) slots.push([sB - r0 * 1.5708 + 0.3, sB - 0.5]); }
  const sideA = [[2.2, 3.4]], sideB = [[F.len - 3.4, F.len - 2.2]];
  for (let f = 0; f < storeys; f++) { const y0 = GROUND_H + f * FLOOR_H + (f ? 0 : 0.55), y1 = GROUND_H + (f + 1) * FLOOR_H, base = GROUND_H + f * FLOOR_H, sill = base + 1.05, head = base + 2.62;
    F.storey(0, F.len, y0, y1, [...sideA, ...slots, ...sideB].filter(([a, b]) => b > a && (r1 < 1 || a > 4.2 || b < 3.6) && (r0 < 1 || b < F.len - 4.2 || a > F.len - 3.6)), sill, head, main, trim, rand);
    if (style === 0 || style === 1 || style === 4) F.block(sA + 0.1, sB - 0.1, head + 0.14, head + 0.32, style === 0 ? 0.42 : 0.62, trim); // eyebrows
    if (style === 1 || style === 4) for (const k of [0.38, 0.58]) F.block(sA + 0.05, sB - 0.05, base + k, base + k + 0.09, 0.05, accent);
    if (style === 3) for (const [a, b] of slots) { if ((Math.round(a) + f) % 2 === 0) { F.block(a - 0.3, b + 0.3, base + 0.12, base + 0.27, 1.05, trim); const n = 7; for (let q = 0; q <= n; q++) { const s = a - 0.25 + ((b - a + 0.5) * q) / n; F.block(s - 0.02, s + 0.02, base + 0.27, base + 1.12, 1.0, accent); } F.block(a - 0.3, b + 0.3, base + 1.12, base + 1.18, 1.02, accent); } else F.block(a - 0.2, b + 0.2, head + 0.1, head + 0.24, 0.5, trim); }
    if (style === 2) for (const [a, b] of slots) F.block(a, b, base + 0.34, base + 0.86, 0.05, accent);
    if (style === 0) for (const [a, b] of slots) if (rand() < 0.4) for (let q = 0; q < 6; q++) F.block(a + (b - a) * (q + 0.25) / 6, a + (b - a) * (q + 0.6) / 6, base + 0.36, base + 0.92, 0.05, accent);
    if (rand() < 0.75 && slots.length) { const [a, b] = rand.pick(slots), q = F.at((a + b) / 2, sill - 0.05, -0.28); const [x, y, z] = q.p; box(w, x - 0.42, x + 0.18, y, y + 0.42, z - 0.33, z + 0.33, new THREE.Color('#b9b4a8')); }
  }
  // bands: over the arcade, under the roof, parapet with steps
  F.block(0, F.len, GROUND_H, GROUND_H + 0.55, 0.16, trim); F.block(0, F.len, GROUND_H + 0.55, GROUND_H + 0.66, 0.24, accent);
  F.face(0, F.len, top, parapet, 0, PLASTER, main); F.block(0, F.len, parapet - 0.16, parapet, 0.14, trim); F.block(sA, sB, top + 0.18, top + 0.30, 0.07, accent); F.block(sA, sB, top + 0.42, top + 0.50, 0.07, trim); F.shelf(0, F.len, parapet, 0, 0.3, true, trim); F.face(0, F.len, top, parapet, 0.3, PLASTER, main);
  // roof
  w.quad([BACK, top + 0.02, z1], [front - 0.1, top + 0.02, z1], [front - 0.1, top + 0.02, z0], [BACK, top + 0.02, z0], PLASTER, new THREE.Color('#cfc8ba'), undefined, [0.8, 0.8, 0.8, 0.8]);
  const zm = (z0 + z1) / 2, back = front - 7.2;
  for (const [z, s] of [[z1, 1], [z0, -1]]) { const a = [BACK, 0, z], b = [back, 0, z], c = [back, parapet, z], d = [BACK, parapet, z]; if (s > 0) w.quad(a, b, c, d, PLASTER, main, undefined, [0.75, 0.75, 0.97, 0.97]); else w.quad(b, a, d, c, PLASTER, main, undefined, [0.75, 0.75, 0.97, 0.97]); }
  if (tower) { // pylon through the roof with fins and the name
    const zt = zm, h = parapet + (fins ? 4.2 : 2.6); box(w, front - 1.4, front + 0.55, GROUND_H + 0.66, h, zt - towerW / 2, zt + towerW / 2, trim); for (let q = -1; q <= 1; q++) box(w, front + 0.5, front + (q ? 0.8 : 1.0), GROUND_H + 1.2, h + (q ? 0.35 : 0.8), zt + q * 0.95 - 0.16, zt + q * 0.95 + 0.16, q ? accent : main); for (let q = 0; q < 3; q++) box(w, front - 1.5, front + 0.66, h - 0.5 - q * 0.42, h - 0.32 - q * 0.42, zt - towerW / 2 - 0.1, zt + towerW / 2 + 0.1, accent);
  } else if (style === 1) { const cz = z1 - 3.4, cx = front - 3.4; cylinder(w, cx, cz, 1.35, top, parapet + 3.4, trim, 18); for (let q = 0; q < 4; q++) cylinder(w, cx, cz, 1.45, parapet + 1.7 + q * 0.42, parapet + 1.88 + q * 0.42, accent, 18); cylinder(w, cx, cz, 0.7, parapet + 3.4, parapet + 4.0, accent, 14); cylinder(w, cx, cz, 0.05, parapet + 4, parapet + 6.4, trim, 6, false); }
  else if (style === 3) { box(w, front - 0.35, front + 0.1, parapet, parapet + 0.8, zm - len * 0.26, zm + len * 0.26, main); box(w, front - 0.35, front + 0.14, parapet + 0.8, parapet + 0.95, zm - len * 0.27, zm + len * 0.27, trim); box(w, front - 0.35, front + 0.1, parapet + 0.95, parapet + 1.6, zm - len * 0.13, zm + len * 0.13, main); box(w, front - 0.35, front + 0.14, parapet + 1.6, parapet + 1.75, zm - len * 0.14, zm + len * 0.14, trim); }
  for (let q = 0; q < 3; q++) { const x = front - rand.range(4, 14), z = zm + rand.range(-0.4, 0.4) * len, s = rand.range(0.7, 1.5); box(w, x - s, x + s, top, top + s * 1.1, z - s, z + s, new THREE.Color(q ? '#b5b0a5' : '#d8d2c4')); }
  if (id % 3 === 0) { const x = front - 9, z = z0 + 4; cylinder(w, x, z, 1.5, top + 2.2, top + 4.8, new THREE.Color('#9a7b5a'), 12); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) box(w, x + a - 0.07, x + a + 0.07, top, top + 2.2, z + b - 0.07, z + b + 0.07, new THREE.Color('#5d6467')); }
  // hotel name: standing on the roof, or on the band over the arcade facing the traffic
  const nm = NAME(id % NAMES.length), sw = Math.min(len * 0.62, 10), sh = sw / 8, letters = (x, y, z, wd, h) => { w.quad([x, y, z + wd / 2], [x, y, z - wd / 2], [x, y + h, z - wd / 2], [x, y + h, z + wd / 2], CUT, WHITE, nm); w.quad([x - 0.04, y, z - wd / 2], [x - 0.04, y, z + wd / 2], [x - 0.04, y + h, z + wd / 2], [x - 0.04, y + h, z - wd / 2], CUT, WHITE, [nm[2], nm[1], nm[0], nm[3]]); };
  if (style === 1 || style === 4) { letters(front - 0.5, parapet + 0.5, zm - 1, sw * 1.05, sh * 1.35); for (let q = -2; q <= 2; q++) box(w, front - 0.62, front - 0.54, parapet - 0.2, parapet + 0.5 + sh * 1.1, zm - 1 + q * sw * 0.22 - 0.03, zm - 1 + q * sw * 0.22 + 0.03, new THREE.Color('#59646a')); } else { const lw = Math.min(sw, len * 0.42), lh = lw / 8 * 1.3, z = zm + (tower ? len * 0.26 : 0); box(w, front, front + 0.46, GROUND_H + 0.56, GROUND_H + 0.90 + lh, z - lw / 2 - 0.25, z + lw / 2 + 0.25, accent.clone().multiplyScalar(0.42)); letters(front + 0.52, GROUND_H + 0.72, z, lw, lh); }
  // blade sign, read while driving
  { const z = z1 - 1.1, x0 = front + 0.18, y = GROUND_H + 1.3, sg = SIGN(id % SHOPS.length), wd = 1.9, h = 0.52; box(w, front, front + 0.2, y + 0.2, y + 0.3, z - 0.03, z + 0.03, accent); w.quad([x0, y, z + 0.05], [x0 + wd, y, z + 0.05], [x0 + wd, y + h, z + 0.05], [x0, y + h, z + 0.05], PRINT, WHITE, sg); w.quad([x0 + wd, y, z - 0.05], [x0, y, z - 0.05], [x0, y + h, z - 0.05], [x0 + wd, y + h, z - 0.05], PRINT, WHITE, sg); }
  // arcade: ceiling with beams, shop fronts, signs
  w.quad([ARCADE, GROUND_H, z0], [front, GROUND_H, z0], [front, GROUND_H, z1], [ARCADE, GROUND_H, z1], PLASTER, trim, undefined, [0.42, 0.62, 0.62, 0.42]); const bays = Math.max(2, Math.round(len / 5.5));
  for (let b = 0; b < bays; b++) { const a = z0 + (len * b) / bays, c = z0 + (len * (b + 1)) / bays; w.quad([ARCADE, 0.15, c], [ARCADE, 0.15, a], [ARCADE, 3.6, a], [ARCADE, 3.6, c], PRINT, WHITE, SHOP(id + b), [0.62, 0.62, 0.5, 0.5]); w.quad([ARCADE, 3.6, c], [ARCADE, 3.6, a], [ARCADE, GROUND_H, a], [ARCADE, GROUND_H, c], PLASTER, main, undefined, [0.55, 0.55, 0.4, 0.4]); const sg = SIGN((id * 3 + b) % SHOPS.length), zc = (a + c) / 2; if (b % 2 === 0) w.quad([ARCADE + 0.06, 3.62, zc + 1.6], [ARCADE + 0.06, 3.62, zc - 1.6], [ARCADE + 0.06, 4.22, zc - 1.6], [ARCADE + 0.06, 4.22, zc + 1.6], PRINT, WHITE, sg, [0.9, 0.9, 0.9, 0.9]); if (b) box(w, ARCADE, front - 0.1, GROUND_H - 0.32, GROUND_H, a - 0.14, a + 0.14, trim); }
  box(w, front - 0.42, front, GROUND_H - 0.42, GROUND_H, z0, z1, trim);
  // awnings over the pavement
  const aw = rand() < 0.86, col = accent.clone().multiplyScalar(0.9); if (aw) { const n = Math.max(1, Math.round(len / 7)), out = 2.1, y1 = GROUND_H - 0.02, y0 = GROUND_H - 0.95; for (let q = 0; q < n; q++) { const a = z0 + (len * q) / n + 0.45, c = z0 + (len * (q + 1)) / n - 0.45, x = front + 0.17, m = c - a; w.quad([x + out, y0, c], [x + out, y0, a], [x, y1, a], [x, y1, c], CLOTH, col, [0, 0, m, 1]); w.quad([x + out, y0, a], [x + out, y0, c], [x, y1 - 0.02, c], [x, y1 - 0.02, a], CLOTH, col, [0, 0, m, 1], [0.5, 0.5, 0.5, 0.5]); w.quad([x + out + 0.005, y0 - 0.26, c], [x + out + 0.005, y0 - 0.26, a], [x + out, y0, a], [x + out, y0, c], CLOTH, col, [0, 0, m, 1]); for (const [z, s] of [[c, 1], [a, -1]]) { const A0 = [x, y0, z], B0 = [x + out, y0, z], C0 = [x, y1, z]; if (s > 0) w.quad(A0, B0, C0, C0, CLOTH, col, [0, 0, 1, 1]); else w.quad(B0, A0, C0, C0, CLOTH, col, [0, 0, 1, 1]); } } }
  // bougainvillea climbing a corner, on some
  if (id % 4 === 1) for (let q = 0; q < 90; q++) { const y = 1 + q * 0.09, s = 0.16 + rand() * 0.2, z = z0 + 0.5 + rand.range(-0.55, 0.55) * (1 - q / 140), x = front + 0.1 + rand() * 0.28, c = new THREE.Color().setHSL(0.79 + rand() * 0.06, 0.6, 0.38 + rand() * 0.25); if (rand() < 0.3) c.setHSL(0.3, 0.45, 0.25); w.quad([x, y - s, z + s], [x + s * 0.4, y - s * 0.6, z - s], [x + 0.1, y + s, z - s * 0.7], [x, y + s * 0.7, z + s], PLASTER, c); }
  return { z0, z1, top: parapet, front };
}

/** Street plan: lots of 14 to 24 m that fill each 60 m chunk, so a chunk can be moved on its own. */
export function planLots() { const r = rng(1935), lots = []; const cuts = [[22, 17, 21], [18, 24, 18], [30, 16, 14], [15, 21, 24], [20, 20, 20], [26, 34]]; let id = 0; for (let c = 0; c < CHUNKS; c++) { let z = c * CHUNK; for (const len of cuts[Math.floor(r() * cuts.length)]) { lots.push({ chunk: c, z0: z, z1: z + len, id: id++ }); z += len; } } return lots; }

/** The room behind a shop window, worked out from the eye's line: back wall with shelves, lamps, floor, and guests half way in. */
const SHOP_ROOM = /* glsl */`
  vec3 shopRoom(vec3 P, vec3 d, float id){
    float D = 4.2; d.x = min(d.x, -.05); float tb = D / -d.x, tf = d.y < 0. ? (P.y - .15) / -d.y : 1e3, tc = d.y > 0. ? (3.5 - P.y) / d.y : 1e3; float t = min(tb, min(tf, tc)); vec3 h = P + d * t, tone = .5 + .5 * cos(6.2832 * (stH(id + 2.) + vec3(.02, .22, .45))); vec3 c;
    if (t == tb) { c = mix(vec3(.34, .22, .13), tone * .36, .55); float sh = fract(h.y / .62), row = floor(h.y / .62); if (h.y > .9 && h.y < 2.8) { c = mix(c, vec3(.10, .06, .04), smoothstep(.10, .06, sh)); vec2 g = vec2(floor(h.z / .17), row); float k = stH(g.x + g.y * 41. + id * 7.); float bottle = step(.12, sh) * step(sh, .30 + .52 * k) * step(abs(fract(h.z / .17) - .5), .34); c = mix(c, mix(vec3(.30, .22, .12), .5 + .5 * cos(6.2832 * (k * 3.7 + vec3(0., .18, .40))), .30) * (.18 + .42 * stH(k * 19.)), bottle * .8); } c *= .55 + .6 * exp(-pow((h.y - 2.3) * .8, 2.)); }
    else if (t == tf) { vec2 q = floor(h.xz / .5); c = mix(vec3(.10, .09, .08), vec3(.30, .27, .23), mod(q.x + q.y, 2.)); c *= .6; }
    else c = vec3(.22, .19, .16);
    c *= mix(1.15, .55, clamp(t / 9., 0., 1.));
    float tl = 1.5 / -d.x; vec3 l = P + d * tl; if (tl < t) { vec2 q = vec2((fract(l.z / 1.3) - .5) * 1.3, l.y - 2.55); c = mix(c, vec3(2.2, 1.55, .85), smoothstep(.13, .10, length(q))); c += vec3(.55, .33, .14) * exp(-dot(q, q) * 9.); }
    float tm = 2.3 / -d.x; vec3 m = P + d * tm; if (tm < t) { float s = floor(m.z / .95), k = stH(s + id * 3.); vec2 q = vec2((fract(m.z / .95) - .5) * .95, m.y); if (k > .42) { float head = length((q - vec2(0., 1.22 + .4 * step(.75, k))) * vec2(1., .85)) - .115, body = length(max(abs(q - vec2(0., .68 + .4 * step(.75, k))) - vec2(.13, .24), 0.)) - .10; c = mix(c, (.5 + .5 * cos(6.2832 * (k * 5. + vec3(0., .35, .6)))) * .34 + .02, smoothstep(.01, -.01, body)); c = mix(c, vec3(.27, .16, .10) * (.6 + k * .6), smoothstep(.01, -.01, head)); } c = mix(c, vec3(.13, .08, .05), step(abs(m.y - .82), .03) * step(.3, k)); }
    return c * .85; }`;

export function createHotels({ scene, surfaces, renderer }) {
  const atlas = canvasTexture(A, A, drawAtlas, { anisotropy: renderer.capabilities.getMaxAnisotropy() });
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, envMapIntensity: 1 });
  material.onBeforeCompile = (s) => {
    s.uniforms.tAtlas = { value: atlas }; s.uniforms.tWall = { value: surfaces.stucco.color }; s.uniforms.tWallN = { value: surfaces.stucco.normal };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aKind; varying float vKind; varying vec2 vU; varying vec3 vW, vWN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind = aKind; vU = uv; vW = (modelMatrix * vec4(position, 1.)).xyz; vWN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vKind; varying vec2 vU; varying vec3 vW, vWN; uniform sampler2D tAtlas, tWall, tWallN; ${NOISE} ${STREET}
${SHOP_ROOM}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
        float rgh = .9, lightUp = 0.; vec3 inside = vec3(0.); bool pane = false; vec3 wn = abs(vWN); vec2 wuv = wn.x > .6 ? vW.zy : wn.y > .6 ? vW.xz : vW.xy; vec3 nTan = vec3(0.);
        if (vKind < .5) { vec4 t = texture2D(tWall, wuv / 3.); diffuseColor.rgb *= t.rgb * t.rgb; float big = fbm(wuv / vec2(5., 7.), 999.); diffuseColor.rgb *= .84 + .30 * big; diffuseColor.rgb *= mix(vec3(.78, .74, .68), vec3(1.), smoothstep(.0, 1.6, vW.y + big - .4)); nTan = texture2D(tWallN, wuv / 3.).xyz * 2. - 1.; }
        else if (vKind < 2.5) { vec4 t = texture2D(tAtlas, vU); diffuseColor.rgb *= t.rgb; float lum = dot(t.rgb, vec3(.33)); rgh = vKind < 1.5 ? mix(.06, .6, smoothstep(.10, .45, lum)) : mix(.12, .7, smoothstep(.06, .3, lum)); pane = vKind < 1.5 && lum < .2;
          vec2 at = vec2(vU.x, 1. - vU.y) * 2048.; if (vKind > 1.5 && at.y > 320. && at.y < 704.) { vec2 l = vec2(mod(at.x, 512.), at.y - 320.); float a = step(18., l.x) * step(l.x, 194.) + step(318., l.x) * step(l.x, 494.), wd = max(fwidth(l.x), fwidth(l.y)); a *= smoothstep(48., 52., l.y) * smoothstep(306., 302., l.y); float frame = smoothstep(4., 7., min(min(abs(l.x - 18.), abs(l.x - 194.)), min(abs(l.x - 318.), abs(l.x - 494.)))); a *= frame; float dr = step(222., l.x) * step(l.x, 290.) * step(58., l.y) * step(l.y, 248.); if (max(a, dr) > .5) { pane = true; rgh = .05; diffuseColor.rgb = vec3(.012); vec3 d = normalize(vW - cameraPosition); inside = shopRoom(vW, d, floor(at.x / 512.) + floor(vW.z / 7.)); vec2 nu = vec2((l.x < 256. ? l.x - 22. : l.x - 322.) / 168., (l.y - 66.) / 44.); if (dr < .5 && nu.y > 0. && nu.y < 1. && nu.x > 0. && nu.x < 1.) { float pick = floor(vW.z / 7.) + floor(at.x / 512.) * 3. + (l.x < 256. ? 0. : 5.); vec4 nn = texture2D(tAtlas, vec2((mod(pick, 2.) + nu.x) * .5, 1. - (704. + (floor(mod(pick * .5, 8.)) + nu.y) * 128.) / 2048.)); inside += nn.rgb * nn.a * 1.1; } } } }
        else if (vKind < 3.5) { float a = fwidth(vU.x * 1.9) + 1e-3, k = abs(fract(vU.x * 1.9) - .5) * 2.; diffuseColor.rgb = mix(vec3(.86, .84, .78), diffuseColor.rgb, smoothstep(.5 - a * 2., .5 + a * 2., k)) * (.92 + .1 * vn(vW.zy * 9., 999.)); rgh = .85; }
        else { vec4 t = texture2D(tAtlas, vU); if (t.a < .5) discard; diffuseColor.rgb = t.rgb; lightUp = .35; rgh = .4; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = rgh;')
      .replace('#include <normal_fragment_maps>', 'if (vKind < .5) { vec3 g = wn.x > .6 ? vec3(0., nTan.y, nTan.x) : wn.y > .6 ? vec3(nTan.x, 0., nTan.y) : vec3(nTan.xy, 0.); normal = normalize(normal + mat3(viewMatrix) * g * .22); }')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * lightUp + inside;')
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n if (pane) { vec3 V = normalize(vViewPosition), Rw = inverseTransformDirection(reflect(-V, normal), viewMatrix); vec4 st = street(cameraPosition - vViewPosition * mat3(viewMatrix) + vec3(.6, 0., 0.), Rw); radiance = mix(radiance, st.rgb * 1.1, st.a); }`);
  };
  const lots = planLots(), chunks = [], solids = [];
  for (let c = 0; c < CHUNKS; c++) { const w = new Wall(); for (const lot of lots.filter((l) => l.chunk === c)) solids.push({ ...lot, ...hotel(w, lot.z0 - c * CHUNK, lot.z1 - c * CHUNK, lot.id, rng(lot.id * 77 + 5)), chunk: c }); const m = new THREE.Mesh(w.build(), material); m.castShadow = m.receiveShadow = true; scene.add(m); chunks.push(m); }
  return { chunks, lots, solids, material };
}

/** Towers of the city behind the hotels and at the end of the strip: one draw, wrapped around the player in the shader. */
export function createSkyline({ scene, eye }) {
  const r = rng(404), n = 150, g = new THREE.InstancedBufferGeometry(), b = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); g.index = b.index; g.attributes.position = b.attributes.position; g.attributes.normal = b.attributes.normal; const a = [], d = [], h = [];
  for (let i = 0; i < n; i++) { const far = r(), x = -90 - far * 900 + (r() < 0.1 ? 0 : 0); a.push(x, r() * 7200 - 3600); d.push(r.range(16, 44), r.range(18, 60) * (1 + far * 2.2), r.range(16, 40)); h.push(r(), r()); }
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(a), 2)); g.setAttribute('aD', new THREE.InstancedBufferAttribute(new Float32Array(d), 3)); g.setAttribute('aH', new THREE.InstancedBufferAttribute(new Float32Array(h), 2)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ uniforms: { uEye: eye }, vertexShader: 'attribute vec2 aP, aH; attribute vec3 aD; uniform vec3 uEye; varying vec3 vN, vO; varying float vH, vDist; void main(){ float z = mod(aP.y - uEye.z + 3600., 7200.) - 3600. + uEye.z; float far = abs(z - uEye.z); float x = aP.x + smoothstep(1500., 3600., far) * 420. * aH.y; vec3 q = position * aD; vO = q; vN = normal; vH = aH.x; q += vec3(x, 0., z); vDist = length(q - cameraPosition); gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.); }',
    fragmentShader: 'varying vec3 vN, vO; varying float vH, vDist; void main(){ vec3 wall = mix(vec3(.80, .77, .72), mix(vec3(.62, .72, .78), vec3(.88, .74, .66), step(.6, vH)), step(.3, vH)); vec2 u = abs(vN.x) > .5 ? vO.zy : vO.xy; vec2 f = fract(u / vec2(3.2, 3.3)), w = fwidth(u / 3.2); float win = smoothstep(.2, .26, f.x) * smoothstep(.95, .9, f.x) * smoothstep(.3, .36, f.y) * smoothstep(.92, .86, f.y); win = mix(win, .34, clamp(max(w.x, w.y) * 1.6, 0., 1.)); float lit = .42 + .95 * max(dot(vN, normalize(vec3(.72, .8, .22))), 0.); vec3 c = mix(wall, vec3(.12, .20, .27), win * step(vN.y, .5)) * lit; c = mix(c, vec3(.60, .76, .87), 1. - exp(-pow(vDist * .00062, 1.25))); gl_FragColor = vec4(c, 1.); }' });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh); return mesh;
}
