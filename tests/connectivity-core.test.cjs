"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const core = require("../assets/connectivity-core.js");

const INTERNAL_WORDS = /CORS|nginx|no-cors|opaque|\/health/i;

function opaqueResponse() {
  return new Proxy(
    {},
    {
      get(_target, prop) {
        if (prop === "then") return undefined;
        throw new Error("core should not read response." + String(prop));
      },
    },
  );
}

function textOf(verdict) {
  return [verdict.title, verdict.summary, ...verdict.actions].join("\n");
}

test("classifyConnectivity 判定矩阵 8 行与 rows 契约", () => {
  const slowInput = {
    online: true,
    healthProbe: { status: "reachable" },
    pageProbe: { status: "reachable" },
    speedProbe: { status: "loaded", elapsedMs: 1800 },
  };
  const cases = [
    {
      name: "offline",
      input: { online: false, healthProbe: { status: "skipped" }, pageProbe: { status: "skipped" } },
      code: "offline",
      level: "error",
      states: ["error", "idle", "idle", "idle"],
    },
    {
      name: "reachable",
      input: {
        online: true,
        healthProbe: { status: "reachable" },
        pageProbe: { status: "reachable" },
        speedProbe: { status: "loaded", elapsedMs: 300 },
      },
      code: "reachable",
      level: "ok",
      states: ["ok", "ok", "ok", "ok"],
    },
    {
      name: "reachable_slow",
      input: slowInput,
      code: "reachable_slow",
      level: "warn",
      states: ["ok", "ok", "ok", "warn"],
    },
    {
      name: "reachable_slow_timeout",
      input: {
        online: true,
        healthProbe: { status: "reachable" },
        pageProbe: { status: "reachable" },
        speedProbe: { status: "timeout", elapsedMs: 5000 },
      },
      code: "reachable_slow",
      level: "warn",
      states: ["ok", "ok", "ok", "warn"],
    },
    {
      name: "network_timeout",
      input: { online: true, healthProbe: { status: "timeout" }, pageProbe: { status: "skipped" } },
      code: "network_timeout",
      level: "error",
      states: ["ok", "error", "idle", "idle"],
    },
    {
      name: "network_failed",
      input: { online: true, healthProbe: { status: "failed" }, pageProbe: { status: "skipped" } },
      code: "network_failed",
      level: "error",
      states: ["ok", "error", "idle", "idle"],
    },
    {
      name: "page_timeout",
      input: { online: true, healthProbe: { status: "reachable" }, pageProbe: { status: "timeout" } },
      code: "page_timeout",
      level: "warn",
      states: ["ok", "ok", "error", "idle"],
    },
    {
      name: "page_failed",
      input: { online: true, healthProbe: { status: "reachable" }, pageProbe: { status: "failed" } },
      code: "page_failed",
      level: "warn",
      states: ["ok", "ok", "error", "idle"],
    },
  ];

  for (const item of cases) {
    const v = core.classifyConnectivity(item.input);
    assert.equal(v.code, item.code, item.name);
    assert.equal(v.level, item.level, item.name);
    assert.ok(v.title && v.summary && v.actions.length > 0, item.name);
    assert.deepEqual(
      v.rows.map((r) => r.key),
      ["device", "entry", "page", "speed"],
      item.name,
    );
    assert.deepEqual(
      v.rows.map((r) => r.label),
      ["设备网络", "WithYou 入口", "WithYou 页面", "下载测速"],
      item.name,
    );
    assert.deepEqual(
      v.rows.map((r) => r.state),
      item.states,
      item.name,
    );
    assert.equal(INTERNAL_WORDS.test(textOf(v)), false, item.name + " 主文案不得含内部词: " + textOf(v));
  }

  const u = core.classifyConnectivity({ online: true });
  assert.equal(u.code, "network_failed"); // unknown health → failed
  assert.deepEqual(u.rows.map((r) => r.state), ["ok", "error", "idle", "idle"]);

  const unknownPage = core.classifyConnectivity({
    online: true,
    healthProbe: { status: "reachable" },
    pageProbe: { status: "weird" },
  });
  assert.equal(unknownPage.code, "page_failed");

  const skippedPage = core.classifyConnectivity({
    online: true,
    healthProbe: { status: "reachable" },
    pageProbe: { status: "skipped" },
  });
  assert.equal(skippedPage.code, "page_failed");

  assert.equal(core.classifyConnectivity().code, "network_failed");
});

