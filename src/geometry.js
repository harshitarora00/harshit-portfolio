/* ---------- vectors and procedural models (no model files needed) ---------- */
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class Builder {
  constructor() { this.p = []; this.n = []; this.c = []; this.s = []; this.i = []; }
  get count() { return this.p.length / 3; }
  vert(p, n, c, sway = 0) {
    this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]);
    this.c.push(c[0], c[1], c[2], c[3] || 0); this.s.push(sway);
    return this.count - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  /* flat triangle with its own normal (fins, teeth) */
  face(a, b, c, col, sway = 0) {
    const n = norm(cross(sub(b, a), sub(c, a)));
    this.tri(this.vert(a, n, col, sway), this.vert(b, n, col, sway), this.vert(c, n, col, sway));
  }
  tube(path, radii, sides, color, sway = () => 0) {
    const start = this.count, L = path.length;
    let side = null;
    for (let j = 0; j < L; j++) {
      const t = j / (L - 1);
      const dir = norm(sub(path[Math.min(j + 1, L - 1)], path[Math.max(j - 1, 0)]));
      if (!side) side = norm(cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
      side = norm(sub(side, mul(dir, dot(side, dir))));
      const up = cross(dir, side);
      for (let k = 0; k <= sides; k++) {
        const a = k / sides * Math.PI * 2;
        const n = add(mul(side, Math.cos(a)), mul(up, Math.sin(a)));
        this.vert(add(path[j], mul(n, radii[j])), n, color(t, a), sway(t));
      }
    }
    for (let j = 0; j < L - 1; j++) for (let k = 0; k < sides; k++) {
      const a = start + j * (sides + 1) + k, b = a + sides + 1;
      this.quad(a, a + 1, b + 1, b);
    }
  }
  blob(center, size, lat, lon, color, bump = () => 1) {
    const start = this.count;
    for (let j = 0; j <= lat; j++) {
      const th = j / lat * Math.PI;
      for (let k = 0; k <= lon; k++) {
        const ph = k / lon * Math.PI * 2;
        const d = [Math.sin(th) * Math.cos(ph), Math.cos(th), Math.sin(th) * Math.sin(ph)];
        const r = bump(d);
        const p = [center[0] + d[0] * size[0] * r, center[1] + d[1] * size[1] * r, center[2] + d[2] * size[2] * r];
        this.vert(p, norm([d[0] / size[0], d[1] / size[1], d[2] / size[2]]), color(d, r));
      }
    }
    for (let j = 0; j < lat; j++) for (let k = 0; k < lon; k++) {
      const a = start + j * (lon + 1) + k, b = a + lon + 1;
      this.quad(a, a + 1, b + 1, b);
    }
  }
  /* height field */
  ground(x0, x1, z0, z1, nx, nz, height, color) {
    const start = this.count, e = 0.15;
    for (let j = 0; j <= nz; j++) for (let k = 0; k <= nx; k++) {
      const x = mix(x0, x1, k / nx), z = mix(z0, z1, j / nz), y = height(x, z);
      const n = norm([height(x - e, z) - height(x + e, z), 2 * e, height(x, z - e) - height(x, z + e)]);
      this.vert([x, y, z], n, color(x, y, z));
    }
    for (let j = 0; j < nz; j++) for (let k = 0; k < nx; k++) {
      const a = start + j * (nx + 1) + k, b = a + nx + 1;
      this.quad(a, b, b + 1, a + 1);
    }
  }
}

/* ----- swimmers: nose points to +x ----- */
function loft(b, segs, sides, x0, x1, shape, color) {
  const start = b.count;
  for (let j = 0; j <= segs; j++) {
    const s = j / segs, [hh, hw, yc] = shape(s);
    for (let k = 0; k <= sides; k++) {
      const a = k / sides * Math.PI * 2, cy = Math.cos(a), sz = Math.sin(a);
      b.vert([mix(x0, x1, s), yc + cy * hh, sz * hw], norm([(0.5 - s) * 0.35, cy / Math.max(hh, 0.02) * 0.1, sz / Math.max(hw, 0.02) * 0.1]), color(s, cy));
    }
  }
  for (let j = 0; j < segs; j++) for (let k = 0; k < sides; k++) {
    const a = start + j * (sides + 1) + k, c = a + sides + 1;
    b.quad(a, a + 1, c + 1, c);
  }
}

