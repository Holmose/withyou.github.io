# 官网浏览器侧连通性检测 spec（纯前端版 v4）

- 日期：2026-12-28（v4：在 v3 两级连通性探测上新增「下载测速」；不改生产 nginx / DEEIX，纯静态站实现）
- 状态：已实现，本地验证通过，待部署后真机验收
- 涉及：仅官网静态站 `~/Documents/Docker/withyou.github.io`
  - 新增 `connect.html`、`assets/connectivity-core.js`、`assets/connectivity.js`、`assets/connectivity.css`、`tests/connectivity-core.test.cjs`
  - 修改 `index.html`（仅入口链接）
- **硬约束：不修改生产 nginx 任何配置、不修改 DEEIX 应用/数据库/CORS 配置、不在服务器落任何文件、不执行任何服务器变更命令。** 检测只用浏览器已有的公开 URL `https://chat.withyou.net.cn/health`、`https://chat.withyou.net.cn/` 与 `https://chat.withyou.net.cn/pwa/icon-512.png`。
- 关联背景：用户反馈很多用户打不开 `https://chat.withyou.net.cn/`，需要官网提供入口，让用户用**自己的浏览器网络**检测到该环境的连通性。

## 1. 生产现状（2026-12-28 实测）

- 官网：`https://www.withyou.net.cn/` 为 GitHub Pages（A 记录 `185.199.108-110.153`）；单页静态站，无构建步骤，纯静态资源。
- 产品：`https://chat.withyou.net.cn/` 解析到 `154.89.149.150`；nginx 443 反向代理 `deeix_backend`：
  - `GET /health`：nginx 直接返回 `200 ok`（已存在，3 字节，无 CORS 响应头，access_log off）；不触达应用，维护/应用故障时通常仍 200。
  - `GET /`：应用首页 HTML（约 16KB），走 nginx → `deeix_backend`；维护时 nginx 返回 503 维护页；应用容器故障时 nginx 返回 502；应用hang 时受 nginx `proxy_read_timeout 300s` 影响可能很慢。
- 跨域限制实测：DEEIX API 对 `Origin: https://www.withyou.net.cn` 返回 403（app CORS 白名单只有 `https://chat.withyou.net.cn`）；`/health` 无 CORS 头，从官网用 `mode:"cors"` 的 fetch 读取会失败。
- 在**不改服务端**的前提下，浏览器唯一可靠的跨域探测方式：`fetch(url, { mode: "no-cors" })`：
  - 只要 DNS、TCP、TLS、HTTP 响应成功就会 resolve（opaque 响应，**读不到状态码/响应体**；HTTP 200/403/404/502/503 都算收到响应，无法区分维护页/应用故障/认证页）；
  - 只有网络/DNS/TLS/连接失败或超时才 reject；
  - 不能用 `<script>`/`<img>`/iframe 等技巧探测状态（MIME/类型/安全头不一致且脆弱）。
- 实测（2026-12-28，headless Chrome 从 `https://www.withyou.net.cn/` 发起）：`mode:"no-cors"` fetch `/health`、`/`、`/api/v1/version` 均成功 resolve 为 `{type:"opaque", status:0}`，耗时约 320-420ms；无 ORB/CORP 阻断。
- `GET /pwa/icon-512.png`：稳定静态 PNG，`200 image/png`，`23631` 字节（约 24KB，未压缩传输，无 gzip 收益），可作浏览器下载测速载荷；`/pwa/icon-192.png` 同类 6307 字节。（未知路径会回退返回首页 HTML，所以测速图 load 失败按 `failed` 处理，不夸大。）
- 官网无任何连通性检测入口；用户点击「进入 WithYou」失败后只能看到浏览器错误页。

## 2. 第一性原理

1. **必须由用户浏览器发起探测**：只有客户端侧请求经过用户的 DNS、出口网络、代理/VPN、TLS 握手与浏览器扩展，才能复现用户真实链路；服务器侧拨测反映机房网络，不能替代。
2. **「打不开」是两个不同事实，必须分别测**：
   - 浏览器能不能到达 **WithYou 入口（网络链路）** → 探测 `/health`（nginx 静态、不会因应用故障而变慢）；
   - 打开 **WithYou 页面本身** 能不能收到响应 → 探测 `/`（用户真正点击的 URL，走代理到应用）。
   只测 `/health` 会把「应用 hang/页面请求失败」误认为「你的网络一切正常」；只测 `/` 会把「应用卡顿超时」误报成「你的网络连不上」。两级探测可区分「入口不可达」与「入口可达但页面响应超时/失败（偏服务端或本地拦截）」。
