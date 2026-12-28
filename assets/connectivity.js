/* WithYou · 连接检测页 DOM 运行器（判定逻辑全部在 connectivity-core.js） */
(function () {
  "use strict";

  var core = window.WithYouConnectivityCore;

  var els = {
    status: document.getElementById("connectStatus"),
    verdict: document.getElementById("connectVerdict"),
    title: document.getElementById("verdictTitle"),
    summary: document.getElementById("verdictSummary"),
    actions: document.getElementById("verdictActions"),
    retry: document.getElementById("retryBtn"),
    copy: document.getElementById("copyBtn"),
    copyFeedback: document.getElementById("copyFeedback"),
    details: {
      time: document.getElementById("detailTime"),
      code: document.getElementById("detailCode"),
      entry: document.getElementById("detailEntry"),
      page: document.getElementById("detailPage"),
      speed: document.getElementById("detailSpeed"),
      online: document.getElementById("detailOnline"),
      connection: document.getElementById("detailConnection"),
      quality: document.getElementById("detailQuality"),
      ua: document.getElementById("detailUA"),
    },
  };

  var rowEls = {};
  Array.prototype.forEach.call(document.querySelectorAll(".connect-row"), function (el) {
    rowEls[el.dataset.key] = el;
  });

  var running = false;
  var lastResult = null;
  var feedbackTimer = null;

  function setStatus(text, level) {
    if (!els.status) return;
    els.status.textContent = text;
    if (level) els.status.dataset.level = level;
  }

  function setRow(key, state, stateText, detailText) {
    var el = rowEls[key];
    if (!el) return;
    el.dataset.state = state;
    var st = el.querySelector('[data-role="state"]');
    var dt = el.querySelector('[data-role="detail"]');
    if (st) st.textContent = stateText;
    if (dt && detailText !== undefined) dt.textContent = detailText;
  }

  function setCheckingRows(onlineKnownOffline) {
    if (onlineKnownOffline) {
      setRow("device", "error", "离线", "浏览器在线状态");
      setRow("entry", "idle", "未检测", "chat.withyou.net.cn/health");
      setRow("page", "idle", "未检测", "chat.withyou.net.cn/");
      setRow("speed", "idle", "未检测", "chat.withyou.net.cn/pwa/icon-512.png");
      return;
    }
    setRow("device", "idle", "检查中…", "浏览器在线状态");
    setRow("entry", "idle", "检测中…", "chat.withyou.net.cn/health");
    setRow("page", "idle", "等待中…", "chat.withyou.net.cn/");
    setRow("speed", "idle", "等待中…", "chat.withyou.net.cn/pwa/icon-512.png");
  }

  function formatProbe(probe) {
    if (core && typeof core.formatProbe === "function") return core.formatProbe(probe);
    if (!probe || !probe.status) return "skipped";
    if (typeof probe.elapsedMs === "number") return probe.status + " (" + probe.elapsedMs + "ms)";
    return probe.status;
  }

  function formatSpeed(probe) {
    if (core && typeof core.formatSpeed === "function") return core.formatSpeed(probe);
    if (!probe || !probe.status) return "skipped";
    if (typeof probe.elapsedMs === "number") return probe.status + " (" + probe.elapsedMs + "ms)";
    return probe.status;
  }

  function rowStateText(key, row, verdict, result) {
    if (key === "device") {
      if (row.state === "ok") return "在线";
      if (row.state === "error") return "离线";
      return "未检测";
    }
    if (key === "entry") {
      if (row.state === "ok") return "可连接";
      if (row.state === "error") return verdict.code === "network_timeout" ? "连接超时" : "连接失败";
      return "未检测";
    }
    if (key === "speed") {
      var speed = (result && result.speedProbe) || {};
      if (row.state === "ok") {
        if (speed.level === "fast") return "较快";
        if (speed.level === "normal") return "正常";
        return "已测速";
      }
      if (row.state === "warn") {
        if (speed.status === "timeout") return "测速超时";
        if (speed.status === "failed") return "测速失败";
        if (speed.level === "very_slow") return "很慢";
        if (speed.level === "slow") return "偏慢";
        return "速度异常";
      }
      return "未检测";
    }
    if (row.state === "ok") return "已响应";
    if (row.state === "error") return verdict.code === "page_timeout" ? "响应超时" : "请求失败";
    return "未检测";
  }

  function rowDetailText(key, result) {
    if (key === "device") return "浏览器在线状态";
    var base = key === "entry" ? "chat.withyou.net.cn/health" : key === "speed" ? "chat.withyou.net.cn/pwa/icon-512.png" : "chat.withyou.net.cn/";
    var probe = key === "entry" ? result.healthProbe : key === "speed" ? result.speedProbe : result.pageProbe;
    if (!probe || probe.status === "skipped") return base;
    if (key === "speed") {
      if (probe.status === "loaded") return base + " · 约 24KB · " + probe.elapsedMs + "ms";
      if (probe.status === "timeout") return base + " · " + probe.elapsedMs + "ms 未完成";
      return base + " · 加载失败";
    }
    if (typeof probe.elapsedMs === "number") return base + " · " + probe.elapsedMs + "ms";
    return base;
  }

  function loadImage(url) {
    var img;
    var promise = new Promise(function (resolve, reject) {
      img = new Image();
      img.referrerPolicy = "no-referrer";
      img.onload = function () {
        resolve();
      };
      img.onerror = function () {
        reject(new Error("image_load_failed"));
      };
      img.src = url;
    });
    promise.cancel = function () {
      if (!img) return;
      img.onload = null;
      img.onerror = null;
      img.src = "";
    };
    return promise;
  }

  function networkInfo() {
    var conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || {};
    if (core && typeof core.describeNetwork === "function") {
      return core.describeNetwork({ type: conn.type, effectiveType: conn.effectiveType });
    }
    return { typeLabel: "无法识别（浏览器未提供）", qualityLabel: "未知" };
  }

  function renderVerdict(result) {
    var v = result.verdict;
    if (els.verdict) els.verdict.dataset.level = v.level;
    if (els.title) els.title.textContent = v.title;
    if (els.summary) els.summary.textContent = v.summary;
    if (els.actions) {
      els.actions.textContent = "";
      v.actions.forEach(function (text) {
        var li = document.createElement("li");
        li.textContent = text;
        els.actions.appendChild(li);
      });
    }
    v.rows.forEach(function (row) {
      setRow(row.key, row.state, rowStateText(row.key, row, v, result), rowDetailText(row.key, result));
    });
  }

  function renderDetails(result) {
    var d = els.details;
    if (!d) return;
    d.time.textContent = result.checkedAt || "—";
    d.code.textContent = result.verdict.code;
    d.entry.textContent = formatProbe(result.healthProbe);
    d.page.textContent = formatProbe(result.pageProbe);
    if (d.speed) d.speed.textContent = formatSpeed(result.speedProbe);
    d.online.textContent = result.online ? "true" : "false";
    var net = networkInfo();
    d.connection.textContent = net.typeLabel;
    if (d.quality) d.quality.textContent = net.qualityLabel;
    d.ua.textContent = navigator.userAgent || "—";
  }

  function setCopyFeedback(text) {
    if (!els.copyFeedback) return;
    els.copyFeedback.textContent = text;
    if (feedbackTimer) clearTimeout(feedbackTimer);
    if (text) {
      feedbackTimer = setTimeout(function () {
        if (els.copyFeedback) els.copyFeedback.textContent = "";
      }, 2600);
    }
  }

  function fallbackCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "-1000px";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, ta.value.length);
      var ok = document.execCommand("copy");
      document.body.removeChild(ta);
      return ok;
    } catch (_) {
      return false;
    }
  }

  function copyText(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
      return navigator.clipboard.writeText(text).then(
        function () {
          return true;
        },
        function () {
          return fallbackCopy(text);
        },
      );
    }
    return Promise.resolve(fallbackCopy(text));
  }

  function diagnosticsText(result) {
    var net = networkInfo();
    return core.buildDiagnosticsText({
      verdict: result.verdict,
      healthProbe: result.healthProbe,
      pageProbe: result.pageProbe,
      speedProbe: result.speedProbe,
      online: result.online,
      networkType: net.typeLabel,
      connectionQuality: net.qualityLabel,
      userAgent: navigator.userAgent || "",
      checkedAt: result.checkedAt,
    });
  }

  function run() {
    if (running) return;
    running = true;
    if (els.retry) els.retry.disabled = true;
    if (els.copy) els.copy.disabled = true;
    setCopyFeedback("");
    if (els.verdict) els.verdict.dataset.level = "idle";
    if (els.title) els.title.textContent = "正在检测…";
    if (els.summary) els.summary.textContent = "正在从你的浏览器发起检测，通常几秒内完成，慢网可能更久。";
    if (els.actions) els.actions.textContent = "";
    var online = navigator.onLine !== false;
    setCheckingRows(online === false);
    setStatus(online === false ? "检测到当前离线" : "正在检测你的浏览器网络与下载速度…", "idle");

    if (!core) {
      running = false;
      setStatus("检测脚本未加载", "error");
      if (els.title) els.title.textContent = "检测脚本加载失败";
      if (els.summary) els.summary.textContent = "请刷新本页重试，或直接打开 WithYou。";
      if (els.verdict) els.verdict.dataset.level = "error";
      if (els.retry) els.retry.disabled = false;
      return;
    }

    var startedAt = Date.now();
    Promise.resolve(
      core.runConnectivityCheck({
        online: online,
        fetchImpl: typeof window.fetch === "function" ? window.fetch.bind(window) : undefined,
        imageLoader: typeof window.Image === "function" ? loadImage : undefined,
        AbortControllerImpl: typeof AbortController === "function" ? AbortController : undefined,
        setTimeoutImpl: window.setTimeout.bind(window),
        clearTimeoutImpl: window.clearTimeout.bind(window),
        timeoutMs: 4500,
      }),
    ).then(
      function (result) {
        lastResult = result;
        running = false;
        renderVerdict(result);
        renderDetails(result);
        var elapsed = ((Date.now() - startedAt) / 1000).toFixed(1);
        setStatus("检测完成 · 用时 " + elapsed + " 秒", result.verdict.level);
        if (els.retry) els.retry.disabled = false;
        if (els.copy) els.copy.disabled = false;
      },
      function () {
        lastResult = null;
        running = false;
        setStatus("检测出现异常，请重试", "error");
        if (els.verdict) els.verdict.dataset.level = "error";
        if (els.title) els.title.textContent = "检测暂时无法完成";
        if (els.summary) els.summary.textContent = "浏览器执行检测时出现异常，请稍后重试，或直接打开 WithYou。";
        if (els.actions) els.actions.textContent = "";
        if (els.retry) els.retry.disabled = false;
        if (els.copy) els.copy.disabled = true;
      },
    );
  }

  function init() {
    if (els.retry) els.retry.addEventListener("click", run);
    if (els.copy) {
      els.copy.addEventListener("click", function () {
        if (!lastResult || !core) return;
        copyText(diagnosticsText(lastResult)).then(function (ok) {
          setCopyFeedback(ok ? "已复制诊断信息" : "复制失败，请手动选择文本");
        });
      });
    }
    run();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
