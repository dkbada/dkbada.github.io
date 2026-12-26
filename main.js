/* ---------- Settings ---------- */
const PHOTO = 'assets/portrait.webp';
const ROBOT = 'assets/robot.webp';  // same framing as the photo, so the two line up
const TYPE_MS = 110;               // per letter
const FORM_MS = 2200;              // time for the photo to form out of pixels

const INK = '#130c02';
// Pixel colours: a dusk-dune glow, lavender > pale > pink > coral > plum > page black. dune(0..1)
const DUNE = ['#8e8ba9', '#aeabc6', '#e5dfe4', '#e2b3c5', '#e49f9d', '#cc706f', '#92566d', '#4b2d3c', INK];
const DUNE_STEPS = Array.from({ length: 65 }, (_, n) => {
  const at = n / 64 * (DUNE.length - 1), i = Math.min(DUNE.length - 2, Math.floor(at)), k = at - i;
  const rgb = h => [1, 3, 5].map(o => parseInt(h.slice(o, o + 2), 16)), a = rgb(DUNE[i]), b = rgb(DUNE[i + 1]);
  return `rgb(${a.map((v, c) => Math.round(v + (b[c] - v) * k)).join()})`;
});
const dune = t => DUNE_STEPS[Math.round(Math.min(1, Math.max(0, t)) * 64)];
const GLYPHS = '08S#';              // characters scattered among the pixels
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const noise = (i, j) => { const n = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return n - Math.floor(n); };

/* ---------- Photo: forms from the bottom up out of the same pixels as the page transitions ---------- */
const stage = document.getElementById('stage'), out = stage.getContext('2d');
let photo = null, formed = still ? 1 : 0;
function sizePhoto() {
  const r = Math.min(devicePixelRatio || 1, 2);
  stage.width = Math.round(stage.clientWidth * r); stage.height = Math.round(stage.clientHeight * r);
  paintPhoto();
}
function paintPhoto() {
  const W = stage.width, H = stage.height;
  out.clearRect(0, 0, W, H);
  if (!photo || formed <= 0) return;
  out.imageSmoothingQuality = 'high';
  out.drawImage(photo, 0, 0, W, H);
  if (formed >= 1) return void showRobot(W, H);
  const cell = Math.max(5, Math.round(W / 62)), line = formed * 1.3 - .1;
  out.font = `600 ${cell * .95}px Consolas, Menlo, monospace`; out.textAlign = 'center'; out.textBaseline = 'middle';
  for (let j = 0; j * cell < H; j++) for (let i = 0; i * cell < W; i++) {
    const X = i * cell, Y = j * cell, lead = ((1 - Y / H) * .82 + noise(i, j) * .18 - line) / .14;
    if (lead > 1) { out.clearRect(X, Y, cell, cell); continue; }                    // not reached yet
    if (lead < -1 || noise(i, j + 9) < .2) continue;
    out.globalCompositeOperation = 'source-atop';                                   // colour the figure only
    out.fillStyle = dune(.42 - lead * .4 + (noise(j, i) - .5) * .12); out.fillRect(X, Y, cell, cell);
    if (noise(i + 5, j) > .7) { out.fillStyle = 'rgb(19 12 2 / .55)'; out.fillText(GLYPHS[Math.floor(noise(i, j) * 4)], X + cell / 2, Y + cell / 2); }
    out.globalCompositeOperation = 'source-over';
  }
}

