/* WithYou hero · 先判一次
 * 一块 WebGL 舞台（three r170）+ DOM 文字层。
 * 所有可读文字都在 DOM 里：SEO、屏幕阅读器、无 WebGL 时都读得到。
 * 依赖：assets/vendor/three.module.min.js、window.gsap（页面已加载） */
import * as THREE from './vendor/three.module.min.js';

const $ = (s) => document.querySelector(s);
const INK = 0x1a2230, INK2 = 0x505866, GOLD = 0x875814, GLINT = 0xe0b861, CINNABAR = 0xbd432f, PAPER = 0xfaf9f5;
const N = 12, MID = (N - 1) / 2;
const X = (i) => (i - MID) * 1.9;
const Y = (t) => (t - .45) * 6;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ── 三个场景：字段全部来自真实产品（对象/阶段/渠道/温度、mN 原话引用、ref h/p） ── */
const SCENES = [
  {
    name: '推进太快', temp: '中',
    question: '她说“<em>嗯嗯</em>”。<br>此刻你会怎么做？',
    intro: [5, 8], mark: [5, 7, CINNABAR], good: [7, 11, GLINT],
    rounds: [
      ['her', '你今天怎么样呀', '周一 20:05', .50], ['you', '还行，刚忙完', '周一 20:08', .50],
      ['her', '我今天加班到九点', '周二 21:10', .55], ['you', '这么晚？吃饭了吗', '周二 21:12', .55],
      ['her', '没呢，随便对付一口', '周二 21:14', .60], ['you', '在干嘛呀', '周三 22:02', .62],
      ['you', '怎么不回我', '周三 22:40', .44], ['you', '是不是我哪里做得不好', '周三 23:05', .30],
      ['her', '嗯嗯', '周四 22:40', .28], ['her', '刚下班好累呀', '周五 21:14', .50],
      ['her', '你今天怎么样呀', '周五 21:16', .56], ['you', '', '还没发', .60],
    ],
    opts: [
      ['追问', '“怎么了？是不是我哪里惹你了”', '多数人会选这个。差别在于——她的“嗯”前面，你连发了三条。'],
      ['接住', '“听起来今天挺累的，先歇会儿”', '和系统的判断一致。窗口在，只是不大。'],
      ['收回', '先不发了，等她先开口', '也成立。只是这一轮，你把窗口让掉了。'],
    ],
    cap: ['此刻你只看到这两句。', '把这一句放回整段关系。', '镜头停在你连发三条的那一段。', '镜头停在她回来找你的那两轮。', '镜头拉到整段关系。'],
    verdict: '不是她冷淡，是这一轮你推进太快。',
    why: [
      '她的“嗯”前面，你连发了三条{q:7|怎么不回我|你的原话 · 周三 22:40}{q:8|是不是我哪里做得不好|你的原话 · 周三 23:05}。',
      '但她之后又主动找了你两次{q:10|刚下班好累呀|她的原话 · 周五 21:14}{q:11|你今天怎么样呀|她的原话 · 周五 21:16}——不是兴趣消失。',
      '上轮同样的情形，你连发三条，她隔了两天才回{h:上轮记录}；她说过不喜欢被追问进度{p:她的偏好}。',
    ],
    act: ['稳住', '先别发：<b>那条追问进度的话</b>。', '“感觉你最近有点忙，先忙你的。等你有空了再聊。”', '建议不替你发出去 · 由你决定'],
  },
  {
    name: '说错话', temp: '低',
    question: '她说“<em>没事</em>”。<br>此刻你会怎么做？',
    intro: [5, 7], mark: [5, 9, CINNABAR], good: [10, 11, GLINT],
    rounds: [
      ['her', '你今天怎么样呀', '周一 20:05', .52], ['you', '还行，刚忙完', '周一 20:08', .52],
      ['her', '我今天加班到九点', '周二 21:10', .55], ['you', '这么晚？吃饭了吗', '周二 21:12', .55],
      ['her', '没呢，在减肥，随便对付一口', '周二 21:14', .58], ['you', '你这天天加班，难怪胖了', '周三 21:30', .38],
      ['her', '…', '周三 21:38', .32], ['her', '没事', '周三 21:40', .30],
      ['you', '我开玩笑的', '周三 21:41', .26], ['her', '嗯', '周四 22:10', .28],
      ['her', '最近项目上线，周末也要加班', '周五 20:40', .40], ['you', '', '还没发', .46],
    ],
    opts: [
      ['追问', '“那你到底怎么了？”', '多数人会选这个。差别在于——她回“没事”之前，停了 8 分钟。'],
      ['道歉', '“那天是我说话没过脑子，对不起”', '和系统的判断一致。她在等一句道歉，不是一句解释。'],
      ['收回', '先不说了', '也成立。只是这一轮，你把她给的台阶让掉了。'],
    ],
    cap: ['此刻你只看到这两句。', '把这一句放回整段关系。', '镜头停在你说错话的那一轮。', '镜头停在她给你台阶的那一轮。', '镜头拉到整段关系。'],
    verdict: '她不是生气，是被你说中了在意的事。',
    why: [
      '你那句“难怪胖了”之前，她刚说过在减肥{q:5|没呢，在减肥，随便对付一口|她的原话 · 周二 21:14}。',
      '她回“没事”之前，先停了一下{q:7|…|她的原话 · 周三 21:38}；你立刻解释{q:9|我开玩笑的|你的原话 · 周三 21:41}，她只回了一个“嗯”。',
      '但周五她主动开口{q:11|最近项目上线，周末也要加班|她的原话 · 周五 20:40}——她在给台阶，不是冷战；她说过不喜欢被拿身材开玩笑{p:她的偏好}。',
    ],
    act: ['修复', '先别发：<b>那句“我开玩笑的”</b>。', '“那天是我说话没过脑子，对不起。不该拿这个开玩笑。”', '道歉不解释 · 说完就停'],
  },
  {
    name: '只给话题', temp: '中',
    question: '她回“<em>哈哈</em>”。<br>此刻你会怎么做？',
    intro: [8, 9], mark: [2, 9, INK2], good: [10, 11, GLINT],
    rounds: [
      ['her', '你今天怎么样呀', '周一 20:05', .50], ['you', '还行，刚忙完', '周一 20:08', .50],
      ['you', '今天地铁上有个大哥一直在打电话', '周二 19:40', .52], ['her', '哈哈', '周二 19:42', .50],
      ['you', '你们公司最近怎么样', '周二 19:45', .48], ['her', '还行吧，就那样', '周二 19:47', .46],
      ['you', '那你平时下班干嘛', '周三 21:00', .44], ['her', '也没啥，刷刷手机', '周三 21:03', .42],
      ['you', '今天吃了家不错的面', '周四 20:10', .42], ['her', '哈哈', '周四 20:12', .40],
      ['her', '你周末一般干嘛', '周五 21:20', .48], ['you', '', '还没发', .52],
    ],
    opts: [
      ['追问', '“你是不是不想聊”', '多数人会选这个。差别在于——她的“哈哈”前面，你给的都是她只能回“还行”的话题。'],
      ['换话题', '“我今天干了件挺傻的事——把洗面奶当牙膏刷了”', '和系统的判断一致。她在等一个能接的东西。'],
      ['收回', '先不发了', '也成立。只是这一轮，你把她的主动让掉了。'],
    ],
    cap: ['此刻你只看到这两句。', '把这一句放回整段关系。', '镜头停在话题最平的那一段。', '镜头停在她主动问你的时候。', '镜头拉到整段关系。'],
    verdict: '不是她冷淡，是这一轮你只给了话题，没给她能接的东西。',
    why: [
      '你发的三条都是封闭话题{q:3|今天地铁上有个大哥一直在打电话|你的原话 · 周二 19:40}{q:7|那你平时下班干嘛|你的原话 · 周三 21:00}——她只能回“哈哈”“还行”。',
      '她的两次{q:4|哈哈|她的原话 · 周二 19:42}{q:10|哈哈|她的原话 · 周四 20:12}都出现在你给话题之后。',
      '但周五她主动问你{q:11|你周末一般干嘛|她的原话 · 周五 21:20}——她在给你话题，接不接看你；她说过喜欢有具体细节的分享{p:她的偏好}。',
    ],
    act: ['起伏', '先别发：<b>那句“你们公司最近怎么样”</b>。', '“我今天干了件挺傻的事——把洗面奶当牙膏刷了。”', '给一件具体的小事 · 别再提问'],
  },
];
const STAGES = [[1, '初识'], [4, '轻熟'], [9, '熟悉']];
const ASKS = ['她现在什么态度？', '关系到哪个阶段？', '有没有窗口？'];
const KEYS = ['a', 'b', 'c'];