3. **不改服务端带来的硬边界（必须诚实）**：
   - 可观测：离线（`navigator.onLine`）、探测 resolve（收到 HTTP 响应）、超时（达到超时阈值）、快速失败（request reject）、耗时、图片完整下载耗时（`Image.onload` 在响应体接收并解码完成后触发）；
   - 不可观测：HTTP 状态码、响应体、维护 503、应用 502、认证页/代理改写、证书/DNS 具体错误原因、精确带宽/上传速度/丢包；
   - 测速只能是「同一 origin 下载 1 张约 24KB 固定图的耗时档位」：不可换算为可靠 Mbps，不能说成「网速测试仪」或完整带宽；命中慢/超时/失败才说明问题，且给出复测与网络切换建议；
   - 因此检测结论只能到「网络/响应层」，不能宣称「应用服务正常」「账号可登录」；页面必须写清边界，不误导用户。
4. **结果保守、可行动**：
   - 官网页面能从 GitHub Pages 加载，说明设备至少能访问 GitHub Pages；结合 `navigator.onLine` 可提示问题集中在 chat 域名/链路，但不武断断言 DNS/TLS/运营商根因；
   - 失败给「切换网络 / 关 VPN 代理 / 换浏览器 / 改 DNS / 稍后重试 / 发诊断信息」等可行动步骤；
   - 入口可达但页面超时/失败 → 明确「更可能是服务端或本地拦截，不是你的网络到不了入口」，不让用户白折腾网络。
5. **最小探测面与预算**：
   - 探测 1：`GET https://chat.withyou.net.cn/health?wy_check=<nonce>`（3 字节，nginx 静态，`fetch no-cors`）
   - 探测 2：`GET https://chat.withyou.net.cn/?wy_check=<nonce>`（用户实际访问的页面；只有探测 1 成功才执行，`fetch no-cors`）
   - 探测 3（下载测速）：加载 `https://chat.withyou.net.cn/pwa/icon-512.png?wy_check=<nonce>`（约 24KB，`new Image()`，`onload` 计时代表完整下载+解码完成；只有探测 2 成功才执行）
     - 阈值：`≤500ms` 较快（fast） / `≤1200ms` 正常（normal） / `≤3000ms` 偏慢（slow） / `>3000ms` 很慢（very_slow）；超时 **5 秒**。
     - 抗误报：第一次若为 fast/normal 则结束；若 slow/very_slow/timeout/failed 则**自动复测一次**（新 nonce），两次中取较快的 successful 结果；两次都慢/都超时才判慢，两次都失败才判 `failed`（`failed` 不判慢、只提示无法判断速度）。
     - 预算：健康探测 1 超时/失败跳过后续（最坏 4.5s）；页面探测超时/失败不做测速（最坏 9s）；页面可达后测速 1 次约 0.2-1s，慢网复测最坏 2×5s，整体最坏约 14.5s（页面文案「通常几秒内完成，慢网可能更久」）。
6. **零打扰与隐私**：只在用户主动打开的独立检测页触发；只请求 `chat.withyou.net.cn`；`fetch` 用 `credentials:"omit"`、`referrerPolicy:"no-referrer"`、`cache:"no-store"`、随机 query 防缓存；测速图用 `referrerPolicy="no-referrer"` + 随机 query；不上传任何结果到服务器/第三方；首页不新增任何网络请求。

## 3. 目标 / 非目标

**目标**

- 官网增加可发现的检测入口 + 独立检测页 `https://www.withyou.net.cn/connect.html`（可分享给报障用户）。
- 检测页自动在用户浏览器发起两级真实探测（≤9s），展示：
  - 设备网络（在线/离线）
  - WithYou 入口（`/health`）：可连接 / 连接超时 / 连接失败 / 未检测
  - WithYou 页面（`/`）：已响应 / 响应超时 / 请求失败 / 未检测
  - 下载测速（`/pwa/icon-512.png` 约 24KB）：较快 / 正常 / 偏慢 / 很慢 / 测速超时 / 测速失败 / 未检测
  - 总体结论 + 可执行排查建议 + 可展开技术细节 + 可复制诊断信息；能连上但下载速度偏慢/很慢/测速超时 → 单独给出 `reachable_slow` 警告结论与排查建议（避免「能连上但网太慢」被报成正常）
