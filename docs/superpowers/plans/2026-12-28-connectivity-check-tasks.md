# 官网浏览器侧连通性检测 tasks（纯前端版，不改 nginx）

- spec：`docs/superpowers/specs/2026-12-28-connectivity-check-spec.md`
- 官网仓：`~/Documents/Docker/withyou.github.io`
- 状态：实现与本地真机验证已完成（含 v4 下载测速），待提交部署与线上验收
- **硬约束：不修改生产 nginx 任何配置、不修改 DEEIX、不 ssh 落任何服务器文件/不 reload/不改任何服务器设置；只改官网静态文件。**

## 约束

- 先写测试再实现；纯逻辑用 Node 内置测试（`node:test`，无新依赖）。
- 官网无构建步骤；保持亮色/系统字体/松绿视觉、无第三方脚本、首屏不引重资源。
- 请求只限 `https://chat.withyou.net.cn/health?wy_check=...` 与 `https://chat.withyou.net.cn/?wy_check=...` 各一次/轮（`mode:"no-cors"`、`credentials:"omit"`、`referrerPolicy:"no-referrer"`、`cache:"no-store"`，不读响应体/状态码，不上报数据），以及页面可达后加载 `https://chat.withyou.net.cn/pwa/icon-512.png?wy_check=...`（约 24KB 测速图片；偏慢/超时/失败时复测一次，最多 2 次）。
- 不 `git add -A`（官网仓有未跟踪 `.DS_Store`、`.agents/`、`.claude/`、`docs/real-analyses/` 等，只提交本任务文件）。
- 文案边界：只能声称「浏览器能否在超时内收到 WithYou 入口/页面的响应」与「单张约 24KB 图片下载耗时档位」；不得声称「服务正常」、断言 DNS/TLS 根因或宣称完整带宽；主文案不出现内部术语。
- 入口/页面每次探测超时 4.5s；探测 1 非 reachable 时跳过探测 2；页面不可达不测速；测速每次超时 5s，偏慢/超时/失败最多复测一次取较快；正常总耗时通常几秒内，最坏约 14.5s。

---

## TC1 纯逻辑 `assets/connectivity-core.js` + Node 测试

**Files:**
- Create: `assets/connectivity-core.js`（UMD：浏览器全局 `WithYouConnectivityCore` + Node `module.exports`；无 DOM）
- Create: `tests/connectivity-core.test.cjs`

**Interfaces（按 spec §4.5）:**
```js
function runConnectivityCheck({
  online, fetchImpl, imageLoader,
  chatOrigin = "https://chat.withyou.net.cn",
  healthPath = "/health", pagePath = "/", speedPath = "/pwa/icon-512.png",
  timeoutMs = 4500, speedTimeoutMs = 5000,
  now = () => Date.now(),
  setTimeoutImpl = setTimeout, clearTimeoutImpl = clearTimeout,
  AbortControllerImpl = AbortController,
}) // -> Promise<{ online, healthProbe, pageProbe, speedProbe, verdict, checkedAt }>
function classifyConnectivity({ online, healthProbe, pageProbe, speedProbe })
function classifySpeed(elapsedMs) // ≤500 fast/较快、≤1200 normal/正常、≤3000 slow/偏慢、>3000 very_slow/很慢
function formatSpeed(speedProbe)
function describeNetwork({ type, effectiveType }) // 网络类型只认 connection.type；effectiveType 只作质量估算
function buildDiagnosticsText({ verdict, healthProbe, pageProbe, speedProbe, online, networkType, connectionQuality, userAgent, checkedAt })
```