/* ── 引用标记：{q:原话|时间} → 可点气泡，{h:上轮记录}{p:她的偏好} → 历史/画像 ── */
const whyHTML = (s) => s.replace(/\{q:(\d+)\|([^|}]+)\|([^}]+)\}/g, (_, i, q, m) => `<button class="tref tref-q" data-quote="${q}" data-meta="m${i} · ${m}"><i>m${i}</i>${q}</button>`)
  .replace(/\{h:([^}]+)\}/g, (_, t) => `<span class="tref tref-h">${t}</span>`)
  .replace(/\{p:([^}]+)\}/g, (_, t) => `<span class="tref tref-p">${t}</span>`);

const stage = $('#stage'), canvas = $('#stageCanvas'), cap = $('#stageCap');
const askEl = $('#ask'), resultEl = $('#result'), scenesEl = $('#scenes'), liveEl = $('#live');
let scene = SCENES[0], si = 0, chosen = null, tl = null;

/* ── 面板渲染 ── */
function renderPanel() {
  const r = scene.rounds;
  scenesEl.innerHTML = SCENES.map((s, i) => `<button class="scene${i === si ? ' on' : ''}" data-i="${i}" role="tab" aria-selected="${i === si}">${s.name}</button>`).join('');
  askEl.innerHTML = `
    <div class="ask-chat"><span class="you">${r[scene.intro[0]][1]}</span><span class="her">${r[scene.intro[1]][1]}</span></div>
    <h2 class="ask-q">${scene.question}</h2>
    <p class="ask-sub">先别急着看答案。选一个你真的会做的动作——等下把这一句放回整段关系里看。</p>
    <div class="opts">${scene.opts.map((o, i) => `<button class="opt" data-k="${KEYS[i]}"><i>${'ABC'[i]}</i><span><b>${o[0]}</b><span>${o[1]}</span></span></button>`).join('')}</div>`;
  resultEl.innerHTML = `
    <div class="verdict"><p>${scene.verdict}</p></div>
    <div class="echo" id="echo"></div>
    <div class="why"><h4>依据</h4>${scene.why.map((p) => `<p>${whyHTML(p)}</p>`).join('')}</div>
    <div class="foot">
      <div><h4>这一轮</h4><div class="act">${scene.act[0]}</div><p class="act-note">${scene.act[1]}</p></div>
      <div><h4>参考回复 · 保留你的语气</h4><div class="reply"><blockquote>${scene.act[2]}</blockquote><small>${scene.act[3]}</small></div></div>
    </div>
    <ol class="asks">${ASKS.map((a) => `<li>${a}</li>`).join('')}</ol>
    <button class="again" id="again">重判一次</button>`;
  $('#echo').innerHTML = chosen === null ? '' : `<small>你选了 ${'ABC'[KEYS.indexOf(chosen)]} · ${scene.opts[KEYS.indexOf(chosen)][0]}</small>${scene.opts[KEYS.indexOf(chosen)][2]}`;
}