test("reachable 文案含诚实边界，不宣称服务/账号正常", () => {
  for (const speedProbe of [
    undefined,
    { status: "loaded", elapsedMs: 300 },
    { status: "failed" },
  ]) {
    const v = core.classifyConnectivity({
      online: true,
      healthProbe: { status: "reachable" },
      pageProbe: { status: "reachable" },
      speedProbe,
    });
    assert.equal(v.code, "reachable");
    assert.match(v.summary, /不代表页面资源全部加载成功、服务状态或账号正常/);
    assert.match(v.title, /^可以连到 WithYou$/);
    assert.equal(/服务正常|一切正常|DNS 被污染|完整带宽.*正常/.test(textOf(v)), false);
  }

  const slow = core.classifyConnectivity({
    online: true,
    healthProbe: { status: "reachable" },
    pageProbe: { status: "reachable" },
    speedProbe: { status: "loaded", elapsedMs: 2000 },
  });
  assert.equal(slow.code, "reachable_slow");
  assert.match(slow.title, /较慢/);
  assert.match(slow.summary, /2000ms（偏慢）/);
  assert.match(slow.summary, /不代表完整带宽或服务状态/);
});

test("page_timeout/page_failed 文案含「检测时入口可达」而非绝对断言", () => {
  for (const status of ["timeout", "failed"]) {
    const v = core.classifyConnectivity({
      online: true,
      healthProbe: { status: "reachable" },
      pageProbe: { status },
    });
    assert.match(v.summary, /检测时/);
    assert.match(v.summary, /你的网络可以到达入口/);
  }
});

test("offline：不调用 fetch，verdict=offline", async () => {
  let calls = 0;
  const res = await core.runConnectivityCheck({
    online: false,
    fetchImpl: () => {
      calls += 1;
      return Promise.resolve(opaqueResponse());
    },
  });
  assert.equal(calls, 0);
  assert.equal(res.verdict.code, "offline");
  assert.equal(res.healthProbe.status, "skipped");
  assert.equal(res.pageProbe.status, "skipped");
  assert.equal(res.online, false);
});

test("两级探测顺序、URL nonce、fetch options 与不读取 response", async () => {
  const calls = [];
  const fetchImpl = (url, opts) => {
    calls.push({ url, opts });
    return Promise.resolve(opaqueResponse());
  };
  const res = await core.runConnectivityCheck({ online: true, fetchImpl });

  assert.equal(calls.length, 2);
  assert.match(calls[0].url, /^https:\/\/chat\.withyou\.net\.cn\/health\?wy_check=/);
  assert.match(calls[1].url, /^https:\/\/chat\.withyou\.net\.cn\/\?wy_check=/);
  const n1 = new URL(calls[0].url).searchParams.get("wy_check");
  const n2 = new URL(calls[1].url).searchParams.get("wy_check");
  assert.ok(n1 && n2 && n1 !== n2);

  for (const call of calls) {
    assert.equal(call.opts.mode, "no-cors");
    assert.equal(call.opts.cache, "no-store");
    assert.equal(call.opts.credentials, "omit");
    assert.equal(call.opts.referrerPolicy, "no-referrer");
    assert.equal(call.opts.redirect, "follow");
    assert.ok(call.opts.signal);
  }

  assert.equal(res.verdict.code, "reachable");
  assert.equal(res.healthProbe.status, "reachable");
  assert.equal(res.pageProbe.status, "reachable");
  assert.equal(res.speedProbe.status, "skipped");
  assert.equal(typeof res.healthProbe.elapsedMs, "number");
  assert.equal(typeof res.pageProbe.elapsedMs, "number");
  assert.equal(typeof res.checkedAt, "string");
});

