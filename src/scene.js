/* ---------- page content ---------- */
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

document.querySelectorAll('[data-bind]').forEach(n => { n.textContent = ME[n.dataset.bind]; });
$('aboutText').append(...ME.about.map(t => el('p', { textContent: t })));
$('facts').append(...ME.facts.flatMap(([k, v]) => [el('dt', { textContent: k }), el('dd', { textContent: v })]));
$('skillList').append(...ME.skills.map(g => el('div', { className: 'skill-group' },
  el('h3', { textContent: g.group }),
  el('ul', { className: 'chips' }, ...g.items.map(i => el('li', { textContent: i }))))));
const stint = (title, when, points = []) => {
  const d = el('div', { className: 'stint' }, el('p', { className: 'what', textContent: title }), el('p', { className: 'when', textContent: when }));
  if (points.length) d.append(el('ul', { className: 'points' }, ...points.map(t => el('li', { textContent: t }))));
  return d;
};
$('eduList').append(...ME.education.map(e => el('li', {}, el('h3', { textContent: e.school }), ...e.entries.map(([t, w]) => stint(t, w)))));
$('certList').append(...ME.certifications.map(c => el('li', { textContent: c })));
$('courseList').textContent = ME.coursework.join(', ') + '.';
$('expList').append(...ME.experience.map(x => el('li', {}, el('h3', { textContent: x.company }), ...x.roles.map(r => stint(r.role, r.when, r.points)))));
$('cards').append(...ME.projects.map(p => {
  const card = el('article', { className: 'card' },
    el('span', { className: 'tag', textContent: p.tag }),
    el('h3', { textContent: p.title }),
    el('p', { textContent: p.text }),
    el('div', { className: 'stack', textContent: p.stack.join(' · ') }));
  if (p.link) card.append(el('a', { className: 'open', href: p.link, target: '_blank', rel: 'noopener', textContent: 'Visit live site' }));
  return card;
}));
const contacts = [['Email', ME.email, 'mailto:' + ME.email, ME.email], ...ME.links.map(([k, url, shown]) => [k, shown, url, url])];
const contactRows = () => contacts.map(([label, value, href, full]) => {
  const link = el('a', { href, textContent: value });
  if (label !== 'Email') { link.target = '_blank'; link.rel = 'noopener'; }
  const btn = el('button', { type: 'button', className: 'copy', textContent: 'Copy' });
  btn.onclick = async () => {
    try { await navigator.clipboard.writeText(full); btn.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren(link); btn.textContent = 'Selected'; }
    setTimeout(() => btn.textContent = 'Copy', 1600);
  };
  return el('div', { className: 'contact-row' }, el('div', {}, el('small', { textContent: label }), link), btn);
});
$('contactList').append(...contactRows());

const topbar = document.querySelector('.top');
addEventListener('scroll', () => topbar.classList.toggle('scrolled', scrollY > 40), { passive: true });

/* ---------- cards and panels lean towards the pointer ---------- */
if (matchMedia('(hover: hover) and (pointer: fine)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let leaning = null;
  const settle = () => { if (leaning) for (const p of ['--rx', '--ry']) leaning.style.removeProperty(p); leaning = null; };
  addEventListener('pointermove', e => {
    const box = e.target.closest?.('main .panel, .card');
    if (box !== leaning) settle();
    if (!box) return;
    leaning = box;
    const r = box.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    const deg = box.classList.contains('card') ? 14 : 4.5;
    box.style.setProperty('--ry', (x * deg).toFixed(2) + 'deg'); box.style.setProperty('--rx', (-y * deg).toFixed(2) + 'deg');
    box.style.setProperty('--gx', (x + 0.5) * 100 + '%'); box.style.setProperty('--gy', (y + 0.5) * 100 + '%');
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', settle);
}

/* ---------- depth readout ---------- */
const interp = (table, x) => {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) if (x <= table[i][0])
    return mix(table[i - 1][1], table[i][1], (x - table[i - 1][0]) / (table[i][0] - table[i - 1][0]));
  return table[table.length - 1][1];
};
const METRES = [[0, 0], [13.5, 40], [29, 100], [46, 600], [64, 950], [84, 2400], [112, 4000]];
const TEMP = [[0, 27], [40, 26], [200, 15], [600, 7], [1000, 5], [2400, 2.4], [4000, 1.5]];
const zoneFor = m => m < 1 ? 'Surface' : m < 200 ? 'Sunlit zone' : m < 1000 ? 'Twilight zone' : m < 3950 ? 'Midnight zone' : 'Abyssal zone';
for (const m of [0, 200, 1000, 4000]) {
  const s = el('span', { textContent: m.toLocaleString('en') + ' m' });
  s.style.top = Math.sqrt(m / 4000) * 100 + '%';
  $('rule').append(s);
}
let lastMetres = -1;
function updateGauge(camY) {
  const m = Math.round(interp(METRES, Math.max(0, -camY)));
  if (m === lastMetres) return;
  lastMetres = m;
  $('depth').textContent = m.toLocaleString('en');
  $('zone').textContent = zoneFor(m);
  $('temp').textContent = Math.round(interp(TEMP, m)) + ' °C';
  $('atm').textContent = Math.round(1 + m / 10) + ' atm';
  $('marker').style.top = Math.sqrt(m / 4000) * 100 + '%';
}

/* ---------- sound, made in the browser; starts only on request ---------- */
let audio = null, soundOn = false;
function makeAudio() {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const buf = ac.createBuffer(1, ac.sampleRate * 5, ac.sampleRate), d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { last = (last + (Math.random() * 2 - 1) * 0.04) / 1.02; d[i] = last * 3; }
  const src = ac.createBufferSource(); src.buffer = buf; src.loop = true;
  const filter = ac.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 900;
  const gain = ac.createGain(); gain.gain.value = 0;
  src.connect(filter).connect(gain).connect(ac.destination); src.start();
  return { ac, filter, gain };
}
function blip(freq = 420, vol = 0.06) {
  if (!soundOn || !audio) return;
  const { ac } = audio, t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
  o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 2.6, t + 0.09);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.13);
}
$('sound').onclick = () => {
  soundOn = !soundOn;
  if (soundOn && !audio) audio = makeAudio();
  if (audio) { audio.ac.resume(); if (!soundOn) audio.gain.gain.setTargetAtTime(0, audio.ac.currentTime, 0.1); }
  $('sound').setAttribute('aria-pressed', soundOn);
  $('sound').textContent = soundOn ? 'Sound on' : 'Sound off';
};
function updateSound(t, camY) {
  if (!soundOn || !audio) return;
  const now = audio.ac.currentTime, above = camY > 0;
  audio.filter.frequency.setTargetAtTime(above ? 1300 + 700 * Math.sin(t * 0.62) : mix(420, 140, clamp(-camY / 100, 0, 1)), now, 0.15);
  audio.gain.gain.setTargetAtTime(above ? 0.2 + 0.13 * Math.sin(t * 0.62) : 0.3, now, 0.15);
  if (!above && Math.random() < 0.008) blip(250 + Math.random() * 500, 0.025);
}

/* ====================================================================== */
const canvas = $('sea');
const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
const noOcean = () => document.documentElement.classList.add('no-gl');
if (!gl) noOcean(); else try { startOcean(); } catch (e) { console.error(e); noOcean(); }