/* ── 无 WebGL 时的 12 轮条带 ── */
function renderStrip() {
  $('#strip').innerHTML = `<ol>${scene.rounds.map((r, i) => {
    const cls = i >= scene.mark[0] && i <= scene.mark[1] ? 'mark' : i >= scene.good[0] && i <= scene.good[1] ? 'good' : r[0];
    return `<li class="${cls}" title="m${i + 1}"></li>`;
  }).join('')}</ol><p>12 轮对话 · 红＝这一轮的问题段 · 金＝她回来找你的地方</p>`;
}

/* ── 舞台 ── */
let renderer = null, camera = null, three = null;
let onScreen = true;
const S = { px: 0, py: 0, pz: 30, line: 0, burst: 0, warm: 0, dim: 1 };
const view = { s: .5, v: .5, fw: .6, x0: X(5) - 1.3, x1: X(8) + 1.3 };
let P = [], curve = null, line = null, burst = null, warm = null, nodes = [], dust = null;
let labels = [], stageEls = [], bubs = [], pulse = null, ruler = null;
const SEG = 240, RAD = 8, NP = 320, HMIN = 3.4;
let rect = { width: 1, height: 1 }, K = 1;
const mobile = () => innerWidth <= 900;

function frame(o) {
  if (!camera) return;
  Object.assign(view, o);
  const th = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  const W = (view.x1 - view.x0) / view.fw;
  // 纵向至少 HMIN 个世界单位（线的起伏 ±1.02 + 节点半径），否则宽矮舞台上相机被推太近，节点和粒子放大成巨块
  const d = Math.max(W / (2 * th * camera.aspect), HMIN / (2 * th)), H = 2 * d * th;
  S.px = (view.x0 + view.x1) / 2 - (view.s - .5) * W;
  S.py = .05 + (view.v - .5) * H;
  S.pz = d;
}
const span = (a, b, fw) => ({ x0: X(a) - .7, x1: X(b) + .7, s: .5, v: .5, fw: mobile() ? Math.min(.94, fw + .28) : fw });
const views = () => ({
  now: span(scene.intro[0], scene.intro[1], .6),
  all: span(0, N - 1, .84),
  a: span(scene.mark[0], scene.mark[1], .62),
  b: span(scene.good[0], scene.good[1], .62),
  c: span(0, N - 1, .9),
});