function fishModel() {
  const b = new Builder();
  const col = (s, cy) => {
    const t = smooth(-0.35, 0.65, cy);
    return [mix(0.82, 0.16, t), mix(0.86, 0.27, t), mix(0.88, 0.36, t)];
  };
  loft(b, 22, 14, -0.74, 1.0, s => {
    const body = Math.pow(Math.sin(Math.PI * Math.pow(s, 0.85)), 0.82);
    const stalk = 0.055 * (1 - s);
    return [0.31 * body + stalk, 0.13 * body + stalk * 0.35, 0];
  }, col);
  const fin = [0.34, 0.46, 0.55];
  b.face([-0.7, 0, 0], [-1.18, 0.34, 0], [-0.94, 0, 0], fin);
  b.face([-0.7, 0, 0], [-0.94, 0, 0], [-1.18, -0.34, 0], fin);
  b.face([0.34, 0.27, 0], [-0.12, 0.46, 0], [-0.4, 0.19, 0], fin);
  b.face([-0.18, -0.24, 0], [-0.42, -0.38, 0], [-0.46, -0.12, 0], fin);
  b.face([0.36, -0.06, 0.12], [0.02, -0.2, 0.3], [0.14, -0.02, 0.13], fin);
  b.face([0.36, -0.06, -0.12], [0.14, -0.02, -0.13], [0.02, -0.2, -0.3], fin);
  return b;
}

function dolphinModel() {
  const b = new Builder();
  const col = (s, cy) => {
    const t = smooth(-0.55, 0.25, cy);
    return [mix(0.55, 0.075, t), mix(0.57, 0.11, t), mix(0.62, 0.16, t)];
  };
  loft(b, 34, 16, -0.95, 1.12, s => {
    const body = Math.pow(Math.sin(Math.PI * clamp(Math.pow(s / 0.9, 0.9), 0, 1)), 0.75) * 0.255;
    const beak = s > 0.78 ? 0.055 * (1 - smooth(0.93, 1.0, s)) : 0;
    const r = Math.max(body, beak, 0.035 * (1 - s));
    return [r, r * 0.82, s > 0.8 ? -0.035 * smooth(0.8, 0.92, s) : 0];
  }, col);
  const fin = [0.07, 0.1, 0.15];
  b.face([0.16, 0.23, 0], [-0.22, 0.56, 0], [-0.12, 0.33, 0], fin);
  b.face([0.16, 0.23, 0], [-0.12, 0.33, 0], [-0.3, 0.2, 0], fin);
  b.face([-0.9, 0, 0], [-1.24, 0, 0.4], [-1.08, 0, 0], fin);
  b.face([-0.9, 0, 0], [-1.08, 0, 0], [-1.24, 0, -0.4], fin);
  b.face([0.42, -0.14, 0.18], [0.02, -0.4, 0.46], [0.18, -0.18, 0.17], fin);
  b.face([0.42, -0.14, -0.18], [0.18, -0.18, -0.17], [0.02, -0.4, -0.46], fin);
  return b;
}

function mantaModel() {
  const b = new Builder(), U = 44, V = 16;
  const r = rng(7);
  const spots = Array.from({ length: 16 }, () => [mix(-0.45, 0.45, r()), mix(0.35, 0.85, r()), mix(0.018, 0.05, r())]);
  for (const top of [1, -1]) {
    const start = b.count;
    for (let j = 0; j <= V; j++) for (let k = 0; k <= U; k++) {
      const u = k / U * 2 - 1, v = j / V, a = Math.abs(u);
      const lead = 0.62 - 0.9 * Math.pow(a, 1.55), trail = -0.62 + 0.34 * Math.pow(a, 0.75);
      const x = mix(lead, trail, v) * 1.25;
      const thick = (0.2 * Math.exp(-u * u * 16) + 0.045 * (1 - a)) * Math.sin(Math.PI * clamp(v, 0.02, 0.98));
      let c;
      if (top > 0) {
        const patch = smooth(0.11, 0.05, Math.hypot(a - 0.22, (v - 0.26) * 0.7));
        c = [mix(0.022, 0.45, patch), mix(0.035, 0.5, patch), mix(0.055, 0.55, patch)];
      } else {
        const spot = spots.some(s => Math.hypot(u - s[0], (v - s[1]) * 0.6) < s[2]) || a > 0.82;
        c = spot ? [0.05, 0.065, 0.09] : [0.8, 0.84, 0.86];
      }
      b.vert([x, top * thick, u * 2.25], norm([0, top, u * 0.25]), c, Math.pow(a, 1.7) * 0.72);
    }
    for (let j = 0; j < V; j++) for (let k = 0; k < U; k++) {
      const a = start + j * (U + 1) + k, c = a + U + 1;
      b.quad(a, a + 1, c + 1, c);
    }
  }
  const dark = [0.025, 0.04, 0.06];
  for (const s of [1, -1]) b.tube([[0.7, 0, 0.2 * s], [0.98, -0.02, 0.25 * s], [1.16, -0.1, 0.2 * s]], [0.075, 0.05, 0.012], 7, () => dark);
  b.tube([[-0.7, 0, 0], [-1.3, 0, 0], [-1.9, -0.03, 0], [-2.6, -0.06, 0]], [0.05, 0.028, 0.016, 0.004], 6, () => dark);
  return b;
}

