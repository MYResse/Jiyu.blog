(function () {
  var leadEl = document.getElementById("lead");
  var recentEl = document.getElementById("recent");
  var platesEl = document.getElementById("plates");
  var platesSection = document.getElementById("plates-section");
  var yearsEl = document.getElementById("years");
  var sparksEl = document.getElementById("sparks");

  function esc(s) { return window.escapeHtml(s); }
  function fmtDate(d) { return String(d || "").replace(/-/g, "."); }
  function fmtMD(d) {
    var p = String(d || "").split("-");
    return p.length === 3 ? p[1] + "." + p[2] : String(d || "");
  }
  function cnNum(n) {
    return String(n).split("").map(function (c) { return "〇一二三四五六七八九"[Number(c)] || c; }).join("");
  }
  function season(month) {
    if (month >= 3 && month <= 5) return "春";
    if (month >= 6 && month <= 8) return "夏";
    if (month >= 9 && month <= 10) return "秋";
    return "冬";
  }
  function postUrl(p) { return "/post/" + encodeURIComponent(p.slug); }

  function fillMasthead(posts) {
    var now = new Date();
    var issueLine = document.getElementById("issue-line");
    if (issueLine) issueLine.textContent = cnNum(now.getFullYear()) + " · " + season(now.getMonth() + 1);

    var years = posts.map(function (p) { return Number(String(p.date).slice(0, 4)) || 0; }).filter(Boolean);
    var first = years.length ? Math.min.apply(null, years) : now.getFullYear();
    var last = years.length ? Math.max.apply(null, years) : now.getFullYear();
    var latest = posts[0] ? posts[0].date : "";

    var total = document.getElementById("meta-total");
    var span = document.getElementById("meta-span");
    var lat = document.getElementById("meta-latest");
    if (total) total.textContent = posts.length + " 篇";
    if (span) span.textContent = first + " — " + last;
    if (lat) lat.textContent = latest ? "最近更新 " + fmtDate(latest) : "";
  }

  function renderLead(lead) {
    if (!leadEl || !lead) return;
    var cover = lead.cover
      ? '<a class="lead-media" href="' + postUrl(lead) + '"><img src="' + esc(lead.cover) + '" alt="' + esc(lead.title) + '" loading="eager"></a>'
      : "";
    leadEl.className = "lead" + (lead.cover ? "" : " no-cover");
    leadEl.innerHTML = cover +
      '<div class="lead-body">' +
      '<p class="kicker">本期主文 · ' + esc(fmtDate(lead.date)) + "</p>" +
      '<h2 class="lead-title"><a href="' + postUrl(lead) + '">' + esc(lead.title) + "</a></h2>" +
      (lead.summary ? '<p class="lead-dek">' + esc(lead.summary) + "</p>" : "") +
      '<p class="lead-meta">纪遇 · 约 ' + (lead.minutes || 1) + " 分钟</p>" +
      '<a class="read-more" href="' + postUrl(lead) + '">读这篇 <span aria-hidden="true">→</span></a>' +
      "</div>";
  }

  function renderRecent(posts) {
    if (!recentEl) return;
    recentEl.innerHTML = posts.map(function (p) {
      return '<li><a class="recent-item" href="' + postUrl(p) + '">' +
        '<span class="recent-date">' + esc(fmtMD(p.date)) + "</span>" +
        "<div>" +
        '<h3 class="recent-title">' + esc(p.title) + "</h3>" +
        (p.summary ? '<p class="recent-dek">' + esc(p.summary) + "</p>" : "") +
        "</div></a></li>";
    }).join("");
  }

  function renderPlates(posts) {
    if (!platesEl || !platesSection) return;
    if (posts.length < 2) { platesSection.hidden = true; return; }
    platesSection.hidden = false;
    platesEl.innerHTML = posts.map(function (p) {
      return '<a class="plate" href="' + postUrl(p) + '">' +
        "<figure>" +
        '<img src="' + esc(p.cover) + '" alt="' + esc(p.title) + '" loading="lazy">' +
        "<figcaption><span class=\"plate-title\">" + esc(p.title) + "</span>" +
        '<span class="plate-date">' + esc(fmtMD(p.date)) + "</span></figcaption>" +
        "</figure></a>";
    }).join("");
  }

  function renderYears(posts) {
    if (!yearsEl) return;
    var counts = {};
    posts.forEach(function (p) {
      var y = String(p.date).slice(0, 4);
      counts[y] = (counts[y] || 0) + 1;
    });
    var years = Object.keys(counts).sort(function (a, b) { return a < b ? 1 : -1; });
    yearsEl.innerHTML = years.map(function (y) {
      return '<li><a href="/archives#' + y + '">' +
        '<span class="year-cn">' + cnNum(y) + "</span>" +
        '<span class="year-count">' + counts[y] + " 篇</span></a></li>";
    }).join("");
  }

  function renderSparks(sparks) {
    if (!sparksEl) return;
    var list = (sparks || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 3);
    sparksEl.innerHTML = list.length
      ? list.map(function (s) {
        return '<div class="spark"><span class="spark-date">' + esc(fmtDate(s.date)) + "</span>" +
          '<p class="spark-text">' + esc(s.text) + "</p></div>";
      }).join("")
      : '<p class="placeholder">还没有碎片。</p>';
  }

  var pPosts = fetch("/posts/index.json").then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  });
  var pSparks = fetch("/sparks.json").then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });

  Promise.all([pPosts, pSparks]).then(function (res) {
    var posts = res[0].slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.slug < b.slug ? -1 : 1;
    });
    if (!posts.length) throw new Error("empty");

    var lead = posts.filter(function (p) { return p.lead; })[0] ||
      posts.filter(function (p) { return p.cover; })[0] ||
      posts[0];
    var rest = posts.filter(function (p) { return p.slug !== lead.slug; });

    fillMasthead(posts);
    renderLead(lead);
    renderRecent(rest.slice(0, 4));
    renderPlates(rest.filter(function (p) { return p.cover; }).slice(0, 3));
    renderYears(posts);
    renderSparks(res[1]);
  }).catch(function () {
    if (leadEl) leadEl.innerHTML = '<p class="placeholder">内容加载失败，请刷新重试。</p>';
    if (recentEl) recentEl.innerHTML = '<li class="placeholder">内容加载失败。</li>';
    if (yearsEl) yearsEl.innerHTML = '<li class="placeholder">内容加载失败。</li>';
    if (sparksEl) sparksEl.innerHTML = '<p class="placeholder">内容加载失败。</p>';
  });
})();
