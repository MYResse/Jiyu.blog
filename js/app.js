(function () {
  var leadEl = document.getElementById("lead");
  var platesEl = document.getElementById("plates");
  var platesSection = document.getElementById("plates-section");
  var notesSection = document.getElementById("notes-section");
  var homeNotesEl = document.getElementById("home-notes");
  var englishSection = document.getElementById("english-section");
  var homeEnglishEl = document.getElementById("home-english");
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
  var built = "";
  function postUrl(p) { return "/post/" + encodeURIComponent(p.slug) + (built ? "?v=" + encodeURIComponent(built) : ""); }

  function fillMasthead(posts, notes) {
    var now = new Date();
    var issueLine = document.getElementById("issue-line");
    if (issueLine) issueLine.textContent = cnNum(now.getFullYear()) + " · " + season(now.getMonth() + 1);

    var years = posts.map(function (p) { return Number(String(p.date).slice(0, 4)) || 0; }).filter(Boolean);
    var first = years.length ? Math.min.apply(null, years) : now.getFullYear();
    var last = years.length ? Math.max.apply(null, years) : now.getFullYear();
    var latest = posts[0] ? posts[0].date : "";
    if (notes[0] && notes[0].date > latest) latest = notes[0].date;

    var total = document.getElementById("meta-total");
    var span = document.getElementById("meta-span");
    var lat = document.getElementById("meta-latest");
    if (total) total.textContent = posts.length + " 篇长文" + (notes.length ? " · " + notes.length + " 则随笔" : "");
    if (span) span.textContent = first + " — " + last;
    if (lat) lat.textContent = latest ? "最近更新 " + fmtDate(latest) : "";

    var projectCount = document.getElementById("project-count");
    if (projectCount) projectCount.textContent = posts.length + " 篇";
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

  function renderPlates(posts) {
    if (!platesEl || !platesSection) return;
    if (posts.length < 1) { platesSection.hidden = true; return; }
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

  function renderSparks(talk) {
    if (!sparksEl) return;
    var list = ((talk && talk.items) || []).slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }).slice(0, 1);
    sparksEl.innerHTML = list.length
      ? list.map(function (s) {
        return '<p class="compact-note"><span class="compact-date">' + esc(fmtDate(s.date)) + "</span>" +
          esc(String(s.text).split("\n")[0]) + "</p>";
      }).join("")
      : '<p class="placeholder">还没有碎片。</p>';
  }

  function renderNow(now) {
    var el = document.getElementById("now-teaser");
    var metaEl = document.getElementById("now-updated");
    if (!el) return;
    if (!now || !now.excerpt) {
      el.innerHTML = '<p class="compact-note">正在做的事，写在「在场」那一页。</p>';
      return;
    }
    el.innerHTML = '<p class="compact-note">' + esc(now.excerpt) + "</p>";
    if (metaEl && now.updated) metaEl.textContent = "最近更新 " + fmtDate(now.updated);
  }

  function renderNotes(notes) {
    if (!notesSection || !homeNotesEl) return;
    var list = (notes || []).slice(0, 2);
    notesSection.hidden = list.length === 0;
    homeNotesEl.innerHTML = list.map(function (n) {
      var desc = n.dek || n.summary || "";
      var meta = ["随笔"];
      if (n.tags && n.tags.length) meta.push(n.tags.map(function (t) { return "【" + t + "】"; }).join(""));
      meta.push("约 " + (n.minutes || 1) + " 分钟");
      return '<a class="home-note" href="/note/' + encodeURIComponent(n.slug) + '">' +
        '<span class="home-note-date">' + esc(fmtDate(n.date)) + "</span>" +
        '<span class="home-note-body">' +
        '<span class="home-note-title">' + esc(n.title) + "</span>" +
        (desc ? '<span class="home-note-summary">' + esc(desc) + "</span>" : "") +
        '<span class="home-note-meta">' + esc(meta.join(" · ")) + "</span>" +
        "</span>" +
        '<span class="home-note-arrow" aria-hidden="true">→</span>' +
        "</a>";
    }).join("");
  }

  function renderEnglish(entries) {
    if (!englishSection || !homeEnglishEl) return;
    var list = (entries || []).slice(0, 1);
    englishSection.hidden = list.length === 0;
    homeEnglishEl.innerHTML = list.map(function (e) {
      var href = "/english-note/" + encodeURIComponent(e.slug);
      var chips = (e.words || []).map(function (w) { return "<span>" + esc(w) + "</span>"; }).join("");
      return '<a class="home-english-card" href="' + href + '">' +
        '<span class="home-english-top"><span class="home-english-kicker">' + esc(e.kicker || "英文笔记 · 观影查词") + '</span><time datetime="' + esc(e.date) + '">' + esc(fmtDate(e.date)) + "</time></span>" +
        '<span class="home-english-title">' + esc(e.title) + "</span>" +
        (e.movieEn ? '<span class="home-english-en">' + esc(e.movieEn) + "</span>" : "") +
        (e.dek ? '<span class="home-english-dek">' + esc(e.dek) + "</span>" : "") +
        '<span class="english-chips" aria-label="本片词表">' + chips + "</span>" +
        '<span class="home-english-foot"><span>' + (e.wordCount ? esc(e.wordCount) + " 个词 · " : "") + "约 " + esc(e.minutes || 1) + ' 分钟</span><span class="home-english-more">打开这份笔记 <span aria-hidden="true">→</span></span></span>' +
        "</a>";
    }).join("");
  }

  function renderYears(posts) {
    if (!yearsEl) return;
    var counts = {};
    posts.forEach(function (p) {
      var y = String(p.date).slice(0, 4);
      counts[y] = (counts[y] || 0) + 1;
    });
    var all = Object.keys(counts).map(Number).filter(Boolean);
    var max = all.length ? Math.max.apply(null, all) : new Date().getFullYear();
    var list = [max, max - 1, max - 2].filter(function (y) { return y >= 2000; });
    yearsEl.innerHTML = list.map(function (y) {
      var c = counts[String(y)] || 0;
      return '<li><a href="/archives#' + y + '">' +
        '<span class="year-label"><span class="y">' + y + "</span> 年</span>" +
        '<span class="year-count">' + (c ? c + " 篇" : "—") + "</span></a></li>";
    }).join("");
  }

  var stamp = "?t=" + Date.now();
  var pPosts = fetch("/posts/index.json" + stamp, { cache: "no-store" }).then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  });
  var pTalk = fetch("/talk.json" + stamp, { cache: "no-store" }).then(function (r) {
    if (!r.ok) throw new Error("HTTP " + r.status);
    return r.json();
  }).catch(function () {
    return fetch("/sparks.json" + stamp, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  });
  var pNotes = fetch("/notes.json" + stamp, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  var pNow = fetch("/now.json" + stamp, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
  var pEnglish = fetch("/english.json" + stamp, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : []; }).catch(function () { return []; });
  var pSite = fetch("/site.json" + stamp, { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : {}; }).catch(function () { return {}; });

  Promise.all([pPosts, pTalk, pNotes, pNow, pSite, pEnglish]).then(function (res) {
    var posts = res[0].slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.slug < b.slug ? -1 : 1;
    });
    var notes = res[2].slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? 1 : -1;
      return a.slug < b.slug ? -1 : 1;
    });
    var talk = Array.isArray(res[1]) ? { items: res[1] } : (res[1] || {});
    built = (res[4] && res[4].built) || "";
    if (!posts.length) throw new Error("empty");

    var lead = posts.filter(function (p) { return p.lead; })[0] ||
      posts.filter(function (p) { return p.cover; })[0] ||
      posts[0];
    var rest = posts.filter(function (p) { return p.slug !== lead.slug; });

    fillMasthead(posts, notes);
    renderLead(lead);
    renderPlates(rest.filter(function (p) { return p.cover; }).slice(0, 3));
    renderSparks(talk);
    renderNow(res[3]);
    renderNotes(notes);
    renderEnglish(res[5]);
    renderYears(posts);
  }).catch(function () {
    if (leadEl) leadEl.innerHTML = '<p class="placeholder">内容加载失败，请刷新重试。</p>';
    if (yearsEl) yearsEl.innerHTML = '<li class="placeholder">内容加载失败。</li>';
    if (sparksEl) sparksEl.innerHTML = '<p class="placeholder">内容加载失败。</p>';
  });
})();
