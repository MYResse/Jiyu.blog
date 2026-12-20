(function () {
  var THEME_KEY = "blog-theme";
  var theme = localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", theme);

  function escapeHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
  window.escapeHtml = escapeHtml;

  var NAV = [
    { href: "/notes", file: "notes", label: "随笔" },
    { href: "/english", file: "english", label: "英文笔记" },
    { href: "/archives", file: "archives", label: "文章" },
    { href: "/now", file: "now", label: "在场" },
    { href: "/about", file: "about", label: "关于" },
    { href: "/talk", file: "talk", label: "碎片" },
    { href: "/links", file: "links", label: "友链" }
  ];

  function currentFile() {
    var path = (location.pathname || "/").toLowerCase();
    if (path.indexOf("/note/") === 0 || path.indexOf("/tag/") === 0) return "notes";
    if (path.indexOf("/english-note/") === 0) return "english";
    var f = (path.split("/").pop() || "index.html");
    return f.replace(/\.html$/, "");
  }

  function renderTopbar() {
    var el = document.getElementById("site-topbar");
    if (!el) return;
    var cur = currentFile();
    var links = NAV.map(function (n) {
      return '<a class="' + (n.file === cur ? "active" : "") + '" href="' + n.href + '">' + n.label + "</a>";
    }).join("");
    el.innerHTML =
      '<div class="topbar-inner">' +
      '<div class="tb-brand"><a class="brand" href="/">纪遇的花</a><span class="brand-en">Jiyu\'s Flowers</span></div>' +
      '<nav class="tb-nav" aria-label="栏目">' + links + "</nav>" +
      '<div class="tb-right"><button class="theme-btn" id="theme-btn" type="button" title="切换深色 / 浅色模式" aria-label="切换深色模式">' +
      (theme === "dark" ? "☀" : "☾") +
      "</button></div>" +
      "</div>";
    var btn = document.getElementById("theme-btn");
    if (btn) {
      btn.addEventListener("click", function () {
        theme = theme === "dark" ? "light" : "dark";
        localStorage.setItem(THEME_KEY, theme);
        document.documentElement.setAttribute("data-theme", theme);
        btn.textContent = theme === "dark" ? "☀" : "☾";
      });
    }
  }

  function renderFooter() {
    var el = document.getElementById("site-footer");
    if (!el) return;
    var y = new Date().getFullYear();
    el.innerHTML =
      '<p class="footer-copy">© ' + y + ' 纪遇的花 · 网站是花园，网页里的内容是花。</p>' +
      '<nav class="footer-nav" aria-label="页脚">' +
      '<a href="/notes">随笔</a><a href="/english">英文笔记</a><a href="/archives">文章</a><a href="/now">在场</a><a href="/about">关于</a><a href="/talk">碎片</a><a href="/links">友链</a>' +
      "</nav>";
  }

  renderTopbar();
  renderFooter();

  // 图片挂了就 quietly 收起来，别在页面上留一个破图标
  document.addEventListener("error", function (e) {
    var el = e.target;
    if (!el || el.tagName !== "IMG") return;
    var lead = el.closest ? el.closest(".lead") : null;
    if (lead) {
      lead.classList.add("no-cover");
      var media = lead.querySelector(".lead-media");
      if (media) media.style.display = "none";
      return;
    }
    var fig = el.closest ? el.closest("figure") : null;
    if (fig) { fig.style.display = "none"; return; }
    el.style.display = "none";
  }, true);
})();
