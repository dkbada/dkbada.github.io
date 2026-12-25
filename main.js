/* ---------- Settings ----------
   The stage is 800 x 900 units. The robot arm is laid over the photo at these points. */
const PHOTO = {
  src: 'assets/dami.webp',
  edge: 'assets/dami-edge.webp',   // white sticker outline, same framing as the photo
  x: 88, y: 17, width: 649,        // where the photo sits on the stage
  elbow: [200, 716],
  wrist: [318, 646],               // centre of the fist
  tip: [296, 455],                 // end of the gripper
  joint: 60,                       // joint radius, big enough to cover the hand
};
const TYPE_MS = 110;               // per letter
const HOLD_MS = 900;               // pause before the hand transforms
const MORPH_MS = 2600;
const WAVE = 0.13;                 // radians either side

const W = 800, H = 900;
const INK = '#130c02', RED = '#c5333b', BLUE = '#5db6da';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

/* ---------- Hero figure ---------- */
const stage = document.getElementById('stage');
const layer = () => { const el = document.createElement('canvas'); return { el, c: el.getContext('2d') }; };
const human = layer(), robot = layer(), smallA = layer(), smallB = layer();
const frameL = layer(), cut = layer();
const out = stage.getContext('2d'), sctx = frameL.c;
const BORDER = 9;                  // white sticker edge around the figure
const cfg = PHOTO;
let photo = null, edge = null, scale = 1;

function buildLayers() {
  const r = stage.getBoundingClientRect();
  scale = Math.max(.1, r.height * Math.min(devicePixelRatio || 1, 2) / H);
  for (const el of [stage, frameL.el, cut.el, human.el, robot.el]) {
    el.width = Math.round(W * scale); el.height = Math.round(H * scale);
    el.getContext('2d').setTransform(scale, 0, 0, scale, 0, 0);
  }
  if (heroArm) heroArm.view.size(W, H, scale);
  if (photo) human.c.drawImage(photo, cfg.x, cfg.y, cfg.width, cfg.width * photo.height / photo.width);
}

// The forearm is rendered in 3D, then drawn onto the photo.
const heroGL = document.createElement('canvas');
let heroArm = null;
const TURN = .35;                  // slight sideways turn, so the 3D depth shows
function makeHeroArm() {
  const [ex, ey] = cfg.elbow, [wx, wy] = cfg.wrist;
  const len = Math.hypot(wx - ex, wy - ey) / cfg.joint;
  const view = Arm.view(heroGL, 1024), rig = new THREE.Group(), fore = Arm.forearm(len, .92, 1.08), hand = Arm.tool();
  fore.add(Arm.mesh(Arm.drum(.7, .1, .03), 'dark', 0, 0, .47));
  hand.position.x = len; fore.add(hand); rig.add(fore); view.scene.add(rig);
  rig.position.set(ex, H - ey, 0);
  rig.rotation.y = TURN;
  rig.scale.setScalar(cfg.joint);
  fore.rotation.z = Math.atan2(ey - wy, wx - ex);
  heroArm = { view, fore, hand };
}
function drawRobot(wave) {
  const c = robot.c, { view, fore, hand } = heroArm;
  hand.rotation.z = Math.PI / 2 - fore.rotation.z - wave;
  hand.userData.grip(.6 + wave * 3, Math.PI / 2);
  view.draw();
  c.clearRect(0, 0, W, H);
  c.drawImage(human.el, 0, 0, W, H);
  c.drawImage(heroGL, 0, 0, W, H);
}

const noise = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };

function shrink(small, src, cell) {
  small.el.width = Math.ceil(W / cell); small.el.height = Math.ceil(H / cell);
  small.c.imageSmoothingQuality = 'high';
  small.c.drawImage(src, 0, 0, W / cell, H / cell);
}