function startOcean() {
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- GL helpers ---------- */
function compile(type, src) {
  const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) + '\n' + src.slice(0, 80));
  return s;
}
function program(vs, fs) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl.VERTEX_SHADER, COMMON + vs));
  gl.attachShader(p, compile(gl.FRAGMENT_SHADER, COMMON + FRAG + fs));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const locs = {};
  return { p, loc: name => name in locs ? locs[name] : (locs[name] = gl.getUniformLocation(p, name)) };
}
function set(prog, values) {
  for (const name in values) {
    const l = prog.loc(name), v = values[name];
    if (l === null) continue;
    if (typeof v === 'number') name === 'uMode' ? gl.uniform1i(l, v) : gl.uniform1f(l, v);
    else if (v.length === 2) gl.uniform2fv(l, v);
    else if (v.length === 3) gl.uniform3fv(l, v);
    else if (v.length === 4) gl.uniform4fv(l, v);
    else if (v.length === 16) gl.uniformMatrix4fv(l, false, v);
    else gl.uniform4fv(l, v);
  }
}
function buffer(data, loc, size, divisor = 0, usage = gl.STATIC_DRAW) {
  const b = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage);
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
  gl.vertexAttribDivisor(loc, divisor);
  return b;
}
function mesh(b) {
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  buffer(new Float32Array(b.p), 0, 3); buffer(new Float32Array(b.n), 1, 3);
  buffer(new Float32Array(b.c), 2, 4); buffer(new Float32Array(b.s), 3, 1);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(b.i), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: b.i.length };
}

const P = {
  sky: program(SCREEN_VS, SKY_FS), ocean: program(OCEAN_VS, OCEAN_FS), deep: program(SCREEN_VS, DEEP_FS),
  solid: program(SOLID_VS, LIGHT + SOLID_FS), glass: program(SOLID_VS, GLASS_FS), fish: program(FISH_VS, LIGHT + FISH_FS),
  bell: program(BELL_VS, BELL_FS), tent: program(TENT_VS, TENT_FS),
  drift: program(DRIFT_VS, DRIFT_FS), glow: program(GLOW_VS, GLOW_FS),
  sprite: program(SPRITE_VS, SPRITE_FS), flat: program(FLAT_VS, FLAT_FS), line: program(SCREEN_VS, LINE_FS), beam: program(BEAM_VS, BEAM_FS)
};
const emptyVAO = gl.createVertexArray();

/* ---------- ocean grid: dense near the eye, stretched to the horizon ---------- */
const oceanMesh = (() => {
  const A = 300, R = 210, pos = [], idx = [];
  for (let j = 0; j <= R; j++) for (let i = 0; i <= A; i++)
    pos.push((i / A - 0.5) * Math.PI * 1.5, 0.12 * Math.exp(j / R * Math.log(12000)));
  for (let j = 0; j < R; j++) for (let i = 0; i < A; i++) {
    const a = j * (A + 1) + i, b = a + A + 1;
    idx.push(a, a + 1, b + 1, a, b + 1, b);
  }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  buffer(new Float32Array(pos), 0, 2);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: idx.length };
})();

/* ---------- reef (sunlit zone, floor at y = -19.5) ---------- */
function reefSide(seed, dir) {
  const b = new Builder(), r = rng(seed);
  for (let i = 0; i < 9; i++) rock(b, r, [dir * (r() * 4.5), -19.4 + r() * 1.2, (r() - 0.5) * 6], [1.3 + r() * 1.4, 0.9 + r() * 1.3, 1.2 + r()], [0.17, 0.13, 0.12]);
  const palette = [[0.75, 0.13, 0.09], [0.85, 0.36, 0.06], [0.55, 0.1, 0.42], [0.8, 0.55, 0.12], [0.12, 0.42, 0.5]];
  for (let i = 0; i < 7; i++) branchCoral(b, r, [dir * (-0.6 + r() * 4.2), -17.9 + r() * 0.5, (r() - 0.4) * 4], norm([(r() - 0.5) * 0.5, 1, (r() - 0.5) * 0.5]), 0.55 + r() * 0.3, 0.14, 3, palette[i % palette.length]);
  brainCoral(b, r, [dir * 0.2, -17.9, 2.2], 1.0, [0.5, 0.42, 0.14]);
  brainCoral(b, r, [dir * 3.2, -17.6, 1.6], 0.7, [0.2, 0.46, 0.28]);
  seaFan(b, r, [dir * 2.1, -18, -0.8], 3.4, [0.68, 0.08, 0.22]);
  seaFan(b, r, [dir * -0.8, -18.6, 0.6], 2.2, [0.62, 0.32, 0.72]);
  tubeSponge(b, r, [dir * 1.3, -18.2, 2.0], [0.85, 0.55, 0.05]);
  tubeSponge(b, r, [dir * 4.3, -18.2, 0.3], [0.4, 0.14, 0.62]);
  for (let i = 0; i < 7; i++) kelp(b, r, [dir * (2.2 + r() * 4), -19, -1 - r() * 4], 6 + r() * 7);
  return mesh(b);
}
const reefL = reefSide(3, -1), reefR = reefSide(8, 1);
const reefFloor = (() => {
  const b = new Builder(), r = rng(21);
  const h = (x, z) => -19.8 + Math.sin(x * 0.35) * Math.cos(z * 0.3) * 0.7 + Math.sin(x * 1.7 + z * 0.9) * 0.08 + Math.sin(z * 2.3) * 0.05;
  b.ground(-40, 40, -55, 4, 140, 110, h, () => [0.55, 0.45, 0.3]);
  for (let i = 0; i < 38; i++) { const x = (r() - 0.5) * 50, z = -12 - r() * 36; rock(b, r, [x, h(x, z), z], [0.5 + r() * 1.6, 0.4 + r() * 1.3, 0.5 + r() * 1.4], [0.15, 0.14, 0.13]); }
  for (let i = 0; i < 26; i++) { const x = (r() - 0.5) * 34, z = -10 - r() * 22; branchCoral(b, r, [x, h(x, z), z], [0, 1, 0], 0.45, 0.1, 2, [0.5 + r() * 0.3, 0.2 + r() * 0.2, 0.15 + r() * 0.3]); }
  for (let i = 0; i < 20; i++) { const x = (r() - 0.5) * 44, z = -15 - r() * 25; kelp(b, r, [x, h(x, z), z], 4 + r() * 7); }
  return mesh(b);
})();

