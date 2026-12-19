// 一键发布脚本 v4：整库同步 + 静态渲染（干净网址）+ 自动推送
// 产物：
//   posts/<slug>.md   —— 规范化文章源
//   post/<slug>.html  —— 每篇文章的静态网页（网址 /post/<slug>，无需 ?slug=）
//   随笔（写作库/随笔/*.md）→ note-src/<slug>.md、note/<slug>.html、notes.html、notes.json
//   <name>.html       —— 独立页面（/about /now /discover）
//   posts/index.json  —— 首页与归档的列表数据
// 规则：普通 .md → 文章；page- 开头 → 页面；_ 开头忽略；published: false 跳过
// [[链接]] 自动转 /post/<slug> 网页链接；标题改动网页自动更新，网址由 slugs.json 记住
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync, mkdirSync, rmSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const postsDir = join(root, "posts");
const pagesDir = join(root, "pages");
const postHtmlDir = join(root, "post");
const noteSrcDir = join(root, "note-src");
const noteHtmlDir = join(root, "note");
const notesDataPath = join(root, "notes.json");
const notesIndexPath = join(root, "notes.html");
const configPath = join(root, "publish-config.json");
const tokenPath = join(root, ".publish-token.txt");
const slugsPath = join(root, "slugs.json");
const deksPath = join(root, "deks.json");
const dryRun = process.argv.includes("--dry-run");
const SITE_NAME = "纪遇的花";
const SITE_URL = "https://jiyusflowers.com";
const ASSET_VERSION = "20261219a";

console.log("==========================================");
console.log("  纪遇的花 · 一键发布");
console.log("==========================================");

let config = { github: { owner: "MYResse", repo: "Jiyu.blog" } };
if (existsSync(configPath)) {
  try { config = Object.assign(config, JSON.parse(readFileSync(configPath, "utf8"))); } catch (e) {}
}
const sourceDir = String(config.sourceDir || "").replace(/\\/g, "/");
const notesDir = String(config.notesDir || join(sourceDir, "..", "随笔")).replace(/\\/g, "/");
// 独立页面（关于 / 在场 / 碎片）的来源：blog = 直接改本目录下的 pages/*.md；
// vault = 继续从 Obsidian 写作库的 page-*.md 同步（旧行为）
const pagesFrom = String(config.pagesFrom || "blog").toLowerCase();
console.log(pagesFrom === "vault" ? "页面来源：Obsidian 写作库的 page-*.md" : "页面来源：本目录 pages/（写作库的 page-*.md 不参与）");
if (!sourceDir || !existsSync(sourceDir)) {
  console.log("");
  console.log("【首次使用】请先配置 Obsidian 写作库路径（编辑 " + configPath + "）。");
  console.log('  例如：{ "sourceDir": "E:/Obsidian/信息流/写作库" }');
  process.exit(0);
}

let slugsCache = {};
if (existsSync(slugsPath)) {
  try { slugsCache = JSON.parse(readFileSync(slugsPath, "utf8")); } catch (e) {}
}
// 编辑手记：给文章写一句导语（按 slug 对应），只在首页卡片和文章页显示
let deks = {};
if (existsSync(deksPath)) {
  try { deks = JSON.parse(readFileSync(deksPath, "utf8")); } catch (e) {}
}