// White outline first: a ready-made shape for the photo, plus stamped copies
// around the arm side (left of EDGE_X), which changes shape. Then the picture on top.
const EDGE_X = 400;
function render(p, wave) {
  paint(p, wave);
  cut.c.globalCompositeOperation = 'copy';
  cut.c.drawImage(frameL.el, 0, 0, W, H);
  cut.c.globalCompositeOperation = 'destination-out';
  cut.c.fillRect(EDGE_X, 0, W, H); cut.c.fillRect(0, 0, W, 400);
  cut.c.globalCompositeOperation = 'source-in';
  cut.c.fillStyle = '#fff'; cut.c.fillRect(0, 0, W, H);
  out.clearRect(0, 0, W, H);
  if (edge) out.drawImage(edge, cfg.x, cfg.y, cfg.width, cfg.width * edge.height / edge.width);
  for (let i = 0; i < 16; i++) {
    const a = i * Math.PI / 8;
    out.drawImage(cut.el, Math.cos(a) * BORDER, Math.sin(a) * BORDER, W, H);
  }
  out.drawImage(frameL.el, 0, 0, W, H);
}

function paint(p, wave) {
  sctx.clearRect(0, 0, W, H);
  if (p <= 0) return void sctx.drawImage(human.el, 0, 0, W, H);
  drawRobot(wave);
  if (p >= 1) return void sctx.drawImage(robot.el, 0, 0, W, H);

  // Blocks grow, swap from fingertips to elbow, then sharpen into the robot.
  const sizes = [8, 12, 18, 25, 25, 25, 25, 18, 12, 8];
  const cell = sizes[Math.floor(p * sizes.length)];
  const swap = clamp((p - .22) / .5) * 1.15;
  shrink(smallA, human.el, cell); shrink(smallB, robot.el, cell);
  sctx.drawImage(human.el, 0, 0, W, H);
  sctx.imageSmoothingEnabled = false;
  // Only blocks near the line gripper tip -> fist -> elbow change. u runs 0 to 1 along it.
  const near = (x, y, [ax, ay], [bx, by]) => {
    const dx = bx - ax, dy = by - ay, k = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy));
    return [k, Math.hypot(x - ax - k * dx, y - ay - k * dy)];
  };
  for (let j = 0; j * cell < H; j++) for (let i = 0; i * cell < W; i++) {
    const x = (i + .5) * cell, y = (j + .5) * cell;
    const [k1, d1] = near(x, y, cfg.tip, cfg.wrist), [k2, d2] = near(x, y, cfg.wrist, cfg.elbow);
    const u = d1 < d2 ? k1 * .55 : .55 + k2 * .45, off = Math.min(d1, d2);
    if (off > (d1 < d2 && k1 < .6 ? 62 : 92)) continue;
    const at = clamp(u) * .75 + noise(Math.floor(x / 25), Math.floor(y / 25)) * .25;
    const src = swap > at ? smallB : smallA;
    sctx.clearRect(i * cell, j * cell, cell, cell);
    sctx.drawImage(src.el, i, j, 1, 1, i * cell, j * cell, cell, cell);
    if (off < 60 && Math.abs(swap - at) < .05 && noise(i, j + 9) > .45) {   // sparks on the swap line
      sctx.fillStyle = noise(j, i) > .5 ? RED : BLUE;
      sctx.fillRect(i * cell, j * cell, cell, cell);
    }
  }
  sctx.imageSmoothingEnabled = true;
}

let progress = 0, target = 0, amp = 0, phase = 0, last = 0, dirty = true;
function tickHero(dt) {
  const settled = target === 1 && progress >= 1;
  amp = clamp(amp + (settled ? dt / 700 : -dt / 300));
  if (amp > 0) phase += dt * .0062; else phase = 0;
  const before = progress;
  if (amp === 0 && progress !== target) progress = clamp(progress + Math.sign(target - progress) * dt / MORPH_MS);
  if (dirty || before !== progress || amp > 0) { render(progress, Math.sin(phase) * WAVE * amp); dirty = false; }
}
document.getElementById('figure').addEventListener('click', () => {
  if (!heroArm) return;
  target = target ? 0 : 1;
  if (still) { progress = target; render(progress, 0); }
});