function initThree() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (e) { return false; }
  if (!renderer.getContext()) return false;
  renderer.setClearColor(0x000000, 0);
  camera = new THREE.PerspectiveCamera(32, 1, .1, 400);
  three = new THREE.Scene();

  const pp = new Float32Array(NP * 3), pc = new Float32Array(NP * 3);
  const seeds = Array.from({ length: NP }, () => ({ u: Math.random(), y: (Math.random() - .5) * 6.4, z: (Math.random() - .5) * 5, sp: .004 + Math.random() * .01 }));
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  pg.setAttribute('color', new THREE.BufferAttribute(pc, 3));
  const dc = document.createElement('canvas'); dc.width = dc.height = 32;
  const dg = dc.getContext('2d'), grad = dg.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, '#fff'); grad.addColorStop(1, 'rgba(255,255,255,0)');
  dg.fillStyle = grad; dg.fillRect(0, 0, 32, 32);
  dust = new THREE.Points(pg, new THREE.PointsMaterial({ size: .09, sizeAttenuation: true, vertexColors: true, transparent: true, opacity: .7, depthWrite: false, map: new THREE.CanvasTexture(dc) }));
  three.add(dust);
  dust.userData = { pp, pc, seeds };

  nodes = Array.from({ length: N }, (_, i) => {
    const g = new THREE.Group();
    const halo = new THREE.Mesh(new THREE.CircleGeometry(.2, 40), new THREE.MeshBasicMaterial({ color: PAPER, transparent: true, opacity: 0 }));
    const core = new THREE.Mesh(new THREE.CircleGeometry(.13, 40), new THREE.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0 }));
    g.add(halo, core);
    g.userData = { reveal: 0, halo, core };
    three.add(g);
    return g;
  });
  return true;
}