/* ---------- abyssal floor (y = -118) ---------- */
const floorHeight = (x, z) => -118 + Math.sin(x * 0.21 + 1) * Math.cos(z * 0.17) * 0.8 + Math.sin(x * 2.4 + Math.sin(z * 0.8) * 1.6) * 0.05 + Math.sin(z * 0.6 + x * 0.3) * 0.12;
const abyss = (() => {
  const b = new Builder(), r = rng(33);
  b.ground(-35, 35, -50, 6, 170, 150, floorHeight, (x, y, z) => { const g = 0.85 + 0.3 * Math.sin(x * 13.7) * Math.sin(z * 11.3); return [0.34 * g, 0.29 * g, 0.25 * g]; });
  for (let i = 0; i < 55; i++) { const x = (r() - 0.5) * 50, z = -4 - r() * 36, s = 0.15 + r() * r() * 1.3; if (Math.abs(x) < 4 && z > -9) continue; rock(b, r, [x, floorHeight(x, z), z], [s * 1.3, s * 0.8, s], [0.15, 0.13, 0.13]); }
  for (let i = 0; i < 90; i++) { const x = (r() - 0.5) * 30, z = -r() * 20, s = 0.04 + r() * 0.09; b.blob([x, floorHeight(x, z) + s * 0.4, z], [s * 1.3, s, s], 6, 8, () => [0.07, 0.055, 0.05]); }
  /* vent chimneys */
  for (const [x, z, h] of [[-13, -24, 7], [-11.4, -26, 4.5], [-15, -22, 3]]) {
    const y = floorHeight(x, z) - 0.4;
    b.tube([[x, y, z], [x + 0.3, y + h * 0.35, z], [x - 0.1, y + h * 0.7, z], [x + 0.1, y + h, z]], [1.5, 0.85, 0.6, 0.32], 14, t => [0.2 + t * 0.14, 0.13, 0.09]);
  }
  return mesh(b);
})();
const starMesh = (() => { const b = new Builder(); seaStar(b, [0, 0, 0], 0.75, [0.85, 0.18, 0.07]); return mesh(b); })();
const anchorMesh = (() => {
  const b = new Builder(), iron = t => [0.3, 0.14, 0.08];
  b.tube([[0, 0, 0], [0, 3.2, 0]], [0.17, 0.15], 10, iron);
  b.tube([[-0.9, 2.65, 0], [0.9, 2.65, 0]], [0.11, 0.11], 8, iron);
  const ring = Array.from({ length: 19 }, (_, i) => { const a = i / 18 * Math.PI * 2; return [Math.sin(a) * 0.36, 3.55 + Math.cos(a) * 0.36, 0]; });
  b.tube(ring, ring.map(() => 0.08), 7, iron);
  const arc = Array.from({ length: 17 }, (_, i) => { const a = mix(-1.35, 1.35, i / 16); return [Math.sin(a) * 1.5, 1.35 - Math.cos(a) * 1.35, 0]; });
  b.tube(arc, arc.map((_, i) => 0.1 + 0.08 * Math.sin(i / 16 * Math.PI)), 9, iron);
  for (const s of [-1, 1]) { const e = arc[s < 0 ? 0 : 16]; b.face([e[0] - 0.33, e[1] - 0.05, 0.02], [e[0] + 0.33, e[1] - 0.05, 0.02], [e[0] + s * 0.14, e[1] + 0.6, 0.02], iron()); }
  return mesh(b);
})();

const manta = mesh(mantaModel());
const turtle = mesh(turtleModel()), whale = mesh(spermWhaleModel());
const angler = mesh(anglerModel());
const bottle = bottleModel(), bottleGlass = mesh(bottle.glass), bottleNote = mesh(bottle.note);

/* ---------- fish schools ---------- */
const fishB = fishModel(), dolphinB = dolphinModel();
function instanced(model, n) {
  const m = mesh(model);
  gl.bindVertexArray(m.vao);
  m.n = n; m.pos = new Float32Array(n * 4); m.dir = new Float32Array(n * 4); m.tint = new Float32Array(n * 4);
  m.bPos = buffer(m.pos, 3, 4, 1, gl.DYNAMIC_DRAW);
  m.bDir = buffer(m.dir, 4, 4, 1, gl.DYNAMIC_DRAW);
  m.bTint = buffer(m.tint, 5, 4, 1, gl.DYNAMIC_DRAW);
  gl.bindVertexArray(null);
  return m;
}
function uploadInstances(m) {
  for (const [buf, data] of [[m.bPos, m.pos], [m.bDir, m.dir], [m.bTint, m.tint]]) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
  }
}
function school(seed, o) {
  const r = rng(seed), m = instanced(fishB, o.n);
  m.o = o; m.fish = [];
  for (let i = 0; i < o.n; i++) {
    let v; do v = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]; while (Math.hypot(...v) > 1);
    m.fish.push({ off: [v[0] * o.spread[0], v[1] * o.spread[1], v[2] * o.spread[2]], lag: r() * o.lag, ph: r() * 6.28, size: o.size * (0.75 + r() * 0.5), push: [0, 0, 0] });
    const tint = o.tints[i % o.tints.length];
    m.tint.set(tint, i * 4);
  }
  return m;
}
const schools = [
  school(41, { n: 190, y: -11.5, z: -15, nx: 0.25, amp: [8, 2.2, 4], rate: 0.21, spread: [3.2, 1.5, 2], lag: 2.4, size: 0.27, tints: [[1, 1.05, 1.1, 0], [0.85, 0.95, 1.05, 0]] }),
  school(42, { n: 38, y: -15.2, z: -11, nx: -0.45, amp: [3, 0.9, 2], rate: 0.33, spread: [2, 1, 1.4], lag: 2.6, size: 0.33, tints: [[1.5, 1.05, 0.08, 0], [1.4, 0.9, 0.06, 0]] }),
  school(43, { n: 22, y: -14.5, z: -10, nx: 0.55, amp: [2.6, 1.1, 2], rate: -0.27, spread: [1.8, 1.1, 1.2], lag: 3, size: 0.4, tints: [[1.7, 0.5, 0.06, 1], [0.12, 0.55, 1.4, 1]] }),
  school(45, { n: 55, y: -30.5, z: -19, nx: -0.3, amp: [6, 1.4, 3], rate: -0.17, spread: [3.4, 1.3, 2], lag: 3, size: 0.42, tints: [[0.8, 0.9, 1.0, 0]] }),
  school(44, { n: 90, y: -46.5, z: -17, nx: -0.1, amp: [9, 1.6, 4], rate: 0.13, spread: [4, 2, 3], lag: 4, size: 0.19, tints: [[0.35, 0.45, 0.6, 0]], glow: 0.9 })
];

/* ---------- jellyfish ---------- */
const bellMesh = (() => {
  const pos = [], uv = [], idx = [], J = 24, K = 64;
  for (let j = 0; j <= J; j++) for (let k = 0; k <= K; k++) {
    const t = j / J, th = t * Math.PI * 0.55, ph = k / K * Math.PI * 2;
    const scallop = 1 + 0.035 * Math.pow(t, 6) * Math.cos(ph * 16);
    pos.push(Math.sin(th) * Math.cos(ph) * scallop, Math.cos(th) * 0.9, Math.sin(th) * Math.sin(ph) * scallop);
    uv.push(t, ph);
  }
  for (let j = 0; j < J; j++) for (let k = 0; k < K; k++) { const a = j * (K + 1) + k, b = a + K + 1; idx.push(a, a + 1, b + 1, a, b + 1, b); }
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  buffer(new Float32Array(pos), 0, 3); buffer(new Float32Array(uv), 1, 2);
  const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: idx.length };
})();
const tentMesh = (() => {
  const d = [], SEG = 30;
  const strand = (angle, arm) => {
    for (let i = 0; i < SEG; i++) {
      const a = i / SEG, b = (i + 1) / SEG;
      for (const [s, side] of [[a, -1], [a, 1], [b, 1], [a, -1], [b, 1], [b, -1]]) d.push(angle, s, side, arm);
    }
  };
  for (let i = 0; i < 18; i++) strand(i / 18 * Math.PI * 2, 0);
  for (let i = 0; i < 4; i++) strand(i / 4 * Math.PI * 2 + 0.4, 1);
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
  buffer(new Float32Array(d), 0, 4);
  gl.bindVertexArray(null);
  return { vao, count: d.length / 4 };
})();
/* [screen x, screen y, distance, size, colour] */
const jellies = [
  [-0.52, 0.2, 9, 1.25, [0.25, 0.75, 1.0]], [-0.2, -0.45, 12, 0.85, [0.95, 0.35, 0.85]], [-0.78, -0.35, 14, 1.0, [0.45, 0.4, 1.0]],
  [0.02, 0.52, 17, 0.9, [1.0, 0.55, 0.4]], [-0.08, 0.08, 26, 1.0, [0.3, 0.9, 0.85]], [0.6, 0.4, 24, 1.3, [0.55, 0.45, 1.0]],
  [0.8, -0.5, 20, 0.8, [0.3, 0.75, 1.0]], [-0.65, 0.62, 22, 0.75, [0.95, 0.4, 0.75]], [0.35, -0.68, 28, 1.1, [0.3, 0.6, 1.0]]
];

