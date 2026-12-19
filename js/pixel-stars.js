/* PixelStars: retro pixel starfield with twinkling stars and shooting stars.
   Vanilla port of BackgroundPixelStars (React). Draws on a 2D canvas at 16 fps.

   PixelStars(container, opts) -> { destroy }
*/
(function () {
  'use strict';

  const DEFAULTS = {
    colors: ['#FFFFFF', '#FFFFAA', '#AAAAFF', '#FFAAAA', '#AAFFAA', '#FFAAFF', '#AAFFFF'],
    density: 0.00004,          // stars per px²
    twinkleProbability: 0.7,
    minTwinkleSpeed: 2,        // seconds per half twinkle
    maxTwinkleSpeed: 4,
    pixelSize: 5,
    regenerateEvery: 5000,     // ms
    regeneratePercent: 0.15,
    shootingStars: true,
    shootingMinDelay: 2000,    // ms between shooting stars
    shootingMaxDelay: 6000,
    trailColor: '180, 242, 255',
    fps: 16,
  };

  function PixelStars(container, opts) {
    const o = Object.assign({}, DEFAULTS, opts || {});
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

    container.classList.add('pixel-stars');
    const canvas = document.createElement('canvas');
    canvas.className = 'pixel-stars-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    container.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) return { destroy() {} };

    const SHOOT_PX = 2;
    const MAX_SHOOTING = 3;     // hard cap on stars in flight
    const frameInterval = 1000 / o.fps;
    let stars = [];
    let shooting = [];
    let raf = 0, last = 0, shootTimer = 0, regenTimer = 0;

    function makeStar() {
      const p = o.pixelSize;
      const base = Math.random() * 0.5 + 0.5;
      return {
        x: Math.floor(Math.random() * (canvas.width / p)) * p,
        y: Math.floor(Math.random() * (canvas.height / p)) * p,
        color: o.colors[Math.floor(Math.random() * o.colors.length)],
        base,
        opacity: base,
        twinkle: Math.random() < o.twinkleProbability,
        speed: o.minTwinkleSpeed + Math.random() * (o.maxTwinkleSpeed - o.minTwinkleSpeed),
        dir: -1,
        timer: Math.random() * o.maxTwinkleSpeed, // stagger so they don't all blink together
      };
    }

    function initStars() {
      const n = Math.floor(canvas.width * canvas.height * o.density);
      stars = Array.from({ length: n }, makeStar);
    }

    function regenerate() {
      if (!stars.length) return;
      const n = Math.max(1, Math.floor(stars.length * o.regeneratePercent));
      for (let i = 0; i < n; i++) stars[Math.floor(Math.random() * stars.length)] = makeStar();
    }

    function scheduleShootingStar() {
      clearTimeout(shootTimer);
      shootTimer = setTimeout(spawnShootingStar,
        o.shootingMinDelay + Math.random() * (o.shootingMaxDelay - o.shootingMinDelay));
    }

    function spawnShootingStar() {
      shootTimer = 0;
      if (document.hidden) return; // resumes on visibilitychange; never queue up while away
      if (shooting.length < MAX_SHOOTING) {
        shooting.push({
          x: Math.random() * canvas.width,
          y: 0,
          angle: 45 + Math.random() * 90,   // 45 down-right … 135 down-left
          speed: Math.random() * 5 + 8,
          distance: 0,
          trail: [],
        });
      }
      scheduleShootingStar();
    }

    function onVisibility() {
      if (document.hidden) {
        clearTimeout(shootTimer); shootTimer = 0;
        shooting = [];
      } else if (o.shootingStars && !shootTimer) {
        shooting = [];
        last = 0;
        scheduleShootingStar();
      }
    }

    function drawRotated(x, y, rad, fn) {
      ctx.save();
      ctx.translate(x, y); ctx.rotate(rad); ctx.translate(-x, -y);
      fn();
      ctx.restore();
    }

    function frame(animate) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Background stars (stepped twinkle: full or 30% opacity, no fades)
      for (const s of stars) {
        ctx.fillStyle = s.color;
        ctx.globalAlpha = s.opacity;
        ctx.fillRect(s.x, s.y, o.pixelSize, o.pixelSize);
        if (animate && s.twinkle) {
          s.timer += 1 / o.fps;
          if (s.timer >= s.speed) { s.timer = 0; s.dir *= -1; }
          const firstHalf = s.timer / s.speed < 0.5;
          s.opacity = (s.dir < 0) === firstHalf ? s.base : s.base * 0.3;
        }
      }
      ctx.globalAlpha = 1;

      if (!animate || !shooting.length) return;

      // Move shooting stars and their pixel trails
      shooting = shooting.map(s => {
        const rad = s.angle * Math.PI / 180;
        const trail = s.trail.slice();
        const distance = s.distance + s.speed;
        if (distance % 8 < s.speed) trail.push({ x: s.x, y: s.y, opacity: 1 });
        return {
          ...s,
          x: s.x + s.speed * Math.cos(rad),
          y: s.y + s.speed * Math.sin(rad),
          distance,
          trail: trail.map(p => ({ ...p, opacity: p.opacity - 0.1 })).filter(p => p.opacity > 0),
        };
      }).filter(s => s.x >= -30 && s.x <= canvas.width + 30 && s.y >= -30 && s.y <= canvas.height + 30);

      for (const s of shooting) {
        const rad = s.angle * Math.PI / 180;
        for (const p of s.trail) {
          drawRotated(p.x, p.y, rad, () => {
            ctx.fillStyle = `rgba(${o.trailColor}, ${p.opacity})`;
            ctx.fillRect(p.x, p.y, SHOOT_PX, SHOOT_PX);
          });
        }
        // Head: 4×2 pixels with two corners knocked out
        drawRotated(s.x, s.y, rad, () => {
          ctx.fillStyle = '#ffffff';
          for (let y = 0; y < 2; y++) {
            for (let x = 0; x < 4; x++) {
              if ((x === 0 && y === 1) || (x === 3 && y === 0)) continue;
              ctx.fillRect(s.x + x * SHOOT_PX, s.y + y * SHOOT_PX, SHOOT_PX, SHOOT_PX);
            }
          }
        });
      }
    }

    function loop(t) {
      raf = requestAnimationFrame(loop);
      if (document.hidden || t - last < frameInterval) return;
      last = t;
      frame(true);
    }

    function resize() {
      const r = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(r.width));
      const h = Math.max(1, Math.round(r.height));
      if (w === canvas.width && h === canvas.height) return;
      const sameWidth = w === canvas.width && stars.length;
      canvas.width = w;
      canvas.height = h;
      if (sameWidth) {
        // Only the height changed (a phone's address bar sliding in or out):
        // keep the stars where they are, drop any now off-screen, top up the rest.
        const n = Math.floor(w * h * o.density);
        stars = stars.filter(s => s.y < h).slice(0, n);
        while (stars.length < n) stars.push(makeStar());
      } else {
        initStars();
      }
      if (reduce) frame(false);
    }

    const ro = new ResizeObserver(resize);
    ro.observe(container);
    resize();

    if (!reduce) {
      raf = requestAnimationFrame(loop);
      if (o.shootingStars) scheduleShootingStar();
      regenTimer = setInterval(regenerate, o.regenerateEvery);
      document.addEventListener('visibilitychange', onVisibility);
    }

    return {
      destroy() {
        cancelAnimationFrame(raf);
        clearTimeout(shootTimer);
        clearInterval(regenTimer);
        document.removeEventListener('visibilitychange', onVisibility);
        ro.disconnect();
        canvas.remove();
        container.classList.remove('pixel-stars');
      },
    };
  }

  window.PixelStars = PixelStars;
})();
