(function () {
  var el = document.getElementById("talk");
  if (!el) return;

  function esc(s) { return window.escapeHtml(s); }
  function fmtDate(d) { return String(d || "").replace(/-/g, "."); }

  fetch("/sparks.json")
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .then(function (list) {
      list = (list || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      el.innerHTML = list.length
        ? list.map(function (s) {
          return '<div class="talk-item">' +
            '<span class="talk-date">' + esc(fmtDate(s.date)) + "</span>" +
            '<p class="talk-text">' + esc(s.text) + "</p>" +
            "</div>";
        }).join("")
        : '<p class="talk-empty">还没有碎片。想到哪句，就先放在这里。</p>';
    })
    .catch(function () {
      el.innerHTML = '<p class="placeholder">碎片加载失败，请刷新重试。</p>';
    });
})();