// ================= 工具函数 =================
function parseMeta(src) {
  const meta = { title: "", slug: "", date: "", tags: [], categories: [], summary: "", featured: false, published: true, cover: "", lead: false, kicker: "" };
  const m = src.match(/^\s*---\s*\n([\s\S]*?)\n---\s*(?:\n|$)/);
  if (!m) return meta;
  const lines = m[1].split(/\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = lines[i].match(/^\s*([\w-]+)\s*:\s*(.*)$/);
    if (!kv) continue;
    const key = kv[1].toLowerCase();
    const val = kv[2].trim().replace(/^["']|["']$/g, "");
    if (key === "tags") {
      if (val.startsWith("[")) meta.tags = val.replace(/[\[\]]/g, "").split(",").map((t) => t.trim()).filter(Boolean);
      else if (val === "") { const l = []; while (i + 1 < lines.length && /^\s+-\s+.+/.test(lines[i + 1])) { l.push(lines[i + 1].replace(/^\s+-\s+/, "").trim()); i++; } meta.tags = l; }
      else meta.tags = val.split(/\s+/).filter(Boolean);
    } else if (key === "categories" || key === "category") {
      if (val.startsWith("[")) meta.categories = val.replace(/[\[\]]/g, "").split(",").map((t) => t.trim()).filter(Boolean);
      else if (val === "") { const l = []; while (i + 1 < lines.length && /^\s+-\s+.+/.test(lines[i + 1])) { l.push(lines[i + 1].replace(/^\s+-\s+/, "").trim()); i++; } meta.categories = l; }
      else meta.categories = val.split(/[\/,，]/).map((t) => t.trim()).filter(Boolean);
    } else if (key === "title") { meta.title = val; }
    else if (key === "slug") { meta.slug = val; }
    else if (key === "date") { meta.date = val; }
    else if (key === "summary") { meta.summary = val; }
    else if (key === "cover" || key === "image") { meta.cover = val; }
    else if (key === "dek") { meta.dek = val; }
    else if (key === "kicker" || key === "section") { meta.kicker = val; }
    else if (key === "lead") { meta.lead = val === "true" || val === "yes"; }
    else if (key === "featured") { meta.featured = val === "true" || val === "yes"; }
    else if (key === "published") { meta.published = val !== "false"; }
  }
  return meta;
}
function slugify(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
}
function shortHash(s, n) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h.toString(36).slice(0, n || 6);
}
async function translateTitle(text) {
  if (typeof fetch === "undefined") return "";
  try {
    const r = await fetch("https://api.mymemory.translated.net/get?q=" + encodeURIComponent(text.slice(0, 200)) + "&langpair=zh-CN|en-GB", { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return "";
    const j = await r.json();
    const t = (j.responseData && j.responseData.translatedText) || "";
    if (!t || /[\u4e00-\u9fff]/.test(t)) return "";
    return t;
  } catch (e) { return ""; }
}
function cleanSummary(s, max) {
  const out = String(s || "")
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]|#]+)(?:#[^\]|]+)?\]\]/g, "$1")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[*_>#\x60]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const limit = max || 60;
  return out.length > limit ? out.slice(0, limit).trim() + "…" : out;
}
// 找正文的第一句「正经话」：跳过标题、图片、引用、日期行、公众号导流行
function firstSentence(lines) {
  for (const raw of lines) {
    const t = String(raw).trim();
    if (!t || /^#{1,6}\s/.test(t) || /^!/.test(t) || /^[>|]/.test(t)) continue;
    if (/^\d{4}\s*[年./-]\s*\d{1,2}\s*[月./-]\s*\d{1,2}/.test(t)) continue;
    if (/^\d{1,2}[:：]\d{2}/.test(t)) continue;
    if (/^(星期|周)[一二三四五六日天]/.test(t)) continue;
    if (/^(公众号|文章|链接|反馈|封面|原文|图片来源|参考资料|参考|标签|分类|声明|说明|导语)\s*[:：]/.test(t)) continue;
    if (/[|｜]/.test(t)) continue;
    return t;
  }
  return "";
}
// 封面：优先 frontmatter 的 cover，其次正文第一张网络图片；本地文件路径一律跳过
function pickCover(meta, body) {
  const remote = (u) => /^https?:\/\//i.test(String(u || "").trim());
  if (remote(meta.cover)) return String(meta.cover).trim();
  const m = String(body || "").match(/!\[[^\]]*\]\((https?:\/\/[^)\s]+)\)/);
  return m ? m[1] : "";
}

// ================= Markdown → HTML（静态渲染器） =================
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
function mdInline(text) {
  let t = escapeHtml(text);
  t = t.replace(/\`([^\`\n]+)\`/g, "<code>$1</code>");
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (match, alt, src) {
    var a = (alt || "").trim().toLowerCase();
    var cls = "";
    if (a === "left" || a === "wrap-left" || a === "l") cls = ' class="img-left"';
    else if (a === "right" || a === "wrap-right" || a === "r") cls = ' class="img-right"';
    return '<img src="' + src + '" alt="' + escapeHtml(a) + '"' + cls + '>';
  });
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  t = t.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  return t;
}
function mdToHtml(src) {
  const meta = parseMeta(src);
  const fm = src.match(/^\s*---\s*\n[\s\S]*?\n---\s*(?:\n|$)/);
  const body = fm ? src.slice(fm[0].length) : src;
  const ls = body.replace(/\r\n?/g, "\n").split("\n");
  const html = [];
  let listType = null;
  let quoteLines = [];
  let codeBuf = null;
  function closeList() { if (listType) { html.push("</" + listType + ">"); listType = null; } }
  function closeQuote() { if (quoteLines.length) { html.push("<blockquote>" + mdToHtml(quoteLines.join("\n")).html + "</blockquote>"); quoteLines = []; } }
  function isBlockStart(line) { return /^(#{1,6}\s|>\s?|\`\`\`|[-*+]\s|\d+[.)]\s|-{3,}$)/.test(line); }
  for (let i = 0; i < ls.length; i++) {
    const line = ls[i];
    const trimmed = line.trim();
    if (codeBuf !== null) {
      if (/^\`\`\`/.test(trimmed)) {
        const langAttr = codeBuf.lang ? ' class="language-' + codeBuf.lang + '"' : "";
        html.push("<pre><code" + langAttr + ">" + escapeHtml(codeBuf.lines.join("\n")) + "</code></pre>");
        codeBuf = null;
      } else { codeBuf.lines.push(line); }
      continue;
    }
    if (/^\`\`\`/.test(trimmed)) { closeList(); closeQuote(); codeBuf = { lang: trimmed.slice(3).trim(), lines: [] }; continue; }
    if (trimmed === "") { closeList(); closeQuote(); continue; }
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) { closeList(); closeQuote(); html.push("<hr>"); continue; }
    const h = trimmed.match(/^(#{1,6})\s+(.*)$/);
    if (h) { closeList(); closeQuote(); const lv = h[1].length; html.push("<h" + lv + ">" + mdInline(h[2]) + "</h" + lv + ">"); continue; }
    if (/^>\s?/.test(trimmed)) { closeList(); quoteLines.push(trimmed.replace(/^>\s?/, "")); continue; }
    if (/^[-*+]\s+/.test(trimmed)) {
      closeQuote();
      if (listType !== "ul") { closeList(); html.push("<ul>"); listType = "ul"; }
      html.push("<li>" + mdInline(trimmed.replace(/^[-*+]\s+/, "")) + "</li>");
      continue;
    }
    if (/^\d+[.)]\s+/.test(trimmed)) {
      closeQuote();
      if (listType !== "ol") { closeList(); html.push("<ol>"); listType = "ol"; }
      html.push("<li>" + mdInline(trimmed.replace(/^\d+[.)]\s+/, "")) + "</li>");
      continue;
    }
    closeList(); closeQuote();
    const buf = [line];
    while (i + 1 < ls.length && ls[i + 1].trim() !== "" && !isBlockStart(ls[i + 1].trim())) { buf.push(ls[i + 1]); i++; }
    html.push("<p>" + mdInline(buf.join(" ")) + "</p>");
  }
  closeList(); closeQuote();
  if (codeBuf !== null) html.push("<pre><code>" + escapeHtml(codeBuf.lines.join("\n")) + "</code></pre>");
  return { meta: meta, html: html.join("\n") };
}

function fmtDate(d) { return String(d || "").replace(/-/g, "."); }
function fmtWeekday(d) {
  const m = String(d || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return "";
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return "星期" + "日一二三四五六"[day];
}
function socialHead(title, description, url, type, image) {
  const lines = [
    '<meta property="og:site_name" content="' + escapeHtml(SITE_NAME) + '">',
    '<meta property="og:title" content="' + escapeHtml(title) + '">',
    description ? '<meta property="og:description" content="' + escapeHtml(description) + '">' : "",
    '<meta property="og:type" content="' + escapeHtml(type || "website") + '">',
    '<meta property="og:url" content="' + escapeHtml(url) + '">',
    '<link rel="canonical" href="' + escapeHtml(url) + '">',
    image ? '<meta property="og:image" content="' + escapeHtml(image) + '">' : "",
    '<meta name="twitter:card" content="' + (image ? "summary_large_image" : "summary") + '">'
  ].filter(Boolean);
  return lines.join("\n") + "\n";
}
function pageHead(title, description, bodyClass, extraHead) {
  return '<!DOCTYPE html>\n<html lang="zh-CN" data-theme="light">\n<head>\n<meta charset="UTF-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + escapeHtml(title) + '</title>\n' +
    (description ? '<meta name="description" content="' + escapeHtml(description) + '">\n' : '') +
    (extraHead || "") +
    '<link rel="icon" type="image/svg+xml" href="/favicon.svg">\n<link rel="preconnect" href="https://cdn.jsdelivr.net">\n<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/lxgw-wenkai-webfont@1.7.0/style.css">\n<link rel="stylesheet" href="/css/style.css?v=' + ASSET_VERSION + '">\n</head>\n<body class="' + (bodyClass || "") + '">\n<div class="layout">\n  <header class="topbar" id="site-topbar"></header>\n  <main class="main">\n    <div class="main-inner">\n';
}
const pageFoot = '      <footer class="site-footer" id="site-footer"></footer>\n    </div>\n  </main>\n</div>\n<script src="/js/common.js?v=' + ASSET_VERSION + '"></script>\n</body>\n</html>\n';

// 文章正文整理：去掉与封面重复的首图；首行日期做成 dateline；第一段加 lede（首字下沉）
function prepareBody(html, cover, date) {
  let out = String(html || "");
  if (cover) {
    out = out.replace(/^<p><img src="([^"]+)"[^>]*><\/p>\s*/, function (m, src) {
      return src === cover ? "" : m;
    });
  }
  out = out.replace(/^<p>([\s\S]*?)<\/p>/, function (m, inner) {
    const text = inner.replace(/<[^>]+>/g, "").trim();
    if (!/^\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日/.test(text)) return m;
    const parts = String(date || "").split("-").map(function (x) { return parseInt(x, 10); });
    if (parts.length === 3) {
      const same = new RegExp("^" + parts[0] + "\\s*年\\s*0?" + parts[1] + "\\s*月\\s*0?" + parts[2] + "\\s*日");
      if (same.test(text)) return "";
    }
    return '<p class="dateline">' + inner + "</p>";
  });
  // 只有一个链接的段落（多半是“原文”链接）降为小字
  out = out.replace(/<p><a ([^>]+)>([\s\S]*?)<\/a>\s*<\/p>/, '<p class="metaline"><a $1>$2</a></p>');
  const re = /<p([^>]*)>/g;
  let m;
  while ((m = re.exec(out))) {
    if (/dateline|metaline/.test(m[1])) continue;
    const open = "<p" + m[1] + ">";
    const cls = /class="/.test(m[1])
      ? open.replace(/class="([^"]*)"/, 'class="$1 lede"')
      : '<p class="lede">';
    return out.slice(0, m.index) + cls + out.slice(m.index + open.length);
  }
  return out;
}

function renderPostHtml(entry, prev, next) {
  const title = entry.title || "文章";
  const date = entry.date || "";
  const minutes = entry.minutes || 1;
  const cover = entry.cover
    ? '<figure class="article-cover"><img src="' + escapeHtml(entry.cover) + '" alt="' + escapeHtml(title) + '"></figure>'
    : "";
  const dek = entry.dek ? '<p class="article-dek">' + escapeHtml(entry.dek) + "</p>" : "";
  const navHtml = (prev || next)
    ? '<nav class="post-nav">' +
      (prev ? '<a class="prev" href="/post/' + encodeURIComponent(prev.slug) + '"><span class="dir">上一篇</span><span class="ttl">' + escapeHtml(prev.title) + "</span></a>" : "<span></span>") +
      (next ? '<a class="next" href="/post/' + encodeURIComponent(next.slug) + '"><span class="dir">下一篇</span><span class="ttl">' + escapeHtml(next.title) + "</span></a>" : "<span></span>") +
      "</nav>"
    : "";
  return pageHead(title + " · " + SITE_NAME, entry.summary || "", "page-post") +
    '<article class="article">' +
    '<div class="article-top"><a class="crumb" href="/">纪遇的花</a><span class="crumb-sep">/</span><span class="crumb-cur">长文</span></div>' +
    cover +
    '<header class="article-head">' +
    '<p class="kicker">' + escapeHtml(fmtDate(date)) + " · 约 " + minutes + " 分钟</p>" +
    '<h1 class="article-title">' + escapeHtml(title) + "</h1>" +
    dek +
    "</header>" +
    '<div class="article-body post-content">' + prepareBody(entry.html, entry.cover, entry.date) + "</div>" +
    '<div class="endmark" aria-hidden="true">· · ·</div>' +
    navHtml +
    '<p class="article-back"><a class="crumb" href="/">← 回到花园</a></p>' +
    "</article>" + pageFoot;
}
function renderPageHtml(name, meta, html) {
  const title = meta.title || name;
  const lead = meta.summary || "";
  return pageHead(title + " · " + SITE_NAME, lead, "page-" + name) +
    '<article class="article page-article">' +
    '<div class="article-top"><a class="crumb" href="/">纪遇的花</a><span class="crumb-sep">/</span><span class="crumb-cur">' + escapeHtml(title) + "</span></div>" +
    '<header class="article-head">' +
    '<h1 class="article-title">' + escapeHtml(title) + "</h1>" +
    (lead ? '<p class="article-dek">' + escapeHtml(lead) + "</p>" : "") +
    "</header>" +
    '<div class="article-body post-content prose">' + prepareBody(html, "") + "</div>" +
    "</article>" + pageFoot;
}

// ================= 随笔 =================
function renderNoteHtml(entry, prev, next) {
  const title = entry.title || "随笔";
  const date = entry.date || "";
  const minutes = entry.minutes || 1;
  const desc = entry.dek || entry.summary || "";
  const url = SITE_URL + "/note/" + encodeURIComponent(entry.slug);
  const cover = entry.cover
    ? '<figure class="article-cover"><img src="' + escapeHtml(entry.cover) + '" alt="' + escapeHtml(title) + '"></figure>'
    : "";
  const dek = entry.dek ? '<p class="article-dek">' + escapeHtml(entry.dek) + "</p>" : "";
  const navHtml = (prev || next)
    ? '<nav class="post-nav note-nav">' +
      (prev ? '<a class="prev" href="/note/' + encodeURIComponent(prev.slug) + '"><span class="dir">上一篇随笔</span><span class="ttl">' + escapeHtml(prev.title) + "</span></a>" : "<span></span>") +
      (next ? '<a class="next" href="/note/' + encodeURIComponent(next.slug) + '"><span class="dir">下一篇随笔</span><span class="ttl">' + escapeHtml(next.title) + "</span></a>" : "<span></span>") +
      "</nav>"
    : "";
  return pageHead(title + " · 随笔 · " + SITE_NAME, desc, "page-note", socialHead(title + " · 随笔 · " + SITE_NAME, desc, url, "article", entry.cover || "")) +
    '<article class="article note-article">' +
    '<div class="article-top"><a class="crumb" href="/">纪遇的花</a><span class="crumb-sep">/</span><a class="crumb" href="/notes">随笔</a><span class="crumb-sep">/</span><span class="crumb-cur">' + escapeHtml(title) + "</span></div>" +
    cover +
    '<header class="article-head note-head">' +
    '<p class="kicker">随笔 · ' + escapeHtml(fmtDate(date)) + " · 约 " + minutes + " 分钟</p>" +
    '<h1 class="article-title">' + escapeHtml(title) + "</h1>" +
    dek +
    "</header>" +
    '<div class="article-body post-content note-body">' + prepareBody(entry.html, entry.cover || "", entry.date) + "</div>" +
    '<div class="endmark" aria-hidden="true">· · ·</div>' +
    navHtml +
    '<p class="article-back"><a class="crumb" href="/notes">← 回到随笔</a></p>' +
    "</article>" + pageFoot;
}

function renderNotesIndexHtml(entries) {
  const intro = "比碎片完整一点，比长文轻一点。路上想到的，先在这里落下来。";
  const desc = "纪遇的花 · 随笔：" + intro;
  const latest = entries.length ? entries[0].date : "";
  const stats = entries.length ? "共 " + entries.length + " 篇 · 最近更新 " + fmtDate(latest) : "还没有随笔";
  const cards = entries.length
    ? entries.map(function (entry) {
      const href = "/note/" + encodeURIComponent(entry.slug);
      return '<article class="note-entry" id="note-' + escapeHtml(entry.slug) + '">' +
        '<header class="note-entry-side">' +
        '<time class="note-entry-date" datetime="' + escapeHtml(entry.date) + '">' + escapeHtml(fmtDate(entry.date)) + "</time>" +
        '<span class="note-entry-weekday">' + escapeHtml(fmtWeekday(entry.date)) + "</span>" +
        '<span class="note-entry-mark" aria-hidden="true"></span>' +
        "</header>" +
        '<div class="note-entry-main">' +
        '<h2 class="note-entry-title"><a href="' + href + '">' + escapeHtml(entry.title) + "</a></h2>" +
        (entry.dek ? '<p class="note-entry-dek">' + escapeHtml(entry.dek) + "</p>" : "") +
        '<div class="article-body note-entry-body">' + prepareBody(entry.html, entry.cover || "", entry.date) + "</div>" +
        '<footer class="note-entry-foot"><span>随笔 · 约 ' + entry.minutes + ' 分钟</span><a class="note-permalink" href="' + href + '">打开这篇随笔 <span aria-hidden="true">→</span></a></footer>' +
        "</div></article>";
    }).join("")
    : '<p class="notes-empty">这里还没有落下的字。</p>';

  return pageHead("随笔 · " + SITE_NAME, desc, "page-notes", socialHead("随笔 · " + SITE_NAME, desc, SITE_URL + "/notes", "website")) +
    '<article class="article notes-article">' +
    '<div class="article-top"><a class="crumb" href="/">纪遇的花</a><span class="crumb-sep">/</span><span class="crumb-cur">随笔</span></div>' +
    '<header class="notes-head">' +
    '<p class="kicker">Notes · 随手记下</p>' +
    '<div class="notes-head-row">' +
    '<h1 class="notes-title">随笔</h1>' +
    '<p class="notes-intro">' + intro + "</p>" +
    "</div>" +
    '<p class="notes-meta"><span>' + stats + "</span></p>" +
    "</header>" +
    '<section class="notes-list" aria-label="随笔列表">' + cards + "</section>" +
    "</article>" + pageFoot;
}

async function syncNotes() {
  if (!existsSync(noteSrcDir)) mkdirSync(noteSrcDir, { recursive: true });
  if (!existsSync(noteHtmlDir)) mkdirSync(noteHtmlDir, { recursive: true });
  const files = existsSync(notesDir)
    ? readdirSync(notesDir).filter(function (f) { return f.toLowerCase().endsWith(".md") && !f.startsWith("_"); })
    : [];
  const records = [];
  for (const f of files) {
    const raw = readFileSync(join(notesDir, f), "utf8");
    const meta = parseMeta(raw);
    if (meta.published === false) { console.log("⏭ 跳过（未发布的随笔）: " + f); continue; }
    const key = "随笔/" + f;
    let slug = "";
    if (meta.slug) slug = slugify(meta.slug);
    else if (slugsCache[key]) slug = slugsCache[key];
    else {
      const base = basename(f, ".md");
      if (/^[a-z0-9-]+$/i.test(base)) slug = base.toLowerCase();
      else {
        const en = await translateTitle(meta.title || base);
        if (en) slug = slugify(en);
        else slug = "note-" + shortHash(key);
      }
    }
    if (!slug) slug = "note-" + shortHash(key);
    if (records.some(function (r) { return r.slug === slug; })) slug += "-" + shortHash(f, 4);
    slugsCache[key] = slug;
    const fullPath = join(notesDir, f);
    const stat = statSync(fullPath);
    const date = meta.date ? String(meta.date).slice(0, 10) : stat.birthtime.toISOString().slice(0, 10);
    let body = raw.replace(/^\s*---\s*\n[\s\S]*?\n---\s*(?:\n|$)/, "").trim();
    const title = meta.title || basename(f, ".md");
    const rawFirst = firstSentence(body.split("\n"));
    const curated = deks[slug] || meta.dek || meta.summary || "";
    const dek = curated ? cleanSummary(curated, 120) : "";
    const summary = dek || cleanSummary(rawFirst, 96);
    const fm = ["---", "title: " + title, "date: " + date];
    if (summary) fm.push("summary: " + summary.replace(/\n/g, " "));
    if (dek) fm.push("dek: " + dek.replace(/\n/g, " "));
    if (meta.cover) fm.push("cover: " + meta.cover);
    fm.push("slug: " + slug, "---", "", body);
    writeFileSync(join(noteSrcDir, slug + ".md"), fm.join("\n") + "\n", "utf8");
    records.push({ slug: slug, title: title, date: date, summary: summary, dek: dek, cover: meta.cover || "" });
  }

  const entries = records.map(function (rec) {
    const out = mdToHtml(readFileSync(join(noteSrcDir, rec.slug + ".md"), "utf8"));
    const plain = out.html.replace(/<[^>]+>/g, "");
    return Object.assign({}, rec, { html: out.html, minutes: Math.max(1, Math.round(plain.length / 400)) });
  });
  entries.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.slug < b.slug ? -1 : 1;
  });

  const activeSlugs = new Set(entries.map(function (e) { return e.slug; }));
  for (const f of readdirSync(noteSrcDir).filter(function (x) { return x.endsWith(".md"); })) {
    if (!activeSlugs.has(f.replace(/\.md$/, ""))) { rmSync(join(noteSrcDir, f)); console.log("已清理旧随笔源: " + f); }
  }
  for (const f of readdirSync(noteHtmlDir).filter(function (x) { return x.endsWith(".html"); })) {
    if (!activeSlugs.has(f.replace(/\.html$/, ""))) { rmSync(join(noteHtmlDir, f)); console.log("已清理旧随笔页: " + f); }
  }

  const publicEntries = entries.map(function (e) {
    return { slug: e.slug, title: e.title, date: e.date, summary: e.summary, dek: e.dek, minutes: e.minutes };
  });
  writeFileSync(notesDataPath, JSON.stringify(publicEntries, null, 2) + "\n", "utf8");
  for (let i = 0; i < entries.length; i++) {
    const prev = i > 0 ? entries[i - 1] : null;
    const next = i < entries.length - 1 ? entries[i + 1] : null;
    writeFileSync(join(noteHtmlDir, entries[i].slug + ".html"), renderNoteHtml(entries[i], prev, next), "utf8");
  }
  writeFileSync(notesIndexPath, renderNotesIndexHtml(entries), "utf8");
  writeFileSync(slugsPath, JSON.stringify(slugsCache, null, 2) + "\n", "utf8");
  console.log("已渲染 " + entries.length + " 篇随笔 → /notes");
}

// ================= 主流程 =================
async function sync() {
  const allFiles = readdirSync(sourceDir).filter((f) => f.toLowerCase().endsWith(".md") && !f.startsWith("_"));
  const publishList = [];
  const slugMap = {};
  for (const f of allFiles) {
    const src = readFileSync(join(sourceDir, f), "utf8");
    const meta = parseMeta(src);
    if (meta.published === false) { console.log("⏭ 跳过（published: false）: " + f); continue; }
    publishList.push({ f, meta });
    if (f.startsWith("page-")) continue;
    let slug = "";
    if (meta.slug) slug = slugify(meta.slug);
    else if (slugsCache[f]) slug = slugsCache[f];
    else {
      const base = basename(f, ".md");
      if (/^[a-z0-9-]+$/i.test(base)) slug = base.toLowerCase();
      else {
        const en = await translateTitle(meta.title || base);
        if (en) slug = slugify(en);
        else slug = "post-" + shortHash(f);
      }
    }
    slugMap[f] = slug;
    slugsCache[f] = slug;
  }
  const usedSlugs = {};
  for (const f of Object.keys(slugMap)) {
    let s = slugMap[f];
    if (usedSlugs[s]) s = s + "-" + shortHash(f, 4);
    usedSlugs[s] = true;
    slugMap[f] = s;
    slugsCache[f] = s;
  }
  writeFileSync(slugsPath, JSON.stringify(slugsCache, null, 2) + "\n", "utf8");

  const nameIndex = {};
  for (const f of Object.keys(slugMap)) nameIndex[basename(f, ".md").toLowerCase()] = slugMap[f];
  function convertWikilinks(body) {
    return body.replace(/!?\[\[([^\]|#\n]+)(?:#[^\]|\n]+)?(?:\|([^\]\n]+))?\]\]/g, function (match, target, alias) {
      const seg = String(target).trim().split("/").pop().trim();
      const key = seg.toLowerCase();
      if (Object.prototype.hasOwnProperty.call(nameIndex, key)) {
        const text = alias ? String(alias).trim() : seg;
        return "[" + text + "](/post/" + encodeURIComponent(nameIndex[key]) + ")";
      }
      if (/\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(key)) return "（图片：" + seg + "）";
      return alias ? String(alias).trim() : seg;
    });
  }

  if (!existsSync(pagesDir)) mkdirSync(pagesDir, { recursive: true });
  let postCount = 0, pageCount = 0, linkCount = 0;
  for (const item of publishList) {
    const f = item.f;
    const meta = item.meta;
    const isPage = f.startsWith("page-");
    if (isPage && pagesFrom !== "vault") continue;
    const src = readFileSync(join(sourceDir, f), "utf8");
    const title = meta.title || basename(f, ".md");
    const stat = statSync(join(sourceDir, f));
    const date = meta.date ? String(meta.date).slice(0, 10) : stat.birthtime.toISOString().slice(0, 10);
    let body = src.replace(/^\s*---\s*\n[\s\S]*?\n---\s*(?:\n|$)/, "").trim();
    const rawFirst = firstSentence(body.split("\n"));
    const before = (body.match(/\[\[/g) || []).length;
    body = convertWikilinks(body);
    linkCount += before;
    const tags = [];
    (meta.tags || []).concat(meta.categories || []).forEach((t) => { if (t && tags.indexOf(t) === -1) tags.push(t); });
    const summarySlug = slugMap[f];
    const curated = (summarySlug && deks[summarySlug]) || meta.summary || "";
    const dek = curated ? cleanSummary(curated, 120) : "";
    const summary = dek || cleanSummary(rawFirst, 64);
    const cover = isPage ? "" : pickCover(meta, body);
    const fm = ["---", "title: " + title, "date: " + date];
    if (tags.length) fm.push("tags: [" + tags.join(", ") + "]");
    fm.push("summary: " + summary.replace(/\n/g, " "));
    if (dek) fm.push("dek: " + dek);
    if (cover) fm.push("cover: " + cover);
    if (meta.featured) fm.push("featured: true");
    if (meta.lead) fm.push("lead: true");
    let target;
    if (isPage) {
      target = join(pagesDir, f.replace(/^page-/, ""));
      pageCount++;
    } else {
      fm.push("slug: " + slugMap[f]);
      target = join(postsDir, slugMap[f] + ".md");
      postCount++;
    }
    fm.push("---", "", body);
    writeFileSync(target, fm.join("\n") + "\n", "utf8");
  }
  console.log("共处理 " + postCount + " 篇文章、" + readdirSync(pagesDir).filter((x) => x.endsWith(".md")).length + " 个页面，转换 [[链接]] " + linkCount + " 处。");

  // 建索引（含正文 HTML）
  const entries = [];
  for (const f of readdirSync(postsDir).filter((x) => x.endsWith(".md"))) {
    const src = readFileSync(join(postsDir, f), "utf8");
    const out = mdToHtml(src);
    const plain = out.html.replace(/<[^>]+>/g, "");
    const date = out.meta.date || "1970-01-01";
    entries.push({
      slug: f.replace(/\.md$/, ""),
      title: out.meta.title || f,
      date: date,
      year: String(date).slice(0, 4),
      tags: out.meta.tags || [],
      summary: out.meta.summary || "",
      dek: out.meta.dek || "",
      featured: out.meta.featured === true,
      lead: out.meta.lead === true,
      cover: out.meta.cover || "",
      minutes: Math.max(1, Math.round(plain.length / 400)),
      html: out.html
    });
  }
  entries.sort((a, b) => (a.date !== b.date ? (a.date < b.date ? 1 : -1) : a.slug < b.slug ? -1 : 1));
  const indexData = entries.map(function (e) {
    return { slug: e.slug, title: e.title, date: e.date, year: e.year, tags: e.tags, summary: e.summary, dek: e.dek, featured: e.featured, lead: e.lead, cover: e.cover, minutes: e.minutes };
  });
  writeFileSync(join(postsDir, "index.json"), JSON.stringify(indexData, null, 2) + "\n", "utf8");
  console.log("文章索引已重建（共 " + entries.length + " 篇）。");

  // 渲染每篇文章的静态网页
  if (!existsSync(postHtmlDir)) mkdirSync(postHtmlDir, { recursive: true });
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const prev = i > 0 ? entries[i - 1] : null;
    const next = i < entries.length - 1 ? entries[i + 1] : null;
    writeFileSync(join(postHtmlDir, e.slug + ".html"), renderPostHtml(e, prev, next), "utf8");
  }
  console.log("已渲染 " + entries.length + " 篇静态文章页 → /post/<slug>");

  // 清理已删除文章的旧静态页
  for (const f of readdirSync(postHtmlDir).filter((x) => x.endsWith(".html"))) {
    const slug = f.replace(/\.html$/, "");
    if (!entries.some((e) => e.slug === slug)) { rmSync(join(postHtmlDir, f)); console.log("已清理旧页面: " + f); }
  }

  // 渲染独立页面到根目录（/about /now /discover）
  for (const f of readdirSync(pagesDir).filter((x) => x.endsWith(".md"))) {
    const name = f.replace(/\.md$/, "");
    const out = mdToHtml(readFileSync(join(pagesDir, f), "utf8"));
    writeFileSync(join(root, name + ".html"), renderPageHtml(name, out.meta, out.html), "utf8");
    console.log("已渲染页面: /" + name);
  }

  // 写作库「随笔」文件夹 → 独立随笔流
  await syncNotes();
}

function commitAll(msg) {
  execSync("git add -A", { cwd: root, stdio: "pipe" });
  execSync('git commit -m "' + msg + '" --allow-empty', { cwd: root, stdio: "pipe" });
}
function pushOnce() {
  const token = readFileSync(tokenPath, "utf8").trim();
  const owner = config.github.owner;
  const basic = Buffer.from(owner + ":" + token).toString("base64");
  execSync('git -c http.extraheader="AUTHORIZATION: basic ' + basic + '" push origin main', { cwd: root, stdio: "pipe" });
}

async function main() {
  await sync();
  if (dryRun) {
    console.log("【演练模式】已生成文章、索引与静态页面，未推送。");
    process.exit(0);
  }
  if (!existsSync(tokenPath)) {
    console.log("未找到发布令牌 .publish-token.txt。请让 AI 助手配置一次。");
    process.exit(1);
  }
  const status = execSync("git status --porcelain", { cwd: root, stdio: "pipe" }).toString().trim();
  if (!status) { console.log("没有变化，无需推送。"); process.exit(0); }
  try { commitAll("publish: posts update " + new Date().toISOString().slice(0, 10)); console.log("已提交本地变更。"); }
  catch (e) { console.log("git 提交提示：", String(e).slice(0, 200)); }
  let pushed = false;
  for (let i = 1; i <= 4 && !pushed; i++) {
    try { pushOnce(); pushed = true; }
    catch (e) {
      const msg = String(e);
      if (/rejected|non-fast-forward|fetch first/i.test(msg)) {
        console.log("本地与云端历史不一致，尝试自动对齐……");
        try {
          execSync("git fetch origin main", { cwd: root, stdio: "pipe" });
          execSync("git reset --hard origin/main", { cwd: root, stdio: "pipe" });
          await sync();
          commitAll("publish: posts update " + new Date().toISOString().slice(0, 10));
          pushOnce();
          pushed = true;
          console.log("自动对齐成功并已推送。");
        } catch (e2) {
          console.log("自动对齐失败（很可能是网络问题）。请稍后重试，或双击 修复对齐.bat 后再发布。");
          break;
        }
      } else {
        console.log("推送失败（第 " + i + " 次），重试……");
      }
    }
  }
  if (pushed) {
    console.log("==========================================");
    console.log("  ✅ 发布完成！刷新 https://jiyusflowers.com 即可看到。");
    console.log("==========================================");
  } else {
    console.log("推送未成功。请稍后重新运行，或把情况告诉 AI 助手。");
    process.exit(1);
  }
}
main();