/* ---------- particles ---------- */
function seeds(n, seed) {
  const r = rng(seed), d = new Float32Array(n * 4);
  for (let i = 0; i < d.length; i++) d[i] = r();
  const vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(d, 0, 4); gl.bindVertexArray(null);
  return { vao, count: n };
}
const snow = seeds(3200, 51), risers = seeds(170, 52), plankton = seeds(2600, 53);

const MAXS = 900;
const sprites = { data: new Float32Array(MAXS * 9), n: 0, vao: gl.createVertexArray() };
gl.bindVertexArray(sprites.vao);
sprites.buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sprites.buf);
gl.bufferData(gl.ARRAY_BUFFER, sprites.data.byteLength, gl.DYNAMIC_DRAW);
[[0, 4, 0], [1, 4, 16], [2, 1, 32]].forEach(([loc, size, off]) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 36, off); });
gl.bindVertexArray(null);
function sprite(p, size, rgba, kind = 0) {
  if (sprites.n >= MAXS) return;
  sprites.data.set([p[0], p[1], p[2], size, rgba[0], rgba[1], rgba[2], rgba[3], kind], sprites.n++ * 9);
}
function drawSprites(u, additive) {
  if (!sprites.n) return;
  gl.useProgram(P.sprite.p); set(P.sprite, u);
  gl.bindVertexArray(sprites.vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, sprites.buf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, sprites.data.subarray(0, sprites.n * 9));
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, additive ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  gl.drawArrays(gl.POINTS, 0, sprites.n);
  gl.disable(gl.BLEND); gl.depthMask(true);
  sprites.n = 0;
}

let bursts = [], spray = [];
function bubbleBurst(center, n, radius, scale = 1) {
  for (let i = 0; i < n && bursts.length < 520; i++) {
    bursts.push({
      p: [center[0] + (Math.random() - 0.5) * radius, center[1] + (Math.random() - 0.5) * radius * 0.7, center[2] + (Math.random() - 0.5) * radius * 0.5],
      v: 0.5 + Math.random() * 1.8, s: (0.025 + Math.pow(Math.random(), 3) * 0.17) * scale, life: 1.4 + Math.random() * 1.8, ph: Math.random() * 9
    });
  }
}
function splash(x, z) {
  for (let i = 0; i < 90; i++) spray.push({
    p: [x + (Math.random() - 0.5) * 0.7, 0.05, z + (Math.random() - 0.5) * 0.7],
    v: [(Math.random() - 0.5) * 2.6, 1.2 + Math.random() * 4.2, (Math.random() - 0.5) * 2.6], life: 0.6 + Math.random() * 0.7
  });
}

/* ---------- above water: dolphins and gulls ---------- */
const pod = instanced(dolphinB, 3);
for (let i = 0; i < 3; i++) pod.tint.set([1, 1, 1, 0], i * 4);
const leaps = [{ off: 0.4, x: 2, z: -19, vx: 6, size: 1.85 }, { off: 1.0, x: -0.5, z: -22, vx: 6, size: 1.6 }, { off: 4.9, x: 10, z: -38, vx: -6.5, size: 1.3 }];
const gullVAO = gl.createVertexArray(); gl.bindVertexArray(gullVAO);
const gullData = new Float32Array(7 * 4 * 9);
const gullBuf = buffer(gullData, 0, 3, 0, gl.DYNAMIC_DRAW);
gl.bindVertexArray(null);

const yacht = instanced(boatModel(), 1);
yacht.tint.set([1, 1, 1, 0]);
/* the shader's wave height, repeated here so things can float on it */
function waveAt(x, z, t) {
  let freq = 0.21, amp = 0.36, h = 0;
  for (let i = 0; i < 9; i++) {
    const a = 1.35 + Math.sin(i * 2.4) * 1.15, dx = Math.cos(a), dz = Math.sin(a);
    const ph = (dx * x + dz * z) * freq + t * Math.sqrt(9.8 * freq), w = Math.exp(Math.sin(ph) - 1), dw = w * Math.cos(ph);
    h += amp * (w - 0.466); x -= dx * dw * amp * 0.55; z -= dz * dw * amp * 0.55;
    freq *= 1.19; amp *= 0.8;
  }
  return h;
}

function updateAbove(t, dt) {
  leaps.forEach((l, i) => {
    const period = 9, air = 1.5, k = ((t + l.off) % period) / air, up = k <= 1;
    const s = up ? k : 0;
    const x = l.x + l.vx * (s - 0.5) * air * 1.0, y = up ? -0.9 + 15 * s * (1 - s) : -30;
    const dy = 15 * (1 - 2 * s) / air;
    pod.pos.set([x, y, l.z, l.size], i * 4);
    pod.dir.set([l.vx, dy, 0.001, i * 2], i * 4);
    const wet = up && y > -0.1;
    if (l.wet !== undefined && wet !== l.wet) splash(x, l.z);
    l.wet = wet;
  });
  spray = spray.filter(s => (s.life -= dt) > 0 && s.p[1] > -0.2);
  for (const s of spray) { s.v[1] -= 9.8 * dt; for (let k = 0; k < 3; k++) s.p[k] += s.v[k] * dt; }
  let o = 0;
  for (let i = 0; i < 7; i++) {
    const x = ((i * 13.7 + t * (1.4 + (i % 3) * 0.35) + 35) % 90) - 45;
    const y = 28 + (i % 4) * 2.4 + Math.sin(t * 0.4 + i) * 0.6, z = -52 - (i % 3) * 14;
    const flap = Math.sin(t * (4 + (i % 2)) + i * 2) * 0.42 * smooth(-0.2, 0.4, Math.sin(t * 0.35 + i * 1.7));
    for (const s of [-1, 1]) {
      const front = [x + 0.26, y, z], back = [x - 0.2, y - 0.05, z];
      const elbow = [x + 0.18, y + flap * 0.8 + 0.3, z + s * 0.85], tip = [x - 0.4, y + flap * 1.5 + 0.1, z + s * 1.9];
      const side = p => [p[0] + p[2] - z, p[1], z + (p[2] - z) * 0.25];
      gullData.set([...front, ...side(elbow), ...back, ...side(elbow), ...side(tip), ...back], o); o += 18;
    }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, gullBuf); gl.bufferSubData(gl.ARRAY_BUFFER, 0, gullData);
}

