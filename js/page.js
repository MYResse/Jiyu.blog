(function () {
  var el = document.getElementById("page");
  if (!el) return;
  var params = new URLSearchParams(location.search);
  var name = (params.get("page") || "").replace(/[^a-z0-9-]/gi, "");
  if (!name) {
    el.innerHTML = '<p class="placeholder">没有指定页面。</p>';
    return;
  }
  fetch("pages/" + encodeURIComponent(name) + ".md")
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.text(); })
    .then(function (src) {
      var out = mdToHtml(src);
      var m = out.meta;
      document.title = (m.title || name) + " · 纪遇的花";
      el.innerHTML =
        '<div class="article-top"><a class="crumb" href="index.html">纪遇的花</a><span class="crumb-sep">/</span><span class="crumb-cur">' + escapeHtml(m.title || name) + "</span></div>" +
        '<header class="article-head">' +
        (m.title ? '<h1 class="article-title">' + escapeHtml(m.title) + "</h1>" : "") +
        (m.summary ? '<p class="article-dek">' + escapeHtml(m.summary) + "</p>" : "") +
        "</header>" +
        '<div class="article-body post-content prose">' + out.html + "</div>";
    })
    .catch(function () {
      el.innerHTML = '<p class="placeholder">页面加载失败，请确认页面文件存在。</p>';
    });
})();
