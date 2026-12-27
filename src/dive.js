/* ---------- the diver ---------- */
function makeDiver(k) {
  const parts = diverParts(), m = {};
  for (const n in parts) m[n] = k.mesh(parts[n]);
  /* P.solid must be the active program */
  return (root, phase, power) => {
    const part = (mesh, local) => { k.set(k.P.solid, { uMode: 0, uModel: mmul(root, local) }); k.drawMesh(mesh); };
    const amp = 0.16 + 0.24 * power;
    part(m.body, k.model([0, 0, 0]));
    part(m.torch, k.model([0.44, -0.04, 0.25], 1, 0, Math.sin(phase * 0.5) * 0.05));
    part(m.arm, k.model([0.44, -0.04, -0.25], 1, 0, 0.05 + Math.sin(phase * 0.5 + 1.4) * 0.12));
    for (const s of [1, -1]) {
      const ph = phase + (s > 0 ? 0 : Math.PI);
      const hip = k.model([-0.34, -0.01, 0.12 * s], 1, -0.09 * s, Math.sin(ph) * amp);
      part(m.thigh, hip);
      part(m.shin, mmul(hip, k.model([-0.48, 0, 0], 1, 0, Math.sin(ph - 1.1) * amp * 0.9 - 0.08)));
    }
  };
}

/* ---------- the dive world: swim the diver and find the six places ---------- */
const seaFloor = (x, z) => -19 - 5 * smooth(-35, -95, z) - 22 * smooth(-124, -148, z)
  + Math.sin(x * 0.13 + 1.3) * Math.cos(z * 0.11) * 1.3 + Math.sin(x * 0.37 + z * 0.21) * 0.4 + Math.sin(x * 1.7 + z * 0.9) * 0.07
  + 22 * Math.pow(smooth(60, 86, Math.abs(x)), 1.5) + 16 * smooth(14, 38, z) + 24 * smooth(-182, -202, z);

const PLACES = [
  { id: 'about', name: 'Coral home', x: 0, z: -30, color: [1.0, 0.45, 0.28] },
  { id: 'education', name: 'Sunken library', x: -40, z: -58, color: [1.0, 0.8, 0.4] },
  { id: 'skills', name: 'Jellyfish garden', x: 40, z: -62, color: [0.7, 0.45, 1.0] },
  { id: 'experience', name: 'Whale road', x: -36, z: -108, color: [0.35, 0.7, 1.0] },
  { id: 'work', name: 'The shipwreck', x: 34, z: -108, color: [1.0, 0.68, 0.15] },
  { id: 'contact', name: 'Message bottle', x: 0, z: -160, color: [0.35, 1.0, 0.75] }
];