/* ---------- Menu: mark where you are ---------- */
const bar = document.querySelector('.top'), sections = [...document.querySelectorAll('main > section')];
function markSection() {
  const at = y => sections.findLast(s => s.getBoundingClientRect().top <= y) || sections[0];
  bar.classList.toggle('clear', scrollY < 8);          // see-through at the very top, so the headline shows
  const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 2;
  const here = end ? sections[sections.length - 1] : at(innerHeight * .4);
  for (const a of bar.querySelectorAll('nav a')) {
    if (a.hash === '#' + here.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  }
}
addEventListener('scroll', markSection, { passive: true });
addEventListener('resize', markSection);
markSection();

/* ---------- Titles rise and fade in each time their section comes into view ---------- */
if (!still) {
  const reveal = new IntersectionObserver(entries => {
    for (const { target: s, intersectionRatio: r } of entries) {
      if (r >= .35) s.classList.add('in'); else if (r === 0) s.classList.remove('in');
    }
  }, { threshold: [0, .35] });
  for (const s of sections.slice(1)) { s.classList.add('reveal'); reveal.observe(s); }
}

/* ---------- Hobby boards: pieces drop into the shortest of 2 or 3 staggered columns ---------- */
for (const card of document.querySelectorAll('[data-board]')) {
  const board = document.getElementById(card.dataset.board), wall = board.querySelector('.wall');
  const pieces = [...wall.querySelectorAll('img')], wide = matchMedia('(min-width: 901px)');
  const arrange = () => {
    const cols = (wide.matches ? [0, .42, .16] : [0, .4]).map(drop => ({ el: document.createElement('div'), h: drop, drop }));
    for (const img of pieces) {
      const col = cols.reduce((a, b) => b.h < a.h - .01 ? b : a);
      col.el.append(img); col.h += img.getAttribute('height') / img.getAttribute('width') + .06;
    }
    for (const c of cols) c.el.style.paddingTop = c.drop * 100 / cols.length + '%';
    wall.replaceChildren(...cols.map(c => c.el));
  };
  arrange(); wide.addEventListener('change', arrange);
  card.addEventListener('click', () => { board.showModal(); board.scrollTop = 0; });
  board.querySelector('.close').addEventListener('click', () => board.close());
}

/* ---------- Start ---------- */
function layout() { buildLayers(); Projects.layout(); dirty = true; if (still) render(progress, 0); }
function frame(t) {
  const dt = Math.min(50, t - last); last = t;
  if (heroSeen) tickHero(dt);
  Projects.tick(dt);
  requestAnimationFrame(frame);
}
let heroSeen = true;
new IntersectionObserver(([e]) => { heroSeen = e.isIntersecting; }).observe(stage);
const wait = ms => new Promise(r => setTimeout(r, ms));

async function start() {
  const load = async src => { const img = new Image(); img.src = src; await img.decode(); return img; };
  try { [photo, edge] = await Promise.all([load(PHOTO.src), load(PHOTO.edge).catch(() => null)]); } catch { console.warn('Photo not found:', PHOTO.src); }
  await Promise.race([document.fonts.ready, wait(1500)]);
  try { makeHeroArm(); } catch { /* no WebGL: the figure just stays human */ }
  if (still && heroArm) progress = target = 1;
  layout();
  addEventListener('resize', layout);

  const cursor = document.querySelector('.cursor');
  const parts = [[document.getElementById('typed'), "Hi, I'm "], [document.getElementById('typed-i'), 'Dami']];
  requestAnimationFrame(t => { last = t; frame(t); });
  if (still) { for (const [el, text] of parts) el.textContent = text; return; }
  await wait(400);
  for (const [el, text] of parts) for (const ch of text) { el.textContent += ch; await wait(ch === ',' ? TYPE_MS * 3 : TYPE_MS); }
  cursor.classList.add('blink');
  await wait(HOLD_MS);
  if (heroArm) target = 1;
}
start();