- 如实说明局限：检测只覆盖浏览器到入口/页面的网络响应层，不能判断维护/故障详情、页面资源完整加载或账号问题。
- 页面完全静态、无第三方依赖、无新字体、复用现有视觉体系；移动端与无障碍可用。

**非目标**

- **不改生产 nginx / DEEIX / 数据库 / 任何服务器配置**；不新增接口、不加响应头、不写服务器文件。后续若允许服务端配合，可升级为状态码级检测（本轮不做）。
- 不读取 HTTP 状态码/响应体、不区分维护 503/应用 502/认证页。
- 不做完整带宽测速/Mbps 展示/上传测速/多节点测速、不做第三方 DoH/ping、不做服务器侧拨测/持续监控告警；下载测速仅用一张固定小图作单次下载耗时估算。
- 不自动上传诊断结果、不自动弹窗、不自动跳转或改变「进入 WithYou」主按钮行为。
- 不诊断账号/登录/密码问题；不自动清缓存/改代理。

## 4. 探测设计（浏览器侧，纯前端）

### 4.1 探测流程

常量：`CHAT_ORIGIN = "https://chat.withyou.net.cn"`，`HEALTH_PATH = "/health"`，`PAGE_PATH = "/"`，`SPEED_PATH = "/pwa/icon-512.png"`；`/health` 与 `/` 每次探测超时 `4500ms`（浏览器 `AbortController`）；下载测速超时 `5000ms`。

1. **设备状态**：读 `navigator.onLine`（仅 `=== false` 视为离线；`undefined` 按在线处理）。离线 → 不发请求，verdict `offline`。
2. **探测 1：入口 `GET /health?wy_check=<nonce>`**
   ```
   fetch(url, { mode: "no-cors", cache: "no-store", credentials: "omit",
                referrerPolicy: "no-referrer", redirect: "follow", signal })
   ```
   - resolve（opaque 响应，无论内部 HTTP 状态码）→ `healthProbe.status = "reachable"`。
   - reject 且是我们自己的定时器先触发 Abort → `"timeout"`。
   - 其他 reject → `"failed"`（记录耗时；不区分具体错误）。
3. **探测 2：页面 `GET /?wy_check=<nonce>`**（**仅当探测 1 为 reachable**；否则 `pageProbe.status = "skipped"`）
   - 同样的 fetch options（同样 4.5s 超时、新的随机 query）。
   - resolve → `"reachable"`；超时 abort → `"timeout"`；其他 reject → `"failed"`。
4. 不读取 `response.status` / `body` / `headers`（opaque 不可读，代码也不尝试）；任何 resolve 均视为收到 HTTP 响应。
5. **探测 3：下载测速**（**仅当探测 2 为 reachable**；否则 `speedProbe.status = "skipped"`）
   - `new Image()` 加载 `SPEED_PATH + "?wy_check=<nonce>"`（`referrerPolicy="no-referrer"`）；`onload` 时用 `performance.now()/now()` 算完整下载耗时；`onerror` → failed；5 秒超时触发 `cancel()` 清 handler 并置 `src=""`。
   - `classifySpeed(elapsedMs)`：`≤500ms` fast（较快）、`≤1200ms` normal（正常）、`≤3000ms` slow（偏慢）、`>3000ms` very_slow（很慢）。
   - 首次 loaded 且 fast/normal → 直接采用；否则复测一次（新 nonce）：任一次 loaded 取较快者；都未 loaded 时 timeout 优先于 failed。
   - `speedProbe` 形状：`{ status: "loaded"|"timeout"|"failed"|"skipped", elapsedMs?, level?: "fast"|"normal"|"slow"|"very_slow", label? }`。