- [ ] **Step 1: 写失败测试** `tests/connectivity-core.test.cjs`：
  - 判定矩阵 8 行：`offline` / `reachable` / `reachable_slow`（测速慢/超时）/ `network_timeout` / `network_failed` / `page_timeout` / `page_failed` / `unsupported` 的 code/level/title/summary/actions/rows 符合 spec §4.2；`rows` 固定结构 4 行 `[{key,label,state}]`（含 `speed` 下载测速）；主文案不含 `CORS`、`nginx`、`no-cors`、`opaque`、`/health` 等内部词。
  - 兜底：`online=false` 优先于缺 fetch（offline）；health=reachable + page 缺失/skipped/未知 → `page_failed`；未知 health 状态按 failed 处理；任何输入不抛错/不返回 undefined。
  - `buildDiagnosticsText` 的文案含「检测时入口可达」表述（page_* 不得写死“绝对不是网络问题”）。
  - `online === false`：fetch 调用 0 次，verdict `offline`，pageProbe skipped。
  - 两级探测顺序/URL：fetch 调用 1 为 `https://chat.withyou.net.cn/health?wy_check=...`，resolve opaque 后调用 2 为 `https://chat.withyou.net.cn/?wy_check=...`；两次 nonce 不同。
  - 两个 fetch 都 resolve opaque（含模拟 status=0/404/503 形状的 opaque）→ 两级 `reachable`、verdict `reachable`（不依赖 status/body）。
  - 探测1 resolve + 探测2 挂起直到 signal abort → `page_timeout`（短 `timeoutMs` 如 20ms）；探测1 resolve + 探测2 reject TypeError → `page_failed`。
  - 探测1挂起直到 abort → `network_timeout`，fetch 只调 1 次（探测2 skipped）；探测1 reject TypeError → `network_failed`，fetch 只调 1 次。
  - fetch options 校验：`mode:"no-cors"`、`cache:"no-store"`、`credentials:"omit"`、`referrerPolicy:"no-referrer"`、`redirect:"follow"`；fake response 的 `status`/`text`/`json` getter 若被访问即抛错，验证 core 不读响应。
  - `fetchImpl` 缺失或无 `AbortControllerImpl` → `unsupported`，不发请求、不抛异常。
  - 重复调用 `runConnectivityCheck` 独立返回；测试进程正常退出（无悬挂 timer）。
  - `describeNetwork`：wifi/ethernet/cellular 等映射中文；桌面 Chrome 只有 `effectiveType:"4g"`、无 `type` → 网络类型=无法识别（浏览器未提供）、连接质量=较快；不得把 effectiveType 当网络类型。
  - `buildDiagnosticsText`：含时间、两个固定地址、两级结果/耗时、下载测速结果/档位、设备在线、说明、网络类型、连接质量估算、测速说明；不含 query/`cookie`/IP/账号；无 type 时不得出现「网络类型: 4g」；offline/unsupported 也能生成。
  - 下载测速：`classifySpeed` 阈值边界；首次 fast/normal 不复测；首次慢复测取较快；两次都慢/超时才 `reachable_slow`；两次都 failed 保持 `reachable` + speed 行 warn；入口/页面不可达或未提供 `imageLoader` 时 skipped；超时调用 cancel。
- [ ] **Step 2: 跑测试确认失败** `node --test tests/connectivity-core.test.cjs`
- [ ] **Step 3: 实现 core**
  - 顺序：`online===false` → offline 不请求；缺 fetch/AbortController → unsupported；否则 `probe(path)`：AbortController + timer（timeoutMs）→ `fetch(url, opts)`；resolve → reachable；reject 时若 timer 已触发 → timeout，否则 failed；finally 清理 timer；返回 `{ status, elapsedMs }`。
  - 先 probe `/health`；仅 reachable 时再 probe `/`；仅页面 reachable 且提供 `imageLoader` 时测速（`/pwa/icon-512.png?wy_check=...`，5s 超时，慢/失败复测一次取较快）；否则 `{status:"skipped"}`。
  - 每次 URL 带 `wy_check=${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`；不读 response 属性。
  - `classifyConnectivity` 纯函数生成文案/rows（严格按 spec §4.2 边界说明）；`buildDiagnosticsText` 按 spec §4.3 模板。
  - 不访问 `window`/`document`/`navigator`（由调用方传参）。
- [ ] **Step 4: 跑测试通过**
- [ ] **Step 5: commit** `feat(connectivity): 添加纯前端连通性检测核心逻辑与判定测试`

---

## TC2 检测页 `connect.html` + 样式 + DOM 运行器

**Files:**
- Create: `connect.html`
- Create: `assets/connectivity.js`
- Create: `assets/connectivity.css`
- （如需仅极少量全局微调可改 `assets/withyou.css`，优先独立样式文件）