/* ---------- Robot underneath: the pointer brushes the photo away in one even stroke that closes up again ---------- */
const BRUSH_MS = 1100;               // how long a brush mark lasts
const mask = document.createElement('canvas').getContext('2d'), under = document.createElement('canvas').getContext('2d');
let robot = null, marks = [], brushAt = null, lastTouch = 0, demo = 0;
function brush(x, y) {                // x and y run 0 to 1 across the photo
  const now = performance.now(), ratio = stage.clientHeight / stage.clientWidth, from = brushAt || { x, y };
  const steps = Math.min(60, Math.max(1, Math.ceil(Math.hypot(x - from.x, (y - from.y) * ratio) / .015)));
  for (let i = 1; i <= steps; i++) marks.push({ x: from.x + (x - from.x) * i / steps, y: from.y + (y - from.y) * i / steps, t: now, start: !brushAt && i === 1 });
  brushAt = { x, y };
}
function showRobot(W, H) {
  if (!robot || !marks.length) return;
  const now = performance.now(), width = W * (matchMedia('(hover: none)').matches ? .24 : .2);
  for (const c of [mask, under]) if (c.canvas.width !== W || c.canvas.height !== H) { c.canvas.width = W; c.canvas.height = H; }
  mask.clearRect(0, 0, W, H); mask.lineCap = mask.lineJoin = 'round';
  marks.forEach((m, i) => {           // full width while fresh, then the tail narrows smoothly to nothing
    const k = Math.min(1, (1 - (now - m.t) / BRUSH_MS) / .75), p = m.start || !i ? m : marks[i - 1];
    if (k <= 0) return;
    mask.lineWidth = width * k * (2 - k);
    mask.beginPath(); mask.moveTo(p.x * W, p.y * H); mask.lineTo(m.x * W + .01, m.y * H); mask.stroke();
  });
  out.globalCompositeOperation = 'destination-out'; out.drawImage(mask.canvas, 0, 0);
  under.globalCompositeOperation = 'copy'; under.drawImage(mask.canvas, 0, 0);
  under.globalCompositeOperation = 'source-in'; under.drawImage(robot, 0, 0, W, H);
  out.globalCompositeOperation = 'source-over'; out.drawImage(under.canvas, 0, 0);
}
const home = document.getElementById('home');
const pointAt = e => {
  if (formed < 1 || !robot) return;
  const r = stage.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  lastTouch = performance.now(); demo = 0;
  if (x < -.25 || x > 1.25 || y < -.25 || y > 1.1) brushAt = null; else brush(x, y);
};
home.addEventListener('pointermove', pointAt); home.addEventListener('pointerdown', e => { brushAt = null; pointAt(e); });
home.addEventListener('pointerleave', () => { brushAt = null; });
// One pass by itself when the photo has formed, so people discover it. Touch screens repeat it now and then.
function demoStep(dt, now) {
  if (still || !robot || formed < 1 || home.classList.contains('covered') || scrollY > innerHeight * .6) return;
  if (demo > 0) {
    demo -= dt / 2300; const k = 1 - Math.max(0, demo);
    brush(.46 + Math.sin(k * Math.PI * 3) * .16, .1 + k * .62);
    if (demo <= 0) { brushAt = null; lastTouch = now; }
  } else if (!lastTouch || (matchMedia('(hover: none)').matches && now - lastTouch > 6000)) { lastTouch = now; brushAt = null; demo = 1; }
}
function tickRobot(dt, now) {
  demoStep(dt, now);
  if (!marks.length) return;
  marks = marks.filter(m => now - m.t < BRUSH_MS);
  paintPhoto();                      // once more after the last mark, to leave the photo whole
}

/* ---------- Menu: mark where you are ---------- */
const bar = document.querySelector('.top'), sections = [...document.querySelectorAll('main > section')];
function markSection() {
  const at = y => sections.findLast(s => s.offsetHeight && s.getBoundingClientRect().top <= y) || sections[0];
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

/* ---------- Contact page: opens only from the menu, or from a link ending in #contact ---------- */
const contact = document.getElementById('contact');
const openContact = () => { if (!contact.open) contact.showModal(); };
document.querySelector('[data-contact]').addEventListener('click', e => { e.preventDefault(); history.pushState(null, '', '#contact'); openContact(); });
contact.querySelector('.close').addEventListener('click', () => contact.close());
contact.addEventListener('close', () => { if (location.hash === '#contact') history.replaceState(null, '', location.pathname + location.search); });
addEventListener('popstate', () => { if (location.hash === '#contact') openContact(); else if (contact.open) contact.close(); });
if (location.hash === '#contact') openContact();

/* ---------- Start ---------- */
function layout() { sizePhoto(); Projects.layout(); }
let last = 0;
function frame(t) {
  const dt = Math.min(50, t - last); last = t;
  if (photo && formed < 1) { formed = clamp(formed + dt / FORM_MS); paintPhoto(); } else tickRobot(dt, performance.now());
  Projects.tick(dt);
  requestAnimationFrame(frame);
}
const wait = ms => new Promise(r => setTimeout(r, ms));

async function start() {
  const img = new Image(); img.src = PHOTO;
  const ready = img.decode().then(() => { photo = img; paintPhoto(); }).catch(() => console.warn('Photo not found:', PHOTO));
  const other = new Image(); other.src = ROBOT; other.decode().then(() => { robot = other; }).catch(() => console.warn('Robot image not found:', ROBOT));
  await Promise.race([Promise.all([ready, document.fonts.ready]), wait(1500)]);
  layout();
  addEventListener('resize', layout);

  const parts = [[document.getElementById('typed'), "Hi, I'm "], [document.getElementById('typed-i'), 'Dami']];
  requestAnimationFrame(t => { last = t; frame(t); });
  if (still) { for (const [el, text] of parts) el.textContent = text; return; }
  await wait(400);
  for (const [el, text] of parts) for (const ch of text) { el.textContent += ch; await wait(ch === ',' ? TYPE_MS * 3 : TYPE_MS); }
  document.querySelector('.cursor').classList.add('blink');
}
start();