/* ---------- camera and input ---------- */
let width = 1, height = 1, aspect = 1, tanX = 1, tanY = 0.52, quality = 1;
const stops = [...document.querySelectorAll('[data-stop]')];
const navLinks = [...document.querySelectorAll('.top nav a')];
let stopY = [];
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  const scale = Math.min(devicePixelRatio || 1, 1.5) * quality;
  canvas.width = width = Math.max(1, Math.round(w * scale));
  canvas.height = height = Math.max(1, Math.round(h * scale));
  aspect = w / h;
  tanY = Math.tan((aspect < 1 ? 66 : 55) * Math.PI / 360);
  tanX = tanY * aspect;
  const max = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  stopY = stops.map((s, i) => {
    if (i === 0) return 0;
    const inner = s.firstElementChild, top = inner.offsetTop;
    const roomy = innerWidth <= 760 && ['education', 'experience', 'work'].includes(s.id);
    const lead = roomy ? innerHeight * 0.38 : 80;
    const y = roomy || inner.offsetHeight > innerHeight - 140 ? top - lead : s.offsetTop + (s.offsetHeight - innerHeight) / 2;
    return clamp(y, 0, max);
  });
}
const hero = document.querySelector('.hero');
document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const i = stops.findIndex(s => '#' + s.id === a.getAttribute('href'));
  if (i < 0) return;
  e.preventDefault();
  scrollTo({ top: stopY[i], behavior: reduce ? 'auto' : 'smooth' });
}));
new ResizeObserver(resize).observe(document.body);
addEventListener('resize', resize);
resize();

function cameraAt(scroll) {
  const s = stopY, lerpS = f => mix(s[0], s[1], f);
  const keys = [[s[0], 2.7, 0.075], [lerpS(0.27), 0.34, 0.0], [lerpS(0.53), -0.34, 0.0], [s[1], -13.5, 0.03], [s[2], -29, 0.02], [s[3], -46, 0.02], [s[4], -64, 0.0], [s[5], -84, 0.0], [s[6], -112, -0.25]];
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    if (scroll <= b[0]) {
      let t = clamp((scroll - a[0]) / Math.max(1, b[0] - a[0]), 0, 1);
      if (i > 3) t = t * t * (3 - 2 * t);
      return [mix(a[1], b[1], t), mix(a[2], b[2], t)];
    }
  }
  const end = keys[keys.length - 1];
  return [end[1], end[2]];
}

const mouse = { x: 0, y: 0, last: -10, px: 0, py: 0 };
const trail = new Float32Array(14 * 4);
let trailClock = 0, trailAt = 0, now = 0;
function pointer(e) { mouse.x = e.clientX / innerWidth * 2 - 1; mouse.y = 1 - e.clientY / innerHeight * 2; mouse.last = performance.now() / 1000; }
addEventListener('pointermove', pointer, { passive: true });
addEventListener('click', e => {
  pointer(e);
  if (dive.on || e.target.closest('a,button,.panel,.card')) return;
  if (cam.y < -0.6) {
    const d = ray(mouse.x, mouse.y);
    bubbleBurst(add([0, cam.y, 0], mul(d, 6)), 55, 0.9);
    for (let i = 0; i < 4; i++) setTimeout(() => blip(300 + Math.random() * 500, 0.07), i * 60);
  } else splash(mouse.x * tanX * 14, -14);
});

const cam = { y: 2.7, pitch: 0.075, yaw: 0, r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] };
const ray = (x, y) => norm(add(cam.f, add(mul(cam.r, x * tanX), mul(cam.u, y * tanY))));

function viewProj(eye, far) {
  const { r, u, f } = cam, near = 0.1;
  const view = [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1];
  const proj = [1 / tanX, 0, 0, 0, 0, 1 / tanY, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0];
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let rw = 0; rw < 4; rw++) {
    let s = 0; for (let k = 0; k < 4; k++) s += proj[k * 4 + rw] * view[c * 4 + k];
    out[c * 4 + rw] = s;
  }
  return out;
}
function model(pos, scale = 1, yaw = 0, pitch = 0, roll = 0) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), cr = Math.cos(roll), sr = Math.sin(roll);
  const x = [cy * cp, sp, -sy * cp];
  const y0 = [-cy * sp, cp, sy * sp], z0 = [sy, 0, cy];
  const y = add(mul(y0, cr), mul(z0, sr)), z = sub(mul(z0, cr), mul(y0, sr));
  return new Float32Array([...mul(x, scale), 0, ...mul(y, scale), 0, ...mul(z, scale), 0, ...pos, 1]);
}
/* place something by where it should appear on screen when the camera rests at depth `base` */
const place = (sx, sy, dist, base, pitch = 0) => [sx * tanX * dist, base + Math.tan(pitch) * dist + sy * tanY * dist, -dist];

/* ---------- creature motion ---------- */
function updateSchool(m, t, dt, pointerRay, eye, scare) {
  const o = m.o;
  const [cx, cy, cz] = o.c || [o.nx * tanX * -o.z, o.y, o.z];
  const reach = o.c ? 1 : Math.min(1, aspect / 1.4);
  const path = s => [cx + Math.sin(s * o.rate) * o.amp[0] * reach + Math.sin(s * o.rate * 2.3) * 1.2,
    cy + Math.sin(s * o.rate * 1.7 + 1) * o.amp[1],
    cz + Math.cos(s * o.rate) * o.amp[2]];
  for (let i = 0; i < m.n; i++) {
    const f = m.fish[i], s = t - f.lag;
    const a = path(s), b = path(s + 0.12);
    const p = [a[0] + f.off[0] + Math.sin(t * 0.9 + f.ph) * 0.22, a[1] + f.off[1] + Math.sin(t * 1.3 + f.ph * 2) * 0.14, a[2] + f.off[2] + Math.cos(t * 0.8 + f.ph) * 0.2];
    let away, d, flee;
    if (scare) {
      away = sub(add(p, f.push), scare); d = Math.hypot(...away);
      flee = d < 3.4 ? (3.4 - d) * 5 : 0;
    } else {
      const rel = sub(add(p, f.push), eye), along = dot(rel, pointerRay);
      away = sub(rel, mul(pointerRay, along)); d = Math.hypot(...away);
      flee = along > 0 && d < 2.6 ? (2.6 - d) * 5 : 0;
    }
    for (let k = 0; k < 3; k++) f.push[k] += (away[k] / (d || 1)) * flee * dt - f.push[k] * Math.min(1, dt * 1.1);
    const dir = norm(sub(b, a));
    const turn = norm(add(dir, mul(f.push, 0.45)));
    m.pos.set([p[0] + f.push[0], p[1] + f.push[1], p[2] + f.push[2], f.size], i * 4);
    m.dir.set([turn[0], turn[1] * 0.6, turn[2], f.ph], i * 4);
  }
  uploadInstances(m);
}

function drawMesh(m) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); }

