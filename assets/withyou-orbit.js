/* WithYou · 关系场 Three.js 场景
   冷白绿灰背景上的轻量关系星图：证据节点、三层轨道与中心判断核。 */
import * as THREE from "./vendor/three.module.min.js";

const stage = document.getElementById("orbStage");
const canvas = document.getElementById("orbitCanvas");
if (stage && canvas) initOrbit(stage, canvas);

function initOrbit(stage, canvas) {
  if (typeof WebGLRenderingContext === "undefined") return;
  try {
    const probe = document.createElement("canvas");
    if (!probe.getContext("webgl2") && !probe.getContext("webgl")) return;
  } catch {
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "low-power" });
  } catch {
    return;
  }

  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100);
  camera.position.set(0, 0.18, 10.6);

  const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isNarrow = () => (stage.clientWidth || 1) < 420;

  const field = new THREE.Group();
  field.position.set(0, 0.02, 0);
  scene.add(field);

  const ink = 0x141a17;
  const accent = 0x2f6b53;
  const sage = 0x8fb7a2;

  /* soft halo behind the core */
  function radialTexture(inner, outer) {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    g.addColorStop(0, inner);
    g.addColorStop(0.45, outer);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: radialTexture("rgba(47,107,83,.2)", "rgba(47,107,83,.05)"),
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  }));
  halo.scale.setScalar(3.7);
  field.add(halo);

  /* core: a wire research core with a warm center */
  const core = new THREE.Group();
  field.add(core);
  const coreWire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.86, 1),
    new THREE.MeshBasicMaterial({ color: ink, wireframe: true, transparent: true, opacity: 0.24 }),
  );
  core.add(coreWire);
  const coreInner = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.31, 0),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.95 }),
  );
  core.add(coreInner);
  const coreRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.006, 6, 96),
    new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0.42 }),
  );
  coreRing.rotation.x = Math.PI / 2.8;
  coreRing.rotation.y = 0.45;
  core.add(coreRing);

  /* orbital rings with evidence nodes */
  const ringPivots = [];
  function addRing({ radius, tube, color, opacity, rotation, nodes }) {
    const pivot = new THREE.Group();
    pivot.rotation.set(rotation[0], rotation[1], rotation[2]);
    field.add(pivot);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, tube, 5, 160),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity }),
    );
    pivot.add(ring);

    const nodeMeshes = [];
    nodes.forEach((node, index) => {
      const angle = node.angle;
      const nodeMesh = new THREE.Mesh(
        new THREE.SphereGeometry(node.size, 14, 14),
        new THREE.MeshBasicMaterial({ color: node.color || color, transparent: true, opacity: node.size > 0.085 ? 0.95 : 0.78 }),
      );
      nodeMesh.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      nodeMesh.userData.phase = index * 1.7 + rotation[0];
      pivot.add(nodeMesh);
      nodeMeshes.push(nodeMesh);
    });
    ringPivots.push({ pivot, speed: rotation[3] || 0.02, baseZ: rotation[2], nodeMeshes });
    return pivot;
  }

  addRing({
    radius: 2.55,
    tube: 0.011,
    color: ink,
    opacity: 0.3,
    rotation: [1.12, 0.18, 0.2, 0.026],
    nodes: [
      { angle: 0.2, size: 0.074 },
      { angle: 1.55, size: 0.056 },
      { angle: 2.85, size: 0.09, color: sage },
      { angle: 4.1, size: 0.062 },
      { angle: 5.3, size: 0.07 },
    ],
  });
  addRing({
    radius: 3.22,
    tube: 0.012,
    color: accent,
    opacity: 0.6,
    rotation: [0.52, 0.9, 0.4, -0.035],
    nodes: [
      { angle: 0.48, size: 0.082 },
      { angle: 2.08, size: 0.1, color: accent },
      { angle: 3.62, size: 0.065 },
      { angle: 5.08, size: 0.075 },
    ],
  });
  addRing({
    radius: 2.05,
    tube: 0.009,
    color: sage,
    opacity: 0.5,
    rotation: [-0.78, -0.45, 0.5, 0.03],
    nodes: [
      { angle: 0.4, size: 0.066 },
      { angle: 2.5, size: 0.085, color: sage },
      { angle: 4.5, size: 0.06 },
    ],
  });
  addRing({
    radius: 3.72,
    tube: 0.005,
    color: ink,
    opacity: 0.15,
    rotation: [0.3, 0.5, 1.1, -0.018],
    nodes: [
      { angle: 1.1, size: 0.04 },
      { angle: 3.9, size: 0.04 },
      { angle: 5.6, size: 0.045 },
    ],
  });

  /* thin evidence links across rings */
  function worldPoint(radius, angle, rotation) {
    const v = new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
    const e = new THREE.Euler(rotation[0], rotation[1], rotation[2]);
    return v.applyEuler(e);
  }
  const linkPairs = [
    { a: worldPoint(2.55, 2.85, [1.12, 0.18, 0.2]), b: worldPoint(3.22, 0.48, [0.52, 0.9, 0.4]) },
    { a: worldPoint(3.22, 2.08, [0.52, 0.9, 0.4]), b: worldPoint(2.05, 2.5, [-0.78, -0.45, 0.5]) },
    { a: worldPoint(2.05, 4.5, [-0.78, -0.45, 0.5]), b: worldPoint(2.55, 5.3, [1.12, 0.18, 0.2]) },
    { a: worldPoint(2.55, 0.2, [1.12, 0.18, 0.2]), b: worldPoint(3.22, 5.08, [0.52, 0.9, 0.4]) },
  ];
  linkPairs.forEach(({ a, b }, index) => {
    const mid = a.clone().add(b).multiplyScalar(0.5).multiplyScalar(0.75);
    mid.z += index % 2 === 0 ? 0.35 : -0.35;
    const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(curve.getPoints(36)),
      new THREE.LineBasicMaterial({ color: ink, transparent: true, opacity: 0.12 }),
    );
    field.add(line);
  });

  /* subtle dust, kept sparse so it stays editorial */
  const dustCount = isNarrow() ? 48 : 84;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    const radius = 2.2 + ((i * 37) % 19) * 0.11;
    const theta = i * 2.39996;
    const phi = Math.acos(1 - 2 * ((i * 13) % dustCount) / dustCount);
    dustPositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
    dustPositions[i * 3 + 1] = radius * Math.cos(phi) * 0.72;
    dustPositions[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta) - 0.4;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
  const dust = new THREE.Points(dustGeo, new THREE.PointsMaterial({
    color: ink,
    size: 0.035,
    transparent: true,
    opacity: 0.24,
    sizeAttenuation: true,
    depthWrite: false,
  }));
  field.add(dust);

  /* interaction & sizing */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  let raf = 0;
  let started = false;
  let lastTime = 0;
  let elapsed = 0;

  function resize() {
    const w = Math.max(1, stage.clientWidth);
    const h = Math.max(1, stage.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reduced) render(0.8);
  }

  function onPointerMove(event) {
    if (reduced) return;
    const rect = stage.getBoundingClientRect();
    pointer.tx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
    pointer.ty = Math.max(-1, Math.min(1, -((event.clientY - rect.top) / rect.height - 0.5) * 2));
  }
  function onPointerLeave() {
    pointer.tx = 0;
    pointer.ty = 0;
  }

  function render(time) {
    core.rotation.y = time * 0.18;
    core.rotation.x = Math.sin(time * 0.14) * 0.22;
    coreRing.rotation.z = time * 0.11;

    ringPivots.forEach(({ pivot, speed, baseZ, nodeMeshes }) => {
      pivot.rotation.z = baseZ + time * speed;
      nodeMeshes.forEach((node) => {
        const pulse = 1 + Math.sin(time * 0.9 + (node.userData.phase || 0)) * 0.12;
        node.scale.setScalar(pulse);
      });
    });

    dust.rotation.y = time * 0.02;
    dust.rotation.x = Math.sin(time * 0.05) * 0.04;

    field.rotation.y = Math.sin(time * 0.08) * 0.18 + pointer.x * 0.2;
    field.rotation.x = 0.12 + Math.sin(time * 0.06) * 0.06 + pointer.y * 0.12;
    field.position.y = 0.02 + Math.sin(time * 0.1) * 0.08;

    camera.position.x = pointer.x * 0.38;
    camera.position.y = 0.18 + pointer.y * 0.22;
    camera.lookAt(0, 0, 0);

    renderer.render(scene, camera);
  }

  function tick(now) {
    raf = 0;
    if (document.hidden) return;
    if (!lastTime) lastTime = now;
    elapsed += Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    pointer.x += (pointer.tx - pointer.x) * 0.055;
    pointer.y += (pointer.ty - pointer.y) * 0.055;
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

  stage.classList.add("has-webgl");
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
}