/* flippers and flukes: a thin blade between a leading and a trailing edge, root to tip */
function paddle(b, lead, trail, thick, color, sway) {
  const V = 5;
  for (const top of [1, -1]) {
    const start = b.count;
    for (let j = 0; j < lead.length; j++) for (let k = 0; k <= V; k++) {
      const u = j / (lead.length - 1), v = k / V;
      const p = add(lead[j], mul(sub(trail[j], lead[j]), v));
      p[1] += top * thick * (1 - u * 0.7) * Math.sin(Math.PI * clamp(v, 0.04, 0.96));
      b.vert(p, [0, top, 0], color(u, v, top), sway(u));
    }
    for (let j = 0; j < lead.length - 1; j++) for (let k = 0; k < V; k++) {
      const q = start + j * (V + 1) + k, r = q + V + 1;
      b.quad(q, q + 1, r + 1, r);
    }
  }
}

function turtleModel() {
  const b = new Builder();
  b.blob([0, 0.05, 0], [0.92, 0.36, 0.72], 48, 64, d => {
    if (d[1] < -0.12) return [0.62, 0.55, 0.3];
    const row = Math.abs(d[2]) < 0.34 ? 0 : 1;
    if (Math.abs(Math.sin(d[0] * 5 + row * 1.57)) < 0.17 || Math.abs(Math.abs(d[2]) - 0.34) < 0.035 || Math.abs(d[1] - 0.14) < 0.05) return [0.42, 0.32, 0.12];
    const g = 0.75 + 0.7 * Math.abs(Math.sin(d[0] * 17 + d[2] * 9) * Math.sin(d[2] * 21));
    return [0.17 * g, 0.13 * g, 0.045 * g];
  });
  const skin = d => d[1] < -0.2 ? [0.6, 0.54, 0.3] : Math.sin(d[0] * 14) * Math.sin(d[1] * 13) * Math.sin(d[2] * 15) > 0.1 ? [0.07, 0.09, 0.05] : [0.28, 0.34, 0.19];
  b.tube([[0.7, 0, 0], [1.02, 0.06, 0]], [0.17, 0.15], 10, () => [0.28, 0.33, 0.19]);
  b.blob([1.16, 0.09, 0], [0.27, 0.18, 0.18], 20, 24, skin);
  for (const s of [1, -1]) b.blob([1.27, 0.13, 0.15 * s], [0.045, 0.045, 0.03], 8, 8, () => [0.004, 0.004, 0.004]);
  const hide = (u, v) => v < 0.1 ? [0.5, 0.48, 0.24] : Math.sin(u * 23) * Math.sin(v * 13 + u * 5) > 0.22 ? [0.06, 0.08, 0.045] : [0.24, 0.3, 0.16];
  for (const s of [1, -1]) {
    paddle(b, [[0.55, 0, 0.5 * s], [0.62, -0.02, 0.95 * s], [0.42, -0.05, 1.42 * s], [0.02, -0.08, 1.78 * s], [-0.44, -0.1, 1.98 * s]],
      [[0.0, 0, 0.55 * s], [-0.12, -0.02, 0.9 * s], [-0.3, -0.05, 1.28 * s], [-0.5, -0.08, 1.66 * s], [-0.52, -0.1, 1.96 * s]], 0.045, hide, u => u * u * 0.55);
    paddle(b, [[-0.55, -0.02, 0.42 * s], [-0.8, -0.04, 0.7 * s], [-1.12, -0.05, 0.86 * s], [-1.36, -0.06, 0.82 * s]],
      [[-0.82, -0.02, 0.2 * s], [-1.06, -0.04, 0.32 * s], [-1.3, -0.05, 0.56 * s], [-1.4, -0.06, 0.78 * s]], 0.03, hide, u => u * 0.12);
  }
  b.tube([[-0.85, 0, 0], [-1.16, -0.02, 0]], [0.07, 0.004], 6, () => [0.22, 0.27, 0.15]);
  return b;
}