6. **不支持的环境**：`typeof fetchImpl !== "function"` 或缺少 AbortController → verdict `unsupported`，不发请求（不抛异常）；有 fetch 但无 `Image` 时跳过测速（`speedProbe.status="skipped"`），仍输出连通性结论。
7. **重测**：点击「重新检测」重新执行完整流程；进行中禁用按钮，避免并发重复探测。
8. 所有请求不传自定义请求头（避免 preflight；no-cors 本身也受限）。

### 4.2 判定结果与文案（纯函数 `classifyConnectivity`）

返回 `{ code, level: "ok"|"warn"|"error", title, summary, actions[], rows[] }`；主文案不得出现 CORS/nginx/health/opaque 等内部术语（技术细节仅放 `<details>`）。

| `code` | 触发条件 | 标题 | 说明 | 建议要点 |
|---|---|---|---|---|
| `offline` | `online === false` | 当前设备处于离线状态 | 浏览器显示当前没有网络连接，无法发起检测。 | 打开 Wi-Fi 或移动数据后点击「重新检测」 |
| `reachable` | 探测1 reachable + 探测2 reachable + 测速 loaded(fast/normal) 或 failed 或 skipped | 可以连到 WithYou | 你的浏览器已收到 WithYou 入口和页面的响应；测速 loaded 时补充「下载约 24KB 测试图片用时 Xms（较快/正常），下载速度正常」；failed 时补充「下载测试图片未完成，无法判断真实速度（可能受浏览器插件或代理影响）」；skipped 时用原两行说明。始终说明这只代表网络链路可达，不代表页面资源全部加载成功、服务状态或账号正常。 | 打开 WithYou 重试；用无痕窗口或换浏览器/关拦截插件；稍后再试；仍不行复制诊断信息发 `holmose@qq.com` |
| `reachable_slow` | 探测1/2 reachable + 测速 loaded(slow/very_slow) 或 timeout（两次尝试取较快后仍慢/两次都超时） | 可以连到 WithYou，但连接较慢 | 入口和页面都能连上，但下载约 24KB 测试图片用时 Xms（偏慢/很慢）或 N 秒内未完成；可能是当前网络带宽很低，或图片请求被代理/插件拦截。补充边界：这只是单次下载估算，不代表完整带宽或服务状态。 | 切换 Wi-Fi ↔ 4G/5G、靠近路由器/避开高峰；关 VPN/代理/加速器；关闭占带宽的下载/视频；仍很慢复制诊断信息发客服 |
| `network_timeout` | 探测1 timeout（探测2 skipped） | 连接 WithYou 超时 | 浏览器在 4.5 秒内没有收到 WithYou 入口的响应。可能是当前网络到该线路不稳定，或受到代理/VPN/网络环境限制；若稍后能打开，多为当前网络较慢。 | 切换 Wi-Fi ↔ 4G/5G；关闭 VPN/代理/加速器后重测；稍后重试；换浏览器重测；复制诊断信息发客服 |
| `network_failed` | 探测1 failed（探测2 skipped） | 连不上 WithYou | 浏览器向 WithYou 入口发起请求失败。具体原因浏览器出于安全不提供，常见可能是 DNS 解析失败、HTTPS 证书/系统时间异常、代理/VPN 拦截或当前网络限制。 | 切换网络；关闭 VPN/代理/加速器；检查系统时间/证书提示；改 DNS（223.5.5.5 / 119.29.29.29）；关拦截插件/换浏览器重测；复制诊断信息发客服 |
| `page_timeout` | 探测1 reachable + 探测2 timeout | 入口可以连接，但页面响应超时 | 检测时浏览器能收到 WithYou 入口的响应，但打开首页在 4.5 秒内没有响应。更可能是服务端页面暂时卡顿，或本地代理/插件影响；检测时你的网络可以到达入口。 | 稍后点击「重新检测」或直接重试打开；用无痕窗口/关插件再试；持续如此把诊断信息发客服 |
| `page_failed` | 探测1 reachable + 探测2 failed | 入口可以连接，但页面请求失败 | 检测时浏览器能收到 WithYou 入口的响应，但打开首页的请求失败。更可能是服务端页面/中间代理异常，或浏览器拦截；检测时你的网络可以到达入口。 | 稍后重试；用无痕窗口/关拦截插件/换浏览器；持续如此把诊断信息发客服 |
| `unsupported` | 缺少 fetch/AbortController（`online !== false`） | 当前浏览器无法运行检测 | 浏览器版本过旧或环境受限，无法发起检测请求。 | 换用最新版 Chrome / Safari / Edge 打开本页；或直接尝试打开 WithYou |

