(function () {
  var el = document.getElementById("archive");
  var navEl = document.getElementById("year-nav");
  if (!el) return;

  function esc(s) { return window.escapeHtml(s); }
  function fmtMD(d) {
    var p = String(d || "").split("-");
    return p.length === 3 ? p[1] + "." + p[2] : String(d || "");
  }
  function cnNum(n) {
    return String(n).split("").map(function (c) { return "〇一二三四五六七八九"[Number(c)] || c; }).join("");
  }
  var built = "";
  function postUrl(p) { return "/post/" + encodeURIComponent(p.slug) + (built ? "?v=" + encodeURIComponent(built) : ""); }

  var stamp = "?t=" + Date.now();
  Promise.all([
    fetch("/posts/index.json" + stamp, { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); }),
    fetch("/site.json" + stamp, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; })
  ])
    .then(function (res) {
      var posts = res[0];
      built = (res[1] && res[1].built) || "";
      posts.sort(function (a, b) {
        if (a.date !== b.date) return a.date < b.date ? 1 : -1;
        return a.slug < b.slug ? -1 : 1;
      });

      var byYear = {};
      posts.forEach(function (p) {
        var y = String(p.date).slice(0, 4);
        (byYear[y] = byYear[y] || []).push(p);
      });
      var years = Object.keys(byYear).sort(function (a, b) { return a < b ? 1 : -1; });

      if (navEl) {
        navEl.innerHTML = years.map(function (y) {
          return '<a href="#' + y + '">' + y + '<span class="n">' + byYear[y].length + "</span></a>";
        }).join("");
      }

      el.innerHTML = years.map(function (y) {
        var list = byYear[y].map(function (p) {
          return '<li class="arch-item">' +
            '<span class="arch-date">' + esc(fmtMD(p.date)) + "</span>" +
            "<div>" +
            '<p class="arch-title"><a href="' + postUrl(p) + '">' + esc(p.title) + "</a></p>" +
            "</div></li>";
        }).join("");
        return '<section class="year-block" id="' + y + '">' +
          "<div>" +
          '<div class="year-big">' + y + "</div>" +
          '<span class="year-sub">' + cnNum(y) + " · " + byYear[y].length + " 篇</span>" +
          "</div>" +
          '<ul class="arch-list">' + list + "</ul>" +
          "</section>";
      }).join("") || '<p class="placeholder">还没有文章。</p>';
    })
    .catch(function () {
      el.innerHTML = '<p class="placeholder">文章加载失败，请刷新重试。</p>';
    });
})();