function buildScene() {
  const r = scene.rounds;
  P = r.map((x, i) => new THREE.Vector3(X(i), Y(x[3]), -Math.abs(i - MID) * .28));
  curve = new THREE.CatmullRomCurve3(P);
  const tempAtX = (x) => {
    const f = Math.max(0, Math.min(N - 1, x / 1.9 + MID)), a = Math.floor(f), b = Math.min(N - 1, a + 1);
    return r[a][3] + (r[b][3] - r[a][3]) * (f - a);
  };
  [line, burst, warm].forEach((m) => m && (three.remove(m), m.geometry.dispose(), m.material.dispose()));
  const tube = new THREE.TubeGeometry(curve, SEG, .05, RAD, false);
  const n = tube.attributes.position.count, col = new Float32Array(n * 3);
  const lo = new THREE.Color(INK2), hi = new THREE.Color(GOLD), c = new THREE.Color();
  for (let v = 0; v < n; v++) {
    const u = Math.floor(v / (RAD + 1)) / SEG, t = tempAtX(curve.getPoint(u).x);
    c.copy(lo).lerp(hi, Math.max(0, Math.min(1, (t - .28) / .34)));
    col.set([c.r, c.g, c.b], v * 3);
  }
  tube.setAttribute('color', new THREE.BufferAttribute(col, 3));
  line = new THREE.Mesh(tube, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .95 }));
  const sub = (a, b) => new THREE.CatmullRomCurve3(curve.getPoints(SEG).slice(Math.round(a / (N - 1) * SEG), Math.round(b / (N - 1) * SEG) + 1));
  burst = new THREE.Mesh(new THREE.TubeGeometry(sub(scene.mark[0], scene.mark[1]), 80, .085, 10, false), new THREE.MeshBasicMaterial({ color: scene.mark[2], transparent: true, opacity: 0 }));
  warm = new THREE.Mesh(new THREE.TubeGeometry(sub(scene.good[0], scene.good[1]), 60, .08, 10, false), new THREE.MeshBasicMaterial({ color: scene.good[2], transparent: true, opacity: 0 }));
  three.add(line, burst, warm);

  nodes.forEach((g, i) => {
    const her = r[i][0] === 'her', win = i === N - 1;
    g.position.copy(P[i]);
    g.userData.core.geometry.dispose();
    g.userData.core.geometry = her ? new THREE.CircleGeometry(.13, 40) : new THREE.RingGeometry(win ? .1 : .085, .14, 40);
    g.userData.core.material.color.setHex(win ? GLINT : her ? INK : GOLD);
    g.userData.reveal = scene.intro.includes(i) ? 1 : 0;
  });
  curve.userData = { tempAtX };

  // DOM 标注（都在舞台内，跟随投影）
  [...labels, ...stageEls.map((s) => s.el), ...bubs.map((b) => b.el), pulse, ruler].forEach((el) => el && el.remove());
  labels = r.map((x, i) => {
    const el = document.createElement('span');
    el.className = 'nl' + (x[0] === 'her' ? ' her' : '') + (i === N - 1 ? ' win' : '');
    el.textContent = i === N - 1 ? '窗口' : r[i][1];
    stage.appendChild(el);
    return el;
  });
  ruler = document.createElement('div');
  ruler.className = 'ruler';
  stage.appendChild(ruler);
  stageEls = STAGES.map(([i, t]) => {
    const el = document.createElement('span');
    el.className = 'stg';
    el.textContent = t;
    stage.appendChild(el);
    return { el, i };
  });
  bubs = scene.intro.map((i, k) => {
    const el = document.createElement('div');
    el.className = 'bub ' + r[i][0];
    el.innerHTML = `<small>${r[i][0] === 'her' ? '她的原话' : '你的原话'} · ${r[i][2]}</small>${r[i][1]}`;
    stage.appendChild(el);
    return { el, i, show: 1, up: k === 0 };
  });
  bubs.forEach((b) => { b.el._w = b.el.offsetWidth; b.el._h = b.el.offsetHeight; });
  pulse = document.createElement('div');
  pulse.className = 'pulse';
  pulse.innerHTML = '<i></i>';
  stage.appendChild(pulse);
}

