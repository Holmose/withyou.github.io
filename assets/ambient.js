/* ============================================================
   WithYou · 全页氛围层（Three.js）
   星野 + 星云 + 北斗星盘 3D 星座，深墨底上的缓慢视差。
   无 WebGL / 减少动态偏好时静默回退到 CSS 渐变背景。
   ============================================================ */
import * as THREE from "./vendor/three.module.min.js";

const canvas = document.getElementById("bgCanvas");
if (canvas) init(canvas);

function init(canvas) {
  if (typeof WebGLRenderingContext === "undefined") return;
  try {
    const probe = document.createElement("canvas");
    if (!probe.getContext("webgl2") && !probe.getContext("webgl")) return;
  } catch { return; }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  } catch { return; }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  camera.position.set(0, 0, 18);

  /* ---------- 贴图工具 ---------- */
  function glowTexture(inner, outer) {
    const s = 128, c = document.createElement("canvas");
    c.width = c.height = s;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.35, outer);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const starTex = glowTexture("rgba(255,252,240,1)", "rgba(255,235,190,.32)");

  /* ---------- 星野 ---------- */
  const STARS = 820;
  const pos = new Float32Array(STARS * 3);
  const col = new Float32Array(STARS * 3);
  const iv = new THREE.Color(0xf4f1e8), gd = new THREE.Color(0xe5b567), bl = new THREE.Color(0x8fb4e8);
  const tmp = new THREE.Color();
  for (let i = 0; i < STARS; i++) {
    const r = 14 + Math.random() * 26;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(Math.random() * 2 - 1);
    pos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    pos[i * 3 + 1] = r * Math.cos(ph) * 0.62;
    pos[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th) - 8;
    const t = Math.random();
    tmp.copy(iv).lerp(t > 0.72 ? gd : bl, t > 0.72 ? Math.random() * 0.85 : Math.random() * 0.4);
    col[i * 3] = tmp.r; col[i * 3 + 1] = tmp.g; col[i * 3 + 2] = tmp.b;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
    size: 0.34, sizeAttenuation: true, map: starTex, vertexColors: true,
    transparent: true, opacity: 0.82, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  scene.add(stars);

  /* ---------- 星云 ---------- */
  const nebulaTexGold = glowTexture("rgba(229,181,103,.55)", "rgba(229,181,103,.14)");
  const nebulaTexBlue = glowTexture("rgba(74,111,178,.5)", "rgba(74,111,178,.12)");
  function sprite(tex, x, y, z, scale, opacity) {
    const m = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending });
    const s = new THREE.Sprite(m);
    s.position.set(x, y, z);
    s.scale.setScalar(scale);
    s.userData = { baseX: x, baseY: y, phase: Math.random() * 6.28, baseOpacity: opacity };
    scene.add(s);
    return s;
  }
  const nebulas = [
    sprite(nebulaTexGold, 7, 3.5, -14, 17, 0.45),
    sprite(nebulaTexBlue, -8.5, -4, -16, 20, 0.42),
    sprite(nebulaTexGold, -6, 8, -18, 12, 0.2),
  ];

  /* ---------- 北斗星盘 ---------- */
  const dipper = new THREE.Group();
  // 北斗七星勺形坐标（二维，放在远处微微倾斜的平面上）
  const pts = [
    [-3.2, -0.4], [-2.05, -1.35], [-1.05, -0.95], [-0.7, 0.25],
    [0.55, 0.55], [1.75, 0.45], [2.35, 1.55],
  ];
  const stars3 = [];
  const starMat = new THREE.SpriteMaterial({ map: starTex, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending });
  pts.forEach(([x, y], i) => {
    const s = new THREE.Sprite(starMat.clone());
    s.position.set(x, y, 0);
    const scale = i === 3 ? 0.72 : i === 6 ? 0.62 : 0.42 + Math.random() * 0.1;
    s.scale.setScalar(scale);
    s.userData = { baseScale: scale, phase: i * 0.9 };
    dipper.add(s);
    stars3.push(s);
    if (i === 6) {
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({
        map: nebulaTexGold, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      halo.scale.setScalar(3.2);
      halo.position.copy(s.position);
      dipper.add(halo);
    }
  });
  const lineGeo = new THREE.BufferGeometry().setFromPoints(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)));
  const dipperLine = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({
    color: 0xe5b567, transparent: true, opacity: 0.34, depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  dipper.add(dipperLine);
  // 细环，呼应星盘
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xe5b567, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.4, 0.012, 6, 200), ringMat);
  ring.rotation.set(0.35, 0.2, 0);
  dipper.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(5.3, 0.008, 6, 200), ringMat.clone());
  ring2.material.opacity = 0.09;
  ring2.rotation.set(-0.25, 0.5, 0.2);
  dipper.add(ring2);

  dipper.position.set(4.2, 1.2, -9);
  dipper.rotation.set(-0.42, -0.3, 0.28);
  dipper.scale.setScalar(1.35);
  scene.add(dipper);

  /* ---------- 尺寸 / 交互 ---------- */
  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let scrollP = 0;

  function resize() {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reduced) render(0.6);
  }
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

  function render(t) {
    stars.rotation.y = t * 0.008;
    stars.rotation.x = Math.sin(t * 0.05) * 0.02;
    nebulas.forEach((s) => {
      s.position.x = s.userData.baseX + Math.sin(t * 0.12 + s.userData.phase) * 0.6;
      s.position.y = s.userData.baseY + Math.cos(t * 0.1 + s.userData.phase) * 0.5;
      s.material.opacity = s.userData.baseOpacity * (0.82 + 0.18 * Math.sin(t * 0.24 + s.userData.phase));
    });
    dipper.rotation.y = -0.3 + Math.sin(t * 0.07) * 0.12;
    dipper.rotation.z = 0.28 + Math.sin(t * 0.05) * 0.03;
    stars3.forEach((s, i) => {
      const tw = 0.82 + 0.18 * Math.sin(t * 1.1 + s.userData.phase);
      s.scale.setScalar(s.userData.baseScale * tw);
    });
    ring.rotation.z = t * 0.025;
    ring2.rotation.z = -t * 0.018;

    camera.position.x = pointer.x * 0.9;
    camera.position.y = pointer.y * 0.55 - scrollP * 2.4;
    camera.lookAt(0, -scrollP * 0.8, -4);
    renderer.render(scene, camera);
  }

  const clock = new THREE.Clock();
  let elapsed = 0;
  let raf = 0;
  function loop() {
    raf = 0;
    if (document.hidden) return;
    elapsed += clock.getDelta();
    if (!reduced) {
      pointer.x += (pointer.tx - pointer.x) * 0.04;
      pointer.y += (pointer.ty - pointer.y) * 0.04;
    }
    render(reduced ? 0.6 : elapsed);
    if (!reduced) raf = requestAnimationFrame(loop);
  }
  function start() {
    if (reduced) { render(0.6); return; }
    if (!raf) raf = requestAnimationFrame(loop);
  }

  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", onPointer, { passive: true });
  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });
  onScroll();
  start();
}
