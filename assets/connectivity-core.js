/* WithYou · 连接检测纯逻辑（无 DOM 访问；浏览器全局 + Node 测试共用） */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.WithYouConnectivityCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  "use strict";

  var CHAT_ORIGIN = "https://chat.withyou.net.cn";
  var HEALTH_PATH = "/health";
  var PAGE_PATH = "/";
  var SPEED_PATH = "/pwa/icon-512.png";
  var PROBE_TIMEOUT_MS = 4500;
  var SPEED_TIMEOUT_MS = 5000;
  var SPEED_FAST_MS = 500;
  var SPEED_NORMAL_MS = 1200;
  var SPEED_SLOW_MS = 3000;
  var SPEED_LABELS = { fast: "较快", normal: "正常", slow: "偏慢", very_slow: "很慢" };

  function dt(ms) {
    return typeof ms === "number" && isFinite(ms) ? Math.max(0, Math.round(ms)) : 0;
  }

  function classifySpeed(elapsedMs) {
    var value = typeof elapsedMs === "number" && isFinite(elapsedMs) ? Math.max(0, elapsedMs) : Infinity;
    var level = value <= SPEED_FAST_MS ? "fast" : value <= SPEED_NORMAL_MS ? "normal" : value <= SPEED_SLOW_MS ? "slow" : "very_slow";
    return { level: level, label: SPEED_LABELS[level] };
  }

  function normalizeSpeedProbe(speedProbe) {
    var p = speedProbe || {};
    if (p.status === "loaded") {
      var info = classifySpeed(p.elapsedMs);
      return { status: "loaded", elapsedMs: dt(p.elapsedMs), level: info.level, label: info.label };
    }
    if (p.status === "timeout" || p.status === "failed") {
      return { status: p.status, elapsedMs: typeof p.elapsedMs === "number" ? dt(p.elapsedMs) : undefined };
    }
    return { status: "skipped" };
  }

  function makeNonce(now) {
    return now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function probeOnce(url, opts) {
    return new Promise(function (resolve) {
      var started = opts.now();
      var controller = new opts.AbortControllerImpl();
      var settled = false;
      var timer = null;

      function finish(status) {
        if (settled) return;
        settled = true;
        if (timer !== null) opts.cancel(timer);
        resolve({ status: status, elapsedMs: dt(opts.now() - started) });
      }

      timer = opts.schedule(function () {
        try {
          controller.abort();
        } catch (_) {}
        finish("timeout");
      }, opts.timeoutMs);

      var request;
      try {
        request = opts.fetchImpl(url, {
          mode: "no-cors",
          cache: "no-store",
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "follow",
          signal: controller.signal,
        });
      } catch (_) {
        finish("failed");
        return;
      }

      Promise.resolve(request).then(
        function () {
          finish("reachable");
        },
        function () {
          finish("failed");
        },
      );
    });
  }

  function rowsFor(code, online, speed) {
    var rows = [
      { key: "device", label: "设备网络", state: online === false ? "error" : "ok" },
      { key: "entry", label: "WithYou 入口", state: "idle" },
      { key: "page", label: "WithYou 页面", state: "idle" },
      { key: "speed", label: "下载测速", state: "idle" },
    ];
    if (code === "offline") {
      rows[0].state = "error";
    } else if (code === "reachable") {
      rows[1].state = "ok";
      rows[2].state = "ok";
      if (speed.status === "loaded") rows[3].state = "ok";
      else if (speed.status === "failed" || speed.status === "timeout") rows[3].state = "warn";
    } else if (code === "reachable_slow") {
      rows[1].state = "ok";
      rows[2].state = "ok";
      rows[3].state = "warn";
    } else if (code === "network_timeout" || code === "network_failed") {
      rows[1].state = "error";
    } else if (code === "page_timeout" || code === "page_failed") {
      rows[1].state = "ok";
      rows[2].state = "error";
    }
    return rows;
  }

  function verdict(code, level, title, summary, actions, online, speed) {
    return {
      code: code,
      level: level,
      title: title,
      summary: summary,
      actions: actions,
      rows: rowsFor(code, online, speed || { status: "skipped" }),
    };
  }

  function classifyConnectivity(input) {
    var data = input || {};
    var online = data.online !== false;
    var healthStatus = data.healthProbe && data.healthProbe.status;
    var pageStatus = data.pageProbe && data.pageProbe.status;
    var speed = normalizeSpeedProbe(data.speedProbe);

    if (!online) {
      return verdict(
        "offline",
        "error",
        "当前设备处于离线状态",
        "浏览器显示当前没有网络连接，无法发起检测。",
        ["打开 Wi-Fi 或移动数据后点击「重新检测」"],
        false,
        speed,
      );
    }

    var health = healthStatus === "reachable" || healthStatus === "timeout" || healthStatus === "failed" ? healthStatus : "failed";

    if (health === "timeout") {
      return verdict(
        "network_timeout",
        "error",
        "连接 WithYou 超时",
        "浏览器在 4.5 秒内没有收到 WithYou 入口的响应。可能是当前网络到该线路不稳定，或受到代理/VPN/网络环境限制；若稍后能打开，多为当前网络较慢。",
        [
          "切换 Wi-Fi 与 4G/5G 后重测",
          "关闭 VPN、代理或加速器后重测",
          "稍后重试或换浏览器重测",
          "仍不行可复制诊断信息发至 holmose@qq.com",
        ],
        true,
        speed,
      );
    }

    if (health !== "reachable") {
      return verdict(
        "network_failed",
        "error",
        "连不上 WithYou",
        "浏览器向 WithYou 入口发起请求失败。具体原因浏览器出于安全不提供，常见可能是 DNS 解析失败、HTTPS 证书/系统时间异常、代理/VPN 拦截或当前网络限制。",
        [
          "切换网络后重测",
          "关闭 VPN、代理或加速器",
          "检查系统时间是否正确、是否有证书提示",
          "尝试更换 DNS（223.5.5.5 / 119.29.29.29）",
          "关闭拦截插件或换浏览器重测",
          "仍不行可复制诊断信息发至 holmose@qq.com",
        ],
        true,
        speed,
      );
    }

    var page = pageStatus === "reachable" || pageStatus === "timeout" || pageStatus === "failed" ? pageStatus : "failed";

    if (page === "reachable") {
      if (speed.status === "loaded" && (speed.level === "slow" || speed.level === "very_slow")) {
        return verdict(
          "reachable_slow",
          "warn",
          "可以连到 WithYou，但连接较慢",
          "入口和页面都能连上，但下载约 24KB 测试图片用时 " + speed.elapsedMs + "ms（" + speed.label + "），当前网络速度较慢。页面可能需要较长时间加载，或大图/资源加载失败；这只是单次下载估算，不代表完整带宽或服务状态。",
          [
            "切换 Wi-Fi 与 4G/5G 后重测，尽量靠近路由器或避开高峰",
            "关闭 VPN、代理或加速器后重测",
            "关闭其他占用带宽的下载/视频后再试",
            "仍很慢可复制诊断信息发至 holmose@qq.com",
          ],
          true,
          speed,
        );
      }
      if (speed.status === "timeout") {
        var waitSec = Math.max(1, Math.round((speed.elapsedMs || SPEED_TIMEOUT_MS) / 1000));
        return verdict(
          "reachable_slow",
          "warn",
          "可以连到 WithYou，但连接较慢",
          "入口和页面都能连上，但下载约 24KB 测试图片在 " + waitSec + " 秒内未完成；可能是当前网络带宽很低，或图片请求被代理/插件拦截。这只是单次下载测试，不代表完整带宽或服务状态。",
          [
            "切换 Wi-Fi 与 4G/5G 后重测，尽量靠近路由器或避开高峰",
            "关闭 VPN、代理或加速器后重测",
            "关闭其他占用带宽的下载/视频后再试",
            "仍很慢可复制诊断信息发至 holmose@qq.com",
          ],
          true,
          speed,
        );
      }
      var reachSummary;
      if (speed.status === "loaded") {
        reachSummary =
          "你的浏览器已收到 WithYou 入口和页面的响应，下载约 24KB 测试图片用时 " +
          speed.elapsedMs +
          "ms（" +
          speed.label +
          "），下载速度正常。这只说明网络链路可达、单次下载测速正常，不代表页面资源全部加载成功、服务状态或账号正常；如果仍打不开，可能是服务端维护/故障或浏览器本地问题。";
      } else if (speed.status === "failed") {
        reachSummary =
          "你的浏览器已收到 WithYou 入口和页面的响应，但下载测试图片未完成，无法判断真实速度（可能受浏览器插件或代理影响）。这只说明网络链路可达，不代表页面资源全部加载成功、服务状态或账号正常；如果仍打不开，可能是服务端维护/故障或浏览器本地问题。";
      } else {
        reachSummary =
          "你的浏览器已收到 WithYou 入口和页面的响应（网络连接、HTTPS 握手与页面请求通过）。这只说明网络链路可达，不代表页面资源全部加载成功、服务状态或账号正常；如果仍打不开，可能是服务端维护/故障或浏览器本地问题。";
      }
      return verdict(
        "reachable",
        "ok",
        "可以连到 WithYou",
        reachSummary,
        [
          "打开 WithYou 重试",
          "用无痕窗口或换浏览器、关闭拦截插件后再试",
          "稍后再试",
          "仍不行可复制诊断信息发至 holmose@qq.com",
        ],
        true,
        speed,
      );
    }

    if (page === "timeout") {
      return verdict(
        "page_timeout",
        "warn",
        "入口可以连接，但页面响应超时",
        "检测时浏览器能收到 WithYou 入口的响应，但打开首页在 4.5 秒内没有响应。更可能是服务端页面暂时卡顿，或本地代理/插件影响；检测时你的网络可以到达入口。",
        [
          "稍后点击「重新检测」或直接重试打开",
          "用无痕窗口或关闭插件后再试",
          "持续如此可复制诊断信息发至 holmose@qq.com",
        ],
        true,
        speed,
      );
    }

    return verdict(
      "page_failed",
      "warn",
      "入口可以连接，但页面请求失败",
      "检测时浏览器能收到 WithYou 入口的响应，但打开首页的请求失败。更可能是服务端页面/中间代理异常，或浏览器拦截；检测时你的网络可以到达入口。",
      [
        "稍后重试",
        "用无痕窗口、关闭拦截插件或换浏览器",
        "持续如此可复制诊断信息发至 holmose@qq.com",
      ],
      true,
      speed,
    );
  }

  function unsupportedVerdict(online) {
    return verdict(
      "unsupported",
      "warn",
      "当前浏览器无法运行检测",
      "浏览器版本过旧或环境受限，无法发起检测请求。",
      ["换用最新版 Chrome、Safari 或 Edge 打开本页", "或直接尝试打开 WithYou"],
      online,
      { status: "skipped" },
    );
  }

  function buildProbeUrl(chatOrigin, path, nonce) {
    return String(chatOrigin).replace(/\/+$/, "") + path + "?wy_check=" + encodeURIComponent(nonce);
  }

  function probeSpeedOnce(url, opts) {
    return new Promise(function (resolve) {
      var started = opts.now();
      var settled = false;
      var timer = null;
      var request = null;

      function finish(status) {
        if (settled) return;
        settled = true;
        if (timer !== null) opts.cancel(timer);
        if (status === "timeout" && request && typeof request.cancel === "function") {
          try {
            request.cancel();
          } catch (_) {}
        }
        resolve({ status: status, elapsedMs: dt(opts.now() - started) });
      }

      timer = opts.schedule(function () {
        finish("timeout");
      }, opts.timeoutMs);

      try {
        request = opts.imageLoader(url);
      } catch (_) {
        finish("failed");
        return;
      }

      Promise.resolve(request).then(
        function () {
          finish("loaded");
        },
        function () {
          finish("failed");
        },
      );
    });
  }

  function loadedSpeed(probe) {
    var info = classifySpeed(probe.elapsedMs);
    return { status: "loaded", elapsedMs: dt(probe.elapsedMs), level: info.level, label: info.label };
  }

  function runSpeedCheck(chatOrigin, speedPath, opts) {
    function attempt() {
      return probeSpeedOnce(buildProbeUrl(chatOrigin, speedPath, makeNonce(opts.now)), opts);
    }

    return attempt().then(function (first) {
      if (first.status === "loaded") {
        var firstInfo = classifySpeed(first.elapsedMs);
        if (firstInfo.level === "fast" || firstInfo.level === "normal") return loadedSpeed(first);
      }
      return attempt().then(function (second) {
        var best = null;
        [first, second].forEach(function (probe) {
          if (probe.status === "loaded" && (!best || probe.elapsedMs < best.elapsedMs)) best = probe;
        });
        if (best) return loadedSpeed(best);
        if (first.status === "timeout" || second.status === "timeout") {
          var timeoutElapsed = Math.max(
            first.status === "timeout" ? first.elapsedMs : 0,
            second.status === "timeout" ? second.elapsedMs : 0,
          );
          return { status: "timeout", elapsedMs: timeoutElapsed };
        }
        return { status: "failed" };
      });
    });
  }

  function runConnectivityCheck(options) {
    var opts = options || {};
    var online = opts.online !== false;
    var now = typeof opts.now === "function" ? opts.now : function () { return Date.now(); };
    var checkedAt = new Date(now()).toISOString();
    var skippedSpeed = { status: "skipped" };

    if (!online) {
      return Promise.resolve({
        online: false,
        healthProbe: { status: "skipped" },
        pageProbe: { status: "skipped" },
        speedProbe: skippedSpeed,
        verdict: classifyConnectivity({ online: false, healthProbe: { status: "skipped" }, pageProbe: { status: "skipped" }, speedProbe: skippedSpeed }),
        checkedAt: checkedAt,
      });
    }

    var fetchImpl = opts.fetchImpl;
    var AbortControllerImpl =
      opts.AbortControllerImpl !== undefined
        ? opts.AbortControllerImpl
        : typeof AbortController !== "undefined"
          ? AbortController
          : null;
    if (typeof fetchImpl !== "function" || typeof AbortControllerImpl !== "function") {
      return Promise.resolve({
        online: true,
        healthProbe: { status: "skipped" },
        pageProbe: { status: "skipped" },
        speedProbe: skippedSpeed,
        verdict: unsupportedVerdict(true),
        checkedAt: checkedAt,
      });
    }

    var chatOrigin = opts.chatOrigin || CHAT_ORIGIN;
    var healthPath = opts.healthPath || HEALTH_PATH;
    var pagePath = opts.pagePath || PAGE_PATH;
    var speedPath = opts.speedPath || SPEED_PATH;
    var timeoutMs = typeof opts.timeoutMs === "number" && opts.timeoutMs > 0 ? opts.timeoutMs : PROBE_TIMEOUT_MS;
    var speedTimeoutMs =
      typeof opts.speedTimeoutMs === "number" && opts.speedTimeoutMs > 0 ? opts.speedTimeoutMs : SPEED_TIMEOUT_MS;
    var schedule =
      typeof opts.setTimeoutImpl === "function"
        ? opts.setTimeoutImpl
        : function (fn, ms) {
            return setTimeout(fn, ms);
          };
    var cancel =
      typeof opts.clearTimeoutImpl === "function"
        ? opts.clearTimeoutImpl
        : function (id) {
            return clearTimeout(id);
          };
    var baseProbeOpts = {
      fetchImpl: fetchImpl,
      AbortControllerImpl: AbortControllerImpl,
      timeoutMs: timeoutMs,
      now: now,
      schedule: schedule,
      cancel: cancel,
    };
    var baseSpeedOpts = {
      imageLoader: opts.imageLoader,
      timeoutMs: speedTimeoutMs,
      now: now,
      schedule: schedule,
      cancel: cancel,
    };

    var healthUrl = buildProbeUrl(chatOrigin, healthPath, makeNonce(now));
    return probeOnce(healthUrl, baseProbeOpts).then(function (healthProbe) {
      if (healthProbe.status !== "reachable") {
        var pageProbe = { status: "skipped" };
        return {
          online: true,
          healthProbe: healthProbe,
          pageProbe: pageProbe,
          speedProbe: skippedSpeed,
          verdict: classifyConnectivity({ online: true, healthProbe: healthProbe, pageProbe: pageProbe, speedProbe: skippedSpeed }),
          checkedAt: checkedAt,
        };
      }
      var pageUrl = buildProbeUrl(chatOrigin, pagePath, makeNonce(now));
      return probeOnce(pageUrl, baseProbeOpts).then(function (pageProbe) {
        if (pageProbe.status !== "reachable" || typeof opts.imageLoader !== "function") {
          return {
            online: true,
            healthProbe: healthProbe,
            pageProbe: pageProbe,
            speedProbe: skippedSpeed,
            verdict: classifyConnectivity({ online: true, healthProbe: healthProbe, pageProbe: pageProbe, speedProbe: skippedSpeed }),
            checkedAt: checkedAt,
          };
        }
        return runSpeedCheck(chatOrigin, speedPath, baseSpeedOpts).then(function (speedProbe) {
          return {
            online: true,
            healthProbe: healthProbe,
            pageProbe: pageProbe,
            speedProbe: speedProbe,
            verdict: classifyConnectivity({ online: true, healthProbe: healthProbe, pageProbe: pageProbe, speedProbe: speedProbe }),
            checkedAt: checkedAt,
          };
        });
      });
    });
  }

  function formatProbe(probe) {
    if (!probe || !probe.status) return "skipped";
    if (typeof probe.elapsedMs === "number") return probe.status + " (" + probe.elapsedMs + "ms)";
    return probe.status;
  }

  function formatSpeed(probe) {
    if (!probe || !probe.status) return "skipped";
    var text = probe.status;
    if (typeof probe.elapsedMs === "number") text += " (" + dt(probe.elapsedMs) + "ms)";
    if (probe.status === "loaded") text += " " + classifySpeed(probe.elapsedMs).label;
    return text;
  }

  function describeNetwork(info) {
    var data = info || {};
    var rawType = typeof data.type === "string" ? data.type.toLowerCase() : "";
    var typeMap = {
      wifi: "Wi-Fi",
      ethernet: "有线网络",
      cellular: "蜂窝移动网络",
      bluetooth: "蓝牙",
      wimax: "WiMAX",
      none: "无网络连接",
      other: "其他",
    };
    var typeLabel = typeMap[rawType] || "无法识别（浏览器未提供）";
    var rawQuality = typeof data.effectiveType === "string" ? data.effectiveType.toLowerCase() : "";
    var qualityMap = {
      "slow-2g": "很慢",
      "2g": "较慢",
      "3g": "一般",
      "4g": "较快",
    };
    var qualityLabel = qualityMap[rawQuality] || "未知";
    return {
      type: rawType,
      typeLabel: typeLabel,
      effectiveType: rawQuality,
      qualityLabel: qualityLabel,
      hasType: Object.prototype.hasOwnProperty.call(typeMap, rawType),
    };
  }

  function buildDiagnosticsText(params) {
    var p = params || {};
    var verdict = p.verdict || {};
    var healthProbe = p.healthProbe || { status: "skipped" };
    var pageProbe = p.pageProbe || { status: "skipped" };
    var speedProbe = p.speedProbe || { status: "skipped" };
    var lines = [
      "WithYou 连接检测",
      "时间: " + (p.checkedAt || ""),
      "检测地址: " + CHAT_ORIGIN + HEALTH_PATH + " / " + CHAT_ORIGIN + PAGE_PATH,
      "设备在线: " + (p.online !== false ? "true" : "false"),
      "入口: " + formatProbe(healthProbe),
      "页面: " + formatProbe(pageProbe),
      "下载测速: " + formatSpeed(speedProbe),
      "判定: " + (verdict.code || "unknown"),
      "说明: 仅测试浏览器到入口/页面/测速图片的网络响应，不含状态码/响应体，不代表服务健康或账号状态",
      "网络类型: " + (p.networkType || "无法识别（浏览器未提供）"),
      "连接质量估算: " + (p.connectionQuality || "未知") + "（浏览器估算，不代表网络制式）",
      "测速说明: 下载约 24KB 测试图片估算，不代表完整带宽",
      "UA: " + (p.userAgent || "未知"),
    ];
    return lines.join("\n");
  }

  return {
    CHAT_ORIGIN: CHAT_ORIGIN,
    HEALTH_PATH: HEALTH_PATH,
    PAGE_PATH: PAGE_PATH,
    SPEED_PATH: SPEED_PATH,
    PROBE_TIMEOUT_MS: PROBE_TIMEOUT_MS,
    SPEED_TIMEOUT_MS: SPEED_TIMEOUT_MS,
    classifySpeed: classifySpeed,
    formatProbe: formatProbe,
    formatSpeed: formatSpeed,
    classifyConnectivity: classifyConnectivity,
    runConnectivityCheck: runConnectivityCheck,
    describeNetwork: describeNetwork,
    buildDiagnosticsText: buildDiagnosticsText,
  };
});