function resize() {
  rect = stage.getBoundingClientRect();
  if (!renderer) return;
  K = mobile() ? 1.9 : 1;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
  bubs.forEach((b) => { b.el._w = b.el.offsetWidth; b.el._h = b.el.offsetHeight; });
  frame(view);
}

const proj = new THREE.Vector3(), cTmp = new THREE.Color(), cInk = new THREE.Color(INK2), cGold = new THREE.Color(GLINT);
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function place(el, w, dx, dy, sc) {
  proj.copy(w).project(camera);
  el.style.transform = `translate(${(proj.x * .5 + .5) * rect.width + dx}px, ${(-proj.y * .5 + .5) * rect.height + dy}px) translate(-50%,-50%) scale(${sc})`;
}
// 气泡要完整落在舞台里：按自身尺寸夹住中心点
function placeIn(el, w, dx, dy, sc) {
  proj.copy(w).project(camera);
  if (!el._w) { el._w = el.offsetWidth; el._h = el.offsetHeight; } // 没量到就现场量，绝不让 NaN 进 transform
  const bw = el._w * sc / 2 + 8, bh = el._h * sc / 2 + 8;
  const cx = Math.max(bw, Math.min(rect.width - bw, (proj.x * .5 + .5) * rect.width + dx));
  const cy = Math.max(bh, Math.min(rect.height - bh, (-proj.y * .5 + .5) * rect.height + dy));
  el.style.transform = `translate(${cx}px, ${cy}px) translate(-50%,-50%) scale(${sc})`;
}

