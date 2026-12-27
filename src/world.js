/* ---------- more procedural models: the diver, the boat and everything in the dive world ---------- */
const mmul = (a, b) => {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++)
    o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
};
const xform = (m, p) => [0, 1, 2].map(r => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);

function box(b, c, h, col) {
  const v = (x, y, z) => [c[0] + x * h[0], c[1] + y * h[1], c[2] + z * h[2]];
  const quad = (p, q, r, s) => { b.face(p, q, r, col); b.face(p, r, s, col); };
  quad(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1));
  quad(v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1));
  quad(v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1));
  quad(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1));
  quad(v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1));
  quad(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1));
}

/* diver swims along +x; limbs are separate meshes so they can move */
function diverParts() {
  const suit = [0.035, 0.065, 0.11], trim = [0.95, 0.3, 0.16], black = [0.015, 0.018, 0.022], skin = [0.55, 0.32, 0.23];
  const body = new Builder();
  loft(body, 26, 20, -0.38, 0.62, s => {
    const cap = Math.pow(Math.sin(Math.PI * clamp(s * 0.94 + 0.03, 0, 1)), 0.35);
    return [(0.13 + 0.05 * Math.sin(Math.PI * s * 0.9)) * cap, (0.16 + 0.11 * smooth(0.3, 0.8, s)) * cap, 0];
  }, (s, cy) => Math.abs(cy) < 0.22 && s > 0.08 && s < 0.86 ? trim : suit);
  body.blob([0.76, 0.05, 0], [0.165, 0.165, 0.15], 22, 26, d => d[0] > 0.35 && d[1] < 0.35 ? skin : suit);
  /* mask and regulator */
  body.blob([0.895, 0.07, 0], [0.055, 0.085, 0.145], 14, 18, d => d[0] > 0.45 ? [0.25, 0.85, 1.0, 0.55] : black);
  body.blob([0.91, -0.055, 0], [0.05, 0.045, 0.065], 10, 12, () => black);
  body.tube([[0.9, -0.06, 0.05], [0.72, 0.06, 0.2], [0.55, 0.28, 0.14], [0.45, 0.33, 0.02]], [0.022, 0.022, 0.022, 0.022], 7, () => black);
  /* air tank with rounded ends, bands and valve */
  body.tube([[-0.2, 0.27, 0], [0.4, 0.27, 0]], [0.13, 0.13], 22, () => [0.95, 0.68, 0.05]);
  body.blob([-0.2, 0.27, 0], [0.08, 0.13, 0.13], 14, 22, () => [0.95, 0.68, 0.05]);
  body.blob([0.4, 0.27, 0], [0.09, 0.13, 0.13], 14, 22, () => [0.95, 0.68, 0.05]);
  for (const x of [-0.08, 0.27]) body.tube([[x, 0.27, 0], [x + 0.05, 0.27, 0]], [0.137, 0.137], 22, () => black);
  body.tube([[0.46, 0.27, 0], [0.55, 0.27, 0]], [0.04, 0.035], 10, () => [0.5, 0.55, 0.6]);
  for (const s of [1, -1]) body.tube([[-0.05, 0.22, 0.1 * s], [0.3, 0.19, 0.19 * s], [0.46, 0.02, 0.27 * s], [0.34, -0.15, 0.17 * s]], [0.03, 0.03, 0.03, 0.03], 6, () => black);
  body.tube([[-0.24, 0, 0], [-0.16, 0, 0]], [0.185, 0.19], 20, () => black);

  const arm = new Builder();
  arm.tube([[0, 0, 0], [-0.3, -0.07, 0.02], [-0.58, -0.1, 0]], [0.082, 0.062, 0.042], 12, t => t < 0.12 ? trim : suit);
  arm.blob([0, 0, 0], [0.09, 0.085, 0.085], 10, 12, () => suit);
  arm.blob([-0.63, -0.1, 0], [0.075, 0.035, 0.05], 8, 10, () => black);

  const torch = new Builder();
  torch.tube([[0, 0, 0], [0.22, -0.17, 0.02], [0.5, -0.16, 0]], [0.082, 0.06, 0.042], 12, t => t < 0.12 ? trim : suit);
  torch.blob([0, 0, 0], [0.09, 0.085, 0.085], 10, 12, () => suit);
  torch.blob([0.53, -0.16, 0], [0.06, 0.045, 0.05], 8, 10, () => black);
  torch.tube([[0.5, -0.14, 0], [0.72, -0.14, 0]], [0.038, 0.052], 12, () => [0.6, 0.62, 0.66]);
  torch.blob([0.725, -0.14, 0], [0.018, 0.048, 0.048], 8, 12, () => [1.0, 0.95, 0.75, 2.5]);

  const thigh = new Builder();
  thigh.tube([[0, 0, 0], [-0.24, 0, 0], [-0.48, 0, 0]], [0.112, 0.094, 0.07], 14, () => suit);
  thigh.blob([0, 0, 0], [0.12, 0.11, 0.11], 10, 12, () => suit);
  const shin = new Builder();
  shin.tube([[0, 0, 0], [-0.24, 0, 0], [-0.45, 0, 0]], [0.072, 0.064, 0.042], 14, t => t > 0.75 ? black : suit);
  shin.blob([0, 0, 0], [0.074, 0.074, 0.074], 10, 12, () => suit);
  shin.blob([-0.48, -0.01, 0], [0.11, 0.05, 0.065], 10, 12, () => black);
  paddle(shin, [[-0.5, 0, 0.055], [-0.72, -0.005, 0.095], [-0.98, -0.01, 0.125], [-1.2, -0.02, 0.15]],
    [[-0.5, 0, -0.055], [-0.72, -0.005, -0.095], [-0.98, -0.01, -0.125], [-1.12, -0.02, -0.15]], 0.022,
    (u, v) => v < 0.16 || v > 0.84 ? black : [0.95, 0.42, 0.08, 0.08], () => 0);
  return { body, arm, torch, thigh, shin };
}