/* ---------- frame ---------- */
let last = 0, time = 3, slow = 0, frames = 0, wasUnder = false;
function frame(ms) {
  requestAnimationFrame(frame);
  now = ms / 1000;
  const real = Math.min(0.1, now - (last || now - 0.016)); last = now;
  const dt = real * (reduce ? 0.3 : 1); time += dt;

  /* drop resolution on slower devices, raise it again when there is headroom */
  slow += real; frames++;
  if ((frames >= 90 || (slow > 2.5 && frames > 8)) && !window.__fixedQuality) {
    const avg = slow / frames; slow = frames = 0;
    const next = avg > 0.027 ? Math.max(0.45, quality - 0.15) : avg < 0.018 ? Math.min(1, quality + 0.1) : quality;
    if (next !== quality) { quality = next; resize(); }
  }

  const [ty, tp] = cameraAt(scrollY), ease = window.__snap ? 1 : 1 - Math.exp(-real * 4.5);
  cam.y += (ty - cam.y) * ease; cam.pitch += (tp - cam.pitch) * ease;
  const idle = now - mouse.last > 5;
  const mx = idle ? Math.sin(time * 0.33) * 0.45 : mouse.x, my = idle ? Math.sin(time * 0.47) * 0.25 - 0.1 : mouse.y;
  mouse.px += (mx - mouse.px) * Math.min(1, real * 6); mouse.py += (my - mouse.py) * Math.min(1, real * 6);
  const sway = reduce ? 0 : 1;
  const yaw = -mouse.px * 0.035 * sway, pitch = cam.pitch + mouse.py * 0.022 * sway + Math.sin(time * 0.7) * 0.004 * sway;
  cam.f = [-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)];
  cam.r = norm(cross(cam.f, [0, 1, 0])); cam.u = cross(cam.r, cam.f);

  if (dive.on) {
    if (post) post.begin(width, height);
    dive.frame(real, time);
    if (post) post.end(time, 1);
    updateSound(time, cam.y);
    return;
  }

  updateGauge(cam.y); updateSound(time, cam.y);
  hero.style.opacity = clamp(1 - scrollY / (innerHeight * 0.5), 0, 1);
  const under = cam.y < 0;
  if (under !== wasUnder) {
    if (under) { bubbleBurst([0, -1.6, -3.5], 260, 4.5); blip(160, 0.2); } else splash(0, -5);
    wasUnder = under;
  }
  const current = stopY.reduce((best, y, i) => Math.abs(y - scrollY) < Math.abs(stopY[best] - scrollY) ? i : best, 0);
  navLinks.forEach((a, i) => a.setAttribute('aria-current', i === current - 1));

  const showAir = cam.y > -0.6, showSea = cam.y < 0.6, split = showAir && showSea ? 1 : 0;
  const sunAir = norm([Math.min(0.34, tanX * 0.42), aspect < 1 ? 0.42 : 0.12, -1]);
  const base = { uTime: time, uSplit: split, uLensY: cam.y, uRight: cam.r, uUp: cam.u, uFwd: cam.f, uSunAir: sunAir, uTan: [tanX, tanY], uRes: [width, height] };
  updateCompanion(real);
  swingPanels();
  if (post) post.begin(width, height);
  gl.viewport(0, 0, width, height);
  gl.clearColor(0.008, 0.04, 0.08, 1); gl.depthMask(true);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  gl.disable(gl.CULL_FACE);

  if (showAir) drawAir(base, Math.max(cam.y, 0.55), dt);
  if (showSea) drawSea(base, Math.min(cam.y, -0.75), dt);
  if (split) {
    gl.useProgram(P.line.p); set(P.line, { ...base, uCam: [0, Math.max(cam.y, 0.55), 0] });
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }
  if (post) post.end(time, reduce ? 0 : smooth(0.4, 2.5, -cam.y));
}

/* ---------- the diver who goes down the page with you ---------- */
/* screen position at each stop: x and y from -1 to 1 */
const DIVER_WIDE = [[0.3, -0.62], [0.54, -0.3], [-0.5, -0.52], [0.2, -0.55], [-0.62, -0.58], [0.08, 0.46], [0.1, -0.48]];
const DIVER_TALL = [[0.3, -0.62], [0.5, 0.52], [-0.45, 0.3], [0.5, 0.54], [-0.45, 0.3], [-0.5, 0.4], [-0.4, 0.34]];
const mate = { x: 0.3, y: -0.62, yaw: -0.45, pitch: 0, face: 1, vel: 0, power: 0, phase: 0, scroll: scrollY, breath: 1 };
function updateCompanion(real) {
  const keys = aspect < 1 ? DIVER_TALL : DIVER_WIDE;
  let i = 1;
  while (i < stopY.length - 1 && scrollY > stopY[i]) i++;
  const t = smooth(0, 1, (scrollY - stopY[i - 1]) / Math.max(1, stopY[i] - stopY[i - 1]));
  const tx = mix(keys[i - 1][0], keys[i][0], t), ty = mix(keys[i - 1][1], keys[i][1], t);
  const k = window.__snap ? 1 : 1 - Math.exp(-real * 2.6), dx = (tx - mate.x) * k;
  mate.x += dx; mate.y += (ty - mate.y) * k;
  const speed = (scrollY - mate.scroll) / Math.max(0.001, real); mate.scroll = scrollY;
  mate.vel += (speed - mate.vel) * (1 - Math.exp(-real * 5));
  const across = dx / Math.max(0.001, real);
  if (Math.abs(across) > 0.07) mate.face = Math.sign(across);
  const want = mate.face > 0 ? -0.45 : Math.PI + 0.45;
  mate.yaw += (want - mate.yaw) * (1 - Math.exp(-real * 2.8));
  mate.pitch += (clamp(-mate.vel / 1100, -1.15, 0.9) - mate.pitch) * (1 - Math.exp(-real * 4));
  mate.power = clamp(Math.abs(mate.vel) / 900 + Math.abs(across), 0, 1);
  mate.phase += real * (reduce ? 0.6 : 2.3 + mate.power * 7);
}
function drawCompanion(u, eyeY, dt) {
  const tall = aspect < 1, dist = 8;
  const at = [mate.x * tanX * dist + Math.sin(time * 0.7) * 0.12, eyeY + Math.tan(cam.pitch) * dist + mate.y * tanY * dist + Math.sin(time * 0.9) * 0.12, -dist];
  const m = model(at, tall ? 0.62 : 1.05, mate.yaw, mate.pitch + Math.sin(time * 1.1) * 0.05, Math.sin(time * 0.8) * 0.06);
  gl.useProgram(P.solid.p);
  set(P.solid, { ...u, uMode: 0, uFill: [0.22, 0.32, 0.38], uRim: [0.02, 0.085, 0.1] });
  diver(m, mate.phase, mate.power);
  set(P.solid, { uFill: [0, 0, 0], uRim: [0, 0, 0] });
  if ((mate.breath -= dt) < 0) { mate.breath = 2.4; bubbleBurst(xform(m, [0.95, -0.05, 0]), tall ? 9 : 14, 0.14, 0.55); }
  if (mate.power > 0.6 && Math.random() < 0.35) bubbleBurst(xform(m, [-1.5, 0, 0]), 2, 0.4, 0.5);
  return xform(m, [1.17, -0.18, 0.25]);
}

/* ---------- panels swing in 3D as they arrive and leave ---------- */
const boards = stops.map(s => s.id === 'surface' ? null : s.querySelector('.panel, .cards'));
function swingPanels() {
  if (reduce) return;
  boards.forEach((n, i) => {
    if (!n) return;
    const off = clamp((stopY[i] - scrollY) / innerHeight, -1, 1);
    const eased = Math.sign(off) * Math.pow(Math.max(0, Math.abs(off) - 0.06), 1.2);
    const side = stops[i].id === 'education' || stops[i].id === 'experience' ? -1 : 1;
    n.style.setProperty('--swing', (eased * 17 * side).toFixed(2) + 'deg');
    n.style.setProperty('--tip', (eased * 12).toFixed(2) + 'deg');
  });
}

function drawBubbles(dt) {
  bursts = bursts.filter(b => (b.life -= dt) > 0 && b.p[1] < -0.1);
  for (const b of bursts) {
    b.p[1] += b.v * dt; b.p[0] += Math.sin(time * 7 + b.ph) * 0.25 * dt;
    sprite(b.p, b.s, [0.72, 0.9, 0.95, Math.min(0.8, b.life)], 1);
  }
}