const clock = new THREE.Clock();
function tick() {
  if (!renderer) return;
  requestAnimationFrame(tick);
  if (!onScreen) return;
  const t = clock.getElapsedTime();
  camera.position.set(S.px, S.py, S.pz);
  camera.lookAt(S.px, S.py, 0);
  const inR = (x) => sstep(view.x0 - .2, view.x0 + .5, x) * (1 - sstep(view.x1 - .5, view.x1 + .2, x));

  line.geometry.setDrawRange(0, Math.floor(SEG * RAD * 6 * S.line));
  line.material.opacity = .95 * S.dim;
  burst.material.opacity = S.burst;
  warm.material.opacity = S.warm;

  const bubOn = bubs.length ? bubs[1].show : 0;
  nodes.forEach((g, i) => {
    const r = g.userData.reveal, o = inR(P[i].x);
    g.scale.setScalar(K * (.4 + .6 * r));
    g.userData.halo.material.opacity = r * .9 * o;
    g.userData.core.material.opacity = r * (i === N - 1 ? .95 : S.dim) * o;
  });
  // 标签按重要性排（问题段 / 她回来那段 / 窗口优先），宽度撞上就隐藏，避免糊成一片
  const key = (i) => (i >= scene.mark[0] && i <= scene.mark[1]) || (i >= scene.good[0] && i <= scene.good[1]) || i === N - 1;
  const taken = [];
  for (const i of [...Array(N).keys()].sort((a, b) => key(b) - key(a) || a - b)) {
    const el = labels[i], w = el._w || (el._w = el.offsetWidth);
    proj.copy(P[i]).project(camera);
    const cx = (proj.x * .5 + .5) * rect.width, cy = (-proj.y * .5 + .5) * rect.height + (scene.rounds[i][0] === 'her' ? 1 : -1) * 22 * K;
    const hide = scene.intro.includes(i) ? 1 - bubOn : 1;
    const show = nodes[i].userData.reveal > .5 && inR(P[i].x) > .05 && hide > .5
      && cx - w / 2 > 0 && cx + w / 2 < rect.width && cy - 11 > 0 && cy + 11 < rect.height
      && taken.every(([l, r]) => cx + w / 2 < l - 8 || cx - w / 2 > r + 8);
    el.style.opacity = show ? (i >= 5 ? 1 : .5) * S.dim : 0;
    if (show) taken.push([cx - w / 2, cx + w / 2]);
    place(el, P[i], 0, (scene.rounds[i][0] === 'her' ? 1 : -1) * 22 * K, 1);
  }

  const { pp, pc, seeds } = dust.userData, X0 = X(0) - 2, XW = X(N - 1) + 2 - X0, tempAtX = curve.userData.tempAtX;
  for (let i = 0; i < NP; i++) {
    const s = seeds[i], x = X0 + ((s.u + t * s.sp) % 1) * XW;
    pp[i * 3] = x; pp[i * 3 + 1] = s.y + Math.sin(t * .35 + i) * .16; pp[i * 3 + 2] = s.z;
    cTmp.copy(cInk).lerp(cGold, Math.max(0, Math.min(1, (tempAtX(x) - .28) / .34)));
    pc[i * 3] = cTmp.r; pc[i * 3 + 1] = cTmp.g; pc[i * 3 + 2] = cTmp.b;
  }
  dust.geometry.attributes.position.needsUpdate = true;
  dust.geometry.attributes.color.needsUpdate = true;
  dust.material.opacity = .7 * S.dim;
  dust.material.size = .09 * K;

  const rulerOn = S.line > .92 ? Math.max(0, Math.min(1, (X(0) + .7 - view.x0) / .7)) * .9 * S.dim : 0;
  proj.copy(P[0]).project(camera);
  const x0 = (proj.x * .5 + .5) * rect.width, yR = Math.min(rect.height - 18 * K - 14, (-proj.y * .5 + .5) * rect.height + 54 * K);
  proj.copy(P[N - 1]).project(camera);
  ruler.style.opacity = rulerOn;
  ruler.style.width = Math.max(0, (proj.x * .5 + .5) * rect.width - x0) + 'px';
  ruler.style.transform = `translate(${x0}px, ${yR}px)`;
  stageEls.forEach(({ el, i }) => {
    el.style.opacity = rulerOn;
    proj.copy(P[i]).project(camera);
    el.style.transform = `translate(${(proj.x * .5 + .5) * rect.width}px, ${yR + 18 * K}px) translate(-50%,-50%)`;
  });
  bubs.forEach((b) => {
    b.el.style.opacity = b.show;
    const off = Math.min(46, rect.height * .16);
    placeIn(b.el, P[b.i], 0, b.up ? -off : off, .72 + .28 * b.show);
  });
  if (pulse) { place(pulse, P[scene.intro[1]], 0, 0, 1); pulse.style.opacity = bubOn; }

  renderer.render(three, camera);
}

