/* SAMPLE page transitions, after Motionsites' sticky stacking sections: each page pins and
   recedes while the next slides over it behind a wave of pixels. Everything follows the scroll,
   so it runs backwards too. To remove: delete the two "transitions" lines in index.html.
   Add ?plain to the address to see the page without it. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('plain')) return;
  const root = document.documentElement, bar = document.querySelector('.top');
  const pages = [...document.querySelectorAll('main > section')];
  const BAND = .85;        // height of the pixel band, in screens: bigger = longer transition
  const HOLD = .12;        // how far you can scroll, in screens, before a transition starts
  const GLIDE_MS = 2600;   // time to finish one whole transition by itself
  let ROWS = 27;           // colours and characters come from main.js
  const clamp = v => Math.min(1, Math.max(0, v)), out = v => 1 - (1 - clamp(v)) ** 3;
  const hash = (a, b, c) => { const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return s - Math.floor(s); };
  root.classList.add('fx');

  // Titles: one span per letter, whole title kept for screen readers.
  function split(h) {
    h.setAttribute('aria-label', h.textContent);
    const letters = [];
    (function walk(node) {
      for (const n of [...node.childNodes]) {
        if (n.nodeType !== 3) { n.setAttribute('aria-hidden', 'true'); walk(n); continue; }
        const bits = n.textContent.split(/(\s+)/).filter(Boolean).map(w => {
          if (!w.trim()) return document.createTextNode(' ');
          const word = document.createElement('span'); word.className = 'word'; word.setAttribute('aria-hidden', 'true');
          for (const c of w) { const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; word.append(s); letters.push(s); }
          return word;
        });
        n.replaceWith(...bits);
      }
    })(h);
    return letters;
  }

  const steps = pages.slice(1).map((page, i) => {
    const seam = document.createElement('canvas');
    seam.className = 'seam'; seam.style.zIndex = i + 2; seam.setAttribute('aria-hidden', 'true');
    const gap = document.createElement('div');                         // extra scrolling, while the page before stays pinned
    page.before(gap, seam);
    return { page, prev: pages[i], gap, seam, c: seam.getContext('2d'), letters: split(page.querySelector('h2')),
      cards: [...page.querySelectorAll('.card')], arm: page.querySelector('#arm'), next: page.querySelector('#next'), y: 0, from: 0, q: -1, drawn: '' };
  });

  let W = 0, H = 0, cell = 30, direct = false;                          // direct: the pages between the first and last are out of the way
  const final = steps[steps.length - 1], live = () => direct ? [final] : steps;
  function measure() {
    W = root.clientWidth; H = innerHeight; cell = Math.max(8, Math.round(W / 120)); ROWS = Math.ceil(H * BAND / cell);
    const band = ROWS * cell, hold = Math.round(H * HOLD);
    let y = 0;
    pages.forEach((s, i) => {
      if (direct && i && i < pages.length - 1) return;
      if (i) { const s = steps[i - 1]; s.gap.style.height = band + hold + 'px'; y += band + hold; s.y = y; s.from = y - H - band; }   // from: the first pixels appear
      if (i < pages.length - 1) s.style.top = Math.min(0, H - s.offsetHeight) + 'px';   // taller than the screen: show its end first
      y += s.offsetHeight;
    });
    for (const s of live()) {
      s.seam.width = W; s.seam.height = cell * ROWS; s.seam.style.height = cell * ROWS + 'px'; s.seam.style.marginTop = -cell * ROWS + 'px';
      s.q = -1; s.drawn = '';
    }
  }

  function drawSeam(s, p) {
    const beat = Math.floor(p * 48), key = p > 0 && p < 1 ? beat : -1, amount = 1;
    if (key === s.drawn) return;
    s.drawn = key; s.c.clearRect(0, 0, s.seam.width, s.seam.height);
    s.c.font = `600 ${cell * 1.15}px Consolas, Menlo, monospace`; s.c.textAlign = 'center'; s.c.textBaseline = 'middle';
    for (let r = 0; r < ROWS; r++) for (let x = 0; x * cell < W; x++) {
      const fill = (1 - r / ROWS) ** 1.25 * amount * 1.25;            // solid at the page edge, sparse above
      const h = r / ROWS;
      if (hash(x, r, 1) > fill) {                                      // gaps: a few flickering characters
        if (h > .2 && hash(x, r, beat >> 1) < .13 * amount) {
          s.c.fillStyle = 'rgb(229 223 228 / .6)';
          s.c.fillText(GLYPHS[Math.floor(hash(x, r, 5) * 4)], (x + .5) * cell, (ROWS - .5 - r) * cell);
        }
        continue;
      }
      // Dune glow: black at the page edge, rising through plum, coral and pink to lavender, in slow waves.
      const wave = Math.sin(x * cell / W * 5.5 + p * 5) * .4 + Math.sin(x * cell / W * 11 - p * 3) * .12;
      s.c.fillStyle = dune(1 - h * (1.35 + wave) + (hash(x, r, 7) - .5) * .1 * Math.min(1, h * 6));
      s.c.fillRect(x * cell, (ROWS - 1 - r) * cell, cell + .5, cell + .5);
    }
  }

  function show(s, q) {                                                 // q: the whole transition. p: just the new page sliding up
    const p = clamp(1 - (1 - q) * (s.y - s.from) / H), gone = q;
    s.prev.style.transform = gone ? `scale(${1 - .1 * gone})` : '';
    s.prev.style.opacity = 1 - .65 * gone;
    s.prev.classList.toggle('covered', p >= 1);                        // hidden pages stop animating
    drawSeam(s, q);
    s.letters.forEach((el, i) => {
      const k = out((p - .5 - .28 * i / s.letters.length) / .22);
      el.style.opacity = k; el.style.transform = k < 1 ? `translateY(${(1 - k) * .8}em) rotate(${(1 - k) * 14}deg)` : '';
    });
    s.cards.forEach((el, i) => {
      const k = out((p - .5 - .04 * i) / .28);
      el.style.translate = k < 1 ? `${(1 - k) * (W / 2 - (el.offsetLeft + el.offsetWidth / 2)) * .3}px ${(1 - k) * H * .55}px` : '';
      el.style.opacity = clamp(k * 2);
    });
    if (s.arm) s.arm.style.translate = p < 1 ? `0 ${-(1 - out((p - .4) / .55)) * 30}%` : '';
    if (s.next) { const k = out((p - .75) / .2); s.next.style.opacity = k; s.next.style.translate = `0 ${(1 - k) * 30}px`; }
  }

  function tick() {
    if (direct && !ride && !finger && (scrollY <= final.from || scrollY >= final.y) && (final.q === 0 || final.q === 1)) setDirect(false);   // arrived
    for (const s of live()) {
      const goal = clamp((scrollY - s.from) / (s.y - s.from));
      let q = s.q < 0 ? goal : s.q + (goal - s.q) * .22;               // a little weight behind the scroll
      if (Math.abs(goal - q) < .0008) q = goal;
      if (q !== s.q) { s.q = q; show(s, q); }
    }
    bar.classList.toggle('solid', scrollY > final.y + 8);
    requestAnimationFrame(tick);
  }

  /* Home <-> Hobbies from the menu: hide the pages between, so the two sit next to each other, then
     put them back on arrival. The scroll position is moved to match, so nothing appears to jump. */
  function setDirect(on) {
    if (on === direct) return;
    const y = scrollY, was = final.y, late = y >= was || (!on && final.q >= .5);
    direct = on; root.style.overflowAnchor = 'none';                     // no help from the browser for this one move
    for (const s of steps) if (s !== final) for (const el of [s.gap, s.seam, s.page]) el.classList.toggle('aside', on);
    final.prev = on ? pages[0] : pages[pages.length - 2];
    measure();
    scrollTo({ top: late ? y + final.y - was : y, behavior: 'instant' });
    requestAnimationFrame(() => requestAnimationFrame(() => { root.style.overflowAnchor = ''; }));
  }
  function go(page) {
    stop();
    const first = pages[0], end = final.page;
    if (steps.length > 1) {
      if (page !== first && page !== end) setDirect(false);
      else if (page === end ? scrollY <= steps[0].from : scrollY >= final.y - 1) setDirect(true);
    }
    glide(place(page));
  }

  /* Settle: if scrolling stops partway, finish the move so a page always lands exactly in place. */
  let ride = 0, timer = 0, lastY = scrollY, way = 1, handled = 0, finger = false;
  const stop = () => { cancelAnimationFrame(ride); ride = 0; };
  function glide(to) {
    stop(); clearTimeout(timer);
    const a = scrollY, d = to - a, t0 = performance.now(), full = steps[0].y - steps[0].from;
    if (Math.abs(d) < 1) return;
    const ms = Math.min(1.5 * GLIDE_MS, Math.max(450, GLIDE_MS * Math.sqrt(Math.abs(d) / full)));
    const step = now => {
      const k = Math.min(1, (now - t0) / ms), e = (1 - Math.cos(Math.PI * k)) / 2;
      scrollTo({ top: a + d * e, behavior: 'instant' });
      ride = k < 1 ? requestAnimationFrame(step) : 0;
    };
    ride = requestAnimationFrame(step);
  }
  function settle() {
    if (ride || finger || document.querySelector('dialog[open]')) return;
    const y = scrollY, s = live().find(s => y > s.from + 1 && y < s.y - 1);
    if (s) { const q = (y - s.from) / (s.y - s.from); return glide(q > (way > 0 ? .05 : .95) ? s.y : s.from); }
    const last = final.y, end = root.scrollHeight - H;    // the last page and the icons just below it
    if (y > last + 1 && y < end - 1 && end - last < H * .2) glide(way > 0 ? end : last);
  }
  addEventListener('scroll', () => {
    if (scrollY !== lastY) way = Math.sign(scrollY - lastY); lastY = scrollY;
    if (ride) return;
    clearTimeout(timer); timer = setTimeout(settle, performance.now() - handled < 500 ? 150 : 700);   // slower when the scrollbar is being dragged
  }, { passive: true });
  const hand = () => { handled = performance.now(); stop(); };
  addEventListener('wheel', hand, { passive: true });
  addEventListener('keydown', e => { if (/^(Arrow|Page|Home|End| )/.test(e.key)) hand(); });
  addEventListener('touchstart', () => { finger = true; hand(); }, { passive: true });
  for (const n of ['touchend', 'touchcancel']) addEventListener(n, () => { finger = false; handled = performance.now(); clearTimeout(timer); timer = setTimeout(settle, 150); }, { passive: true });

  // Pinned pages confuse the browser's own jump-to-section, so work out the real positions here.
  const place = el => {
    const s = steps.find(s => s.page === el); return s ? s.y : 0;
  };
  for (const a of document.querySelectorAll('.top a[href^="#"]:not([data-contact]), .go')) a.addEventListener('click', e => {
    const el = document.querySelector(a.hash); if (!el || e.ctrlKey || e.metaKey || e.shiftKey) return;
    e.preventDefault(); history.pushState(null, '', a.hash);
    go(el);
  });
  // Tabbing into a covered page brings it back into view.
  document.addEventListener('focusin', e => {
    const page = e.target.closest?.('main > section.covered');
    if (page) glide(place(page));
  });

  measure(); addEventListener('resize', measure);
  addEventListener('load', () => { measure(); const el = location.hash && document.querySelector(location.hash); if (el) scrollTo({ top: place(el), behavior: 'instant' }); });
  document.fonts.ready.then(measure);
  tick();
})();