/* sailing boat for the surface, bow along +x, waterline at y = 0 */
function boatModel() {
  const b = new Builder();
  loft(b, 30, 18, -2.6, 3.0, s => {
    const w = Math.sqrt(Math.max(0, 1 - ((s - 0.4) / 0.6) ** 2));
    return [0.62 * (0.4 + 0.6 * w) * (s > 0.985 ? 0.15 : 1), 1.0 * w + 0.02, 0.22 + 0.3 * Math.pow(Math.max(0, s - 0.6) / 0.4, 2)];
  }, (s, cy) => cy > 0.55 ? [0.5, 0.32, 0.18] : cy > 0.1 ? [0.92, 0.9, 0.85] : [0.45, 0.07, 0.05]);
  b.tube([[0.4, 0.5, 0], [0.4, 6.6, 0]], [0.08, 0.04], 8, () => [0.45, 0.3, 0.18]);
  b.tube([[0.4, 1.35, 0], [-2.2, 1.3, 0.25]], [0.05, 0.035], 6, () => [0.45, 0.3, 0.18]);
  const belly = (p0, p1, p2, col) => {
    const N = 10, at = (i, j) => {
      const u = i / N, v = j / N * (1 - u);
      const p = add(add(mul(p0, 1 - u - v), mul(p1, u)), mul(p2, v));
      p[2] += Math.sin(Math.PI * clamp(v * 1.3, 0, 1)) * Math.sin(Math.PI * clamp(u, 0, 1)) * 0.75;
      return p;
    };
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      b.face(at(i, j), at(i + 1, j), at(i, j + 1), col);
      if (i < N - 1) b.face(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1), col);
    }
  };
  belly([0.34, 1.45, 0], [0.34, 6.4, 0], [-2.1, 1.42, 0.22], [1.0, 0.92, 0.82]);
  belly([0.55, 0.85, 0], [0.45, 6.0, 0], [2.9, 0.82, 0], [0.95, 0.86, 0.76]);
  b.face([0.4, 6.6, 0], [0.4, 6.25, 0], [-0.35, 6.42, 0], [0.95, 0.25, 0.12]);
  return b;
}

/* ----- scenery for the dive world ----- */
function seagrass(b, r, base) {
  for (let i = 0; i < 7; i++) {
    const h = 0.7 + r() * 1.3, a = r() * 6.28, lean = 0.2 + r() * 0.5;
    const o = add(base, [(r() - 0.5) * 0.7, 0, (r() - 0.5) * 0.7]);
    const pts = [0, 0.35, 0.7, 1].map(t => add(o, [Math.cos(a) * lean * t * t, h * t, Math.sin(a) * lean * t * t]));
    const g = 0.7 + r() * 0.7;
    b.tube(pts, [0.035, 0.03, 0.022, 0.004], 4, () => [0.08 * g, 0.26 * g, 0.07 * g, 0.04], t => t * t * 0.28);
  }
}