function spermWhaleModel() {
  const b = new Builder(), r = rng(5);
  const profile = [[0, 0.09], [0.12, 0.14], [0.28, 0.33], [0.45, 0.6], [0.6, 0.72], [0.76, 0.7], [0.9, 0.68], [0.965, 0.57], [1, 0.16]];
  const girth = s => {
    for (let i = 1; i < profile.length; i++) if (s <= profile[i][0])
      return mix(profile[i - 1][1], profile[i][1], (s - profile[i - 1][0]) / (profile[i][0] - profile[i - 1][0]));
    return 0.16;
  };
  loft(b, 62, 28, -3.2, 3.0, s => [girth(s), girth(s) * 0.78, 0], (s, cy) => {
    const g = s < 0.62 ? 0.82 + 0.32 * Math.sin(s * 150 + cy * 5) * Math.sin(s * 61) : 0.92 + 0.14 * r();
    if (cy < -0.86 && s > 0.3) return [0.36, 0.38, 0.42];
    return [0.15 * g, 0.165 * g, 0.2 * g];
  });
  const hide = () => [0.12, 0.14, 0.18];
  /* narrow lower jaw under the big square head */
  b.tube([[1.15, -0.6, 0], [1.9, -0.72, 0], [2.7, -0.7, 0]], [0.13, 0.085, 0.035], 10, (t, a) => Math.sin(a) > 0.2 ? [0.55, 0.56, 0.58] : [0.2, 0.22, 0.27]);
  for (const s of [1, -1]) {
    b.blob([1.32, -0.34, 0.5 * s], [0.085, 0.06, 0.04], 8, 10, () => [0.34, 0.37, 0.42]);
    b.blob([1.34, -0.34, 0.53 * s], [0.042, 0.038, 0.025], 8, 8, () => [0, 0, 0]);
    paddle(b, [[1.0, -0.46, 0.42 * s], [0.9, -0.66, 0.72 * s], [0.62, -0.84, 0.98 * s], [0.3, -0.94, 1.08 * s]],
      [[0.22, -0.48, 0.42 * s], [0.02, -0.68, 0.7 * s], [-0.04, -0.86, 0.94 * s], [0.1, -0.95, 1.08 * s]], 0.06, hide, u => u * 0.14);
    paddle(b, [[-2.95, 0, 0], [-3.22, 0, 0.55 * s], [-3.55, 0.01, 1.08 * s], [-3.92, 0.02, 1.52 * s], [-4.3, 0.04, 1.8 * s]],
      [[-3.82, 0, 0], [-4.14, 0, 0.5 * s], [-4.2, 0.01, 1.02 * s], [-4.26, 0.02, 1.48 * s], [-4.34, 0.04, 1.79 * s]], 0.055, () => [0.11, 0.13, 0.17], () => 0);
  }
  for (const [x, h, len] of [[-0.95, 0.27, 0.62], [-1.55, 0.13, 0.34], [-1.95, 0.09, 0.28]]) {
    const y = girth((x + 3.2) / 6.2) - 0.04;
    b.face([x + len * 0.55, y, 0], [x - len * 0.25, y + h, 0], [x - len * 0.5, y - 0.08, 0], [0.12, 0.14, 0.18]);
  }
  for (let v = 0; v < b.count; v++) { const k = clamp((0.3 - b.p[v * 3]) / 4.4, 0, 1); b.s[v] += k * k * 0.8; }
  return b;
}