test("resolve 任意 opaque（模拟 404/503）仍为 reachable，不依赖 status/body", async () => {
  const fake503 = new Proxy(
    { type: "opaque", status: 0 },
    {
      get(target, prop) {
        if (prop === "then") return undefined;
        if (prop === "type" || prop === "status") return target[prop];
        throw new Error("unexpected response access: " + String(prop));
      },
    },
  );
  const res = await core.runConnectivityCheck({
    online: true,
    fetchImpl: () => Promise.resolve(fake503),
  });
  assert.equal(res.verdict.code, "reachable");
});

test("探测1挂起超时 → network_timeout 且跳过探测2", async () => {
  let calls = 0;
  const hang = (_url, opts) => {
    calls += 1;
    return new Promise((_resolve, reject) => {
      opts.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
    });
  };
  const res = await core.runConnectivityCheck({ online: true, fetchImpl: hang, timeoutMs: 25 });
  assert.equal(calls, 1);
  assert.equal(res.healthProbe.status, "timeout");
  assert.equal(res.pageProbe.status, "skipped");
  assert.equal(res.verdict.code, "network_timeout");
});

test("探测1 reject → network_failed 且跳过探测2", async () => {
  let calls = 0;
  const res = await core.runConnectivityCheck({
    online: true,
    timeoutMs: 100,
    fetchImpl: () => {
      calls += 1;
      return Promise.reject(new TypeError("Failed to fetch"));
    },
  });
  assert.equal(calls, 1);
  assert.equal(res.healthProbe.status, "failed");
  assert.equal(res.pageProbe.status, "skipped");
  assert.equal(res.verdict.code, "network_failed");
});

test("探测1成功 + 探测2挂起超时 → page_timeout", async () => {
  let calls = 0;
  const fetchImpl = (_url, opts) => {
    calls += 1;
    if (calls === 1) return Promise.resolve(opaqueResponse());
    return new Promise((_resolve, reject) => {
      opts.signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })));
    });
  };
  const res = await core.runConnectivityCheck({ online: true, fetchImpl, timeoutMs: 25 });
  assert.equal(calls, 2);
  assert.equal(res.healthProbe.status, "reachable");
  assert.equal(res.pageProbe.status, "timeout");
  assert.equal(res.verdict.code, "page_timeout");
});

test("探测1成功 + 探测2 reject → page_failed", async () => {
  let calls = 0;
  const fetchImpl = () => {
    calls += 1;
    if (calls === 1) return Promise.resolve(opaqueResponse());
    return Promise.reject(new TypeError("Failed to fetch"));
  };
  const res = await core.runConnectivityCheck({ online: true, fetchImpl, timeoutMs: 100 });
  assert.equal(calls, 2);
  assert.equal(res.healthProbe.status, "reachable");
  assert.equal(res.pageProbe.status, "failed");
  assert.equal(res.verdict.code, "page_failed");
});

test("缺少 fetch/AbortController → unsupported，不请求不抛错", async () => {
  const noFetch = await core.runConnectivityCheck({ online: true, fetchImpl: undefined });
  assert.equal(noFetch.verdict.code, "unsupported");
  assert.equal(noFetch.verdict.rows[1].state, "idle");

  let calls = 0;
  const noAbort = await core.runConnectivityCheck({
    online: true,
    fetchImpl: () => {
      calls += 1;
      return Promise.resolve(opaqueResponse());
    },
    AbortControllerImpl: null,
  });
  assert.equal(noAbort.verdict.code, "unsupported");
  assert.equal(calls, 0);
});

test("重复调用互不干扰且无 timer 悬挂", async () => {
  const fetchImpl = () => Promise.resolve(opaqueResponse());
  const [a, b] = await Promise.all([
    core.runConnectivityCheck({ online: true, fetchImpl }),
    core.runConnectivityCheck({ online: true, fetchImpl }),
  ]);
  assert.equal(a.verdict.code, "reachable");
  assert.equal(b.verdict.code, "reachable");
});