- 判定优先级：`online === false` 最高（`offline`），其次 `unsupported`，再按上表两级结果；仅当入口+页面均 `reachable` 时才看 `speedProbe`；`speedProbe` 缺失/未知/skipped 时保持 `reachable` 不报错；`failed` 不判慢（只把下载测速行标 `warn`，结论保持 `reachable`）。
- **异常组合兜底**：`healthProbe.status === "reachable"` 且 `pageProbe.status` 不是 `reachable`/`timeout`/`failed`（如缺失、`skipped`、未知值）→ 保守落到 `page_failed`；未知 health 状态按 `failed` 处理；`classifyConnectivity` 任何输入都不得返回 undefined/抛错。
- `rows` 固定契约（DOM 与测试共用）：`[{ key: "device"|"entry"|"page"|"speed", label: string, state: "ok"|"warn"|"error"|"idle" }]`；`label` 使用 设备网络 / WithYou 入口 / WithYou 页面 / 下载测速；`state` 对应各 verdict 的行状态（检测中/未检测由 DOM 运行器显示 `idle`）：
  - `reachable`：`ok, ok, ok, (speed loaded→ok / failed→warn / skipped→idle)`
  - `reachable_slow`：`ok, ok, ok, warn`
  - `page_timeout/page_failed`：`ok, ok, error, idle`；`network_*`：`ok, error, idle, idle`；`offline`：`error, idle, idle, idle`；`unsupported`：`ok, idle, idle, idle`
- `reachable` level=`ok`，`reachable_slow` level=`warn`（其余 `warn`/`error`）；不得把 reachable 写成「一切正常」或「服务正常」，也不得把单次测速写成「完整带宽正常」。
- 页面固定说明：「本检测只在你的浏览器本地执行，只请求 `chat.withyou.net.cn`，不上传任何信息。」

### 4.3 页面展示（`connect.html`）

- 独立静态页：品牌头部（返回首页 / 打开 WithYou）→ 标题「连接检测」→ 范围/隐私说明（连通性和下载速度）→ 状态区 `role="status" aria-live="polite"` → 四行检测项 → 结论卡（标题 + 说明 + 建议列表 + 按钮）→ `<details>` 技术细节 → 页脚。
- 检测行（文字状态 + 视觉标记，不只靠颜色；桌面 4 列、≤860px 两列、≤520px 单列）：
  1. **设备网络**：在线 / 离线（检测中「检查中…」）
  2. **WithYou 入口**：可连接 / 连接超时 / 连接失败 / 未检测（检测中「检测中…」）
  3. **WithYou 页面**：已响应 / 响应超时 / 请求失败 / 未检测（检测中「检测中…」）
  4. **下载测速**：较快 / 正常 / 偏慢 / 很慢 / 测速超时 / 测速失败 / 未检测（检测中「等待中…」；明细 `chat.withyou.net.cn/pwa/icon-512.png · 约 24KB · Xms`）
- 结论卡按钮：`重新检测`、`复制诊断信息`、`打开 WithYou`（新窗口 `rel="noopener noreferrer"`）、`返回首页`。
- 技术细节 `<details>` 字段：
  - 时间戳（本地 ISO 时间）
  - 检测地址：`https://chat.withyou.net.cn/health`、`https://chat.withyou.net.cn/`、`https://chat.withyou.net.cn/pwa/icon-512.png`（固定展示，不含随机 query）
  - 入口结果 + 耗时 ms；页面结果 + 耗时 ms；下载测速结果 + 耗时 ms + 档位
  - 判定 code
  - `navigator.onLine`
  - **网络类型**：只取 `navigator.connection.type`（如 `wifi`→Wi-Fi、`ethernet`→有线网络、`cellular`→蜂窝移动网络；浏览器未提供时显示「无法识别（浏览器未提供）」，**不得用 `effectiveType` 冒充网络类型**）
  - **连接质量估算**：`navigator.connection.effectiveType` 仅作单独字段展示（`4g`→较快、`3g`→一般、`2g`→较慢、`slow-2g`→很慢；标注「浏览器估算，不代表网络制式」；不存在时「未知」）
  - `navigator.userAgent`
  - 固定说明：「跨域 no-cors 响应不暴露 HTTP 状态码与正文；结果只代表浏览器是否能收到响应，不代表应用服务健康或账号状态。下载测速通过加载约 24KB 的测试图片计时（偏慢或失败时自动复测一次，取较快结果），只反映本次下载速度，不代表完整带宽或网络制式。网络类型由浏览器提供（未提供时显示无法识别）；连接质量是浏览器的估算档位，不代表 Wi-Fi/有线/蜂窝等网络制式。」
