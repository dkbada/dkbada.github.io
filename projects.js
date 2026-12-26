/* Projects section: an aligned grid of cards. Click one and the robot arm fetches it, then its page opens.
   Two arm styles: 'side' reaches in from the nearest edge, 'corner' hangs stowed at the top left.
   Change ARM_STYLE to switch, or add ?arm=corner or ?arm=side to the address to preview. */
const ARM_STYLE = 'corner';
const Projects = (() => {
  const section = document.getElementById('projects'), canvas = document.getElementById('arm');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const asked = new URLSearchParams(location.search).get('arm');
  const corner = (['side', 'corner'].includes(asked) ? asked : ARM_STYLE) === 'corner';
  section.classList.add(corner ? 'arm-corner' : 'arm-side');
  const lim = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
  const GRIP = 14;                                    // how far the claw overlaps the card
  const TIME = { reach: 600, grip: 120, carry: 480, open: 300, back: 380, leave: 460 };   // milliseconds
  const STOW = { a: Math.PI - .12, b: -2.72, t: Math.PI - .25 };                          // folded pose for 'corner'
  const REACT = { shoulder: .1, elbow: .24, wrist: 1.05, ms: 95 };                          // how far the stowed arm follows the cursor (radians), and how quickly
  const cards = [...section.querySelectorAll('.project')].map(el => ({ el, x: 0, y: 0, k: 1 }));
  // Where the arm is: base, claw tip (section pixels), claw opening, and how unfolded it is (0 stowed, 1 reaching).
  const s = { bx: 0, by: 0, tx: 0, ty: 0, grip: 1, out: corner ? 0 : 1 };
  let W = 0, H = 0, R = 30, turn = Math.PI, elbow = 1, view = null, arm = null, mask = null;
  let warm = false, seen = false, dirty = true, moves = [], held = null, next = null, running = false, latest = -1, look = { x: 0, y: 0, t: 0 }, lookTo = { x: 0, y: 0, t: 0 };

  if (!calm || corner) try {
    view = Arm.view(canvas); arm = Arm.full();
    arm.mount = new THREE.Group(); arm.mount.add(arm.rig); view.scene.add(arm.mount);
    // Invisible stand-in for the held card, so the rear finger hides behind it.
    mask = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ colorWrite: false }));
    mask.renderOrder = -1; mask.visible = false; view.scene.add(mask);
  } catch { canvas.remove(); view = null; }

  // The arm stands on a wall: turned a quarter for the sides, upside down for the top edge.
  const cy = Math.cos(Arm.YAW), sy = Math.sin(Arm.YAW), cp = Math.cos(Arm.PITCH), sp = Math.sin(Arm.PITCH);
  const outward = () => [-Math.sin(turn), -Math.cos(turn)];          // away from the wall, y pointing down
  function joints() {
    const dx = (s.tx - s.bx) / R, dy = (s.by - s.ty) / R, z = Arm.TOOL_Z;
    const X = (Math.cos(turn) * dx + Math.sin(turn) * dy - sy * z) / cy;
    const Y = (-Math.sin(turn) * dx + Math.cos(turn) * dy + sp * (-sy * X + cy * z)) / cp;
    const wy = Y - Arm.TOOL - Arm.BASE, d = lim(Math.hypot(X, wy), 2.4, (Arm.L1 + Arm.L2) * .998), dir = Math.atan2(wy, X);
    const at = dir < -Math.PI / 2 ? dir + 2 * Math.PI : dir;
    const c1 = Math.acos(lim((Arm.L1 ** 2 + d * d - Arm.L2 ** 2) / (2 * Arm.L1 * d), -1, 1));
    const c2 = Math.acos(lim((Arm.L1 ** 2 + Arm.L2 ** 2 - d * d) / (2 * Arm.L1 * Arm.L2), -1, 1));
    return { a: at + elbow * c1, b: -elbow * (Math.PI - c2), t: Math.PI / 2 };
  }
  function draw() {
    if (!view) return;
    const q = joints(), k = s.out, rest = 1 - k;
    const a = mix(STOW.a, q.a, k) - look.y * REACT.shoulder * rest, b = mix(STOW.b, q.b, k) + look.x * REACT.elbow * rest, t = mix(STOW.t, q.t, k) - look.t * REACT.wrist * rest;
    arm.mount.position.set(s.bx, H - s.by, 0); arm.mount.rotation.z = turn;
    arm.upper.rotation.z = a; arm.fore.rotation.z = b; arm.hand.rotation.z = t - a - b;
    arm.hand.userData.grip(s.grip);
    mask.visible = held !== null;
    if (mask.visible) {
      const c = cards[held], el = c.el;
      const depth = arm.hand.localToWorld(new THREE.Vector3(Arm.TOOL, 0, Arm.TOOL_Z)).z;
      mask.position.set(el.offsetLeft + el.offsetWidth / 2 + c.x, H - (el.offsetTop + el.offsetHeight / 2 + c.y), depth);
      mask.scale.set(el.offsetWidth * c.k, el.offsetHeight * c.k, 1);
    }
    view.draw();
  }

  // Timed moves: values glide to their targets, then the promise resolves.
  const glide = (obj, to, ms) => new Promise(done => {
    const from = {}; for (const key in to) from[key] = obj[key];
    moves.push({ obj, from, to, ms, t: 0, done });
  });

  const home = () => corner ? { bx: section.querySelector('.intro').offsetLeft + 1.7 * R, by: -.3 * R } : null;
  // Where the claw holds a card, given the card's centre and scale; and where the base stands to reach that.
  function hold(c, x, y, k) {
    const [ox, oy] = outward(), tx = x - ox * (c.el.offsetWidth / 2 * k - GRIP), ty = y - oy * (c.el.offsetHeight / 2 * k - GRIP);
    const span = 11 * R;                                // comfortable reach; the base stays behind the edge if closer
    if (corner) return { tx, ty, bx: tx, by: Math.min(-.3 * R, ty - span) };
    return { tx, ty, by: ty + 1.5 * R, bx: ox > 0 ? Math.min(-.3 * R, tx - span) : Math.max(W + .3 * R, tx + span) };
  }
  const centre = c => [c.el.offsetLeft + c.el.offsetWidth / 2, c.el.offsetTop + c.el.offsetHeight / 2];

  async function fetchCard(i) {
    const c = cards[i], [x, y] = centre(c), from = scrollY;
    latest = i;
    c.el.classList.add('held'); c.el.setAttribute('aria-pressed', 'true');
    if (corner) elbow = x < W / 2 ? 1 : -1;
    else {
      const left = x < W / 2;
      turn = left ? -Math.PI / 2 : Math.PI / 2; elbow = left ? 1 : -1;
      const p = hold(c, x, y, 1), away = left ? -1 : 1;  // start fully outside the edge
      const shift = away * (Math.abs((left ? 0 : W) - p.tx) + 3 * R);
      Object.assign(s, { bx: p.bx + shift, by: p.by, tx: p.tx + shift, ty: p.ty, grip: 1 });
    }
    if (corner && s.out === 0) Object.assign(s, { tx: s.bx + 3 * R, ty: 7 * R });
    await glide(s, { ...hold(c, x, y, 1), out: 1 }, TIME.reach);
    await glide(s, { grip: 0 }, TIME.grip);
    held = i;
    // Carry it to the middle of the screen, a little larger.
    const top = section.getBoundingClientRect().top, k = W > 900 ? 1.12 : 1.25;
    const mx = W / 2, my = lim(innerHeight / 2 - top, c.el.offsetHeight * .7, H - c.el.offsetHeight * .6);
    const moved = Promise.all([glide(s, hold(c, mx, my, k), TIME.carry), glide(c, { x: mx - x, y: my - y, k }, TIME.carry)]);
    await new Promise(r => setTimeout(r, TIME.open));
    let closed = null;
    if (next === null && inView() && Math.abs(scrollY - from) < 90) closed = open(i);
    await moved; await closed;
  }
  async function putBack() {
    const c = cards[held], [x, y] = centre(c);
    await Promise.all([glide(s, hold(c, x, y, 1), TIME.back), glide(c, { x: 0, y: 0, k: 1 }, TIME.back)]);
    held = null;
    c.el.classList.remove('held'); c.el.setAttribute('aria-pressed', 'false');
    await glide(s, { grip: 1 }, TIME.grip);
  }
  function leave() {
    if (corner) return glide(s, { ...home(), out: 0 }, TIME.leave * 1.5);
    const left = turn < 0, shift = (left ? -1 : 1) * (Math.abs((left ? 0 : W) - s.tx) + 3 * R);
    return glide(s, { bx: s.bx + shift, tx: s.tx + shift }, TIME.leave);
  }
  async function run() {
    if (running) return;
    running = true;
    while (next !== null) {
      const i = next; next = null;
      await fetchCard(i); await putBack();
      if (next === null || !corner) await leave();
    }
    running = false;
  }

  // Details open while the arm carries the card; it goes back when they are closed.
  const inView = () => { const r = section.getBoundingClientRect(), mid = innerHeight / 2; return r.top < mid && r.bottom > mid && document.getElementById('hobbies').getBoundingClientRect().top > mid; };
  function open(i) {
    const sheet = document.getElementById(cards[i].el.dataset.sheet), video = sheet.querySelector('video');
    sheet.showModal(); sheet.scrollTop = 0;
    if (video && !calm) video.play().catch(() => {});
    return new Promise(r => sheet.addEventListener('close', r, { once: true }));
  }
  for (const sheet of document.querySelectorAll('.sheet')) {
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('.close')) sheet.close(); });
    sheet.addEventListener('close', () => sheet.querySelector('video')?.pause());
  }
  function choose(i) {
    latest = i;
    if (!view || calm) { open(i); return; }
    if (running && cards[i].el.classList.contains('held') && next === null && held !== null) return;
    next = i; run();
  }
  cards.forEach((c, i) => c.el.addEventListener('click', () => choose(i)));
  document.getElementById('next').addEventListener('click', () => choose((latest + 1) % cards.length));
  // Stowed, the arm watches the cursor: the claw turns towards it while the joints give a little.
  if (corner && !calm) {
    addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || !seen) return;
      const r = section.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      const angle = Math.atan2(y - 4.5 * R, Math.max(1, x - s.bx));   // 0 to the right, a quarter turn is straight down
      lookTo = { x: lim((x - s.bx) / (W * .5) - .5, -.6, 1), y: lim(y / H * 2 - 1, -1, 1), t: lim(angle / (Math.PI / 2), -.35, 1) };
    });
    document.documentElement.addEventListener('pointerleave', () => { lookTo = { x: 0, y: 0, t: 0 }; });
  }
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(section);

  function layout() {
    W = section.clientWidth; H = section.clientHeight;
    const screen = Math.min(H, innerHeight);
    R = corner ? lim(Math.min(screen / 27, W / 26), 14, 40) : lim(W / 34, 19, 46);
    section.classList.add('placed'); dirty = true;
    if (!view) return;
    view.size(W, H, Math.min(devicePixelRatio || 1, 1.5));
    arm.rig.scale.setScalar(R); arm.rig.rotation.set(Arm.PITCH, Arm.YAW, 0);
    if (corner) { if (!running) Object.assign(s, home()); } else if (!running) {
      if (!warm) { Object.assign(s, { bx: W / 2, by: H / 2, tx: W / 2, ty: H / 2 + 8 * R }); draw(); warm = true; }   // draw it once now, so the first grab is smooth
      turn = -Math.PI / 2; Object.assign(s, { bx: -40 * R, tx: -29 * R, by: H / 2, ty: H / 2 }); }
    draw();
  }
  function tick(dt) {
    if (!view || ((!seen || section.classList.contains('covered')) && !running)) return;
    if (corner && s.out < 1) for (const key in look) {
      const gap = lookTo[key] - look[key];
      if (Math.abs(gap) > .002) { look[key] += gap * (1 - Math.exp(-dt / REACT.ms)); dirty = true; }
    }
    if (!moves.length && !dirty) return;                // nothing moving: save battery
    dirty = false;
    for (const m of moves) {
      m.t = Math.min(1, m.t + dt / m.ms);
      const e = m.t < .5 ? 4 * m.t ** 3 : 1 - (2 - 2 * m.t) ** 3 / 2;
      for (const key in m.to) m.obj[key] = mix(m.from[key], m.to[key], e);
    }
    const over = moves.filter(m => m.t >= 1); moves = moves.filter(m => m.t < 1);
    for (const c of cards) c.el.style.transform = c.x || c.y || c.k !== 1 ? `translate(${c.x}px, ${c.y}px) scale(${c.k})` : '';
    draw();
    for (const m of over) m.done();
  }
  return { layout, tick, state: () => ({ held, running, style: corner ? 'corner' : 'side', R }) };
})();