**页面元素（spec §4.3）:**
- 品牌头部（logo + 返回首页 + 打开 WithYou）；标题「连接检测」；范围/隐私说明；状态区 `role="status" aria-live="polite"`。
- 检测行 4 项：设备网络（检查中/在线/离线）、WithYou 入口（检测中…/可连接/连接超时/连接失败/未检测）、WithYou 页面（检测中…/已响应/响应超时/请求失败/未检测）、下载测速（等待中…/较快/正常/偏慢/很慢/测速超时/测速失败/未检测）。
- 结论卡：标题、说明、建议 `<ul>`、按钮：重新检测、复制诊断信息、打开 WithYou、返回首页。
- `<details>` 技术细节：时间、三个固定地址（`https://chat.withyou.net.cn/health`、`https://chat.withyou.net.cn/`、`https://chat.withyou.net.cn/pwa/icon-512.png`，不显示随机 query）、两级结果+耗时、下载测速结果/耗时/档位、判定 code、`navigator.onLine`、**网络类型（仅 `connection.type`，没有就显示无法识别）**、**连接质量估算（`effectiveType` 单独字段，标注浏览器估算不代表网络制式）**、UA、固定说明「no-cors 不暴露状态码/正文，不代表服务健康或账号状态；下载测速只反映本次约 24KB 小图下载速度，不代表完整带宽或网络制式」。
- `<noscript>` 提示启用 JS；脚本 `defer`；无第三方资源/字体/Three.js。

- [ ] **Step 1: 实现页面与样式**
  - 复用 `withyou.css` 变量（`--paper/--ink/--accent/--muted/--line` 等）与系统字体；`assets/connectivity.css` 写诊断页布局（卡片、状态行、结论、按钮、details、移动端单列）；无新网页字体、尊重 `prefers-reduced-motion`。
  - 390px 视口不横向溢出；键盘焦点可见；状态不只靠颜色（文字+标记）。
- [ ] **Step 2: 实现 `assets/connectivity.js`**
  - 读 `navigator.onLine`、调用 `WithYouConnectivityCore.runConnectivityCheck`（注入 `window.fetch.bind(window)`、`Image` 加载器、`AbortController` 等）；用 `buildDiagnosticsText` 填 details/复制，只调用 core 不重复判定逻辑。
  - 页面加载后自动执行一次（用户主动进入检测页）；进行中禁用「重新检测」；完成后可重复检测并刷新三行/结论/details。
  - 复制：`navigator.clipboard?.writeText` 可用时用；失败/为空回退临时 textarea + `document.execCommand("copy")`；提示「已复制」/「复制失败，请手动选择文本」；动态渲染用 `textContent`，不用 `innerHTML`。
  - 旧浏览器缺 fetch/AbortController 时走 `unsupported` 提示，不抛未捕获错误。
  - 行状态映射：offline→设备离线/入口、页面、测速未检测；network_*→入口失败或超时、页面与测速未检测；page_*→入口可连接、页面失败或超时、测速未检测；reachable→在线/可连接/已响应/测速较快或正常（failed 时测速行 warn「测速失败」）；reachable_slow→前三项 ok、测速 warn（偏慢/很慢/测速超时）；unsupported→行显示未检测/提示换浏览器。
- [ ] **Step 3: 本地静态预览** `python3 -m http.server 8000` → `http://127.0.0.1:8000/connect.html`：无 console 错误；真实网络下应显示 reachable（no-cors 不依赖 Origin）；断网/阻止 chat 请求时显示 network_timeout/network_failed；页面只请求本站与两个 chat 探测地址；复制/重测正常。
- [ ] **Step 4: 检查 spec §4.3/§5.3 无障碍与移动端项**（390px、键盘、reduced-motion、noscript、clipboard 回退）。
- [ ] **Step 5: commit** `feat(connectivity): 添加连接检测页与诊断交互`

---

## TC3 首页检测入口

**Files:**
- Modify: `index.html`

- [ ] hero `.hero-actions` 下/旁增加小号链接「打不开 WithYou？检测连接」→ `connect.html`（不改主按钮文案/行为/`target`）。
- [ ] final CTA `.cta-note` 附近增加同等入口链接。
- [ ] footer `.footer-links` 增加「连接检测」链接。
- [ ] 确认首页不新增脚本/探测请求；桌面与移动视口布局无回归。
- [ ] commit `feat(site): 首页增加连接检测入口`

---

## TC4 真机验收 + 记录

**Files:**
- Modify: 本 tasks（追加验收记录）