/* one jellyfish: two bells and the tentacles. Additive blending must be on. */
function drawJelly(u, jelly, ph, color) {
  gl.useProgram(P.bell.p); set(P.bell, { ...u, uJelly: jelly, uPhase: ph, uScale: 1, uColor: color, uFog: 0.022 }); drawMesh(bellMesh);
  set(P.bell, { uScale: 0.55, uColor: [color[2], color[0] * 0.6, color[1]] }); drawMesh(bellMesh);
  gl.useProgram(P.tent.p); set(P.tent, { ...u, uJelly: jelly, uPhase: ph, uColor: mul(color, 0.8), uFog: 0.022 });
  gl.bindVertexArray(tentMesh.vao); gl.drawArrays(gl.TRIANGLES, 0, tentMesh.count);
}

function fullScreen(prog, u) {
  gl.useProgram(prog.p); set(prog, u);
  gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(emptyVAO); gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.enable(gl.DEPTH_TEST);
}

function drawAir(base, eyeY, dt) {
  const eye = [0, eyeY, 0];
  const u = { ...base, uCam: eye, uSide: 1, uVP: viewProj(eye, 2600) };
  updateAbove(time, dt);
  fullScreen(P.sky, u);
  gl.useProgram(P.ocean.p); set(P.ocean, u); drawMesh(oceanMesh);

  gl.useProgram(P.fish.p); set(P.fish, { ...u, uBeat: 7, uVert: 1, uBend: 1, uAbove: 1, uGlow: 0, uFog: 0, uTorch: [0, 1, 0], uTorchPow: 0, uLampPos: [0, 0, 0], uLampCol: [0, 0, 0] });
  uploadInstances(pod);
  gl.bindVertexArray(pod.vao); gl.drawElementsInstanced(gl.TRIANGLES, pod.count, gl.UNSIGNED_INT, 0, pod.n);

  const far = aspect < 1 ? 70 : 34, bx = (aspect < 1 ? 0.68 : 0.56) * tanX * far, bz = -far;
  const bow = waveAt(bx + 2.6, bz - 0.9, time), stern = waveAt(bx - 2.6, bz + 0.9, time);
  yacht.pos.set([bx, (bow + stern) / 2 + 0.05, bz, aspect < 1 ? 0.8 : 1.15]);
  yacht.dir.set([1, (bow - stern) / 5.5 + Math.sin(time * 0.8) * 0.02, -0.35, 0]);
  uploadInstances(yacht);
  set(P.fish, { uBend: 0, uVert: 0 });
  gl.bindVertexArray(yacht.vao); gl.drawElementsInstanced(gl.TRIANGLES, yacht.count, gl.UNSIGNED_INT, 0, 1);

  gl.useProgram(P.flat.p); set(P.flat, u);
  gl.bindVertexArray(gullVAO); gl.drawArrays(gl.TRIANGLES, 0, gullData.length / 3);

  for (const s of spray) sprite(s.p, 0.13, [1.0, 0.8, 0.72, Math.min(1, s.life * 1.6)]);
  drawSprites(u, false);
}