/* ----- reef life ----- */
function branchCoral(b, r, base, dir, len, rad, depth, col) {
  const bend = [(r() - 0.5) * len * 0.3, 0, (r() - 0.5) * len * 0.3];
  const mid = add(add(base, mul(dir, len * 0.5)), bend), end = add(base, mul(dir, len));
  const tipColor = depth === 0;
  b.tube([base, mid, end], [rad, rad * 0.86, rad * 0.72], 6,
    t => tipColor && t > 0.6 ? [Math.min(col[0] * 1.6 + 0.12, 1), col[1] * 1.5 + 0.12, col[2] * 1.4 + 0.12, 0.05] : col);
  if (depth === 0) { b.blob(end, [rad * 0.8, rad * 0.8, rad * 0.8], 5, 6, () => [col[0] + 0.25, col[1] + 0.2, col[2] + 0.18, 0.1]); return; }
  const kids = 2 + (r() > 0.55 ? 1 : 0);
  for (let i = 0; i < kids; i++) {
    const d = norm([dir[0] + (r() - 0.5) * 1.5, dir[1] * 0.7 + 0.45, dir[2] + (r() - 0.5) * 1.5]);
    branchCoral(b, r, end, d, len * (0.68 + r() * 0.2), rad * 0.7, depth - 1, col);
  }
}

function brainCoral(b, r, center, size, col) {
  const f = 9 + r() * 5;
  const groove = d => Math.abs(Math.sin(d[0] * f + 2.5 * Math.sin(d[2] * f * 0.7)) * Math.cos(d[1] * f * 0.5 + d[2] * 3));
  b.blob(center, [size, size * 0.72, size], 30, 40,
    d => { const g = 0.55 + groove(d) * 0.75; return [col[0] * g, col[1] * g, col[2] * g]; },
    d => 0.93 + groove(d) * 0.1);
}

function seaFan(b, r, base, height, col) {
  const grow = (p, ang, len, depth) => {
    const q = [p[0] + Math.sin(ang) * len, p[1] + Math.cos(ang) * len, p[2] + (r() - 0.5) * 0.06];
    const sway = y => Math.max(0, y - base[1]) * 0.022;
    b.tube([p, q], [0.015 + depth * 0.014, 0.012 + depth * 0.01], 4, () => col, t => sway(mix(p[1], q[1], t)));
    if (depth > 0) { grow(q, ang - 0.28 - r() * 0.25, len * 0.8, depth - 1); grow(q, ang + 0.28 + r() * 0.25, len * 0.8, depth - 1); }
  };
  grow(base, 0, height * 0.3, 5);
}

function tubeSponge(b, r, base, col) {
  for (let i = 0; i < 5; i++) {
    const h = 0.6 + r() * 1.5, o = [(r() - 0.5) * 0.8, 0, (r() - 0.5) * 0.8], lean = [(r() - 0.5) * 0.4, 0, (r() - 0.5) * 0.4];
    const p0 = add(base, o), p1 = add(p0, [lean[0] * 0.5, h * 0.5, lean[2] * 0.5]), p2 = add(p0, [lean[0], h, lean[2]]);
    const rad = 0.09 + r() * 0.09;
    b.tube([p0, p1, p2], [rad * 0.7, rad, rad * 1.25], 9, t => { const g = 0.7 + t * 0.7; return [col[0] * g, col[1] * g, col[2] * g]; });
    b.tube([p2, add(p2, [0, 0.04, 0])], [rad * 1.25, rad * 0.7], 9, () => [col[0] * 0.15, col[1] * 0.15, col[2] * 0.15]);
  }
}

function kelp(b, r, base, height) {
  const n = 32, pts = [], ph = r() * 6;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    pts.push([base[0] + Math.sin(t * 5 + ph) * 0.28 * t, base[1] + t * height, base[2] + Math.cos(t * 4 + ph) * 0.2 * t]);
  }
  const sway = t => t * t * 0.75;
  b.tube(pts, pts.map((_, i) => 0.05 * (1 - i / n) + 0.012), 5, () => [0.09, 0.12, 0.025], sway);
  for (let i = 2; i < n; i++) {
    const t = i / n, az = i * 2.4 + r() * 0.9;
    const out = [Math.cos(az), 0, Math.sin(az) * 0.6], across = norm(cross(out, [0, 1, 0]));
    const len = (0.75 + r() * 0.75) * (1 - t * 0.3), wid = 0.14 + r() * 0.09, droop = 0.25 + r() * 0.45;
    const c = [0.14 + r() * 0.08, 0.23 + r() * 0.11, 0.03, 0.05], rib = [c[0] * 1.5, c[1] * 1.4, 0.05, 0.05];
    const start = b.count, seg = 7;
    for (let k = 0; k <= seg; k++) {
      const u = k / seg;
      const spine = add(pts[i], add(mul(out, len * 0.8 * u), [0, len * (0.85 * u - droop * u * u), 0]));
      const w = wid * Math.sin(Math.PI * (0.06 + u * 0.9)) * (1 + 0.2 * Math.sin(u * 17 + i));
      const side = add(mul(across, w), [0, w * 0.6 * Math.sin(u * 6 + ph), 0]);
      const nrm = norm(cross(across, [out[0] * 0.8, 0.85 - 2 * droop * u, out[2] * 0.8]));
      const sw = sway(t) + u * 0.14;
      b.vert(add(spine, side), nrm, c, sw); b.vert(spine, nrm, rib, sw); b.vert(sub(spine, side), nrm, c, sw);
    }
    for (let k = 0; k < seg; k++) { const q = start + k * 3; b.quad(q, q + 1, q + 4, q + 3); b.quad(q + 1, q + 2, q + 5, q + 4); }
  }
}