function createDive(k) {
  const { gl, P, set, mesh, drawMesh, model, sprite, cam } = k;
  const hud = $('dive'), card = $('card'), toastBox = $('toast'), stickBox = $('stick'), root = document.documentElement;
  const draw = k.diver;
  const still = k.model([0, 0, 0]);
  const flat = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  let on = false, world = null, saved = 0;
  const me = { p: [0, -6, 6], yaw: Math.PI / 2, pitch: 0, speed: 0, bank: 0, phase: 0, camYaw: Math.PI / 2, camPitch: 0, follow: [0, -6, 6], side: 0, breath: 1 };
  const keys = new Set(), found = new Set();
  let stick = null, auto = null, near = null, dismissed = null, open = null, wake = [], toastTimer = 0;

  /* ----- heads-up display ----- */
  const marks = PLACES.map(pl => {
    const b = el('button', { type: 'button', className: 'mark' }, el('span', { textContent: pl.name }), el('small'));
    b.style.setProperty('--tint', `rgb(${pl.color.map(c => Math.round(c * 255)).join(',')})`);
    b.onclick = () => goTo(pl);
    $('marks').append(b);
    return b;
  });
  const stops = PLACES.map(pl => {
    const label = { about: 'About', education: 'Education', skills: 'Skills', experience: 'Experience', work: 'Projects', contact: 'Contact' }[pl.id];
    const b = el('button', { type: 'button', textContent: label });
    b.onclick = () => goTo(pl);
    $('places').append(b);
    return b;
  });
  const skills = ME.skills.flatMap(g => g.items.map(name => ({ name, group: g.group })));
  const tally = () => {
    $('found').textContent = `${found.size}/${PLACES.length} places`;
    $('pearls').textContent = `${world ? world.pearls.filter(p => p.got).length : 0}/${skills.length} pearls`;
  };
  function toast(text) {
    toastBox.textContent = text; toastBox.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastBox.classList.remove('show'), 2600);
  }
  function goTo(pl) {
    auto = { pl, aim: false }; dismissed = null;
    if (open && open !== pl) closeCard();
    if (near === pl) openCard(pl);
    toast('Swimming to ' + pl.name);
    k.blip(330, 0.05);
  }
  function cardContent(pl) {
    if (pl.id === 'work') {
      const cards = $('cards').cloneNode(true); cards.removeAttribute('id');
      return [el('h2', { textContent: 'Projects' }), el('p', { textContent: 'Three treasure chests from the wreck, one for each.' }), cards];
    }
    const copy = document.querySelector('#' + pl.id + ' .panel').cloneNode(true);
    const contacts = copy.querySelector('#contactList');
    if (contacts) contacts.replaceChildren(...k.contactRows());
    copy.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    copy.querySelectorAll('.zone-name, .actions').forEach(n => n.remove());
    return [...copy.childNodes];
  }
  function openCard(pl) {
    if (open === pl) return;
    open = pl;
    $('cardPlace').textContent = pl.name;
    $('cardBody').replaceChildren(...cardContent(pl));
    card.hidden = false; card.scrollTop = 0;
    if (!found.has(pl.id)) {
      found.add(pl.id); tally(); k.blip(520, 0.09);
      if (found.size === PLACES.length) toast('You found all six places');
    }
  }
  function closeCard() { open = null; card.hidden = true; }
  /* a mouse or finger click should not keep keyboard focus, or Space would press the button again */
  hud.addEventListener('click', e => { if (e.detail) e.target.closest('button')?.blur(); });
  $('closeCard').onclick = () => { dismissed = open; closeCard(); };
  $('leave').onclick = () => leave();
  $('diveSound').onclick = () => { $('sound').click(); $('diveSound').textContent = $('sound').textContent; };

  /* ----- input ----- */
  const GAME_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'r', 'c', 'f', 'shift']);
  addEventListener('keydown', e => {
    if (!on || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return void (open ? $('closeCard').click() : leave());
    const key = e.key.toLowerCase();
    if (key === ' ' && e.target.closest('button,a')) return;
    if ((key === 'e' || key === 'enter') && near && !e.target.closest('button,a')) { dismissed = null; openCard(near); }
    if (!GAME_KEYS.has(key)) return;
    e.preventDefault(); keys.add(key);
    if (key !== 'shift') auto = null;
  });
  addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));
  addEventListener('blur', () => { keys.clear(); release(); });
  const release = () => { stick = null; stickBox.hidden = true; };
  k.canvas.addEventListener('pointerdown', e => {
    if (!on) return;
    stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    try { k.canvas.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ }
    stickBox.hidden = false; stickBox.style.translate = `${e.clientX}px ${e.clientY}px`; stickBox.firstElementChild.style.translate = '0px 0px';
    auto = null;
  });
  k.canvas.addEventListener('pointermove', e => {
    if (!stick || e.pointerId !== stick.id) return;
    stick.dx = clamp((e.clientX - stick.x) / 80, -1, 1); stick.dy = clamp((stick.y - e.clientY) / 80, -1, 1);
    stickBox.firstElementChild.style.translate = `${stick.dx * 34}px ${-stick.dy * 34}px`;
  });
  k.canvas.addEventListener('pointerup', release);
  k.canvas.addEventListener('pointercancel', release);

  /* ----- build the world, the first time someone dives ----- */
  function build() {
    const all = [];
    const scenery = (b, x, z, r) => all.push({ m: mesh(b), x, z, r, at: still });
    const ground = new Builder();
    ground.ground(-90, 90, -205, 42, 190, 260, seaFloor, (x, y, z) => {
      const g = 0.82 + 0.3 * Math.sin(x * 3.7 + z * 1.3) * Math.sin(z * 2.9 - x * 0.7);
      const rocky = Math.max(smooth(58, 68, Math.abs(x)), smooth(12, 20, z), smooth(-178, -188, z));
      const deep = smooth(-28, -40, y);
      return [mix(mix(0.56, 0.3, deep), 0.17, rocky) * g, mix(mix(0.45, 0.27, deep), 0.16, rocky) * g, mix(mix(0.29, 0.26, deep), 0.14, rocky) * g];
    });
    scenery(ground, 0, -80, 999);

    const clear = (x, z, d) => PLACES.every(p => Math.hypot(x - p.x, z - p.z) > d);
    let seed = 100;
    for (const cz of [2, -34, -70, -106, -142, -170]) for (const cx of [-45, -15, 15, 45]) {
      const b = new Builder(), r = rng(seed++), shallow = cz > -120;
      const spot = d => { for (let i = 0; i < 12; i++) { const x = cx + (r() - 0.5) * 30, z = cz + (r() - 0.5) * 36; if (clear(x, z, d)) return [x, seaFloor(x, z), z]; } return null; };
      const scatter = (n, d, fn) => { for (let i = 0; i < n; i++) { const p = spot(d); if (p) fn(p); } };
      scatter(6, 9, p => rock(b, r, p, [0.5 + r() * 1.7, 0.4 + r() * 1.4, 0.5 + r() * 1.5], shallow ? [0.19, 0.15, 0.12] : [0.14, 0.13, 0.13]));
      if (shallow) {
        const hues = [[0.75, 0.13, 0.09], [0.85, 0.36, 0.06], [0.55, 0.1, 0.42], [0.8, 0.55, 0.12], [0.12, 0.42, 0.5]];
        scatter(7, 8, p => branchCoral(b, r, p, [0, 1, 0], 0.4 + r() * 0.35, 0.12, 2, hues[Math.floor(r() * hues.length)]));
        scatter(1, 10, p => brainCoral(b, r, add(p, [0, 0.3, 0]), 0.6 + r() * 0.8, r() > 0.5 ? [0.5, 0.42, 0.14] : [0.2, 0.46, 0.28]));
        scatter(2, 10, p => seaFan(b, r, p, 2 + r() * 2.4, r() > 0.5 ? [0.68, 0.08, 0.22] : [0.62, 0.32, 0.72]));
        scatter(1, 10, p => tubeSponge(b, r, add(p, [0, -0.1, 0]), r() > 0.5 ? [0.85, 0.55, 0.05] : [0.4, 0.14, 0.62]));
        scatter(3, 13, p => kelp(b, r, p, 5 + r() * 7));
        scatter(14, 5, p => seagrass(b, r, p));
      } else {
        scatter(3, 6, p => seaStar(b, add(p, [0, 0.15, 0]), 0.5 + r() * 0.4, [0.8, 0.18, 0.07]));
        scatter(4, 8, p => anemone(b, r, p, r() > 0.5 ? [0.2, 0.75, 0.8] : [0.55, 0.3, 0.85]));
      }
      scenery(b, cx, cz, 70);
    }
    /* rock walls around the bay */
    for (const side of [-1, 1]) for (const cz of [-10, -80, -150]) {
      const b = new Builder(), r = rng(seed++);
      for (let i = 0; i < 22; i++) { const x = side * (64 + r() * 9), z = cz + (r() - 0.5) * 70; rock(b, r, [x, seaFloor(x, z) + r() * 4, z], [3 + r() * 4, 3 + r() * 6, 3 + r() * 4], [0.15, 0.13, 0.11]); }
      scenery(b, side * 68, cz, 80);
    }
    const back = new Builder(), br = rng(seed++);
    for (let i = 0; i < 26; i++) { const x = (br() - 0.5) * 130, z = 19 + br() * 8; rock(back, br, [x, seaFloor(x, z), z], [3 + br() * 4, 3 + br() * 5, 3 + br() * 3], [0.17, 0.14, 0.11]); }
    scenery(back, 0, 22, 80);

    /* coral home */
    for (const [m, x] of [[k.meshes.reefL, -10], [k.meshes.reefR, 10]]) all.push({ m, x, z: -33, r: 90, at: model([x, seaFloor(x, -33) + 19.3, -33]) });
    scenery(ruinsModel(seaFloor, -40, -58), -40, -58, 85);
    const garden = new Builder(), gr = rng(91), tones = [[0.95, 0.25, 0.6], [0.25, 0.75, 0.95], [0.65, 0.35, 0.95], [0.95, 0.55, 0.2]];
    for (let i = 0; i < 34; i++) { const a = gr() * 6.28, d = 3 + gr() * 11, x = 40 + Math.cos(a) * d, z = -62 + Math.sin(a) * d; anemone(garden, gr, [x, seaFloor(x, z), z], tones[i % 4]); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, x = 40 + Math.cos(a) * 13, z = -62 + Math.sin(a) * 13; rock(garden, gr, [x, seaFloor(x, z), z], [1.4, 1 + gr() * 1.5, 1.4], [0.13, 0.11, 0.16]); }
    scenery(garden, 40, -62, 85);
    scenery(skeletonModel(seaFloor, -36, -108), -36, -108, 85);

    /* shipwreck and its chests */
    all.push({ m: mesh(wreckModel()), x: 36, z: -118, r: 95, at: model([36, seaFloor(36, -118) + 3.3, -118], 1, 0.36, 0.03, -0.2) });
    all.push({ m: k.meshes.anchor, x: 20, z: -112, r: 70, at: model([21, seaFloor(21, -111) - 0.3, -111], 1.25, -0.4, 0, -0.3) });
    const parts = chestParts(), chestBase = mesh(parts.base), chestLid = mesh(parts.lid);
    const chests = [[26.5, -105, 0.35], [33, -102.5, 0], [39.5, -104.5, -0.35]].map(([x, z, yaw], i) => {
      const p = [x, seaFloor(x, z) + 0.05, z];
      return { p, at: model(p, 1.5, yaw), open: 0, title: ME.projects[i] ? ME.projects[i].title : '' };
    });
    for (const c of chests) {
      all.push({ m: chestBase, x: c.p[0], z: c.p[2], r: 60, at: c.at });
      c.label = el('div', { className: 'chest-name', textContent: c.title });
      $('marks').append(c.label);
    }

    /* the trench */
    const vents = new Builder(), vr = rng(95);
    for (const [x, z, h] of [[-19, -168, 9], [-16.5, -170, 6], [-22, -165, 4.5], [21, -172, 7]]) {
      const y = seaFloor(x, z) - 0.4;
      vents.tube([[x, y, z], [x + 0.4, y + h * 0.35, z], [x - 0.1, y + h * 0.7, z], [x + 0.1, y + h, z]], [1.9, 1.1, 0.75, 0.4], 14, t => [0.2 + t * 0.14, 0.13, 0.09]);
    }
    for (let i = 0; i < 90; i++) { const x = (vr() - 0.5) * 40, z = -160 + (vr() - 0.5) * 30, s = 0.08 + vr() * 0.18; vents.blob([x, seaFloor(x, z) + s * 0.4, z], [s * 1.3, s, s], 6, 8, () => [0.09, 0.07, 0.06]); }
    scenery(vents, 0, -165, 70);

    const pearls = [];
    const pearl = (x, z, lift) => pearls.push({ p: [x, seaFloor(x, z) + lift, z], got: false, ...skills[pearls.length] });
    const route = (a, b, n) => { for (let i = 1; i <= n && pearls.length < skills.length; i++) { const t = i / (n + 1); pearl(mix(a[0], b[0], t) + Math.sin(i * 2.4) * 2.5, mix(a[1], b[1], t), 4.5 + Math.sin(i * 1.7) * 2); } };
    const P0 = [0, 2], [A, E, S, X, W, C] = PLACES.map(p => [p.x, p.z]);
    route(P0, A, 3); route(A, E, 3); route(A, S, 3); route(E, X, 2); route(S, W, 2); route(X, C, 2); route(W, C, 2);
    for (let i = 0; pearls.length < skills.length; i++) { const a = i / 7 * 6.28; pearl(40 + Math.cos(a) * 7.5, -62 + Math.sin(a) * 7.5, 4.5 + Math.sin(a * 3) * 1.5); }

    const school = (seed, c, n, size, tint, o = {}) => k.school(seed, { n, c, size, tints: tint, amp: [6, 1.6, 5], rate: 0.2, spread: [3, 1.4, 2], lag: 3, ...o });
    const schools = [
      school(201, [1, -10, -8], 60, 0.34, [[1.7, 0.5, 0.06, 1], [0.12, 0.55, 1.4, 1]], { rate: 0.3, amp: [5, 1.2, 3] }),
      school(202, [-2, -13, -30], 90, 0.3, [[1.5, 1.05, 0.08, 0], [1.4, 0.9, 0.06, 0]], { rate: -0.24 }),
      school(203, [-36, -16, -56], 70, 0.34, [[0.3, 0.7, 1.3, 0]]),
      school(204, [0, -12, -76], 190, 0.3, [[1, 1.05, 1.1, 0], [0.85, 0.95, 1.05, 0]], { amp: [11, 3, 8], rate: 0.17, spread: [4, 2.2, 3] }),
      school(205, [34, -17, -112], 80, 0.4, [[0.8, 0.9, 1.0, 0]], { amp: [10, 1.8, 7], rate: -0.15 }),
      school(206, [6, -37, -150], 90, 0.22, [[0.35, 0.45, 0.6, 0]], { glow: 1.0, amp: [9, 2, 5], rate: 0.13 })
    ];
    const pod = k.instanced(k.dolphinB, 3);
    for (let i = 0; i < 3; i++) pod.tint.set([1, 1, 1, 0], i * 4);
    const boat = k.instanced(boatModel(), 1);
    boat.tint.set([1, 1, 1, 0]); boat.pos.set([7, 0.1, -9, 1.3]); boat.dir.set([1, 0, -0.45, 0]); k.uploadInstances(boat);
    return { all, chests, chestLid, pearls, schools, pod, boat, beam: mesh(beamModel()) };
  }

  /* ----- enter and leave ----- */
  function enter() {
    if (!world) world = build();
    on = true; saved = scrollY;
    root.classList.add('playing'); hud.hidden = false;
    $('diveSound').textContent = $('sound').textContent;
    tally(); toast('Swim to a beam of light, or pick a place below');
    k.bubbleBurst(add(me.p, [0, -1, 0]), 120, 4);
    hud.focus({ preventScroll: true });
    try { history.replaceState(null, '', '#dive'); } catch { /* sandboxed */ }
  }
  function leave() {
    on = false; keys.clear(); release(); closeCard(); auto = null; dismissed = null;
    root.classList.remove('playing'); hud.hidden = true;
    try { history.replaceState(null, '', location.pathname + location.search); } catch { /* sandboxed */ }
    scrollTo({ top: saved, behavior: 'instant' });
    k.afterDive();
  }

  /* ----- one step of swimming ----- */
  function update(dt, time) {
    const has = (...list) => list.some(x => keys.has(x)) ? 1 : 0;
    let turn = has('d', 'arrowright') - has('a', 'arrowleft'), lift = has(' ', 'r') - has('c', 'f');
    let thrust = has('w', 'arrowup') - 0.5 * has('s', 'arrowdown'), climb = lift * 0.55, max = has('shift') ? 14 : 7.5;
    const dead = v => Math.abs(v) < 0.12 ? 0 : v;
    if (stick) { turn += dead(stick.dx); climb = dead(stick.dy) * 0.95; thrust = 1; }

    if (auto) {
      const pl = auto.pl, goal = [pl.x, seaFloor(pl.x, pl.z + 11) + 5, pl.z + 11];
      const dist = flat(goal, me.p);
      if (!auto.aim && dist < 2.5 && Math.abs(goal[1] - me.p[1]) < 2) auto.aim = true;
      /* cruise above the scenery on long hops */
      const height = dist > 16 ? Math.max(goal[1], seaFloor(me.p[0], me.p[2]) + 9) : goal[1];
      const want = auto.aim || dist < 1 ? Math.PI / 2 : Math.atan2(-(goal[2] - me.p[2]), goal[0] - me.p[0]);
      const off = wrap(want - me.yaw);
      me.yaw += clamp(off, -2.6 * dt, 2.6 * dt);
      climb = clamp(Math.atan2(height - me.p[1], Math.max(dist, 6)), -0.9, 0.9);
      thrust = auto.aim ? 0 : clamp(dist / 12, 0.15, 1) * (1 - 0.75 * Math.min(1, Math.abs(off) / 1.6));
      max = 17; turn = 0;
      if (dist < 9) me.p[1] += clamp(height - me.p[1], -5, 5) * dt * 0.9;
      if (auto.aim && Math.abs(off) < 0.05) auto = null;
    }

    me.yaw -= turn * 1.9 * dt;
    me.pitch += (climb - me.pitch) * (1 - Math.exp(-dt * 3.5));
    me.speed += (thrust * max - me.speed) * (1 - Math.exp(-dt * (thrust ? 1.8 : 2.4)));
    me.bank += (clamp(turn * 0.45, -0.5, 0.5) - me.bank) * (1 - Math.exp(-dt * 4));
    const cp = Math.cos(me.pitch), fwd = [Math.cos(me.yaw) * cp, Math.sin(me.pitch), -Math.sin(me.yaw) * cp];
    me.p = add(me.p, mul(fwd, me.speed * dt));
    me.p[1] += lift * 4.5 * dt;
    me.p[0] = clamp(me.p[0], -62, 62); me.p[2] = clamp(me.p[2], -178, 13);
    me.p[1] = clamp(me.p[1], seaFloor(me.p[0], me.p[2]) + 1.3, -1.7);
    me.phase += dt * (2.3 + Math.abs(me.speed) * 0.75);

    /* chase camera; it looks a little to the side of the diver when a card covers that side */
    const v = k.view(), tall = v.aspect < 1;
    me.camYaw += wrap(me.yaw - me.camYaw) * (1 - Math.exp(-dt * 3));
    me.camPitch += (me.pitch * 0.65 - me.camPitch) * (1 - Math.exp(-dt * 3));
    me.follow = add(me.follow, mul(sub(me.p, me.follow), 1 - Math.exp(-dt * 8)));
    me.side += ((open ? 1 : 0) - me.side) * (1 - Math.exp(-dt * 4));
    const ccp = Math.cos(me.camPitch), cf = [Math.cos(me.camYaw) * ccp, Math.sin(me.camPitch), -Math.sin(me.camYaw) * ccp];
    const right = norm(cross(cf, [0, 1, 0]));
    const shift = add(mul(right, tall ? 0 : me.side * 2.4), [0, tall ? -me.side * 2.6 : 0, 0]);
    const eye = add(add(me.follow, mul(cf, tall ? -7.2 : -6)), add(shift, [0, 1.9, 0]));
    eye[1] = clamp(eye[1], seaFloor(eye[0], eye[2]) + 0.8, -0.75);
    const target = add(add(me.follow, mul(cf, 3)), add(shift, [0, 0.55, 0]));
    cam.f = norm(sub(target, eye)); cam.r = norm(cross(cam.f, [0, 1, 0])); cam.u = cross(cam.r, cam.f); cam.y = eye[1];

    /* what is here */
    near = PLACES.find(pl => Math.hypot(me.p[0] - pl.x, me.p[2] - pl.z) < 14.5) || near;
    if (near && Math.hypot(me.p[0] - near.x, me.p[2] - near.z) > 18) near = null;
    if (open && near !== open) closeCard();
    if (dismissed && near !== dismissed) dismissed = null;
    if (near && near !== dismissed && !open && (!auto || auto.pl === near)) openCard(near);

    for (const pearl of world.pearls) if (!pearl.got && Math.hypot(...sub(pearl.p, me.p)) < 3) {
      pearl.got = true; tally(); k.blip(640, 0.1);
      k.bubbleBurst(pearl.p, 26, 0.6);
      toast(world.pearls.every(p => p.got) ? 'Every skill pearl collected' : 'Pearl found: ' + pearl.name);
    }
    return { eye, fwd };
  }

  /* ----- draw ----- */
  const spot = (vp, p, v) => {
    const x = vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12], y = vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13], w = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
    const W = k.canvas.clientWidth, H = k.canvas.clientHeight;
    return { x: (x / w + 1) / 2 * W, y: (1 - y / w) / 2 * H, behind: w <= 0, W, H };
  };
  function labels(vp, v) {
    const placed = [];
    const byDistance = PLACES.map((pl, i) => i).sort((a, b) => Math.hypot(me.p[0] - PLACES[a].x, me.p[2] - PLACES[a].z) - Math.hypot(me.p[0] - PLACES[b].x, me.p[2] - PLACES[b].z));
    byDistance.forEach(i => {
      const pl = PLACES[i];
      const at = [pl.x, seaFloor(pl.x, pl.z) + 8.5, pl.z], d = Math.hypot(me.p[0] - pl.x, me.p[2] - pl.z), s = spot(vp, at, v);
      let { x, y } = s;
      const narrow = s.W < 760, left = narrow ? 70 : 90, right = s.W - (narrow ? 70 : open ? 560 : 90), top = narrow ? 128 : 96, bottom = s.H - (narrow ? (open ? s.H * 0.62 : 150) : 130);
      const off = s.behind || x < left || x > right || y > bottom + 60 || y < top - 60;
      if (off) {
        /* park it on the edge of the screen, on the side it lies */
        const rel = sub(at, me.p), side = dot(rel, cam.r);
        x = side > 0 ? right : left; y = clamp(top + (bottom - top) * (0.15 + i * 0.14), top, bottom);
      }
      const m = marks[i];
      x = clamp(x, left, right); y = clamp(y, top, bottom);
      if (near !== pl && !(off && narrow)) {
        const w = m.offsetWidth || 120;
        for (let tries = 0; tries < 6; tries++) {
          const hit = placed.find(q => Math.abs(q.x - x) < (q.w + w) / 2 + 6 && Math.abs(q.y - y) < 52);
          if (!hit) break;
          y = hit.y - 54 >= top ? hit.y - 54 : hit.y + 54;
        }
        placed.push({ x, y, w });
      }
      m.style.translate = `${x}px ${y}px`;
      m.classList.toggle('off', off);
      m.dataset.side = off ? (x > s.W / 2 ? 'r' : 'l') : '';
      m.classList.toggle('far', off && narrow);
      m.hidden = near === pl;
      m.lastElementChild.textContent = (found.has(pl.id) ? 'found · ' : '') + Math.round(d) + ' m';
      stops[i].setAttribute('aria-current', (auto ? auto.pl : near) === pl);
    });
    for (const c of world.chests) {
      const s = spot(vp, add(c.p, [0, 2.3, 0]), v), show = !s.behind && flat(c.p, me.p) < 17 && s.x > 60 && s.x < s.W - (open && s.W >= 760 ? 560 : 60);
      c.label.hidden = !show;
      if (show) c.label.style.translate = `${s.x}px ${s.y}px`;
    }
    $('diveDepth').textContent = Math.round(-me.p[1]) + ' m deep';
  }

  function frame(dt, time) {
    const { eye, fwd } = update(dt, time);
    const v = k.view(), depth = -me.p[1];
    const root3 = model(me.p, 1.12, me.yaw, me.pitch + Math.sin(time * 1.3) * 0.03, me.bank);
    const lens = xform(root3, [1.17, -0.18, 0.25]);
    const vp = k.viewProj(eye, 320);
    const bottle = [0, seaFloor(0, -160) + 2.4 + Math.sin(time * 0.8) * 0.2, -160];
    const anglerAt = [-7 + Math.sin(time * 0.21) * 1.5, seaFloor(-7, -164) + 4.5 + Math.sin(time * 0.5) * 0.4, -164 + Math.cos(time * 0.17)];
    const anglerYaw = Math.atan2(-(me.p[2] - anglerAt[2]), me.p[0] - anglerAt[0]) + Math.sin(time * 0.3) * 0.15;
    const anglerM = model(anglerAt, 1.2, anglerYaw, Math.sin(time * 0.4) * 0.05);
    const lure = xform(anglerM, [1.9, 1.13, 0]);
    const lamp = Math.hypot(...sub(me.p, lure)) < Math.hypot(...sub(me.p, bottle))
      ? { uLampPos: lure, uLampCol: [1.1, 2.9, 3.2] } : { uLampPos: bottle, uLampCol: [1.8, 1.2, 0.5] };
    const sunAir = norm([0.34, 0.2, -1]);
    const u = {
      uTime: time, uSplit: 0, uLensY: eye[1], uRight: cam.r, uUp: cam.u, uFwd: cam.f, uSunAir: sunAir, uTan: [v.tanX, v.tanY], uRes: [v.width, v.height],
      uCam: eye, uSide: -1, uVP: vp, uTorch: fwd, uTorchPos: lens, uCone: [0.84, 0.975], uTorchPow: 1.15 * smooth(20, 40, depth),
      uRim: [0, 0, 0], uFill: [0, 0, 0], uFlap: 1.55, uBend: 1, uFog: mix(0.019, 0.028, smooth(22, 45, depth)), ...lamp
    };
    gl.disable(gl.CULL_FACE); gl.depthMask(true);
    gl.clearColor(0.008, 0.04, 0.08, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    k.fullScreen(P.deep, u);

    gl.useProgram(P.solid.p); set(P.solid, { ...u, uMode: 0 });
    const put = (m, at) => { set(P.solid, { uModel: at }); drawMesh(m); };
    for (const s of world.all) if (Math.hypot(me.p[0] - s.x, me.p[2] - s.z) < s.r) put(s.m, s.at);
    for (const c of world.chests) {
      c.open += ((flat(c.p, me.p) < 11 ? 1 : 0) - c.open) * (1 - Math.exp(-dt * 2.6));
      if (flat(c.p, me.p) < 60) put(world.chestLid, mmul(c.at, model([0, 0.66, -0.48], 1, 0, 0, -1.95 * c.open)));
    }

    set(P.solid, { uFill: [0.2, 0.3, 0.36], uRim: [0.02, 0.085, 0.1] });
    draw(root3, me.phase, clamp(Math.abs(me.speed) / 8, 0, 1));
    set(P.solid, { uMode: 1, uFill: [0.12, 0.2, 0.26] });
    /* manta over the coral home */
    const swim = (m, cx, cy, cz, rx, rz, rate, size, flap, roll = 0) => {
      if (Math.hypot(me.p[0] - cx, me.p[2] - cz) > 90) return;
      const a = time * rate, vel = [Math.cos(a) * rx * rate, 0, -Math.sin(a) * rz * rate];
      set(P.solid, { uFlap: flap });
      put(m, model([cx + Math.sin(a) * rx, cy + Math.sin(a * 2.3) * 0.9, cz + Math.cos(a) * rz], size, Math.atan2(-vel[2], vel[0]), Math.sin(a * 2.3) * 0.08, roll));
    };
    swim(k.meshes.manta, 0, -10, -32, 11, 8, 0.17, 1.4, 1.55);
    swim(k.meshes.turtle, -40, -14, -56, 9, 7, 0.19, 1.8, 2.1);
    swim(k.meshes.turtle, -22, -12, -44, 5, 6, -0.23, 0.9, 2.6);
    set(P.solid, { uFill: [0.1, 0.3, 0.48], uRim: [0.012, 0.08, 0.13] });
    swim(k.meshes.whale, -36, -15.5, -119, 15, 7, 0.09, 1.55, 0.9);
    set(P.solid, { uMode: 0, uFill: [0, 0, 0], uRim: [0, 0, 0], uFlap: 1.55 });

    if (depth > 24 && Math.hypot(me.p[0], me.p[2] + 160) < 75) {
      set(P.solid, { uRim: [0.012, 0.055, 0.085], uLampPos: lure, uLampCol: [1.1, 2.9, 3.2] });
      put(k.meshes.angler, anglerM);
      set(P.solid, { uRim: [0, 0, 0], ...lamp });
    }
    const bm = model(bottle, 1.6, -0.35 + Math.sin(time * 0.33) * 0.3, 0.42, time * 0.12);
    if (Math.hypot(me.p[0], me.p[2] + 160) < 70) {
      set(P.solid, { uLampCol: [0, 0, 0] }); put(k.meshes.bottleNote, bm);
      gl.useProgram(P.glass.p); set(P.glass, { ...u, uMode: 0, uModel: bm });
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      drawMesh(k.meshes.bottleGlass);
      gl.disable(gl.BLEND); gl.depthMask(true);
    }

    /* fish, dolphins and the boat you came out in */
    gl.useProgram(P.fish.p); set(P.fish, { ...u, uBeat: 9, uVert: 0, uAbove: 0, uGlow: 0 });
    const instances = m => { gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0, m.n); };
    for (const m of world.schools) {
      if (Math.hypot(me.p[0] - m.o.c[0], me.p[2] - m.o.c[2]) > 75) continue;
      k.updateSchool(m, time, dt, fwd, eye, me.p);
      set(P.fish, { uGlow: m.o.glow || 0 }); instances(m);
    }
    for (let i = 0; i < 3; i++) {
      const a = time * 0.16 + i * 0.32, r = 24 + i * 2;
      world.pod.pos.set([Math.sin(a) * r, -5.5 + Math.sin(time * 0.6 + i) * 1.8 - i * 0.7, -52 + Math.cos(a) * r, 1.9 - i * 0.2], i * 4);
      world.pod.dir.set([Math.cos(a), Math.cos(time * 0.6 + i) * 0.3, -Math.sin(a), i * 2], i * 4);
    }
    k.uploadInstances(world.pod);
    set(P.fish, { uGlow: 0, uBeat: 5, uVert: 1, uFill: [0.1, 0.18, 0.24] }); instances(world.pod);
    set(P.fish, { uBend: 0, uVert: 0, uFill: [0.14, 0.2, 0.22] }); instances(world.boat);

    /* everything that glows */
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    gl.useProgram(P.beam.p); set(P.beam, u);
    for (const pl of PLACES) {
      const d = Math.hypot(me.p[0] - pl.x, me.p[2] - pl.z), strength = smooth(8, 26, d) * 0.5;
      if (strength <= 0) continue;
      const y = seaFloor(pl.x, pl.z);
      set(P.beam, { uBase: [pl.x, y, pl.z], uSize: [1.3, 0.6 - y], uColor: mul(pl.color, strength) });
      drawMesh(world.beam);
    }
    for (let i = 0; i < 17; i++) {
      const low = i > 12, cx = low ? 6 : 40, cz = low ? -150 : -62;
      if (Math.hypot(me.p[0] - cx, me.p[2] - cz) > 70) continue;
      const a = i * 2.39, d = 2 + (i * 1.7) % 11, color = [[0.25, 0.75, 1.0], [0.95, 0.35, 0.85], [0.45, 0.4, 1.0], [1.0, 0.55, 0.4], [0.3, 0.9, 0.85]][i % 5];
      const p = [cx + Math.cos(a) * d + Math.sin(time * 0.17 + i) * 1.2, (low ? -36 : -13) + Math.sin(i * 3.1) * 4 + Math.sin(time * 0.23 + i * 2) * 1.1 + Math.sin(time * 1.7 + i - 1.2) * 0.2, cz + Math.sin(a) * d];
      k.drawJelly(u, [p[0], p[1], p[2], 0.75 + (i % 4) * 0.22], i * 1.9, color);
    }
    gl.useProgram(P.drift.p); set(P.drift, { ...u, uKind: 0, uAhead: mul(cam.f, 13) });
    gl.bindVertexArray(k.seeds.snow.vao); gl.drawArrays(gl.POINTS, 0, k.seeds.snow.count);
    if (depth < 30) { set(P.drift, { uKind: 1 }); gl.bindVertexArray(k.seeds.risers.vao); gl.drawArrays(gl.POINTS, 0, k.seeds.risers.count); }
    if (depth > 26) {
      gl.useProgram(P.glow.p); set(P.glow, { ...u, uBase: -40, uWrap: 1, uDiver: me.p });
      gl.uniform4fv(P.glow.loc('uTrail'), new Float32Array(56));
      gl.bindVertexArray(k.seeds.plankton.vao); gl.drawArrays(gl.POINTS, 0, k.seeds.plankton.count);
    }
    gl.disable(gl.BLEND); gl.depthMask(true);

    /* sprites: pearls, breath, glows, smoke */
    for (const [i, pearl] of world.pearls.entries()) {
      if (pearl.got || Math.hypot(...sub(pearl.p, me.p)) > 55) continue;
      const p = add(pearl.p, [0, Math.sin(time * 1.6 + i) * 0.3, 0]), beat = 0.85 + 0.15 * Math.sin(time * 3 + i);
      sprite(p, 2.4 * beat, [0.25, 0.85, 0.75, 0.34]);
      sprite(p, 1.25, [0.55, 1.0, 0.9, 0.75], 1);
      sprite(p, 0.62, [1.0, 0.97, 0.9, 0.95]);
    }
    for (const c of world.chests) if (c.open > 0.05) sprite(add(c.p, [0, 1.35, 0]), 3.6, [1.0, 0.7, 0.2, 0.32 * c.open]);
    if (depth > 20) sprite(lens, 0.9, [1.0, 0.95, 0.75, 0.55]);
    if ((me.breath -= dt) < 0) { me.breath = 2.6; k.bubbleBurst(xform(root3, [0.95, -0.05, 0]), 14, 0.14, 0.55); }
    if (depth > 26 && Math.abs(me.speed) > 1 && wake.length < 140 && Math.random() < dt * 60)
      wake.push({ p: add(xform(root3, [-1.6, 0, 0]), [Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5]), life: 2.2 });
    wake = wake.filter(w => (w.life -= dt) > 0);
    for (const w of wake) sprite(w.p, 0.2, [0.25, 0.95, 0.85, Math.min(0.9, w.life * 0.6)]);
    if (Math.hypot(me.p[0], me.p[2] + 160) < 70) {
      sprite(lure, 2.4, [0.25, 0.85, 1.0, 0.55 + 0.1 * Math.sin(time * 6)]);
      sprite(bottle, 3.2, [1.0, 0.62, 0.25, 0.13]);
      const top = seaFloor(-19, -168) + 8.6;
      for (let i = 0; i < 26; i++) {
        const t = (time * 0.09 + i / 26) % 1;
        sprite([-19 + Math.sin(i * 7.3 + time * 0.5) * t * 1.8, top + t * 9, -168 + Math.cos(i * 3.1) * t], 0.8 + t * 3, [0.2, 0.17, 0.16, 0.35 * (1 - t)]);
      }
    }
    k.drawBubbles(dt, time);
    k.drawSprites(u, true);
    labels(vp, v);
    return me.p;
  }

  return { enter, leave, frame, get on() { return on; } };
}