/* ── 演出 ── */
function setNow() {
  frame(views().now);
  Object.assign(S, { line: 0, burst: 0, warm: 0, dim: 1 });
  nodes.forEach((g, i) => { g.userData.reveal = scene.intro.includes(i) ? 1 : 0; });
  bubs.forEach((b) => { b.show = 1; });
  cap.textContent = scene.cap[0];
}
function reset() {
  if (tl) tl.kill();
  chosen = null;
  renderPanel();
  setNow();
  renderStrip();
  resultEl.hidden = true;
  askEl.hidden = false;
  document.documentElement.classList.remove('judging');
  if (!RM) gsap.fromTo('#ask > *', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .7, stagger: .09, ease: 'power3.out' });
}
function judge(k) {
  if (tl) tl.kill();
  chosen = k;
  const v = views(), idx = KEYS.indexOf(k);
  const done = () => {
    frame(v[k]);
    Object.assign(S, { line: 1, burst: k === 'a' ? 1 : k === 'b' ? .3 : .18, warm: k === 'b' ? 1 : k === 'c' ? .25 : 0, dim: k === 'c' ? .72 : 1 });
    nodes.forEach((g) => { g.userData.reveal = 1; });
    bubs.forEach((b) => { b.show = 0; });
    cap.textContent = scene.cap[2 + idx];
    askEl.hidden = true;
    resultEl.hidden = false;
    document.documentElement.classList.add('judging');
    renderPanel();
    if (!RM) gsap.fromTo('#result > *', { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .65, stagger: .09, ease: 'power3.out' });
  };
  if (RM || !renderer) return done();
  gsap.to('#ask', { opacity: 0, duration: .3, onComplete: () => { askEl.hidden = true; gsap.set('#ask', { opacity: 1 }); } });
  tl = gsap.timeline();
  tl.to(bubs, { show: 0, duration: .5, ease: 'power2.out' }, 0)
    .to(cap, { opacity: 0, duration: .25 }, .1)
    .add(() => { cap.textContent = scene.cap[1]; }, .45)
    .to(cap, { opacity: 1, duration: .4 }, .5)
    .to(view, { ...v.all, duration: 1.5, ease: 'expo.out', onUpdate: () => frame(view) }, .4)
    .to(S, { line: 1, duration: 1.3, ease: 'power2.inOut' }, .6)
    .to(nodes.map((g) => g.userData), { reveal: 1, duration: .5, stagger: .09, ease: 'power2.out' }, .8)
    .add(done, 1.95)
    .to(view, { ...v[k], duration: 1.2, ease: 'expo.out', onUpdate: () => frame(view) }, 2.15)
    .to(S, { burst: k === 'a' ? 1 : k === 'b' ? .3 : .18, warm: k === 'b' ? 1 : k === 'c' ? .25 : 0, dim: k === 'c' ? .72 : 1, duration: .9, ease: 'power2.out' }, 2.15);
}

/* ── 事件 ── */
liveEl.addEventListener('click', (e) => {
  const opt = e.target.closest('.opt');
  if (opt) return judge(opt.dataset.k);
  if (e.target.closest('#again')) return reset();
  const sc = e.target.closest('.scene');
  if (sc && +sc.dataset.i !== si) { si = +sc.dataset.i; scene = SCENES[si]; if (renderer) buildScene(); reset(); }
});
const pop = $('#pop');
document.addEventListener('click', (e) => {
  const chip = e.target.closest('.tref-q');
  if (!chip) { pop.hidden = true; return; }
  e.stopPropagation();
  if (!pop.hidden && pop.dataset.src === chip.dataset.quote) { pop.hidden = true; return; }
  pop.querySelector('.pop-text').textContent = chip.dataset.quote;
  pop.querySelector('.pop-meta').textContent = chip.dataset.meta;
  pop.dataset.src = chip.dataset.quote;
  pop.hidden = false;
  const r = chip.getBoundingClientRect(), w = pop.offsetWidth;
  pop.style.left = Math.max(16, Math.min(innerWidth - w - 16, r.left + r.width / 2 - w / 2)) + 'px';
  pop.style.top = r.bottom + scrollY + 10 + 'px';
});

/* ── 启动 ── */
const gl = initThree();
document.documentElement.classList.add(gl ? 'has-gl' : 'no-gl');
$('#fallback').hidden = true;
liveEl.hidden = false;
if (gl) {
  buildScene();
  resize();
  addEventListener('resize', resize);
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(stage);
}
reset();
tick();
window.__hero = { ok: gl, si: () => si, S, view, get scene() { return scene; } };