function anemone(b, r, base, col) {
  b.blob(add(base, [0, 0.18, 0]), [0.34, 0.26, 0.34], 8, 10, () => [col[0] * 0.25, col[1] * 0.25, col[2] * 0.25]);
  for (let i = 0; i < 22; i++) {
    const a = r() * 6.28, out = 0.15 + r() * 0.5, h = 0.5 + r() * 0.6;
    const p0 = add(base, [Math.cos(a) * 0.15, 0.3, Math.sin(a) * 0.15]);
    const p1 = add(p0, [Math.cos(a) * out * 0.6, h * 0.7, Math.sin(a) * out * 0.6]);
    const p2 = add(p0, [Math.cos(a) * out, h, Math.sin(a) * out]);
    b.tube([p0, p1, p2], [0.05, 0.032, 0.03], 5, t => [col[0] * (0.4 + t * 0.6), col[1] * (0.4 + t * 0.6), col[2] * (0.4 + t * 0.6), t * t * 0.9], t => t * t * 0.16);
  }
}

/* broken columns and an arch: the sunken library */
function ruinsModel(floor, cx, cz) {
  const b = new Builder(), r = rng(61);
  const stone = () => { const g = 0.75 + r() * 0.35; return [0.36 * g, 0.34 * g, 0.27 * g]; };
  const column = (x, z, h) => {
    const y = floor(x, z) - 0.3;
    box(b, [x, y + 0.25, z], [1.0, 0.25, 1.0], stone());
    for (let k = 0; k < h; k++) {
      const c = stone(), jx = (r() - 0.5) * 0.08, jz = (r() - 0.5) * 0.08;
      b.tube([[x + jx, y + 0.5 + k * 1.1, z + jz], [x + jx, y + 1.54 + k * 1.1, z + jz]], [0.72 - k * 0.025, 0.7 - k * 0.025], 14,
        (t, a) => Math.sin(a * 14) > 0.3 ? [c[0] * 0.6, c[1] * 0.65, c[2] * 0.6] : c);
    }
    if (h >= 6) box(b, [x, y + 0.55 + h * 1.1, z], [1.0, 0.2, 1.0], stone());
    return y + 0.75 + h * 1.1;
  };
  const top = column(cx - 4.2, cz - 3, 6);
  column(cx + 4.2, cz - 3, 6);
  for (let i = 0; i < 7; i++) box(b, [cx - 4.8 + i * 1.6, top + 0.35 + (r() - 0.5) * 0.12, cz - 3], [0.76, 0.34 + r() * 0.12, 0.75 + r() * 0.12], stone());
  column(cx - 9, cz + 1, 3); column(cx + 9, cz, 4); column(cx - 8, cz - 8, 5); column(cx + 7.5, cz - 9, 2);
  /* fallen drums and stacked "books" of slate */
  for (let i = 0; i < 6; i++) {
    const x = cx + (r() - 0.5) * 18, z = cz + 2 + r() * 6, y = floor(x, z) + 0.45, a = r() * 6.28;
    b.tube([[x, y, z], [x + Math.cos(a) * 1.2, y, z + Math.sin(a) * 1.2]], [0.62, 0.62], 14, stone);
  }
  for (let i = 0; i < 9; i++) {
    const x = cx - 2.5 + (i % 3) * 2.5, z = cz - 6.5, y = floor(x, z);
    box(b, [x + (r() - 0.5) * 0.3, y + 0.2 + Math.floor(i / 3) * 0.36, z], [0.85, 0.17, 0.55], [[0.3, 0.09, 0.07], [0.07, 0.2, 0.24], [0.28, 0.2, 0.07]][(i + Math.floor(i / 3)) % 3]);
  }
  for (let i = 0; i < 70; i++) { const x = cx + (r() - 0.5) * 30, z = cz + (r() - 0.5) * 24; seagrass(b, r, [x, floor(x, z) - 0.1, z]); }
  return b;
}

