/* Projects section: the arm follows the cursor and fetches index cards on click. */
const Projects = (() => {
  const section = document.getElementById('projects'), canvas = document.getElementById('arm');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const lim = (v, a, b) => Math.min(b, Math.max(a, v));
  // Card centres as fractions of the section, plus tilt in degrees.
  const WIDE = [[.17, .27, -6], [.25, .49, 5], [.145, .69, -3], [.875, .25, 5], [.73, .42, -5], [.875, .59, 4], [.735, .77, -3]];
  const TALL = [[.19, .47, -5], [.19, .64, 4], [.19, .81, -3], [.81, .35, 5], [.81, .505, -4], [.81, .66, 3], [.81, .815, -3]];
  const GRIP = 12;                                    // how far the claw overlaps the card
  const cards = [...section.querySelectorAll('.project')].map(el => ({ el, x: 0, y: 0, rot: 0, k: 1, slot: null, off: 0 }));
  const q = { a: 1.9, b: -1.9, t: 1.57, grip: 1 }, want = { ...q };
  let W = 0, H = 0, R = 40, seen = false, view = null, arm = null, mask = null;
  let mouse = null, goal = null, elbow = 1, held = null, attached = null, next = null, running = false, latest = -1, settle = null, still = 0;

  try {
    view = Arm.view(canvas); arm = Arm.full(); view.scene.add(arm.rig);
    // Invisible stand-in for the held card, so the rear finger hides behind it.
    mask = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ colorWrite: false }));
    mask.renderOrder = -1; mask.visible = false; view.scene.add(mask);
  } catch { canvas.remove(); }

  const baseX = () => W * .5 - R;
  const hold = () => W > 900 ? { x: W * .5 + R * .8, y: Math.max(H * .515, 415), elbow: 1 } : { x: W * .5 + R * .5, y: H * .47, elbow: 1 };
  const cy = Math.cos(Arm.YAW), sy = Math.sin(Arm.YAW), cp = Math.cos(Arm.PITCH), sp = Math.sin(Arm.PITCH);
  // Arm-plane coordinates (joint radii) <-> section pixels
  const toArm = (x, y, z) => {
    const X = (x - baseX()) / R, Y = (H - 14 - y) / R, ax = (X - sy * z) / cy;
    return [ax, (Y + sp * (-sy * ax + cy * z)) / cp];
  };
  const toPage = (x, y, z) => [baseX() + (cy * x + sy * z) * R, H - 14 - (cp * y - sp * (-sy * x + cy * z)) * R];

  function solve({ x, y, elbow: force }) {
    const side = (x - baseX()) / (W / 2);
    if (force) elbow = force;
    else if (side < -.12) elbow = -1; else if (side > .12) elbow = 1;
    const t = Math.PI / 2 - lim(side, -1, 1) * .75;   // lean outward toward the edges
    const [tx, ty] = toArm(x, y, Arm.TOOL_Z);
    const wx = tx - Math.cos(t) * Arm.TOOL, wy = ty - Math.sin(t) * Arm.TOOL - Arm.BASE;
    const d = lim(Math.hypot(wx, wy), 2.4, (Arm.L1 + Arm.L2) * .998), dir = Math.atan2(wy, wx);
    const at = dir < -Math.PI / 2 ? dir + 2 * Math.PI : dir;
    const c1 = Math.acos(lim((Arm.L1 ** 2 + d * d - Arm.L2 ** 2) / (2 * Arm.L1 * d), -1, 1));
    const c2 = Math.acos(lim((Arm.L1 ** 2 + Arm.L2 ** 2 - d * d) / (2 * Arm.L1 * Arm.L2), -1, 1));
    want.a = at + elbow * c1; want.b = -elbow * (Math.PI - c2); want.t = t;
  }
  function tip() {
    const e = q.a + q.b;
    const wx = Math.cos(q.a) * Arm.L1 + Math.cos(e) * Arm.L2, wy = Arm.BASE + Math.sin(q.a) * Arm.L1 + Math.sin(e) * Arm.L2;
    const p = toPage(wx, wy, Arm.TOOL_Z), n = toPage(wx + Math.cos(q.t) * Arm.TOOL, wy + Math.sin(q.t) * Arm.TOOL, Arm.TOOL_Z);
    return { x: n[0], y: n[1], rot: Math.atan2(n[0] - p[0], p[1] - n[1]) };
  }

  const gripPoint = c => {
    const s = c.slot, d = c.el.offsetHeight / 2 - GRIP;
    return { x: s.x - Math.sin(s.rot) * d, y: s.y + Math.cos(s.rot) * d };
  };
  const reach = p => new Promise(done => { goal = p; settle = { done, left: 2600 }; });
  const claw = v => { want.grip = v; return new Promise(r => setTimeout(r, calm ? 0 : 140)); };

  async function pick(i) {
    const c = cards[i];
    latest = i;
    await claw(1);
    await reach(gripPoint(c));
    await claw(0);
    c.off = c.rot - tip().rot; attached = i;
    c.el.classList.add('held'); c.el.setAttribute('aria-pressed', 'true');
    const lifted = reach(hold());
    await new Promise(r => setTimeout(r, calm ? 0 : 300));   // let the lift show, then open
    if (next === null && inView()) open(i);
    await lifted;
    held = i;
  }
  async function putBack() {
    const c = cards[held];
    c.el.classList.remove('held'); c.el.setAttribute('aria-pressed', 'false');
    await reach(gripPoint(c));
    attached = held = null;
    await claw(1);
  }
  async function run() {
    if (running) return;
    running = true;
    while (next !== null) {
      const i = next, same = held === i; next = null;
      if (held !== null) await putBack();
      if (!same) await pick(i);
    }
    running = false; goal = null;
  }
  // Details open as soon as the arm has the card; clicking the held card reopens them.
  const inView = () => { const r = section.getBoundingClientRect(), mid = innerHeight / 2; return r.top < mid && r.bottom > mid && document.getElementById('hobbies').getBoundingClientRect().top > mid; };
  function open(i) {
    const sheet = document.getElementById(cards[i].el.dataset.sheet), video = sheet.querySelector('video');
    sheet.showModal(); sheet.scrollTop = 0;
    if (video && !calm) video.play().catch(() => {});
  }
  for (const sheet of document.querySelectorAll('.sheet')) {
    sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('.close')) sheet.close(); });
    sheet.addEventListener('close', () => sheet.querySelector('video')?.pause());
  }
  function choose(i) {
    if (cards[i].el.classList.contains('held')) return open(i);
    if (view) { next = i; run(); return; }
    latest = i; open(i);
  }
  cards.forEach((c, i) => c.el.addEventListener('click', () => choose(i)));
  document.getElementById('next').addEventListener('click', () => choose((latest + 1) % cards.length));
  // Click the empty floor to put the held card back.
  section.addEventListener('click', e => { if (held !== null && !running && !e.target.closest('button')) { next = held; run(); } });
  section.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    const r = section.getBoundingClientRect();
    mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
  });
  new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(section);

  function layout() {
    W = section.clientWidth; H = section.clientHeight;
    const slots = W > 900 ? WIDE : TALL;
    R = W > 900 ? Math.min(W / 28, H / 15) : Math.min(H / 27, W / 11);
    cards.forEach((c, i) => {
      const [x, y, deg] = slots[i % slots.length];
      c.slot = { x: x * W, y: y * H, rot: deg * Math.PI / 180 };
      if (attached !== i) { c.x = c.slot.x; c.y = c.slot.y; c.rot = c.slot.rot; }
    });
    section.classList.add('placed'); still = 0;
    place();
    if (!view) return;
    view.size(W, H, Math.min(devicePixelRatio || 1, 1.5));
    arm.rig.scale.setScalar(R); arm.rig.rotation.set(Arm.PITCH, Arm.YAW, 0);
    arm.rig.position.set(baseX(), 14, 0);
    solve(mouse || hold()); Object.assign(q, { a: want.a, b: want.b, t: want.t });
    pose();
  }
  function place() {
    for (const c of cards) c.el.style.transform = `translate(${c.x}px, ${c.y}px) translate(-50%, -50%) rotate(${c.rot}rad) scale(${c.k})`;
  }
  function pose() {
    arm.upper.rotation.z = q.a; arm.fore.rotation.z = q.b; arm.hand.rotation.z = q.t - q.a - q.b;
    arm.hand.userData.grip(q.grip);
    view.draw();
  }
  function tick(dt) {
    if (!view || ((!seen || section.classList.contains('covered')) && !running)) return;
    const h = hold();
    if (goal) solve(goal);
    else if (held !== null) solve(mouse ? { x: h.x + (mouse.x - h.x) * .07, y: h.y + (mouse.y - h.y) * .05, elbow: 1 } : h);
    else solve(mouse ? { x: mouse.x, y: lim(mouse.y, H * .22, H * .9) } : h);

    let err = 0, moved = 0;
    for (const j of ['a', 'b', 't', 'grip']) {
      const d = want[j] - q[j], vmax = (j === 'grip' ? 8 : goal ? 7 : 4) * dt / 1000;   // quicker while fetching
      q[j] += calm ? d : lim(d * (1 - Math.exp(-dt / (goal ? 80 : 120))), -vmax, vmax);
      moved = Math.max(moved, Math.abs(d));
      if (j !== 'grip') err = Math.max(err, Math.abs(want[j] - q[j]));
    }
    // Nothing moving: skip the redraw to save battery.
    still = moved < .0004 && !settle ? still + dt : 0;
    if (still > 1500) return;
    const p = tip(), ease = calm ? 1 : 1 - Math.exp(-dt / 140);
    cards.forEach((c, i) => {
      const big = c.el.classList.contains('held');
      c.k += ((big ? (W > 900 ? 1.3 : 1.9) : 1) - c.k) * ease;
      if (attached === i) {
        c.off += ((big ? -p.rot : c.slot.rot - p.rot) - c.off) * ease;
        c.rot = p.rot + c.off;
        const d = c.el.offsetHeight / 2 * c.k - GRIP;
        c.x = p.x + Math.sin(c.rot) * d; c.y = p.y - Math.cos(c.rot) * d;
      } else {
        c.x += (c.slot.x - c.x) * ease; c.y += (c.slot.y - c.y) * ease; c.rot += (c.slot.rot - c.rot) * ease;
      }
      c.el.style.zIndex = attached === i ? 2 : 1;
    });
    place();
    mask.visible = attached !== null;
    if (mask.visible) {
      const c = cards[attached];
      const depth = arm.hand.localToWorld(new THREE.Vector3(Arm.TOOL, 0, Arm.TOOL_Z)).z;
      mask.position.set(c.x, H - c.y, depth); mask.rotation.z = -c.rot;
      mask.scale.set(c.el.offsetWidth * c.k, c.el.offsetHeight * c.k, 1);
    }
    pose();
    if (settle) {
      settle.left -= dt;
      if (err < .012 || settle.left < 0) { const { done } = settle; settle = null; done(); }
    }
  }
  return { layout, tick, state: () => ({ held, attached, running, tip: tip() }) };
})();