function rock(b, r, center, size, col) {
  const a = r() * 9, c = r() * 9;
  const bump = d => 1 + 0.22 * Math.sin(d[0] * 3.1 + a) * Math.sin(d[1] * 2.7 + c) + 0.12 * Math.sin(d[2] * 6.3 + d[0] * 4.7 + a) + 0.05 * Math.sin(d[1] * 13 + d[2] * 11);
  const start = b.i.length, v0 = b.count;
  b.blob(center, size, 16, 22, (d, k) => [col[0] * k * k, col[1] * k * k, col[2] * k * k], bump);
  smoothNormals(b, v0, start);
}

function smoothNormals(b, v0, i0) {
  for (let v = v0 * 3; v < b.count * 3; v++) b.n[v] = 0;
  const at = v => [b.p[v * 3], b.p[v * 3 + 1], b.p[v * 3 + 2]];
  for (let i = i0; i < b.i.length; i += 3) {
    const ids = [b.i[i], b.i[i + 1], b.i[i + 2]];
    const n = cross(sub(at(ids[1]), at(ids[0])), sub(at(ids[2]), at(ids[0])));
    for (const v of ids) for (let k = 0; k < 3; k++) b.n[v * 3 + k] -= n[k];
  }
}

function seaStar(b, center, size, col) {
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2 + 0.3, d = [Math.cos(a), 0, Math.sin(a)];
    b.tube([center, add(center, mul(d, size * 0.5)), add(center, add(mul(d, size), [0, 0.03, 0]))],
      [size * 0.22, size * 0.14, size * 0.035], 8, () => col);
  }
}

