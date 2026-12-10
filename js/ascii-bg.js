/* AsciiBackground: a drifting field of light drawn in characters by brightness.
   Vanilla WebGL2, no dependencies. Each cell reads the field once and shows the
   glyph whose ink matches it (space when dim, '@' when bright). Glyphs are drawn
   once into a texture and cells sit on whole device pixels, so they stay sharp.

   AsciiBackground(container, opts) -> { destroy }
*/
(function () {
  'use strict';

  const DEFAULTS = {
    glyphs: ' .:;+*x%#@',
    colors: ['#f2f0ec'],    // one color, or a gradient from faintest to heaviest (max 8)
    size: 14,               // cell height in CSS px (8–32); width is ~0.6 of it
    variant: 'waves',       // 'waves' | 'clouds' | 'rings'
    angle: -24,             // degrees; 0 stacks the waves top to bottom
    scale: 1,               // size of the field's forms (higher = more of them)
    detail: 0.5,            // fine structure, 0–1
    contrast: 1,            // 0 = even grey, 2 = islands of heavy glyphs
    intensity: 1,
    opacity: 1,
    clearing: 0.6,          // how much the middle of the box empties, 0–1
    speed: 1,
    seed: 0,
    interactive: true,      // pointer brightens nearby glyphs, click sends a ripple
    quality: 1,             // render scale 0.25–1 (of devicePixelRatio, capped at 2)
  };

  const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const FRAG = `#version 300 es
precision highp float;
out vec4 outColor;

uniform vec2  uRes;       // canvas size, device px
uniform float uDpr;       // device px per CSS px
uniform vec2  uCell;      // cell size, device px (whole numbers)
uniform float uTime;
uniform float uReveal;    // seconds since start, for the fade-in
uniform sampler2D uAtlas;
uniform float uN;         // glyph count
uniform vec3  uCols[8];
uniform int   uNCol;
uniform int   uVariant;
uniform float uAngle, uScale, uDetail, uContrast, uClearing, uIntensity, uOpacity, uSeed;
uniform vec3  uPtr;       // pointer x, y (device px, y up), strength 0–1
uniform vec3  uClick;     // click x, y (device px, y up), age in seconds

vec3 permute(vec3 x) { return mod(((x * 34.0) + 1.0) * x, 289.0); }
float snoise(vec2 v) {
  const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
  vec2 i  = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod(i, 289.0);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m; m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x  = a0.x  * x0.x   + h.x  * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

void main() {
  vec2 cell  = floor(gl_FragCoord.xy / uCell);
  vec2 local = (gl_FragCoord.xy - cell * uCell) / uCell;   // 0..1 inside the cell, y up
  vec2 css   = (cell + 0.5) * uCell / uDpr;               // cell centre, CSS px
  vec2 res   = uRes / uDpr;
  vec2 p = css / 320.0 * uScale + uSeed * 7.31;
  float t = uTime;
  float a = radians(uAngle);
  vec2 n = vec2(sin(a), cos(a));                          // 0 deg -> bands stacked vertically

  float f;
  if (uVariant == 1) {          // clouds
    f = 0.5 + 0.42 * snoise(p * 1.1 + vec2(t * 0.05, -t * 0.03))
            + 0.22 * snoise(p * 2.3 - t * 0.07)
            + 0.28 * uDetail * snoise(p * 5.0 + n * t * 0.1);
  } else if (uVariant == 2) {   // rings
    float r = length(css - res * 0.5) / 320.0 * uScale;
    f = 0.5 + 0.4 * sin(r * 9.0 - t * 1.2 + snoise(p * 1.2 + t * 0.05) * 1.5)
            + 0.25 * uDetail * snoise(p * 3.0 + n * t * 0.1);
  } else {                      // waves
    float warp = snoise(p * 0.7 + vec2(0.0, t * 0.04));
    float band = sin(dot(p, n) * 4.0 - t * 0.7 + warp * 2.2);
    f = 0.5 + 0.32 * band
            + 0.22 * snoise(p * 1.4 - t * 0.06)
            + 0.28 * uDetail * snoise(p * 3.2 + n.yx * t * 0.15);
  }
  f = clamp(0.5 + (f - 0.5) * (0.4 + uContrast * 0.9), 0.0, 1.0);
  float b = smoothstep(0.18, 1.0, f);

  // Empty a rounded block in the middle (at most 800 x 380), easing back in around it.
  vec2 hb = min(res * 0.42, vec2(400.0, 190.0));
  vec2 d2 = abs(css - res * 0.5) - hb;
  float sd = length(max(d2, 0.0)) + min(max(d2.x, d2.y), 0.0);
  b *= mix(1.0, smoothstep(-60.0, 240.0, sd), uClearing);

  // Pointer glow and click ripple.
  float pd = length(css - uPtr.xy / uDpr);
  b += uPtr.z * 0.5 * exp(-pd * pd / (120.0 * 120.0));
  if (uClick.z < 1.6) {
    float cd = length(css - uClick.xy / uDpr);
    float ring = cd - uClick.z * 560.0;
    b += 0.55 * (1.0 - uClick.z / 1.6) * exp(-ring * ring / (40.0 * 40.0));
  }
  b = clamp(b * uIntensity, 0.0, 1.0);

  // Characters come on one by one over about a second.
  float h = hash(cell + uSeed);
  b *= smoothstep(h, h + 0.2, uReveal / 1.1);

  // Glyph: dissolve between the two neighbouring glyphs on the ramp.
  float g  = b * (uN - 1.0);
  float i0 = floor(g);
  float i1 = min(i0 + 1.0, uN - 1.0);
  vec2 uv = vec2(local.x, 1.0 - local.y);
  vec2 dx = vec2(1.0 / (uCell.x * uN), 0.0);
  vec2 dy = vec2(0.0, 1.0 / uCell.y);
  float c0 = textureGrad(uAtlas, vec2((i0 + uv.x) / uN, uv.y), dx, dy).a;
  float c1 = textureGrad(uAtlas, vec2((i1 + uv.x) / uN, uv.y), dx, dy).a;
  float cov = mix(c0, c1, smoothstep(0.0, 1.0, g - i0));

  // Color: gradient from the faintest glyphs to the heaviest.
  vec3 col = uCols[0];
  if (uNCol > 1) {
    float ct = b * float(uNCol - 1);
    int k = int(min(floor(ct), float(uNCol - 2)));
    col = mix(uCols[k], uCols[k + 1], clamp(ct - float(k), 0.0, 1.0));
  }
  float alpha = cov * mix(0.35, 1.0, b) * uOpacity;
  outColor = vec4(col * alpha, alpha);
}`;

  function parseColor(c, el) {
    if (/^var\(/.test(c)) {
      const name = c.slice(4, -1).split(',')[0].trim();
      c = getComputedStyle(el).getPropertyValue(name).trim() || '#ffffff';
    }
    const cx = document.createElement('canvas').getContext('2d');
    cx.fillStyle = '#000';
    cx.fillStyle = c;
    const s = cx.fillStyle;
    if (s[0] === '#') return [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16) / 255);
    const m = s.match(/[\d.]+/g) || [255, 255, 255];
    return m.slice(0, 3).map(v => +v / 255);
  }

  function buildAtlas(glyphs) {
    const W = 40, H = 64;
    const cv = document.createElement('canvas');
    cv.width = W * glyphs.length; cv.height = H;
    const cx = cv.getContext('2d');
    cx.fillStyle = '#fff';
    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    cx.font = '46px ui-monospace, "SF Mono", SFMono-Regular, Menlo, Consolas, monospace';
    glyphs.forEach((ch, i) => cx.fillText(ch, i * W + W / 2, H / 2 + 2));
    return cv;
  }

  function AsciiBackground(container, opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    const glyphs = Array.from(o.glyphs).slice(0, 64);
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

    container.classList.add('ascii-bg');
    const canvas = document.createElement('canvas');
    canvas.className = 'ascii-bg-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);

    const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true });
    if (!gl) { canvas.remove(); return { destroy() {} }; }

    function sh(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    }
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buildAtlas(glyphs));
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const U = {};
    ['uRes', 'uDpr', 'uCell', 'uTime', 'uReveal', 'uAtlas', 'uN', 'uCols', 'uNCol', 'uVariant',
     'uAngle', 'uScale', 'uDetail', 'uContrast', 'uClearing', 'uIntensity', 'uOpacity', 'uSeed',
     'uPtr', 'uClick'].forEach(k => { U[k] = gl.getUniformLocation(prog, k); });

    const cols = (o.colors && o.colors.length ? o.colors : ['#ffffff']).slice(0, 8).map(c => parseColor(c, container));
    const colArr = new Float32Array(24);
    cols.forEach((c, i) => colArr.set(c, i * 3));
    gl.uniform3fv(U.uCols, colArr);
    gl.uniform1i(U.uNCol, cols.length);
    gl.uniform1i(U.uAtlas, 0);
    gl.uniform1f(U.uN, glyphs.length);
    gl.uniform1i(U.uVariant, { waves: 0, clouds: 1, rings: 2 }[o.variant] || 0);
    gl.uniform1f(U.uAngle, o.angle);
    gl.uniform1f(U.uScale, o.scale);
    gl.uniform1f(U.uDetail, o.detail);
    gl.uniform1f(U.uContrast, o.contrast);
    gl.uniform1f(U.uClearing, o.clearing);
    gl.uniform1f(U.uIntensity, o.intensity);
    gl.uniform1f(U.uOpacity, o.opacity);
    gl.uniform1f(U.uSeed, o.seed);

    let quality = Math.min(1, Math.max(0.25, o.quality));
    let scale = 1, cssH = 0;
    function resize() {
      const r = container.getBoundingClientRect();
      scale = Math.min(window.devicePixelRatio || 1, 2) * quality;
      cssH = r.height;
      canvas.width = Math.max(1, Math.round(r.width * scale));
      canvas.height = Math.max(1, Math.round(r.height * scale));
      gl.viewport(0, 0, canvas.width, canvas.height);
      const size = Math.min(32, Math.max(8, o.size));
      gl.uniform2f(U.uRes, canvas.width, canvas.height);
      gl.uniform1f(U.uDpr, scale);
      gl.uniform2f(U.uCell, Math.max(2, Math.round(size * 0.6 * scale)), Math.max(3, Math.round(size * scale)));
      if (reduce) draw(performance.now());
    }

    // Pointer state (eased), in CSS px from the top-left.
    const ptr = { x: -9999, y: -9999, tx: -9999, ty: -9999, s: 0, ts: 0 };
    const click = { x: 0, y: 0, at: -1e9 };
    const interactive = o.interactive && !reduce;
    function onMove(e) {
      if (e.pointerType === 'touch') return;
      ptr.tx = e.clientX; ptr.ty = e.clientY; ptr.ts = 1;
      if (ptr.x < -9000) { ptr.x = ptr.tx; ptr.y = ptr.ty; }
    }
    function onLeave() { ptr.ts = 0; }
    function onDown(e) {
      if (e.pointerType === 'touch') return;
      click.x = e.clientX; click.y = e.clientY; click.at = performance.now();
    }
    if (interactive) {
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerdown', onDown, { passive: true });
      document.documentElement.addEventListener('pointerleave', onLeave);
      window.addEventListener('blur', onLeave);
    }

    const start = performance.now();
    function draw(now) {
      const elapsed = (now - start) / 1000;
      gl.uniform1f(U.uTime, reduce ? 12 : elapsed * o.speed);
      gl.uniform1f(U.uReveal, reduce ? 99 : elapsed);
      ptr.x += (ptr.tx - ptr.x) * 0.15;
      ptr.y += (ptr.ty - ptr.y) * 0.15;
      ptr.s += (ptr.ts - ptr.s) * 0.06;
      gl.uniform3f(U.uPtr, ptr.x * scale, (cssH - ptr.y) * scale, interactive ? ptr.s : 0);
      gl.uniform3f(U.uClick, click.x * scale, (cssH - click.y) * scale, interactive ? (now - click.at) / 1000 : 99);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // Frame loop: only while visible; render fewer pixels if frames run long.
    let raf = 0, last = 0, slow = 0, frames = 0;
    function loop(now) {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      if (last) {
        frames++;
        if (now - last > 28) slow++;
        if (frames >= 90) {
          if (slow > 45 && quality > 0.5) { quality -= 0.25; resize(); }
          frames = 0; slow = 0;
        }
      }
      last = now;
      draw(now);
    }

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();
    if (!reduce) raf = requestAnimationFrame(loop);

    return {
      destroy() {
        cancelAnimationFrame(raf);
        ro.disconnect();
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerdown', onDown);
        document.documentElement.removeEventListener('pointerleave', onLeave);
        window.removeEventListener('blur', onLeave);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        canvas.remove();
        container.classList.remove('ascii-bg');
      },
    };
  }

  window.AsciiBackground = AsciiBackground;
})();
