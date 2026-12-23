/* ============================================================
   WithYou · 使用帮助渲染（help.md → 正文 + 目录 + 复制按钮）
   ============================================================ */
(function () {
  var article = document.getElementById("helpArticle");
  var tocList = document.getElementById("helpTocList");
  var chips = document.getElementById("helpChips");
  if (!article) return;

  function fail() {
    article.classList.remove("loading");
    article.innerHTML = '<div class="help-load-error">说明书加载失败。请刷新重试，或直接查看 <a href="help.md">help.md</a> 原文。</div>';
  }

  fetch("help.md", { cache: "no-cache" })
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.text();
    })
    .then(function (text) {
      if (typeof window.marked === "undefined") throw new Error("marked missing");
      // 去掉标题行与顶部手写目录，从「第一部分」起渲染
      var start = text.indexOf("## 第一部分");
      if (start > 0) text = text.slice(start);

      article.innerHTML = window.marked.parse(text, { gfm: true, breaks: false });
      article.classList.remove("loading");

      /* ---------- 标题编号 + 锚点 ---------- */
      var headings = Array.prototype.slice.call(article.querySelectorAll("h2, h3"));
      headings.forEach(function (h, i) {
        h.id = "sec-" + (i + 1);
      });

      /* ---------- TOC（桌面侧栏 + 移动 chips） ---------- */
      var items = [];
      headings.forEach(function (h) {
        if (h.tagName === "H2") {
          items.push({ el: h, label: h.textContent.trim(), sub: false });
        }
      });
      items.forEach(function (item, idx) {
        var a = document.createElement("a");
        a.href = "#" + item.el.id;
        a.textContent = item.label;
        a.dataset.target = item.el.id;
        tocList.appendChild(a);
        if (chips) {
          var c = document.createElement("a");
          c.href = "#" + item.el.id;
          c.textContent = item.label.replace(/^第.+?部分：/, "");
          c.dataset.target = item.el.id;
          chips.appendChild(c);
        }
        // 子标题
        var node = item.el.nextElementSibling;
        while (node && node.tagName !== "H2") {
          if (node.tagName === "H3") {
            var sub = document.createElement("a");
            sub.href = "#" + node.id;
            sub.textContent = node.textContent.trim();
            sub.dataset.target = node.id;
            sub.className = "toc-sub-link";
            var wrap = document.createElement("div");
            wrap.className = "toc-sub";
            wrap.appendChild(sub);
            tocList.appendChild(wrap);
          }
          node = node.nextElementSibling;
        }
      });

      /* ---------- 折叠长目录由滚动高亮驱动 ---------- */
      var links = Array.prototype.slice.call(document.querySelectorAll(".help-toc-list a, .help-chips a"));
      var byId = {};
      links.forEach(function (a) {
        byId[a.dataset.target] = byId[a.dataset.target] || [];
        byId[a.dataset.target].push(a);
      });
      var activeId = "";
      function setActive(id) {
        if (id === activeId) return;
        activeId = id;
        links.forEach(function (a) { a.classList.toggle("active", a.dataset.target === id); });
        if (chips) {
          var on = chips.querySelector("a.active");
          if (on) {
            var left = on.offsetLeft - chips.clientWidth / 2 + on.clientWidth / 2;
            chips.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
          }
        }
      }
      function onScroll() {
        var y = window.scrollY + 130;
        var cur = headings[0] ? headings[0].id : "";
        for (var i = 0; i < headings.length; i++) {
          var top = headings[i].getBoundingClientRect().top + window.scrollY;
          if (top <= y) cur = headings[i].id; else break;
        }
        // 只高亮 h2 对应的目录项
        var h2 = "";
        for (var j = 0; j < items.length; j++) {
          if (items[j].el.id === cur) { h2 = cur; break; }
          var t = items[j].el.getBoundingClientRect().top + window.scrollY;
          if (t <= y) h2 = items[j].el.id;
        }
        setActive(h2 || cur);
      }
      var raf = 0;
      window.addEventListener("scroll", function () {
        if (raf) return;
        raf = requestAnimationFrame(function () { raf = 0; onScroll(); });
      }, { passive: true });
      onScroll();

      /* ---------- 代码块复制按钮 ---------- */
      article.querySelectorAll("pre").forEach(function (pre) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "help-copy";
        btn.textContent = "复制";
        btn.addEventListener("click", function () {
          var code = pre.querySelector("code");
          var text = code ? code.textContent : pre.textContent;
          function done() {
            btn.textContent = "已复制";
            btn.classList.add("copied");
            setTimeout(function () { btn.textContent = "复制"; btn.classList.remove("copied"); }, 1600);
          }
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(done).catch(function () { btn.textContent = "复制失败"; });
          } else {
            var ta = document.createElement("textarea");
            ta.value = text;
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand("copy"); done(); } catch (e) { /* ignore */ }
            document.body.removeChild(ta);
          }
        });
        pre.appendChild(btn);
      });

      /* ---------- 表格包裹，便于横向滚动 ---------- */
      article.querySelectorAll("table").forEach(function (t) {
        // CSS 已处理 display:block overflow-x；无需额外包裹
      });
    })
    .catch(fail);
})();