/* ----- deep sea ----- */
function anglerModel() {
  const b = new Builder(), r = rng(11);
  const skin = () => { const k = 0.75 + r() * 0.55; return [0.24 * k, 0.14 * k, 0.12 * k]; };
  const jaw = d => smooth(0.3, 0.75, d[0]) * smooth(0.44, 0.04, Math.abs(d[1] + 0.13));
  const body = b.count, first = b.i.length;
  b.blob([0, 0, 0], [1.25, 1.02, 0.82], 56, 72,
    d => jaw(d) > 0.3 ? [0.085, 0.01, 0.018, 0.12] : skin(),
    d => (1 - 0.55 * jaw(d))
      * (1 + 0.14 * smooth(0.45, 0.9, d[0]) * smooth(-0.3, -0.65, d[1]))
      * (1 + 0.035 * Math.sin(d[0] * 17) * Math.sin(d[1] * 15 + d[2] * 13) + 0.018 * Math.sin(d[0] * 37 + d[1] * 31) * Math.sin(d[2] * 41))
      * (1 - 0.34 * smooth(0, -1, d[0])));
  smoothNormals(b, body, first);
  const bone = [0.8, 0.76, 0.6, 0.1];
  for (let i = 0; i < 19; i++) {
    const t = i / 18 * 2 - 1, z = t * 0.56, x = 1.13 * Math.sqrt(1 - t * t * 0.45);
    for (const [y, dir] of [[0.23, -1], [-0.49, 1]]) {
      const len = 0.07 + r() * r() * 0.46, lean = (r() - 0.5) * 0.14;
      const bx = x - 0.06 + (dir > 0 ? 0.07 : 0);
      b.tube([[bx, y, z], [bx + 0.12, y + dir * len * 0.5, z + lean * 0.4], [bx + 0.08, y + dir * len, z + lean]],
        [0.022 + len * 0.045, 0.014, 0.001], 5, () => bone);
    }
  }
  for (const s of [1, -1]) {
    b.blob([0.8, 0.5, 0.56 * s], [0.075, 0.075, 0.06], 10, 12, () => [0.3, 0.55, 0.55, 0.4]);
    b.blob([0.83, 0.505, 0.615 * s], [0.038, 0.038, 0.03], 8, 8, () => [0, 0, 0]);
  }
  /* ragged fins: membranes hung between bony rays */
  const web = [0.17, 0.09, 0.09, 0.06], ray = [0.42, 0.27, 0.22, 0.1];
  const fin = (root0, root1, tips) => {
    for (let i = 0; i < tips.length; i++) {
      const k = i / (tips.length - 1), base = add(root0, mul(sub(root1, root0), k));
      b.tube([base, tips[i]], [0.022, 0.004], 4, () => ray);
      if (!i) continue;
      const prev = add(root0, mul(sub(root1, root0), (i - 1) / (tips.length - 1)));
      const notch = add(base, mul(sub(mul(add(tips[i], tips[i - 1]), 0.5), base), 0.72));
      b.face(prev, tips[i - 1], notch, web); b.face(prev, notch, base, web); b.face(base, notch, tips[i], web);
    }
  };
  fin([-0.78, 0.22, 0], [-0.78, -0.22, 0], [[-1.75, 0.72, 0], [-1.95, 0.34, 0], [-2.0, -0.04, 0], [-1.92, -0.4, 0], [-1.68, -0.68, 0]]);
  fin([0.0, 0.92, 0], [-0.62, 0.6, 0], [[-0.22, 1.42, 0], [-0.66, 1.34, 0], [-1.02, 1.08, 0]]);
  for (const s of [1, -1])
    fin([0.0, -0.22, 0.8 * s], [-0.18, -0.46, 0.7 * s], [[-0.55, -0.12, 1.3 * s], [-0.72, -0.46, 1.28 * s], [-0.66, -0.76, 1.14 * s]]);
  for (let i = 0; i < 16; i++) {
    const x = mix(-0.4, 0.8, r()), z = (r() - 0.5) * 0.7, y = -1.02 * Math.sqrt(Math.max(0, 1 - (x / 1.25) ** 2 - (z / 0.82) ** 2)) + 0.04;
    b.tube([[x, y, z], [x - 0.05, y - 0.12 - r() * 0.16, z]], [0.02, 0.003], 4, () => ray);
  }
  b.tube([[0.55, 0.9, 0], [0.75, 1.4, 0], [1.2, 1.68, 0], [1.7, 1.55, 0], [1.9, 1.22, 0]], [0.055, 0.032, 0.022, 0.016, 0.014], 6, () => [0.26, 0.16, 0.13]);
  b.blob([1.9, 1.13, 0], [0.1, 0.13, 0.1], 10, 12, () => [0.3, 0.85, 1.0, 1.5]);
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    b.tube([[1.9, 1.05, 0], [1.9 + Math.cos(a) * 0.14, 0.9 - r() * 0.14, Math.sin(a) * 0.14]], [0.012, 0.002], 4, () => [0.3, 0.8, 1.0, 1.1]);
  }
  return b;
}

function bottleModel() {
  const glass = new Builder(), note = new Builder();
  const profile = [[-1.0, 0.02], [-0.98, 0.3], [-0.9, 0.38], [0.25, 0.38], [0.5, 0.3], [0.68, 0.14], [1.05, 0.125], [1.08, 0.155], [1.16, 0.155]];
  glass.tube(profile.map(p => [p[0], 0, 0]), profile.map(p => p[1]), 28, () => [0.25, 0.75, 0.6]);
  note.tube([[1.1, 0, 0], [1.34, 0, 0]], [0.12, 0.11], 12, () => [0.45, 0.22, 0.09]);
  note.tube([[-0.68, -0.08, 0], [0.34, -0.02, 0]], [0.19, 0.19], 18, (t, a) => [0.95, 0.82, 0.55, 0.22 + 0.1 * Math.sin(a * 3)]);
  note.tube([[-0.2, -0.06, 0], [-0.08, -0.05, 0]], [0.2, 0.2], 18, () => [0.8, 0.12, 0.08, 0.25]);
  return { glass, note };
}