- [ ] **Step 1: 自动化** `node --test tests/connectivity-core.test.cjs`；记录真实输出摘要。
- [ ] **Step 2: 验收边界** `git diff --stat` 确认无任何服务器/nginx/DEEIX 文件改动；全程未执行修改 hk-ser 的命令。
- [ ] **Step 3: 部署后真机（GitHub Pages 上线后）**
  - 真实浏览器打开 `https://www.withyou.net.cn/connect.html`：自动检测完成 ≤ 9s（正常 <1s）；设备=在线、入口=可连接、页面=已响应；结论=reachable 且含「不代表页面资源完整加载/服务状态/账号正常」；details/复制格式正确且无 query/cookie/IP；重新检测可用；无 console error；请求仅本站静态 + 两个 chat 探测地址；无第三方请求。
  - 桌面 + 390px 移动视口截图/检查无横向溢出；键盘可操作；reduced-motion 检查。
  - 模拟失败至少两种：浏览器离线 → offline 文案；CDP 断网/阻止 `chat.withyou.net.cn` → network_timeout/network_failed 文案与建议正确；复制回退路径可用（`navigator.clipboard` 不可用时）。
  - 首页三处入口可见且跳转 `connect.html`；首页无新增请求、布局无回归。
- [ ] **Step 4: 记录验收摘要到本 tasks**（命令真实输出、浏览器结果、截图路径（`.tmp/` 不提交或说明）、时间戳）。
- [ ] **Step 5: commit** `docs(tasks): 记录连接检测验收结果`

---

## 自检清单

- 覆盖 spec：纯前端两级 no-cors 探测（`/health` → `/`，各 4.5s 超时，探测1失败跳过探测2）+ 页面可达后的下载测速（约 24KB 固定图，5s 超时，偏慢自动复测取较快）、abort 区分 timeout/failed、offline/unsupported、8 类判定文案（不夸大）、details/复制诊断、隐私零上报、首页三处入口、无第三方依赖。
- 硬边界：**零服务器/nginx/DEEIX 改动**；页面运行时只请求本站静态文件与 `https://chat.withyou.net.cn/health?...`、`https://chat.withyou.net.cn/...` 各一次/轮 + 页面可达后 `https://chat.withyou.net.cn/pwa/icon-512.png?...` 1 次（偏慢时最多 2 次）；主文案不得出现「服务正常」「DNS 被污染」等断言或内部术语。
- 已知限制（spec 已写入）：纯前端 no-cors 无法读取状态码/响应体，因此不能检测维护 503/应用 502/认证页/账号，也不能保证页面资源完整加载；reachable 只表示浏览器收到入口与页面响应。


---

## TC4 验收记录（真实执行，2026-12-28）

- 自动化：`node --test tests/connectivity-core.test.cjs` → `tests 19 / pass 19 / fail 0`（含 classifySpeed 阈值、测速顺序/复测/超时/失败、diagnostics）。
- 部署：GitHub Pages run `52290594965` success；`https://www.withyou.net.cn/connect.html` 200。
- 生产真机（Playwright Chrome，`https://www.withyou.net.cn/connect.html`）：
  - 桌面：标题「可以连到 WithYou」，用时 1.7 秒；四行 `device=ok 在线 / entry=ok 可连接 623ms / page=ok 已响应 328ms / speed=ok 正常 764ms`；chat 请求仅 `/health`、`/`、`/pwa/icon-512.png` 各 1 次；无第三方请求、无 console error；`details` 展示 `loaded (764ms) 正常`。
  - 移动端 390px：`scrollWidth - innerWidth = 0`，标题/四行正常（speed 较快）。
  - 首页：`a[href="connect.html"]` 3 个；无 chat 请求、无第三方请求。
- 本地边界场景（Playwright Chrome，localhost:8765）：离线 → 三/四行未检测、零 chat 请求；阻断 chat 域 → `连不上 WithYou`；CDP 150kbps → `reachable_slow` 偏慢（2 次测速，1485ms，用时 3.9s）；50kbps → 很慢（3987ms，用时 8.9s）；阻断测速图 → 结论仍 reachable、下载测速行 `测速失败`、summary 说明无法判断真实速度；复制诊断内容含时间/地址/入口/页面/下载测速/判定/说明/网络类型/质量估算/测速说明，无 query/cookie/IP。
- 边界：`git diff --stat` 仅官网静态文件（`index.html`、`connect.html`、`assets/*`、`tests/*`、`docs/*`）；全程未修改生产 nginx/DEEIX/服务器。
- 截图：本地 `.tmp/connect-speed-desktop.png`、`.tmp/connect-slow-mobile.png`（不提交）。