- 复制诊断文本模板（纯文本，无 query/随机数/cookie/IP/账号）：
  ```
  WithYou 连接检测
  时间: 2026-12-28T20:00:00+08:00
  检测地址: https://chat.withyou.net.cn/health / https://chat.withyou.net.cn/
  设备在线: true
  入口: reachable (86ms)
  页面: reachable (142ms)
  下载测速: loaded (300ms) 较快
  判定: reachable
  说明: 仅测试浏览器到入口/页面/测速图片的网络响应，不含状态码/响应体，不代表服务健康或账号状态
  网络类型: 无法识别（浏览器未提供）
  连接质量估算: 较快（浏览器估算，不代表网络制式）
  测速说明: 下载约 24KB 测试图片估算，不代表完整带宽
  UA: ...
  ```
  `navigator.clipboard` 判空且可用时用 `writeText`；失败/不可用回退临时 `<textarea>` + `document.execCommand("copy")`（覆盖微信内核）；提示「已复制」/「复制失败，请手动选择文本」。动态内容一律 `textContent`，不用 `innerHTML`。
- 无障碍/兼容：
  - 状态区 `role="status"`/`aria-live="polite"`；按钮键盘可操作、延续站点 `:focus-visible`；
  - 调色板沿用 `withyou.css`（`--paper #f5f7f4`、`--ink #141a17`、`--accent #2f6b53`、`--muted #7b877f`）；
  - `prefers-reduced-motion` 无过渡动画；
  - 移动端单列、390px 视口无横向滚动；标准 fetch/AbortController；
  - 复用 `assets/withyou.css` 变量与基础样式，新增 `assets/connectivity.css`；不加载 Three.js/星图/字体分片/第三方脚本；脚本 `defer`；`<noscript>` 提示启用 JavaScript；`<title>连接检测 · WithYou</title>`。

### 4.4 首页入口（`index.html`）

- hero `.hero-actions` 下/旁增加小号链接「打不开 WithYou？检测连接」→ `connect.html`（不改主按钮文案/行为/`target`）。
- final CTA `.cta-note` 附近增加同等入口链接。
- footer `.footer-links` 增加「连接检测」→ `connect.html`。
- 首页加载不新增脚本、不新增探测请求（只加链接与极少量样式）。

### 4.5 代码结构（可测试）

- `assets/connectivity-core.js`：纯逻辑，UMD（浏览器全局 `WithYouConnectivityCore` + Node `module.exports`），**无 DOM 访问**。
  ```js
  // probe: { status: "reachable"|"timeout"|"failed"|"skipped", elapsedMs?: number }
  // speedProbe: { status: "loaded"|"timeout"|"failed"|"skipped", elapsedMs?: number, level?: "fast"|"normal"|"slow"|"very_slow", label?: string }
  // verdict: { code, level: "ok"|"warn"|"error", title, summary, actions: string[], rows: [...] }
  function runConnectivityCheck({
    online,                    // boolean
    fetchImpl,                 // fetch 兼容函数（缺失 → unsupported）
    imageLoader,               // (url) => Promise（可带 .cancel()）；缺失 → 跳过测速
    chatOrigin = "https://chat.withyou.net.cn",
    healthPath = "/health",
    pagePath = "/",
    speedPath = "/pwa/icon-512.png",
    timeoutMs = 4500,
    speedTimeoutMs = 5000,
    now = () => Date.now(),
    setTimeoutImpl = setTimeout,
    clearTimeoutImpl = clearTimeout,
    AbortControllerImpl = AbortController,
  }); // -> Promise<{ online, healthProbe, pageProbe, speedProbe, verdict, checkedAt }>
  function classifyConnectivity({ online, healthProbe, pageProbe, speedProbe }); // 纯函数 -> verdict
  function classifySpeed(elapsedMs); // -> { level, label }（≤500 fast/较快 ≤1200 normal/正常 ≤3000 slow/偏慢 >3000 very_slow/很慢）
  function formatSpeed(speedProbe); // -> "loaded (300ms) 较快" / "timeout (5000ms)" / ...
  function describeNetwork({ type, effectiveType }); // -> { type, typeLabel, effectiveType, qualityLabel, hasType }
  function buildDiagnosticsText({ verdict, healthProbe, pageProbe, speedProbe, online, networkType, connectionQuality, userAgent, checkedAt }); // 纯文本
  ```
  - core 自己创建 AbortController、定时 abort、清理 timer；对 fake fetch 传 `{ signal }`，测试可监听 abort 触发 reject。
  - fetch options 固定：`{ mode: "no-cors", cache: "no-store", credentials: "omit", referrerPolicy: "no-referrer", redirect: "follow", signal }`。
  - 探测 1 非 reachable 时不再调用 fetch，pageProbe 为 `{ status: "skipped" }`；探测 2 同样用新 nonce。
