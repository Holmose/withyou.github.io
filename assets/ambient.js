/* WithYou · 全页氛围层（零依赖 Canvas 2D）
   星野 + 星云 + 北斗星盘：深墨底上的缓慢视差。
   去掉 Three.js（674KB）后以 2D 投影绘制同一套元素；无 Canvas / 减少动态偏好时静默回退到 CSS 背景。 */
(function () {
  const canvas = document.getElementById("bgCanvas");
  if (!canvas) return;

  let ctx;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    return;
  }
  if (!ctx) return;

  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const INK_GOLD = [229, 181, 103];
  const IVORY = [244, 241, 232];
  const BLUE = [143, 180, 232];
  const rgba = (c, a) => "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";

  /* ---------- 数学 ---------- */
  function rotate3(p, rot) {
    const [x, y, z] = rot;
    const cx = Math.cos(x), sx = Math.sin(x);
    const cy = Math.cos(y), sy = Math.sin(y);
    const cz = Math.cos(z), sz = Math.sin(z);
    let x1 = p[0] * cz - p[1] * sz;
    let y1 = p[0] * sz + p[1] * cz;
    let z1 = p[2];
    let x2 = x1 * cy + z1 * sy;
    let z2 = -x1 * sy + z1 * cy;
    let y2 = y1;
    let y3 = y2 * cx - z2 * sx;
    let z3 = y2 * sx + z2 * cx;
    return [x2, y3, z3];
  }

  function makeCamera(pos, target) {
    const fx0 = target[0] - pos[0], fy0 = target[1] - pos[1], fz0 = target[2] - pos[2];
    const fl = Math.hypot(fx0, fy0, fz0) || 1;
    const forward = [fx0 / fl, fy0 / fl, fz0 / fl];
    const rx0 = -forward[2], rz0 = forward[0];
    const rl = Math.hypot(rx0, rz0) || 1;
    const right = [rx0 / rl, 0, rz0 / rl];
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    ];
    return { pos, forward, right, up };
  }

  function project(p, cam, focal, w, h) {
    const dx = p[0] - cam.pos[0];
    const dy = p[1] - cam.pos[1];
    const dz = p[2] - cam.pos[2];
    const vx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
    const vy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    const vz = dx * cam.forward[0] + dy * cam.forward[1] + dz * cam.forward[2];
    if (vz <= 0.4) return null;
    const scale = focal / vz;
    return { x: w / 2 + vx * scale, y: h / 2 - vy * scale, z: vz, scale };
  }

  /* ---------- 尺寸与贴图 ---------- */
  let width = 0, height = 0, dpr = 1, focal = 1;

  function makeGlowSprite(size, color, inner, mid) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, rgba(color, inner));
    grad.addColorStop(0.35, rgba(color, mid));
    grad.addColorStop(1, rgba(color, 0));
    g.fillStyle = grad;
    g.fillRect(0, 0, size, size);
    return c;
  }
  const starSprite = makeGlowSprite(32, IVORY, 1, 0.36);
  const starSpriteGold = makeGlowSprite(32, INK_GOLD, 1, 0.4);
  const starSpriteBlue = makeGlowSprite(32, BLUE, 1, 0.36);
  const nebulaGold = makeGlowSprite(128, INK_GOLD, 0.55, 0.15);
  const nebulaBlue = makeGlowSprite(128, BLUE, 0.5, 0.13);

  function resize() {
    width = window.innerWidth || 1;
    height = window.innerHeight || 1;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    // fov 50°
    focal = height / 2 / Math.tan((50 * Math.PI) / 360);
    if (reduced) render(0.6);
  }

  /* ---------- 星野数据（与旧版同分布） ---------- */
  const STARS = 820;
  const stars = [];
  for (let i = 0; i < STARS; i++) {
    const r = 14 + Math.random() * 26;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(Math.random() * 2 - 1);
    const x = r * Math.sin(ph) * Math.cos(th);
    const y = r * Math.cos(ph) * 0.62;
    const z = r * Math.sin(ph) * Math.sin(th) - 8;
    const t = Math.random();
    const kind = t > 0.72 ? 1 : t > 0.32 ? 2 : 0; // 0 ivory / 1 gold / 2 blue
    const alpha = kind === 1 ? 0.45 + Math.random() * 0.45 : 0.4 + Math.random() * 0.4;
    stars.push({ p: [x, y, z], kind, alpha, twinkle: Math.random() * Math.PI * 2 });
  }

  /* ---------- 星云 ---------- */
  const nebulas = [
    { sprite: nebulaGold, base: [7, 3.5, -14], scale: 17, alpha: 0.45, phase: 0 },
    { sprite: nebulaBlue, base: [-8.5, -4, -16], scale: 20, alpha: 0.42, phase: 2.1 },
    { sprite: nebulaGold, base: [-6, 8, -18], scale: 12, alpha: 0.2, phase: 4.2 },
  ];

  /* ---------- 北斗星盘 ---------- */
  const DIPPER = {
    pos: [4.2, 1.2, -9],
    scale: 1.35,
    pts: [
      [-3.2, -0.4], [-2.05, -1.35], [-1.05, -0.95], [-0.7, 0.25],
      [0.55, 0.55], [1.75, 0.45], [2.35, 1.55],
    ],
    sizes: [0.48, 0.44, 0.46, 0.72, 0.46, 0.46, 0.62],
  };
  const dipperRing1 = sampleRing(4.4, 72);
  const dipperRing2 = sampleRing(5.3, 72);

  function sampleRing(radius, count) {
    const pts = [];
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      pts.push([Math.cos(a) * radius, Math.sin(a) * radius, 0]);
    }
    return pts;
  }

  function dipperPoint(p, dipperRot) {
    const s = DIPPER.scale;
    const local = [p[0] * s, p[1] * s, p[2] * s];
    const r = rotate3(local, dipperRot);
    return [r[0] + DIPPER.pos[0], r[1] + DIPPER.pos[1], r[2] + DIPPER.pos[2]];
  }

  /* ---------- 交互状态 ---------- */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let scrollP = 0;
  let raf = 0;
  let lastTime = 0;
  let lastDraw = 0;
  let elapsed = 0;

  function onPointer(e) {
    if (reduced) return;
    pointer.tx = (e.clientX / (window.innerWidth || 1) - 0.5) * 2;
    pointer.ty = -(e.clientY / (window.innerHeight || 1) - 0.5) * 2;
  }
  function onScroll() {
    if (reduced) return;
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    scrollP = Math.min(1.4, Math.max(0, window.scrollY / max));
  }

  function drawSprite(sprite, x, y, size, alpha) {
    if (alpha <= 0 || size <= 0) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.drawImage(sprite, x - size / 2, y - size / 2, size, size);
  }

  function render(t) {
    const cam = makeCamera(
      [pointer.x * 0.9, pointer.y * 0.55 - scrollP * 2.4, 18],
      [0, -scrollP * 0.8, -4],
    );
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    // nebulas
    nebulas.forEach((n) => {
      const p = [
        n.base[0] + Math.sin(t * 0.12 + n.phase) * 0.6,
        n.base[1] + Math.cos(t * 0.1 + n.phase) * 0.5,
        n.base[2],
      ];
      const pr = project(p, cam, focal, width, height);
      if (!pr) return;
      const size = n.scale * pr.scale;
      const alpha = n.alpha * (0.82 + 0.18 * Math.sin(t * 0.24 + n.phase));
      drawSprite(n.sprite, pr.x, pr.y, size, alpha);
    });

    // starfield
    const starRot = [Math.sin(t * 0.05) * 0.02, t * 0.008, 0];
    stars.forEach((s) => {
      const pr = project(rotate3(s.p, starRot), cam, focal, width, height);
      if (!pr) return;
      const tw = 0.78 + 0.22 * Math.sin(t * 1.1 + s.twinkle);
      const size = Math.max(2.2, Math.min(7, 0.42 * pr.scale * 2.4));
      drawSprite(s.kind === 1 ? starSpriteGold : s.kind === 2 ? starSpriteBlue : starSprite, pr.x, pr.y, size * tw, s.alpha * tw * 0.82);
    });

    // Big Dipper
    const dipperRot = [
      -0.42,
      -0.3 + Math.sin(t * 0.07) * 0.12,
      0.28 + Math.sin(t * 0.05) * 0.03,
    ];

    // rings
    ctx.globalAlpha = 1;
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(INK_GOLD, 0.14);
    ctx.beginPath();
    let started = false;
    dipperRing1.forEach((p) => {
      const r = rotate3(p, [0.35, 0.2, t * 0.025]);
      const pr = project(dipperPoint(r, dipperRot), cam, focal, width, height);
      if (!pr) return;
      if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
    });
    ctx.stroke();
    ctx.strokeStyle = rgba(INK_GOLD, 0.09);
    ctx.beginPath();
    started = false;
    dipperRing2.forEach((p) => {
      const r = rotate3(p, [-0.25, 0.5, 0.2 - t * 0.018]);
      const pr = project(dipperPoint(r, dipperRot), cam, focal, width, height);
      if (!pr) return;
      if (!started) { ctx.moveTo(pr.x, pr.y); started = true; } else ctx.lineTo(pr.x, pr.y);
    });
    ctx.stroke();

    // dipper line
    const projPts = DIPPER.pts.map(([x, y]) => project(dipperPoint([x, y, 0], dipperRot), cam, focal, width, height));
    ctx.strokeStyle = rgba(INK_GOLD, 0.34);
    ctx.lineWidth = 1;
    ctx.beginPath();
    let lineStarted = false;
    projPts.forEach((pr) => {
      if (!pr) return;
      if (!lineStarted) { ctx.moveTo(pr.x, pr.y); lineStarted = true; } else ctx.lineTo(pr.x, pr.y);
    });
    ctx.stroke();

    // dipper halo + stars
    projPts.forEach((pr, i) => {
      if (!pr) return;
      const tw = 0.82 + 0.18 * Math.sin(t * 1.1 + i * 0.9);
      const baseSize = DIPPER.sizes[i] * DIPPER.scale * pr.scale * 1.5;
      if (i === 6) {
        const haloSize = 3.2 * DIPPER.scale * pr.scale;
        drawSprite(nebulaGold, pr.x, pr.y, haloSize, 0.7);
      }
      drawSprite(starSpriteGold, pr.x, pr.y, Math.max(3, baseSize * tw), 0.95);
    });

    ctx.globalAlpha = 1;
  }

  function tick(now) {
    raf = 0;
    if (document.hidden) return;
    if (!lastTime) lastTime = now;
    elapsed += Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    // 装饰背景 30fps 足够，省电也省主线程
    if (!lastDraw || now - lastDraw >= 32) {
      lastDraw = now;
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
      render(elapsed);
    }
    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (reduced) {
      render(0.6);
      return;
    }
    if (!raf) raf = requestAnimationFrame(tick);
  }

  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      lastTime = 0;
      start();
    }
  });
  onScroll();
  start();
})();