/* a whale fall: skull, spine and ribs resting on the sand */
function skeletonModel(floor, cx, cz) {
  const b = new Builder(), r = rng(71);
  const bone = () => { const g = 0.8 + r() * 0.3; return [0.62 * g, 0.57 * g, 0.44 * g]; };
  const z0 = cz - 4;
  for (let i = 0; i < 24; i++) {
    const x = cx - 8 + i * 0.66, y = floor(x, z0) + 0.45, s = 0.42 - Math.abs(i - 14) * 0.012;
    b.blob([x, y, z0], [0.26, s * 0.8, s], 8, 10, bone);
    b.tube([[x, y + s * 0.6, z0], [x - 0.15, y + s + 0.45, z0]], [0.11, 0.03], 6, bone);
    if (i > 5 && i < 20 && i % 1 === 0) for (const side of [1, -1]) {
      const h = 2.4 + 1.9 * Math.sin((i - 5) / 15 * Math.PI), w = 1.6 + Math.sin((i - 5) / 15 * Math.PI) * 1.3;
      const path = Array.from({ length: 9 }, (_, k) => {
        const t = k / 8 * (side < 0 && i % 4 === 0 ? 0.55 : 1);
        return [x - t * 0.5, y + Math.sin(t * Math.PI * 0.72) * h, z0 + side * (1 - Math.cos(t * Math.PI * 0.8)) * w];
      });
      b.tube(path, path.map((_, k) => 0.14 - k * 0.012), 7, bone);
    }
  }
  const hx = cx + 9.2, hy = floor(hx, z0) + 0.7;
  b.blob([hx, hy, z0], [1.5, 0.85, 1.05], 20, 26, bone, d => 1 - 0.25 * Math.max(0, d[0]));
  for (const s of [1, -1]) {
    b.tube([[hx + 0.6, hy - 0.2, z0 + s * 0.75], [hx + 2.4, hy - 0.45, z0 + s * 0.55], [hx + 3.9, hy - 0.55, z0 + s * 0.12]], [0.3, 0.19, 0.08], 9, bone);
    b.blob([hx + 0.45, hy + 0.35, z0 + s * 0.82], [0.28, 0.24, 0.16], 8, 10, () => [0.04, 0.035, 0.03]);
  }
  for (let i = 0; i < 30; i++) { const x = cx + (r() - 0.5) * 24, z = cz + (r() - 0.5) * 18; rock(b, r, [x, floor(x, z), z], [0.2 + r() * 0.5, 0.2 + r() * 0.3, 0.2 + r() * 0.5], [0.16, 0.15, 0.13]); }
  return b;
}