test("classifySpeed 阈值与中文档位", () => {
  assert.deepEqual(core.classifySpeed(0), { level: "fast", label: "较快" });
  assert.deepEqual(core.classifySpeed(500), { level: "fast", label: "较快" });
  assert.deepEqual(core.classifySpeed(501), { level: "normal", label: "正常" });
  assert.deepEqual(core.classifySpeed(1200), { level: "normal", label: "正常" });
  assert.deepEqual(core.classifySpeed(1201), { level: "slow", label: "偏慢" });
  assert.deepEqual(core.classifySpeed(3000), { level: "slow", label: "偏慢" });
  assert.deepEqual(core.classifySpeed(3001), { level: "very_slow", label: "很慢" });
  assert.deepEqual(core.classifySpeed(NaN), { level: "very_slow", label: "很慢" });
});

test("下载测速：达到页面后在 entry/page 之后执行，正常一次成功不再复测", async () => {
  const order = [];
  const fetchImpl = (url) => {
    order.push(new URL(url).pathname);
    return Promise.resolve(opaqueResponse());
  };
  const imageCalls = [];
  const imageLoader = (url) => {
    order.push(new URL(url).pathname);
    imageCalls.push(url);
    return Promise.resolve();
  };
  const res = await core.runConnectivityCheck({ online: true, fetchImpl, imageLoader });
  assert.deepEqual(order, ["/health", "/", "/pwa/icon-512.png"]);
  assert.equal(imageCalls.length, 1);
  assert.match(imageCalls[0], /^https:\/\/chat\.withyou\.net\.cn\/pwa\/icon-512\.png\?wy_check=/);
  assert.equal(res.verdict.code, "reachable");
  assert.equal(res.speedProbe.status, "loaded");
  assert.equal(res.speedProbe.level, "fast"); // Node 真实耗时 < 500ms
  assert.match(res.verdict.summary, /下载约 24KB 测试图片用时 \d+ms（较快）/);
  assert.deepEqual(res.verdict.rows.map((r) => r.state), ["ok", "ok", "ok", "ok"]);
});

function fakeClock() {
  let t = 100000;
  const now = () => t;
  const advance = (ms) => {
    t += ms;
  };
  return { now, advance };
}

test("下载测速：第一次偏慢则复测一次取较快结果；两次都慢才判 reachable_slow", async () => {
  const clock = fakeClock();
  const fetchImpl = () => Promise.resolve(opaqueResponse());
  let imageCalls = 0;

  // 第一次 2500ms（慢），第二次 800ms（正常）→ 取 800ms，reachable + speed ok
  let res = await core.runConnectivityCheck({
    online: true,
    fetchImpl,
    now: clock.now,
    imageLoader: (url) => {
      imageCalls += 1;
      assert.match(url, /^https:\/\/chat\.withyou\.net\.cn\/pwa\/icon-512\.png\?wy_check=/);
      clock.advance(imageCalls === 1 ? 2500 : 800);
      return Promise.resolve();
    },
  });
  assert.equal(imageCalls, 2);
  assert.equal(res.verdict.code, "reachable");
  assert.equal(res.speedProbe.status, "loaded");
  assert.equal(res.speedProbe.elapsedMs, 800);
  assert.equal(res.speedProbe.level, "normal");
  assert.equal(res.verdict.rows[3].state, "ok");

  // 两次都慢 → 取较快 1800ms 仍为 slow，reachable_slow
  imageCalls = 0;
  res = await core.runConnectivityCheck({
    online: true,
    fetchImpl,
    now: clock.now,
    imageLoader: () => {
      imageCalls += 1;
      clock.advance(imageCalls === 1 ? 3600 : 1800);
      return Promise.resolve();
    },
  });
  assert.equal(imageCalls, 2);
  assert.equal(res.verdict.code, "reachable_slow");
  assert.equal(res.verdict.level, "warn");
  assert.equal(res.speedProbe.elapsedMs, 1800);
  assert.equal(res.speedProbe.level, "slow");
  assert.equal(res.speedProbe.label, "偏慢");
  assert.deepEqual(res.verdict.rows.map((r) => r.state), ["ok", "ok", "ok", "warn"]);
  assert.match(res.verdict.summary, /1800ms（偏慢）/);
});