- `assets/connectivity.js`：DOM 绑定/自动运行/按钮事件/剪贴板/渲染；只调用 core，不重复判定逻辑。
- Node 测试 `tests/connectivity-core.test.cjs`（`node:test` + `node:assert/strict`，无新依赖，`node --test` 运行）：
  1. 判定矩阵 8 行全覆：offline / reachable / reachable_slow（慢/超时）/ network_timeout / network_failed / page_timeout / page_failed / unsupported 的 code/level/title/summary/actions/rows 正确；主文案不含 `CORS`、`nginx`、`no-cors`、`opaque`、`health` 等内部词。
  2. `online === false`：fetch 调用 0 次，verdict=offline。
  3. 两级探测调用顺序与 URL：探测1 `GET https://chat.withyou.net.cn/health?` → resolve opaque → 探测2 `GET https://chat.withyou.net.cn/?`；两次 `wy_check` 不同。
  4. 两个 fetch 都 resolve opaque（即使 `{type:"opaque",status:0}` 或模拟 503 形状）→ health/page=reachable，verdict=reachable。
  5. 探测1 resolve + 探测2挂起直到 signal abort → page_timeout（用短 `timeoutMs` 如 20ms）；探测1 resolve + 探测2 reject TypeError → page_failed。
  6. 探测1挂起直到 abort → network_timeout，fetch 只调 1 次（探测2 skipped）；探测1 reject → network_failed，fetch 只调 1 次。
  7. fetch options 校验：`mode/cache/credentials/referrerPolicy/redirect` 符合；不读 response.status/body（fake response 可抛错验证 core 不访问）。
  8. `fetchImpl` 缺失或无 `AbortControllerImpl` → unsupported，不发请求、不抛异常。
  9. 重复调用 `runConnectivityCheck` 独立返回，无共享悬挂状态/timer 泄漏（测试进程正常退出）。
  10. `describeNetwork`：`type` 映射 Wi-Fi/有线网络/蜂窝移动网络等；无 `type` 仅 `effectiveType:"4g"` 时 `typeLabel="无法识别（浏览器未提供）"`、`qualityLabel="较快"`；空/未知输入不抛错。
  11. `buildDiagnosticsText`：含时间、两个固定地址、两级结果/耗时、下载测速结果/档位、设备在线、说明、网络类型、连接质量估算、测速说明；不含 query 随机串/`cookie`/IP/账号；无 type 时不得输出 `网络类型: 4g`；offline/unsupported 也能生成。
  12. `classifySpeed` 阈值边界（0/500→fast、501/1200→normal、1201/3000→slow、3001/NaN→very_slow）；`runSpeedCheck` 顺序在 entry/page 之后只访问 `/pwa/icon-512.png?wy_check=...`；首次 fast/normal 不复测；首次慢则复测取较快；两次都慢才 `reachable_slow`；两次都超时→`reachable_slow` + speed timeout；两次都 failed→`reachable` + speed failed（不判慢、summary 说明无法判断）；入口/页面不可达不触发测速；超时调用 loader.cancel()。

## 5. 验收

### 5.1 静态边界（硬要求）