/* a wooden ship, broken open and settled on its keel */
function wreckModel() {
  const b = new Builder(), r = rng(81);
  const S = 46, A = 20, H = 4.4;
  const half = s => 3.8 * Math.sqrt(Math.max(0, 1 - ((s - 0.42) / 0.58) ** 2));
  const sheer = s => 1.5 * (2 * s - 1) ** 2;
  const at = (s, a, inset = 1) => {
    const th = a * Math.PI / 2;
    return [mix(-10, 10, s), sheer(s) - H * Math.pow(Math.max(0, Math.cos(th)), 0.7) * (1 - 0.5 * smooth(0.75, 1, s)) * inset, half(s) * Math.sin(th) * inset];
  };
  const wood = (k = 1) => [0.2 * k, 0.11 * k, 0.06 * k];
  const start = b.count;
  for (let j = 0; j <= S; j++) for (let k = 0; k <= A; k++) {
    const s = j / S, a = k / A * 2 - 1, th = a * Math.PI / 2;
    const moss = Math.sin(j * 0.9 + k * 1.3) * Math.sin(j * 0.37 - k * 0.8) > 0.45;
    const g = 0.65 + 0.6 * r();
    b.vert(at(s, a), norm([0, -Math.cos(th), Math.sin(th)]), moss ? [0.07 * g, 0.15 * g, 0.07 * g] : wood(k % 2 ? g : g * 0.62));
  }
  for (let j = 0; j < S; j++) for (let k = 0; k < A; k++) {
    const hole = (Math.sin(j * 0.55 + k * 0.9) * Math.sin(j * 0.23 - k * 0.5) > 0.62) || (k > 13 && j > 16 && j < 29 && (j + k) % 9 < 7);
    if (hole) continue;
    const q = start + j * (A + 1) + k, p = q + A + 1;
    b.quad(q, q + 1, p + 1, p);
  }
  const along = (a, radius, col) => {
    const path = Array.from({ length: 30 }, (_, i) => at(i / 29, a));
    b.tube(path, path.map(() => radius), 7, () => col);
  };
  along(-1, 0.2, wood(1.3)); along(1, 0.2, wood(1.3)); along(0, 0.24, wood(0.7)); along(-0.66, 0.1, wood(1.1)); along(0.66, 0.1, wood(1.1));
  for (let i = 1; i < 14; i++) {
    const path = Array.from({ length: 15 }, (_, k) => at(i / 14, k / 7 - 1, 0.95));
    b.tube(path, path.map(() => 0.13), 6, () => wood(0.9));
  }
  for (const s of [0.16, 0.3, 0.44, 0.72, 0.84]) {
    const p = at(s, -1), q = at(s, 1);
    b.tube([[p[0], p[1] - 0.45, p[2]], [q[0], q[1] - 0.45, q[2]]], [0.14, 0.14], 6, () => wood(1.1));
  }
  /* stern cabin with lit windows */
  box(b, [-8, 1.3, 0], [1.7, 1.0, 2.2], wood(0.9));
  box(b, [-8, 2.45, 0], [2.0, 0.14, 2.5], wood(1.4));
  for (const z of [-1.3, 0, 1.3]) box(b, [-6.27, 1.45, z], [0.04, 0.36, 0.36], [0.95, 0.66, 0.22, 0.75]);
  /* masts, yard and what is left of the sails */
  b.tube([[1, -3.6, 0], [1.7, 4, 0.5], [2.4, 11, 1.1]], [0.42, 0.32, 0.18], 12, () => wood(1.2));
  b.tube([[1.9, 7.4, -3.4], [2.0, 8.0, 4.6]], [0.16, 0.16], 8, () => wood(1.1));
  for (let i = 0; i < 9; i++) {
    const z = -3 + i * 0.85, y = 7.4 + (z + 3.4) * 0.075, x = 1.95, drop = 1.2 + r() * 2.6;
    b.face([x, y, z], [x, y + 0.06, z + 0.82], [x + 0.25, y - drop, z + 0.3 + r() * 0.4], [0.36, 0.34, 0.27], 0.12);
  }
  b.tube([[-3.5, -3, 0.2], [-3.9, 1.6, 0.7]], [0.34, 0.26], 10, () => wood(1.0));
  b.tube([[9.6, 1.3, 0], [13.6, 3.0, 0]], [0.2, 0.07], 8, () => wood(1.2));
  return b;
}

function chestParts() {
  const base = new Builder(), lid = new Builder();
  const wood = [0.26, 0.12, 0.05], gold = [0.85, 0.58, 0.1, 0.18];
  box(base, [0, 0.32, 0], [0.78, 0.32, 0.48], wood);
  for (const x of [-0.52, 0.52]) box(base, [x, 0.32, 0], [0.07, 0.335, 0.495], gold);
  box(base, [0, 0.48, 0.49], [0.11, 0.13, 0.03], gold);
  base.blob([0, 0.64, 0], [0.66, 0.2, 0.38], 14, 20, d => [1.0, 0.72, 0.12, 0.45 + 0.5 * Math.abs(Math.sin(d[0] * 19) * Math.sin(d[2] * 17))],
    d => 1 + 0.12 * Math.sin(d[0] * 21) * Math.sin(d[2] * 19));
  /* the lid's origin is its hinge; it arches forward along +z */
  const N = 12, at = (x, i, k = 1) => { const a = i / N * Math.PI; return [x, 0.4 * Math.sin(a) * k, 0.48 - 0.48 * Math.cos(a) * k]; };
  const band = (x0, x1, col, k) => {
    for (let i = 0; i < N; i++) { lid.face(at(x0, i, k), at(x1, i, k), at(x1, i + 1, k), col); lid.face(at(x0, i, k), at(x1, i + 1, k), at(x0, i + 1, k), col); }
  };
  band(-0.78, 0.78, wood, 1);
  for (const x of [-0.52, 0.52]) band(x - 0.07, x + 0.07, gold, 1.03);
  for (const x of [-0.78, 0.78]) for (let i = 0; i < N; i++) lid.face([x, 0, 0.48], at(x, i), at(x, i + 1), wood);
  return { base, lid };
}

function beamModel() {
  const b = new Builder();
  b.tube([[0, 0, 0], [0, 1, 0]], [1, 1], 28, () => [1, 1, 1]);
  return b;
}
