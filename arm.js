/* 3D robot arm, shared by the hero (forearm only) and the projects section.
   Lengths are in units of one joint radius. The arm bends in the x/y plane
   and is turned slightly so its depth shows. */
const Arm = (() => {
  const YAW = -.5, PITCH = .16;
  const BASE = 2.6, L1 = 5.7, L2 = 5.3, TOOL = 3.35, TOOL_Z = -1.3;
  const mats = {
    white: new THREE.MeshStandardMaterial({ color: '#f7f6f9', roughness: .42 }),
    dark: new THREE.MeshStandardMaterial({ color: '#3b3946', roughness: .55 }),
    metal: new THREE.MeshStandardMaterial({ color: '#b9b8c2', roughness: .22, metalness: 1 }),
    pad: new THREE.MeshStandardMaterial({ color: '#26232e', roughness: .8 }),
  };
  const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mats[mat]);
    m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
    return m;
  };
  const lathe = pts => new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 64);
  // Cylinder with softened rims, lying along z ('z') or x ('x').
  function drum(r, h, b, axis = 'z') {
    const pts = [[0, -h / 2]];
    for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push([r - b + b * Math.sin(a), -h / 2 + b - b * Math.cos(a)]); }
    for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI / 2; pts.push([r - b + b * Math.cos(a), h / 2 - b + b * Math.sin(a)]); }
    pts.push([0, h / 2]);
    const g = lathe(pts);
    return axis === 'z' ? g.rotateX(Math.PI / 2) : g.rotateZ(-Math.PI / 2);
  }
  // Average normals of coincident vertices so extruded shells look moulded.
  function smooth(g) {
    const p = g.attributes.position, n = g.attributes.normal, sum = new Map();
    const key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e3)).join();
    for (let i = 0; i < p.count; i++) {
      const s = sum.get(key(i)) || new THREE.Vector3();
      s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i); sum.set(key(i), s);
    }
    for (const s of sum.values()) s.normalize();
    for (let i = 0; i < p.count; i++) { const s = sum.get(key(i)); n.setXYZ(i, s.x, s.y, s.z); }
    return g;
  }
  // Curved link: one side nearly straight, the other scooped in.
  function link(len, ra, rb, depth) {
    const b = .34, a = ra - b, e = rb - b, s = new THREE.Shape();
    s.moveTo(0, a);
    s.bezierCurveTo(len * .3, a * .95, len * .7, e * .95, len, e);
    s.absarc(len, 0, e, Math.PI / 2, -Math.PI / 2, true);
    s.bezierCurveTo(len * .72, -e * .1, len * .3, -a * .1, 0, -a);
    s.absarc(0, 0, a, -Math.PI / 2, -Math.PI * 1.5, true);
    const g = new THREE.ExtrudeGeometry(s, { depth: depth - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 8, curveSegments: 32 });
    return smooth(g.translate(0, 0, -(depth - 2 * b) / 2));
  }
  function forearm(len = L2, ra = .92, rb = .8) {
    const g = new THREE.Group();
    g.add(mesh(link(len, ra, rb, 1.1), 'white', 0, 0, -.1));
    g.add(mesh(drum(rb * .75, .1, .03), 'dark', len, 0, .47));
    g.add(mesh(drum(.62, .14, .03), 'metal', len, 0, -.7));
    return g;
  }
  function tool() {
    const g = new THREE.Group(), z = TOOL_Z;
    g.add(mesh(drum(.68, 1.15, .22), 'white', 0, 0, z), mesh(drum(.5, .12, .03), 'dark', 0, 0, z - .6));
    g.add(mesh(drum(.56, 1.1, .12, 'x'), 'white', .75, 0, z), mesh(drum(.55, .13, .03, 'x'), 'metal', 1.34, 0, z));
    g.add(mesh(drum(.58, .62, .12, 'x'), 'white', 1.7, 0, z), mesh(drum(.5, .12, .03, 'x'), 'metal', 2.05, 0, z));
    const claw = new THREE.Group(); claw.position.set(2.1, 0, z);
    claw.add(mesh(drum(.42, .3, .06, 'x'), 'dark', .12, 0, 0));
    const palm = mesh(new THREE.BoxGeometry(.3, .5, 1.3), 'dark', .36, 0, 0); claw.add(palm);
    const fingers = [-1, 1].map(side => {
      const f = new THREE.Group();
      f.add(mesh(new THREE.BoxGeometry(.85, .4, .17), 'white', .86, 0, side * .06));
      f.add(mesh(new THREE.BoxGeometry(.4, .34, .07), 'pad', 1.05, 0, -side * .05));
      claw.add(f); return f;
    });
    g.add(claw);
    // t: 0 closed, 1 open. spin: turn the claw so it opens sideways to the viewer.
    g.userData.grip = (t, spin = 0) => {
      claw.rotation.x = spin;
      fingers.forEach((f, i) => { f.position.z = (i ? 1 : -1) * (.09 + .42 * t); });
    };
    g.userData.grip(1);
    return g;
  }
  function full() {
    const rig = new THREE.Group();
    rig.add(mesh(lathe([[0, 0], [1.6, 0], [1.6, .3], [1.54, .4], [1.08, .95], [1.0, 1.05], [.98, 1.2], [.98, BASE], [0, BASE]]), 'white'));
    rig.add(mesh(drum(1, 2.3, .28), 'white', 0, BASE, -.25), mesh(drum(.82, .5, .16), 'dark', 0, BASE, -1.6), mesh(drum(.93, .16, .03), 'metal', 0, BASE, .97));
    const upper = new THREE.Group(); upper.position.set(0, BASE, 0);
    upper.add(mesh(link(L1, 1.05, .92, 1.15), 'white', 0, 0, 1.62));
    upper.add(mesh(drum(.8, .1, .03), 'dark', 0, 0, 2.22), mesh(drum(.68, .1, .03), 'dark', L1, 0, 2.22));
    upper.add(mesh(drum(.84, .16, .03), 'metal', L1, 0, .98), mesh(drum(.8, .7, .1), 'white', L1, 0, .6));
    const fore = forearm(); fore.position.set(L1, 0, 0); upper.add(fore);
    fore.add(mesh(drum(.66, .3, .1), 'dark', 0, 0, -.75));
    const hand = tool(); hand.position.set(L2, 0, 0); fore.add(hand);
    rig.add(upper);
    return { rig, upper, fore, hand };
  }
  // Orthographic view where one world unit is one CSS (or stage) pixel.
  function view(canvas, shadow = 2048) {
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000);
    const room = new THREE.Scene();
    const wall = (col, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 1), new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
    room.background = new THREE.Color('#77738a');
    wall('#ffffff', 14, 8, -6, 9, 7); wall('#ffffff', 5, 14, 11, 2, 4); wall('#d2c9de', 16, 6, 0, -10, 2); wall('#1c1922', 5, 12, 4, 0, 11);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(room, .03).texture;
    const key = new THREE.DirectionalLight('#ffffff', .75); key.castShadow = true;
    key.shadow.mapSize.set(shadow, shadow); key.shadow.radius = 5; scene.add(key, key.target);
    return {
      renderer, scene, cam,
      size(w, h, ratio) {
        renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
        cam.right = w; cam.top = h; cam.updateProjectionMatrix();
        const r = Math.max(w, h) * .75;
        key.position.set(w / 2 - r * .5, h / 2 + r * .8, r); key.target.position.set(w / 2, h / 2, 0);
        Object.assign(key.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: -r, far: r * 3 });
        key.shadow.camera.updateProjectionMatrix(); key.shadow.normalBias = 1.5;
      },
      draw() { renderer.render(scene, cam); },
    };
  }
  return { YAW, PITCH, BASE, L1, L2, TOOL, TOOL_Z, view, full, forearm, tool, mesh, drum };
})();