function drawSea(base, eyeY, dt) {
  const eye = [0, eyeY, 0], depth = -eyeY;
  const pointerRay = ray(mouse.px, mouse.py);
  const torchPow = smooth(30, 85, depth);
  const u = { ...base, uCam: eye, uSide: -1, uVP: viewProj(eye, 320), uTorch: pointerRay, uTorchPos: eye, uCone: [0.935, 0.997], uTorchPow: torchPow, uBend: 1, uAhead: [0, 0, -15], uWrap: 0, uRim: [0, 0, 0], uFill: [0, 0, 0], uFlap: 1.55, uFog: mix(0.026, 0.037, smooth(10, 70, depth)), uLampPos: [0, 999, 0], uLampCol: [0, 0, 0] };
  const reach = Math.min(1, aspect / 1.5);
  fullScreen(P.deep, u);

  gl.useProgram(P.solid.p); set(P.solid, { ...u, uMode: 0 });
  if (depth < 40) {
    const sink = Math.min(0, eyeY + 13.5) * 1.6;
    set(P.solid, { uModel: model([0, sink, 0]) }); drawMesh(reefFloor);
    const edge = Math.max(3.2, tanX * 12.5 * 0.8);
    set(P.solid, { uModel: model([-edge, 0.3 + sink, -12.5]) }); drawMesh(reefL);
    set(P.solid, { uModel: model([edge, -0.2 + sink, -13.5]) }); drawMesh(reefR);
    /* manta circles slowly overhead */
    const a = time * 0.13, mc = place(0.3, 0.42, 15, -13.5, 0.03);
    const mp = [mc[0] + Math.sin(a) * 6 * reach, mc[1] + Math.sin(a * 2.1) * 0.8, mc[2] + Math.cos(a) * 3.5];
    const vel = [Math.cos(a) * 6 * reach, 0, -Math.sin(a) * 3.5];
    set(P.solid, { uMode: 1, uModel: model(mp, 1.35, Math.atan2(-vel[2], vel[0]), Math.sin(a * 2.1) * 0.1 - 0.1, 0.22) });
    drawMesh(manta);
    set(P.solid, { uMode: 0 });
  }
  const narrow = aspect < 1;
  if (depth > 17 && depth < 44) {
    /* green turtle */
    const c = place(narrow ? 0 : -0.5, narrow ? 0.6 : 0.02, 12, -29, 0.02), a = time * 0.16;
    const p = [c[0] + Math.sin(a) * 1.4 * reach, c[1] + Math.sin(a * 1.9) * 0.5, c[2] + Math.cos(a)];
    set(P.solid, { uMode: 1, uFlap: 2.1, uFill: [0.2, 0.28, 0.24], uRim: [0.008, 0.04, 0.05], uModel: model(p, narrow ? 0.95 : 1.75, -0.6 + Math.sin(a * 1.3) * 0.25, 0.08 + 0.08 * Math.sin(a * 1.7), 0.8) });
    drawMesh(turtle);
    set(P.solid, { uMode: 0, uFlap: 1.55, uFill: [0, 0, 0], uRim: [0, 0, 0] });
  }
  if (depth > 48 && depth < 80) {
    /* sperm whale */
    const c = place(narrow ? 0.04 : -0.62, narrow ? 0.5 : 0.04, 20, -64);
    const p = [c[0] + Math.sin(time * 0.07) * 1.8 * reach, c[1] + Math.sin(time * 0.17) * 0.6, c[2] + Math.cos(time * 0.07) * 1.5];
    set(P.solid, { uMode: 1, uFlap: 0.9, uFill: [0.13, 0.36, 0.55], uRim: [0.012, 0.09, 0.15], uModel: model(p, narrow ? 0.7 : 1.45, -0.45 + Math.sin(time * 0.09) * 0.16, 0.05 + Math.sin(time * 0.13) * 0.05, 0.3) });
    drawMesh(whale);
    set(P.solid, { uMode: 0, uFlap: 1.55, uFill: [0, 0, 0], uRim: [0, 0, 0] });
  }
  let lure = null;
  if (depth > 72 && depth < 100) {
    const c = place(aspect < 1 ? 0.2 : 0.52, aspect < 1 ? 0.45 : 0.42, 11, -84);
    const p = [c[0] + Math.sin(time * 0.21) * 0.8, c[1] + Math.sin(time * 0.5) * 0.3, c[2] + Math.sin(time * 0.16) * 0.6];
    const yaw = Math.PI + 0.62 + Math.sin(time * 0.3) * 0.14, size = aspect < 1 ? 0.66 : 1.1;
    const m = model(p, size, yaw, Math.sin(time * 0.4) * 0.05);
    lure = [m[0] * 1.9 + m[4] * 1.13 + m[12], m[1] * 1.9 + m[5] * 1.13 + m[13], m[2] * 1.9 + m[6] * 1.13 + m[14]];
    const flick = 0.85 + 0.15 * Math.sin(time * 6) * Math.sin(time * 2.3);
    set(P.solid, { uModel: m, uLampPos: lure, uLampCol: [1.1 * flick, 2.9 * flick, 3.2 * flick], uRim: [0.012, 0.055, 0.085] });
    drawMesh(angler);
    set(P.solid, { uLampCol: [0, 0, 0], uRim: [0, 0, 0] });
  }
  let bottlePos = null;
  if (depth > 88) {
    bottlePos = place(aspect < 1 ? 0.02 : 0.42, aspect < 1 ? 0.68 : -0.3, 7, -112, -0.25);
    bottlePos[1] += Math.sin(time * 0.8) * 0.18;
    set(P.solid, { uModel: model([0, 0, 0]), uLampPos: bottlePos, uLampCol: [1.5, 1.0, 0.45] }); drawMesh(abyss);
    const ax = tanX * 14 * 0.66;
    set(P.solid, { uRim: [0.006, 0.022, 0.035] });
    set(P.solid, { uModel: model([ax, floorHeight(ax, -15) - 0.35, -15], 1.3, -0.35, 0, -0.28) }); drawMesh(anchorMesh);
    for (const [x, z, s, rot] of [[tanX * 6 * 0.75, -6.5, 0.75, 0.4], [-tanX * 8 * 0.5, -8.5, 0.6, 2], [2.5, -11, 0.5, 4]]) {
      set(P.solid, { uModel: model([x, floorHeight(x, z) + 0.12, z], s, rot) }); drawMesh(starMesh);
    }
    const bm = model(bottlePos, aspect < 1 ? 0.9 : 1.35, -0.35 + Math.sin(time * 0.33) * 0.3, 0.42 + Math.sin(time * 0.5) * 0.08, time * 0.12);
    set(P.solid, { uModel: bm, uLampCol: [0, 0, 0], uRim: [0, 0, 0] }); drawMesh(bottleNote);
    /* glass: rim light and highlights added over the note */
    gl.useProgram(P.glass.p); set(P.glass, { ...u, uMode: 0, uModel: bm });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    drawMesh(bottleGlass);
    gl.disable(gl.BLEND); gl.depthMask(true);
  }

  const lens = drawCompanion(u, eyeY, dt);

  gl.useProgram(P.fish.p); set(P.fish, { ...u, uBeat: 9, uVert: 0, uAbove: 0 });
  for (const m of schools) {
    if (Math.abs(depth + m.o.y) > 24) continue;
    updateSchool(m, time, dt, pointerRay, eye);
    set(P.fish, { uGlow: m.o.glow || 0 });
    gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, m.n);
  }

  /* everything translucent from here: add light, keep the depth buffer */
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
  if (depth > 31 && depth < 61) {
    jellies.forEach((j, i) => {
      const [sx, sy, dist, size, color] = j;
      const p = place(-sx, sy, dist, -46, 0.02);
      const ph = i * 1.9;
      p[0] += Math.sin(time * 0.17 + ph) * 0.9;
      p[1] += Math.sin(time * 0.23 + ph * 2) * 0.8 + Math.sin(time * 1.7 + ph - 1.2) * 0.14 * size;
      drawJelly(u, [p[0], p[1], p[2], size * (aspect < 1 ? 0.7 : 1)], ph, color);
    });
  }
  gl.useProgram(P.drift.p); set(P.drift, { ...u, uKind: 0 });
  gl.bindVertexArray(snow.vao); gl.drawArrays(gl.POINTS, 0, snow.count);
  if (depth < 70) { set(P.drift, { uKind: 1 }); gl.bindVertexArray(risers.vao); gl.drawArrays(gl.POINTS, 0, risers.count); }
  if (depth > 50) {
    trailClock += dt;
    for (let i = 0; i < 14; i++) trail[i * 4 + 3] *= Math.exp(-dt * 1.1);
    if (trailClock > 0.07) { trailClock = 0; trail.set([...pointerRay, 1], trailAt * 4); trailAt = (trailAt + 1) % 14; }
    gl.useProgram(P.glow.p); set(P.glow, { ...u, uBase: depth > 98 ? -106 : -84 }); gl.uniform4fv(P.glow.loc('uTrail'), trail);
    gl.bindVertexArray(plankton.vao); gl.drawArrays(gl.POINTS, 0, plankton.count);
  }
  gl.disable(gl.BLEND); gl.depthMask(true);

  drawBubbles(dt);
  if (depth > 36) sprite(lens, 0.8, [1.0, 0.95, 0.75, 0.5]);
  if (lure) sprite(lure, 2.3, [0.25, 0.85, 1.0, 0.55 + 0.1 * Math.sin(time * 6)]);
  if (bottlePos) {
    sprite(bottlePos, 3.2, [1.0, 0.62, 0.25, 0.22 + 0.04 * Math.sin(time * 1.7)]);
    const vy = floorHeight(-13, -24) + 6.4;
    for (let i = 0; i < 26; i++) {
      const k = (time * 0.09 + i / 26) % 1;
      sprite([-13 + Math.sin(i * 7.3 + time * 0.5) * k * 1.8, vy + k * 9, -24 + Math.cos(i * 3.1) * k], 0.7 + k * 3, [0.2, 0.16, 0.15, 0.35 * (1 - k)]);
    }
  }
  drawSprites(u, true);
}

/* ---------- finishing pass, the diver and the dive world ---------- */
let post = null;
try { post = makePost(gl, program, emptyVAO); } catch (e) { console.warn(e); }
const diver = makeDiver({ gl, P, set, mesh, drawMesh, model });
const dive = createDive({
  gl, P, set, mesh, drawMesh, model, sprite, cam, canvas, diver, viewProj, fullScreen, school, instanced, uploadInstances, updateSchool,
  dolphinB, drawJelly, drawBubbles, drawSprites, bubbleBurst, contactRows, blip,
  view: () => ({ width, height, aspect, tanX, tanY }),
  seeds: { snow, risers, plankton },
  meshes: { reefL, reefR, manta, turtle, whale, angler, bottleNote, bottleGlass, anchor: anchorMesh },
  afterDive() { const [y, p] = cameraAt(scrollY); cam.y = y; cam.pitch = p; wasUnder = y < 0; bursts = []; }
});
const openDive = button => {
  const label = button && button.textContent;
  if (button) button.textContent = 'Filling the tanks…';
  setTimeout(() => { dive.enter(); if (button) button.textContent = label; }, 40);
};
document.querySelectorAll('[data-dive]').forEach(b => b.addEventListener('click', () => openDive(b)));
if (location.hash === '#dive') openDive();

canvas.addEventListener('webglcontextlost', e => e.preventDefault());
canvas.addEventListener('webglcontextrestored', () => location.reload());
requestAnimationFrame(frame);
}