- `git diff --stat` 仅包含官网静态文件（`index.html`、`connect.html`、`assets/connectivity*`、`assets/withyou.css` 如需、`tests/connectivity-core.test.cjs`、文档）；**没有任何服务器/nginx/DEEIX 文件改动**；实施/验收过程不执行任何修改 hk-ser 的命令（线上页面验证用浏览器访问即可）。
- 页面运行时只请求：本站静态资源 + `https://chat.withyou.net.cn/health?...` 与（失败跳过外的）`https://chat.withyou.net.cn/...` 各 1 次/轮检测 + （页面可达后）`https://chat.withyou.net.cn/pwa/icon-512.png?...` 1 次（偏慢/超时/失败时复测 1 次，最多 2 次）；无第三方请求；首页加载请求数与改动前一致。

### 5.2 自动化

- `node --test tests/connectivity-core.test.cjs` 全绿（覆盖 §4.5 全部用例）。
- 本地静态服务器（`python3 -m http.server`）打开 `connect.html` 无 console error；真实网络下应能显示 reachable（no-cors 不依赖站点 Origin）；断网/阻止请求时按对应 verdict 渲染，不崩溃。

### 5.3 真机（部署后在 `https://www.withyou.net.cn/connect.html`）

- 正常网络：自动检测完成通常几秒内；设备网络=在线；WithYou 入口=可连接；WithYou 页面=已响应；下载测速=较快/正常；结论=reachable 且含「不代表页面资源完整加载/服务状态/账号正常」边界说明；技术细节/复制内容符合模板；无第三方请求；无 console error。
- 测速慢/失败路径（本地已验证，部署后如条件允许复测）：CDP 限速 150kbps → `reachable_slow`（偏慢，测速 2 次取较快）；50kbps → `reachable_slow`（很慢）；阻止 `/pwa/icon-512.png` 两次失败 → 结论仍 `reachable`、下载测速行 `测速失败`、summary 说明无法判断真实速度。
- 移动端 390px 视口：单列、无横向滚动、按钮可点；键盘可操作；`prefers-reduced-motion` 无多余动画。
- 模拟失败（至少两种）：浏览器离线 → offline 文案；CDP 断网/阻止 `chat.withyou.net.cn` 请求 → network_timeout/network_failed 文案与建议正确，诊断文本正常；复制成功/失败回退（`navigator.clipboard` 不可用）可用。
- 首页三处入口可见且跳转 `connect.html`；首页滚动/布局/性能无回归（无新增请求）。

### 5.4 诚实性检查

- 页面主文案不出现「服务正常」「服务器正常」「页面一定打得开」「DNS 被污染」等超出观测能力的断言；不出现内部术语（技术细节除外）。
- 凡显示 reachable，必须同时提示「只说明网络能收到入口/页面响应，不代表服务健康、页面资源加载或账号状态」。

## 6. 风险与回滚

- 风险：用户看到「可以连到 WithYou」但仍打不开维护页/报错会疑惑 → 文案明确区分网络可达 vs 服务/账号状态，并给后续建议（重试/无痕/关插件/联系邮箱）。
- 风险：维护 503 / 应用 502 / 认证页都会被 no-cors resolve 当 reachable（无法读状态码）→ 这是不改服务端的固有限制；用「入口可达 + 页面响应」两层 + 明确边界说明覆盖；不给错误断网结论。
- 风险：下载测速只用单张约 24KB 图片，受首次连接/TLS/抖动/代理影响，无法代表完整带宽；用固定阈值档位 + 偏慢自动复测取较快 + 「不代表完整带宽」边界文案防夸大；测速图片路径被拦截时按 failed 提示不判慢。
- 风险：入口 `/health` 正常但页面 `/` 超时/失败 → 单独 `page_timeout`/`page_failed` 结论，不误判为用户网络连不上。
- 风险：超时 vs 快速失败只是提示，不应当作诊断结论 → 用「可能」措辞。
- 回滚：官网改动为独立文件 + 首页三个链接，`git revert` 对应提交并重新部署即可；无服务端变更需回滚。
- 未来升级路径（不在本轮）：若以后允许服务端加只读 CORS 健康端点，可读取状态码/响应体区分维护 503 与应用 502；当前版本不依赖该能力。
