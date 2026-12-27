/* WithYou · 单页交互：导航滚动态、示例切换、章节显现 */
(function () {
  const header = document.getElementById("siteHeader");
  if (header) {
    const updateHeader = () => header.classList.toggle("scrolled", window.scrollY > 18);
    window.addEventListener("scroll", updateHeader, { passive: true });
    updateHeader();
  }

  /* case study tabs */
  const CASES = {
    repair: {
      meta: "2 轮对话 · 隔天补发",
      messages: [
        { who: "me", time: "周三 22:40", text: "算了，随你怎么想。" },
        { who: "other", time: "周三 22:46", text: "行，那你先忙吧。" },
        { who: "me", time: "周四 09:12", text: "昨天语气不好，抱歉。" },
        { who: "other", time: "周四 10:04", text: "没事。" },
      ],
      verdict: "不是“没事”，是 Ta 还在观察你。现在别追问，先让修复落地。",
      tags: ["熟悉 · 降温", "窗口 小", "置信度 68%"],
      evidence: [
        "“行，那你先忙吧”是退出对话，不是继续争论。",
        "次日只回“没事”，防备还没有完全放下。",
        "你已经承认语气问题，修复动作开始生效。",
      ],
      counter: "也可能是 Ta 当天确实累，或不想把冲突扩大；需要看 Ta 后续是否主动延展。",
      action: "修复",
      actionText: "发一条短句，承认语气、不甩原因、不追问；发完把空间留出来。先别发长解释，也别问“你是不是还在生气”。",
      reply: "昨天是我说话带情绪了，跟你没关系。你先忙，等你想聊我们再聊。",
      note: "示例只用于展示判断结构；真实结论取决于完整上下文。",
    },
    cool: {
      meta: "3 轮对话 · 节奏放缓",
      messages: [
        { who: "other", time: "今天 19:42", text: "刚下班，有点累。" },
        { who: "me", time: "今天 19:43", text: "辛苦了，想聊点什么吗？" },
        { who: "other", time: "今天 19:45", text: "没事，今天先这样吧。" },
      ],
      verdict: "这是“低能量 + 收尾”信号，不是拒绝。今晚别再拉长对话。",
      tags: ["熟悉 · 节奏放缓", "窗口 小", "置信度 64%"],
      evidence: [
        "Ta 愿意回你，但没有主动延展话题。",
        "“先这样吧”是在给对话收尾，不是在等你追问。",
        "“想聊点什么”把接话压力又推回给了 Ta。",
      ],
      counter: "也可能只是真累，单次回复不足以判断整体降温；要看 Ta 之后是否恢复主动。",
      action: "接住并收尾",
      actionText: "承认 Ta 累，今晚到此为止。先别连环追问，也别急着把下一次邀约塞进同一轮。",
      reply: "那先不聊了，早点休息。明天你有空再找我。",
      note: "示例只用于展示判断结构；真实结论取决于完整上下文。",
    },
    push: {
      meta: "3 轮对话 · 窗口打开",
      messages: [
        { who: "other", time: "昨天 20:11", text: "这周终于忙完了。" },
        { who: "me", time: "昨天 20:12", text: "那周末要不要见一面？" },
        { who: "other", time: "昨天 20:18", text: "可以呀，周六下午？" },
      ],
      verdict: "窗口打开了：Ta 主动报备近况，也接住了具体邀约。",
      tags: ["熟悉 → 暧昧前", "窗口 中", "置信度 76%"],
      evidence: [
        "Ta 主动报备近况，是在把生活状态递给你。",
        "对邀约给出了具体时间，而不是“改天吧”。",
        "这是推进信号，不需要再用试探来确认。",
      ],
      counter: "还要看 Ta 是否确认地点，以及当天是否临时改变；一次积极回应不等于长期承诺。",
      action: "轻推进",
      actionText: "接住具体时间，补一个轻量的地点或选项，让下一步变简单。别突然加码，也别只回一个“好”。",
      reply: "周六下午可以，我们去喝杯咖啡？",
      note: "示例只用于展示判断结构；真实结论取决于完整上下文。",
    },
  };

  const tabs = Array.from(document.querySelectorAll("[data-case-tab]"));
  const caseMeta = document.getElementById("caseMeta");
  const chatThread = document.getElementById("caseChatThread");
  const caseVerdict = document.getElementById("caseVerdict");
  const caseTags = document.getElementById("caseTags");
  const caseEvidence = document.getElementById("caseEvidence");
  const caseCounter = document.getElementById("caseCounter");
  const caseAction = document.getElementById("caseAction");
  const caseActionText = document.getElementById("caseActionText");
  const caseReply = document.getElementById("caseReply");
  const caseNote = document.getElementById("caseNote");

  function renderCase(key) {
    const data = CASES[key];
    if (!data) return;
    if (caseMeta) caseMeta.textContent = data.meta;
    if (chatThread) {
      chatThread.innerHTML = data.messages
        .map(
          (message) =>
            `<div class="bubble ${message.who === "me" ? "me" : "other"}"><span class="meta">${message.time}</span>${message.text}</div>`,
        )
        .join("");
    }
    if (caseVerdict) caseVerdict.textContent = data.verdict;
    if (caseTags) {
      caseTags.innerHTML = data.tags
        .map((tag, index) => `<span class="report-chip${index === 0 ? " accent" : ""}">${tag}</span>`)
        .join("");
    }
    if (caseEvidence) caseEvidence.innerHTML = data.evidence.map((item) => `<li>${item}</li>`).join("");
    if (caseCounter) caseCounter.textContent = data.counter;
    if (caseAction) caseAction.textContent = data.action;
    if (caseActionText) caseActionText.textContent = data.actionText;
    if (caseReply) caseReply.textContent = data.reply;
    if (caseNote) caseNote.textContent = data.note;
  }

  tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      tabs.forEach((item) => {
        const active = item === tab;
        item.classList.toggle("is-active", active);
        item.setAttribute("aria-selected", String(active));
      });
      renderCase(tab.dataset.caseTab || "repair");
    });
  });

  /* 首屏完成后再加载 Three.js 星图；未加载前显示静态 SVG 版本 */
  const orbitStage = document.getElementById("orbStage");
  if (orbitStage && !orbitStage.dataset.orbitLoaded) {
    const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const shouldSkip = reduce || (conn && conn.saveData);
    if (!shouldSkip) {
      const loadOrbit = () => {
        if (orbitStage.dataset.orbitLoaded) return;
        orbitStage.dataset.orbitLoaded = "1";
        import("./withyou-orbit.js").catch(() => {});
      };
      const scheduleOrbit = () => {
        if ("requestIdleCallback" in window) {
          window.requestIdleCallback(loadOrbit, { timeout: 1500 });
        } else {
          window.setTimeout(loadOrbit, 500);
        }
      };
      if (document.readyState === "complete") scheduleOrbit();
      else window.addEventListener("load", scheduleOrbit, { once: true });
    }
  }

  /* reveal on scroll：仅支持 IO 且未要求减弱动效时启用 */
  const revealItems = Array.from(document.querySelectorAll(".reveal"));
  if (revealItems.length) {
    const reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced || !("IntersectionObserver" in window)) {
      revealItems.forEach((item) => item.classList.add("is-visible"));
    } else {
      document.body.classList.add("reveal-ready");
      const observer = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-visible");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.08, rootMargin: "0px 0px -6% 0px" },
      );
      revealItems.forEach((item) => observer.observe(item));
    }
  }
})();