test("下载测速：超时 → reachable_slow；连接失败 → reachable + 测速失败不夸大结论", async () => {
  const fetchImpl = () => Promise.resolve(opaqueResponse());

  // 两次都挂起超时
  let imageCalls = 0;
  let res = await core.runConnectivityCheck({
    online: true,
    fetchImpl,
    timeoutMs: 30,
    speedTimeoutMs: 20,
    imageLoader: () => {
      imageCalls += 1;
      return new Promise(() => {});
    },
  });
  assert.equal(imageCalls, 2);
  assert.equal(res.verdict.code, "reachable_slow");
  assert.equal(res.speedProbe.status, "timeout");
  assert.equal(res.verdict.rows[3].state, "warn");
  assert.match(res.verdict.summary, /未完成/);

  // 一次成功但很慢 + 一次失败 → 取成功结果判 slow
  const clock = fakeClock();
  imageCalls = 0;
  res = await core.runConnectivityCheck({
    online: true,
    fetchImpl,
    now: clock.now,
    imageLoader: () => {
      imageCalls += 1;
      if (imageCalls === 1) {
        clock.advance(3500);
        return Promise.resolve();
      }
      return Promise.reject(new Error("boom"));
    },
  });
  assert.equal(imageCalls, 2);
  assert.equal(res.verdict.code, "reachable_slow");
  assert.equal(res.speedProbe.status, "loaded");
  assert.equal(res.speedProbe.elapsedMs, 3500);
  assert.equal(res.speedProbe.level, "very_slow");

  // 两次都失败 → 仍判 reachable（不把测速失败说成网速慢），speed 行 warn
  imageCalls = 0;
  res = await core.runConnectivityCheck({
    online: true,
    fetchImpl,
    imageLoader: () => {
      imageCalls += 1;
      return Promise.reject(new Error("boom"));
    },
  });
  assert.equal(imageCalls, 2);
  assert.equal(res.verdict.code, "reachable");
  assert.equal(res.speedProbe.status, "failed");
  assert.equal(res.verdict.rows[3].state, "warn");
  assert.match(res.verdict.summary, /无法判断真实速度/);
});

test("下载测速：入口/页面不可达不触发；超时后调用 cancel 清理", async () => {
  let imageCalls = 0;
  let res = await core.runConnectivityCheck({
    online: true,
    fetchImpl: () => Promise.reject(new TypeError("Failed to fetch")),
    imageLoader: () => {
      imageCalls += 1;
      return Promise.resolve();
    },
  });
  assert.equal(imageCalls, 0);
  assert.equal(res.speedProbe.status, "skipped");

  let cancelled = 0;
  res = await core.runConnectivityCheck({
    online: true,
    fetchImpl: () => Promise.resolve(opaqueResponse()),
    timeoutMs: 20,
    speedTimeoutMs: 10,
    imageLoader: () => {
      const pending = new Promise(() => {});
      pending.cancel = () => {
        cancelled += 1;
      };
      return pending;
    },
  });
  assert.equal(res.speedProbe.status, "timeout");
  assert.equal(res.verdict.code, "reachable_slow");
  assert.equal(cancelled, 2);

  // 页面探测未通过时不做测速
  imageCalls = 0;
  let fetchCount = 0;
  res = await core.runConnectivityCheck({
    online: true,
    fetchImpl: () => {
      fetchCount += 1;
      if (fetchCount === 1) return Promise.resolve(opaqueResponse());
      return Promise.reject(new TypeError("Failed to fetch"));
    },
    imageLoader: () => {
      imageCalls += 1;
      return Promise.resolve();
    },
  });
  assert.equal(res.verdict.code, "page_failed");
  assert.equal(imageCalls, 0);
  assert.equal(res.speedProbe.status, "skipped");
});

