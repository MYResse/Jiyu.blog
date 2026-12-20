(function () {
  var el = document.getElementById("talk");
  if (!el) return;

  function esc(s) { return window.escapeHtml(s); }
  function fmtDate(d) { return String(d || "").replace(/-/g, "."); }

  var stamp = "?t=" + Date.now();
  fetch("/talk.json" + stamp, { cache: "no-store" })
    .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
    .catch(function () {
      return fetch("/sparks.json" + stamp, { cache: "no-store" })
        .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (list) { return { items: list }; });
    })
    .then(function (data) {
      var list = ((data && data.items) || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; });
      if (data && data.intro) {
        var dek = document.querySelector(".page-talk .article-dek");
        if (dek) dek.textContent = data.intro;
      }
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
