/* WithYou · 关系场（零依赖 Canvas 2D 星图）
   冷白绿灰背景上的轻量关系星图：证据节点、四层轨道与中心判断核。
   与旧 Three.js 版本同一套几何/参数，去掉 674KB 3D 引擎，首屏装饰体积降到几 KB。 */
(function () {
  const stage = document.getElementById("orbStage");
  const canvas = document.getElementById("orbitCanvas");
  if (!stage || !canvas) return;

  let ctx;
  try {
    ctx = canvas.getContext("2d");
  } catch {
    return;
  }
  if (!ctx) return;

  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isNarrow = () => (stage.clientWidth || 1) < 420;

  const INK = [20, 26, 23];
  const ACCENT = [47, 107, 83];
  const SAGE = [143, 183, 162];
  const rgba = (c, a) => "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")";

  /* ---------- 数学 ---------- */
  function rotate3(p, rot) {
    const [x, y, z] = rot;
    const cx = Math.cos(x), sx = Math.sin(x);
    const cy = Math.cos(y), sy = Math.sin(y);
    const cz = Math.cos(z), sz = Math.sin(z);
    // Three.js Euler 默认 XYZ：R = Rx * Ry * Rz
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

  /* ---------- 场景参数（对齐旧版 Three 源） ---------- */
  const FOV_TAN = Math.tan((36 * Math.PI) / 360);
  const CAM_Z = 10.6;
  const field = { x: 0.12, y: 0, z: 0, posY: 0.02 };

  const coreEdges = buildIcosaEdges(1);
  const coreTriangles = buildIcosaFaces(1);
  const coreRing = sampleCircle(1.1, 64);

  const ringDefs = [
    {
      radius: 2.55, width: 1.1, color: INK, opacity: 0.3,
      rotation: [1.12, 0.18, 0.2, 0.026],
      nodes: [
        [0.2, 0.074], [1.55, 0.056], [2.85, 0.09, SAGE], [4.1, 0.062], [5.3, 0.07],
      ],
    },
    {
      radius: 3.22, width: 1.3, color: ACCENT, opacity: 0.6,
      rotation: [0.52, 0.9, 0.4, -0.035],
      nodes: [
        [0.48, 0.082], [2.08, 0.1, ACCENT], [3.62, 0.065], [5.08, 0.075],
      ],
    },
    {
      radius: 2.05, width: 1, color: SAGE, opacity: 0.5,
      rotation: [-0.78, -0.45, 0.5, 0.03],
      nodes: [
        [0.4, 0.066], [2.5, 0.085, SAGE], [4.5, 0.06],
      ],
    },
    {
      radius: 3.72, width: 0.8, color: INK, opacity: 0.15,
      rotation: [0.3, 0.5, 1.1, -0.018],
      nodes: [
        [1.1, 0.04], [3.9, 0.04], [5.6, 0.045],
      ],
    },
  ];
  ringDefs.forEach((ring) => {
    ring.points = sampleCircle(ring.radius, 56);
    ring.nodeData = ring.nodes.map((n, i) => ({
      angle: n[0],
      size: n[1],
      color: n[2] || ring.color,
      phase: i * 1.7 + ring.rotation[0],
    }));
  });

  const linkCurves = [
    [worldPoint(2.55, 2.85, [1.12, 0.18, 0.2]), worldPoint(3.22, 0.48, [0.52, 0.9, 0.4])],
    [worldPoint(3.22, 2.08, [0.52, 0.9, 0.4]), worldPoint(2.05, 2.5, [-0.78, -0.45, 0.5])],
    [worldPoint(2.05, 4.5, [-0.78, -0.45, 0.5]), worldPoint(2.55, 5.3, [1.12, 0.18, 0.2])],
    [worldPoint(2.55, 0.2, [1.12, 0.18, 0.2]), worldPoint(3.22, 5.08, [0.52, 0.9, 0.4])],
  ].map(([a, b], index) => {
    const mid = [(a[0] + b[0]) * 0.5 * 0.75, (a[1] + b[1]) * 0.5 * 0.75, (a[2] + b[2]) * 0.5 * 0.75];
    mid[2] += index % 2 === 0 ? 0.35 : -0.35;
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const t = i / 36;
      const u = 1 - t;
      pts.push([
        u * u * a[0] + 2 * u * t * mid[0] + t * t * b[0],
        u * u * a[1] + 2 * u * t * mid[1] + t * t * b[1],
        u * u * a[2] + 2 * u * t * mid[2] + t * t * b[2],
      ]);
    }
    return pts;
  });

  const dustCount = isNarrow() ? 48 : 84;
  const dustPoints = [];
  for (let i = 0; i < dustCount; i++) {
    const radius = 2.2 + ((i * 37) % 19) * 0.11;
    const theta = i * 2.39996;
    const phi = Math.acos(1 - (2 * ((i * 13) % dustCount)) / dustCount);
    dustPoints.push([
      radius * Math.sin(phi) * Math.cos(theta),
      radius * Math.cos(phi) * 0.72,
      radius * Math.sin(phi) * Math.sin(theta) - 0.4,
    ]);
  }

  /* ---------- 尺寸 ---------- */
  let width = 0, height = 0, dpr = 1, focal = 1;

  function resize() {
    width = Math.max(1, stage.clientWidth);
    height = Math.max(1, stage.clientHeight);
    dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    focal = height / 2 / FOV_TAN;
    if (reduced) render(0.8);
  }

  /* ---------- 投影 ---------- */
  function makeCam(px, py) {
    const pos = [px * 0.38, 0.18 + py * 0.22, CAM_Z];
    const fl = Math.hypot(pos[0], pos[1], pos[2]) || 1;
    const forward = [-pos[0] / fl, -pos[1] / fl, -pos[2] / fl];
    // right = normalize(cross(forward, up(0,1,0)))
    const rx0 = -forward[2], rz0 = forward[0];
    const rl = Math.hypot(rx0, rz0) || 1;
    const right = [rx0 / rl, 0, rz0 / rl];
    // up = cross(right, forward)
    const up = [
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    ];
    return { pos, forward, right, up };
  }

  function projectPoint(p, cam, fieldRot, fieldPosY) {
    const f = rotate3(p, fieldRot);
    const dx = f[0] - cam.pos[0];
    const dy = f[1] + fieldPosY - cam.pos[1];
    const dz = f[2] - cam.pos[2];
    const vx = dx * cam.right[0] + dy * cam.right[1] + dz * cam.right[2];
    const vy = dx * cam.up[0] + dy * cam.up[1] + dz * cam.up[2];
    const vz = dx * cam.forward[0] + dy * cam.forward[1] + dz * cam.forward[2];
    const z = Math.max(0.2, vz);
    const scale = focal / z;
    return { x: width / 2 + vx * scale, y: height / 2 - vy * scale, z, scale };
  }

  /* ---------- 绘制 ---------- */
  function render(time) {
    const pointer = pointerState;
    const cam = makeCam(pointer.x, pointer.y);
    const fieldPosY = 0.02 + Math.sin(time * 0.1) * 0.08;
    const fieldRot = [
      0.12 + Math.sin(time * 0.06) * 0.06 + pointer.y * 0.12,
      Math.sin(time * 0.08) * 0.18 + pointer.x * 0.2,
      0,
    ];

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const proj = (p) => projectPoint(p, cam, fieldRot, fieldPosY);
    const origin = proj([0, 0, 0]);

    // soft halo behind the core
    const haloR = Math.min(width, height) * 0.46;
    const halo = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, haloR);
    halo.addColorStop(0, "rgba(47,107,83,.20)");
    halo.addColorStop(0.45, "rgba(47,107,83,.05)");
    halo.addColorStop(1, "rgba(47,107,83,0)");
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(origin.x, origin.y, haloR, 0, Math.PI * 2);
    ctx.fill();

    // thin evidence links
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = rgba(INK, 0.12);
    linkCurves.forEach((pts) => {
      ctx.beginPath();
      pts.forEach((p, i) => {
        const s = proj(p);
        if (i === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      });
      ctx.stroke();
    });

    // dust
    ctx.fillStyle = rgba(INK, 0.2);
    dustRotate(dustPoints, time).forEach((p) => {
      const s = proj(p);
      const r = Math.max(0.45, 0.017 * s.scale);
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
      ctx.fill();
    });

    // orbital rings + nodes
    ringDefs.forEach((ring) => {
      const rz = ring.rotation[2] + time * ring.rotation[3];
      const rot = [ring.rotation[0], ring.rotation[1], rz];
      ctx.strokeStyle = rgba(ring.color, ring.opacity);
      ctx.lineWidth = ring.width;
      ctx.beginPath();
      ring.points.forEach((p, i) => {
        const s = proj(rotate3(p, rot));
        if (i === 0) ctx.moveTo(s.x, s.y);
        else ctx.lineTo(s.x, s.y);
      });
      ctx.stroke();

      ring.nodeData.forEach((node) => {
        const local = [Math.cos(node.angle) * ring.radius, Math.sin(node.angle) * ring.radius, 0];
        const s = proj(rotate3(local, rot));
        const pulse = 1 + Math.sin(time * 0.9 + node.phase) * 0.12;
        const r = Math.max(1.2, node.size * pulse * s.scale);
        ctx.fillStyle = rgba(node.color, node.size > 0.085 ? 0.95 : 0.78);
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fill();
      });
    });

    // core ring
    const coreRingRot = [Math.PI / 2.8, 0.45, time * 0.11];
    ctx.strokeStyle = rgba(ACCENT, 0.42);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    coreRing.forEach((p, i) => {
      const s = proj(rotate3(p, coreRingRot));
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.stroke();

    // core wireframe icosahedron
    const coreRot = [Math.sin(time * 0.14) * 0.22, time * 0.18, 0];
    const coreVerts = coreEdges.vertices.map((v) => proj(rotate3(v, coreRot)));
    ctx.strokeStyle = rgba(INK, 0.28);
    ctx.lineWidth = 1;
    ctx.beginPath();
    coreEdges.edges.forEach(([a, b]) => {
      ctx.moveTo(coreVerts[a].x, coreVerts[a].y);
      ctx.lineTo(coreVerts[b].x, coreVerts[b].y);
    });
    ctx.stroke();

    // core inner faceted accent (flat shaded icosahedron)
    const innerWorld = coreTriangles.vertices.map((v) => rotate3(v.map((n) => n * 0.31), coreRot));
    const innerProj = innerWorld.map((v) => proj(v));
    const faces = coreTriangles.faces
      .map((f) => {
        const [a, b, c] = f.map((i) => innerWorld[i]);
        const n = cross(sub(b, a), sub(c, a));
        const len = Math.hypot(n[0], n[1], n[2]) || 1;
        const depth = (innerProj[f[0]].z + innerProj[f[1]].z + innerProj[f[2]].z) / 3;
        return { f, depth, light: Math.abs(n[0] * 0.3 + n[1] * 0.5 - n[2] * 0.8) / len };
      })
      .sort((a, b) => b.depth - a.depth);
    faces.forEach(({ f, light }) => {
      const pts = f.map((i) => innerProj[i]);
      const shade = 0.35 + 0.5 * light;
      ctx.fillStyle = "rgba(" + Math.round(47 * shade) + "," + Math.round(107 * shade) + "," + Math.round(83 * shade) + ",.95)";
      ctx.beginPath();
      pts.forEach((s, i) => (i === 0 ? ctx.moveTo(s.x, s.y) : ctx.lineTo(s.x, s.y)));
      ctx.closePath();
      ctx.fill();
    });
  }

  /* ---------- helpers ---------- */
  function cross(a, b) {
    return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  }
  function sub(a, b) {
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  }
  function dustRotate(points, time) {
    const ry = time * 0.02;
    const rx = Math.sin(time * 0.05) * 0.04;
    return points.map((p) => rotate3(p, [rx, ry, 0]));
  }

  function sampleCircle(radius, segments) {
    const pts = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push([Math.cos(a) * radius, Math.sin(a) * radius, 0]);
    }
    return pts;
  }

  function worldPoint(radius, angle, rotation) {
    const v = [Math.cos(angle) * radius, Math.sin(angle) * radius, 0];
    return rotate3(v, [rotation[0], rotation[1], rotation[2]]);
  }

  function buildIcosaFaces(radius) {
    const t = (1 + Math.sqrt(5)) / 2;
    let vertices = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ].map((v) => {
      const l = Math.hypot(v[0], v[1], v[2]);
      return v.map((n) => (n / l) * radius);
    });
    const faces = [
      [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
      [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
      [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
      [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
    ];
    return { vertices, faces };
  }

  function buildIcosaEdges(detail) {
    const base = buildIcosaFaces(0.86);
    // 细分一次得到 42 顶点 / 120 边（与原 IcosahedronGeometry(0.86, 1) 密度一致）
    const verts = base.vertices.slice();
    const midCache = new Map();
    function midpoint(a, b) {
      const key = a < b ? a + "_" + b : b + "_" + a;
      if (midCache.has(key)) return midCache.get(key);
      const va = verts[a], vb = verts[b];
      const m = [va[0] + vb[0], va[1] + vb[1], va[2] + vb[2]];
      const l = Math.hypot(m[0], m[1], m[2]) || 1;
      const idx = verts.length;
      verts.push(m.map((n) => (n / l) * 0.86));
      midCache.set(key, idx);
      return idx;
    }
    const edgeSet = new Set();
    const edges = [];
    function addEdge(a, b) {
      const key = a < b ? a + "_" + b : b + "_" + a;
      if (edgeSet.has(key)) return;
      edgeSet.add(key);
      edges.push([a, b]);
    }
    base.faces.forEach(([a, b, c]) => {
      let subs = [[a, b, c]];
      for (let d = 0; d < detail; d++) {
        const next = [];
        subs.forEach(([x, y, z]) => {
          const ab = midpoint(x, y), bc = midpoint(y, z), ca = midpoint(z, x);
          next.push([x, ab, ca], [ab, y, bc], [ca, bc, z], [ab, bc, ca]);
        });
        subs = next;
      }
      subs.forEach(([x, y, z]) => {
        addEdge(x, y); addEdge(y, z); addEdge(z, x);
      });
    });
    return { vertices: verts, edges };
  }

  /* ---------- 交互与循环 ---------- */
  const pointerState = { x: 0, y: 0, tx: 0, ty: 0 };
  let raf = 0;
  let started = false;
  let lastTime = 0;
  let elapsed = 0;

  function onPointerMove(event) {
    if (reduced) return;
    const rect = stage.getBoundingClientRect();
    pointerState.tx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
    pointerState.ty = Math.max(-1, Math.min(1, -((event.clientY - rect.top) / rect.height - 0.5) * 2));
  }
  function onPointerLeave() {
    pointerState.tx = 0;
    pointerState.ty = 0;
  }

  function tick(now) {
    raf = 0;
    if (document.hidden) return;
    if (!lastTime) lastTime = now;
    elapsed += Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    pointerState.x += (pointerState.tx - pointerState.x) * 0.055;
    pointerState.y += (pointerState.ty - pointerState.y) * 0.055;
    render(elapsed);
    if (!reduced) raf = requestAnimationFrame(tick);
  }

  function start() {
    if (reduced) {
      render(0.8);
      return;
    }
    if (!started) {
      started = true;
      raf = requestAnimationFrame(tick);
    }
  }

  stage.classList.add("has-orbit");
  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  stage.addEventListener("pointerleave", onPointerLeave, { passive: true });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      lastTime = 0;
      if (!reduced && !raf) raf = requestAnimationFrame(tick);
    }
  });
  start();
})();