test("describeNetwork：网络类型只认 connection.type，effectiveType 仅作质量估算", () => {
  assert.deepEqual(core.describeNetwork({ type: "wifi" }), {
    type: "wifi",
    typeLabel: "Wi-Fi",
    effectiveType: "",
    qualityLabel: "未知",
    hasType: true,
  });
  assert.equal(core.describeNetwork({ type: "ethernet" }).typeLabel, "有线网络");
  assert.equal(core.describeNetwork({ type: "cellular" }).typeLabel, "蜂窝移动网络");
  assert.equal(core.describeNetwork({ type: "none" }).typeLabel, "无网络连接");
  // 桌面 Chrome 典型情况：没有 type，只有 effectiveType=4g；不能把 4g 当网络类型
  const desktopChrome = core.describeNetwork({ type: undefined, effectiveType: "4g" });
  assert.equal(desktopChrome.typeLabel, "无法识别（浏览器未提供）");
  assert.equal(desktopChrome.hasType, false);
  assert.equal(desktopChrome.qualityLabel, "较快");
  assert.equal(core.describeNetwork({ effectiveType: "3g" }).qualityLabel, "一般");
  assert.equal(core.describeNetwork({ effectiveType: "2g" }).qualityLabel, "较慢");
  assert.equal(core.describeNetwork({ effectiveType: "slow-2g" }).qualityLabel, "很慢");
  const empty = core.describeNetwork({});
  assert.equal(empty.typeLabel, "无法识别（浏览器未提供）");
  assert.equal(empty.qualityLabel, "未知");
  assert.equal(core.describeNetwork().typeLabel, "无法识别（浏览器未提供）");
});

test("buildDiagnosticsText 格式、固定地址、无随机/敏感值", () => {
  const verdict = core.classifyConnectivity({
    online: true,
    healthProbe: { status: "reachable" },
    pageProbe: { status: "timeout" },
  });
  const text = core.buildDiagnosticsText({
    verdict,
    healthProbe: { status: "reachable", elapsedMs: 86 },
    pageProbe: { status: "timeout", elapsedMs: 4500 },
    speedProbe: { status: "loaded", elapsedMs: 300 },
    online: true,
    networkType: "Wi-Fi",
    connectionQuality: "较快",
    userAgent: "TestAgent/1.0",
    checkedAt: "2026-12-28T20:00:00.000Z",
  });
  assert.match(text, /^WithYou 连接检测/);
  assert.match(text, /时间: 2026-12-28T20:00:00\.000Z/);
  assert.match(text, /检测地址: https:\/\/chat\.withyou\.net\.cn\/health \/ https:\/\/chat\.withyou\.net\.cn\//);
  assert.match(text, /设备在线: true/);
  assert.match(text, /入口: reachable \(86ms\)/);
  assert.match(text, /页面: timeout \(4500ms\)/);
  assert.match(text, /下载测速: loaded \(300ms\) 较快/);
  assert.match(text, /判定: page_timeout/);
  assert.match(text, /不含状态码\/响应体/);
  assert.match(text, /测速说明: 下载约 24KB 测试图片估算，不代表完整带宽/);
  assert.match(text, /网络类型: Wi-Fi/);
  assert.match(text, /连接质量估算: 较快（浏览器估算，不代表网络制式）/);
  assert.match(text, /UA: TestAgent\/1\.0/);
  assert.equal(text.includes("wy_check"), false);
  assert.equal(/cookie\s*[:=]/i.test(text), false);
  assert.equal(/\b\d{1,3}(\.\d{1,3}){3}\b/.test(text), false);

  const noTypeText = core.buildDiagnosticsText({
    verdict,
    healthProbe: { status: "reachable" },
    pageProbe: { status: "reachable" },
    online: true,
    networkType: core.describeNetwork({ effectiveType: "4g" }).typeLabel,
    connectionQuality: core.describeNetwork({ effectiveType: "4g" }).qualityLabel,
    checkedAt: "2026-12-28T20:00:00.000Z",
  });
  assert.match(noTypeText, /网络类型: 无法识别（浏览器未提供）/);
  assert.equal(noTypeText.includes("网络类型: 4g"), false);
  assert.match(noTypeText, /连接质量估算: 较快（浏览器估算，不代表网络制式）/);

  const offlineText = core.buildDiagnosticsText({
    verdict: core.classifyConnectivity({ online: false }),
    healthProbe: { status: "skipped" },
    pageProbe: { status: "skipped" },
    online: false,
    checkedAt: "2026-12-28T20:00:00.000Z",
  });
  assert.match(offlineText, /设备在线: false/);
  assert.match(offlineText, /入口: skipped/);
  assert.match(offlineText, /判定: offline/);
});
