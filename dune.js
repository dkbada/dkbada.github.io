/* The home page background: two grainy dunes at dusk under a sky of drifting characters.
   Drawn live, so there is no image or video to load. Without WebGL the CSS gradient shows. */
(() => {
  const home = document.getElementById('home'), canvas = document.getElementById('dune'), title = home.querySelector('h1');
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false });
  if (!gl) return void canvas.remove();
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VERT = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';
  const FRAG = `precision highp float;
uniform vec2 size; uniform float crestY, lowY, t, px; uniform sampler2D chars;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float bump(float x, float w) { return exp(-(x * x) / (w * w)); }
const vec3 INK = vec3(.075, .047, .008), LAV = vec3(.557, .545, .69), PALE = vec3(.91, .88, .89), PINK = vec3(.886, .69, .78),
  CORAL = vec3(.80, .43, .42), GOLD = vec3(.80, .46, .34), PLUM = vec3(.50, .27, .40), BLUE = vec3(.31, .28, .43), DARK = vec3(.10, .068, .052);
void main() {
  vec2 q = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / px;           // css pixels from the top left
  vec2 s = size / px; float wide = clamp(s.x / 1100., .4, 1.);
  float x = (q.x / s.x - .5) * wide, U = 810., y = q.y;
  float sway = sin(t * .13) * .03;
  float crest = crestY + 92. * (1. - bump(x + .02 - sway, .34)) + 7. * sin(x * 7. + t * .16);
  float low = lowY - 105. * (1. - bump(x - .03 + sway, .36)) + 6. * sin(x * 6. - t * .14);
  float e = crest - y, side = 1. - bump(x, .24);

  // Sky
  vec3 sky = mix(LAV, PALE, bump(x + .03, .30) * .95 + .12 * noise(q / 190. + t * .04));
  sky = mix(sky, PINK, bump(e - 34., 46.) * (.45 + .4 * noise(vec2(x * 7. + t * .05, 2.))));
  sky = mix(sky, GOLD, bump(e, 20.) * smoothstep(.27, .47, abs(x)) * .9);
  sky *= 1. - .06 * step(.80, hash(floor(q / 2.))) * smoothstep(.45, .0, abs(x));

  // Characters: 0 and 8 toward the dark edges, S and # where it is brightest
  vec2 cell = vec2(10.5, 21.), c = floor(q / cell), f = fract(q / cell);
  float beat = floor(t * .9 + hash(c) * 9.);
  float here = step(.44, noise(vec2(c.x * .23 + floor(hash(vec2(c.y, 3.)) * 40.) + t * .10 * (hash(vec2(c.y, 8.)) - .5), c.y * 3.7)) + .22 * (hash(c + beat) - .5));
  float lum = bump(x + .03, .30) + .35 * (hash(c * 1.7 + 4.) - .5);
  float pick = lum > .85 ? 3. : lum > .55 ? 2. : lum > .28 ? 0. : 1.;
  float glyph = texture2D(chars, vec2((pick + clamp((f.x - .02) / .96, 0., 1.)) / 4., clamp((f.y - .16) / .68, 0., 1.))).r;
  float ch = glyph * here * smoothstep(-70., 60., e + 22. * side) * (.45 + .4 * hash(c + beat * .37));
  sky += (vec3(1.) - sky) * ch * .95;

  // First dune: violet at the middle of its crest, pink and coral at the sides, dark inside
  float d = max(0., y - crest), reach = mix(58., 230., smoothstep(.05, .5, abs(x + .05)));
  float glow = exp(-d / reach * 1.55);
  vec3 rim = mix(BLUE, mix(PLUM, CORAL, smoothstep(-.05, .42, x) * .9 + .25 * noise(vec2(x * 5., t * .08))), smoothstep(.04, .28, abs(x + .05)));
  rim = mix(rim, PINK, exp(-d / 26.) * side * .55);
  vec3 one = mix(DARK, rim, glow);
  vec3 col = mix(sky, one, smoothstep(-5., 7., y - crest));
  col += (vec3(1.) - col) * ch * .5 * smoothstep(-5., 7., y - crest);

  // Second dune: a coral edge falling away to the page colour
  float g = max(0., y - low);
  vec3 edge = mix(CORAL, mix(PLUM, GOLD, smoothstep(-.3, .4, x)), .35 + .25 * noise(vec2(x * 4. - t * .06, 7.)));
  vec3 two = mix(INK, edge, exp(-g / mix(64., 40., side)) * (.92 - .35 * side));
  col = mix(col, two, smoothstep(-4., 6., y - low));

  // Sand grain, strongest in the coloured parts
  float lit = dot(col, vec3(.33));
  col += (hash(floor(gl_FragCoord.xy / max(1., px)) + fract(floor(t * 8.) * .37) * 91.) - .5) * (.03 + .20 * lit * (1. - lit)) * smoothstep(-40., 60., y - crest + 70.);
  col = mix(col, INK, smoothstep(s.y - 90., s.y, y));
  gl_FragColor = vec4(col, 1.);
}`;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  try {
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog); gl.useProgram(prog);
  } catch (e) { console.warn('Dune background unavailable:', e); return void canvas.remove(); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(prog, 'p'), 2, gl.FLOAT, false, 0, 0);
  const u = n => gl.getUniformLocation(prog, n), at = { size: u('size'), crest: u('crestY'), low: u('lowY'), t: u('t'), px: u('px') };

  // The four sky characters, as one small strip
  function strip() {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.width = 128; c.height = 64;
    x.fillStyle = '#000'; x.fillRect(0, 0, 128, 64); x.fillStyle = '#fff'; x.font = '78px "Dune Dots", monospace'; x.textAlign = 'center';
    [...'08S#'].forEach((g, i) => { x.save(); x.beginPath(); x.rect(i * 32, 0, 32, 64); x.clip(); x.translate(i * 32 + 16, 59); x.scale(.72, 1); x.fillText(g, 0, 0); x.restore(); });
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  }
  let drawn = 0;
  function draw(now) { gl.uniform1f(at.t, calm ? 4 : now / 1000 + 4); gl.drawArrays(gl.TRIANGLES, 0, 3); drawn = now; }
  function measure() {
    const w = home.clientWidth, h = home.clientHeight, px = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(w * px); canvas.height = Math.round(h * px);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(at.size, canvas.width, canvas.height); gl.uniform1f(at.px, px);
    gl.uniform1f(at.crest, title.offsetTop - 44); gl.uniform1f(at.low, h * (w > 900 ? .80 : .74));   // the crest sits just behind the headline
    draw(drawn);
  }
  let seen = true; new IntersectionObserver(([e]) => { seen = e.isIntersecting; }).observe(home);
  function loop(now) {
    if (seen && !home.classList.contains('covered') && now - drawn > 30) draw(now);        // about 30 frames a second is plenty
    requestAnimationFrame(loop);
  }
  strip(); measure(); new ResizeObserver(measure).observe(home);
  document.fonts.load('78px "Dune Dots"', '08S#').then(() => { strip(); measure(); }).catch(() => {});
  if (!calm) requestAnimationFrame(loop);
})();
