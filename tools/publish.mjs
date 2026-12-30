// 一键发布脚本 v4：整库同步 + 静态渲染（干净网址）+ 自动推送
// 产物：
//   posts/<slug>.md   —— 规范化文章源
//   post/<slug>.html  —— 每篇文章的静态网页（网址 /post/<slug>，无需 ?slug=）
//   随笔（月度文件里的每个一级标题）→ note-src/<slug>.md、note/<slug>.html、tag/<slug>.html、notes.html、notes.json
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
const tagHtmlDir = join(root, "tag");
const englishSrcDir = join(root, "english-src");
const englishHtmlDir = join(root, "english-note");
const englishDataPath = join(root, "english.json");
const englishIndexPath = join(root, "english.html");
const configPath = join(root, "publish-config.json");
const tokenPath = join(root, ".publish-token.txt");
const slugsPath = join(root, "slugs.json");
const deksPath = join(root, "deks.json");
const dryRun = process.argv.includes("--dry-run");
const SITE_NAME = "纪遇的花";
const SITE_URL = "https://jiyusflowers.com";
const ASSET_VERSION = "20261230a";

console.log("==========================================");
console.log("  纪遇的花 · 一键发布");
console.log("==========================================");

let config = { github: { owner: "MYResse", repo: "Jiyu.blog" } };
if (existsSync(configPath)) {
  try { config = Object.assign(config, JSON.parse(readFileSync(configPath, "utf8"))); } catch (e) {}
}
const sourceDir = String(config.sourceDir || "").replace(/\\/g, "/");
const notesDir = String(config.notesDir || join(sourceDir, "..", "随笔")).replace(/\\/g, "/");
const cardsDir = String(config.cardsDir || join(sourceDir, "..", "纪遇的花")).replace(/\\/g, "/");
// 独立页面（关于 / 在场 / 发现 / 友链）默认从 Obsidian 的「纪遇的花」文件夹读取 page-*.md
const pagesFrom = String(config.pagesFrom || "cards").toLowerCase();
console.log(pagesFrom === "blog" ? "页面来源：本目录 pages/" : "页面来源：Obsidian「纪遇的花」的 page-*.md");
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
  const meta = { title: "", slug: "", date: "", tags: [], categories: [], summary: "", featured: false, published: true, cover: "", lead: false, kicker: "", kind: "", movie: "", movie_en: "", word_count: 0, reading_minutes: 0 };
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
    else if (key === "kind") { meta.kind = val; }
    else if (key === "movie") { meta.movie = val; }
    else if (key === "movie_en") { meta.movie_en = val; }
    else if (key === "word_count") { meta.word_count = parseInt(val, 10) || 0; }
    else if (key === "reading_minutes") { meta.reading_minutes = parseInt(val, 10) || 0; }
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
    if (/^(创建|创建日期|创建时间|更新时间|更新日期)\s*[-—:：]?\s*\d{4}\s*年/.test(t)) continue;
    if (/^\d{1,2}[:：]\d{2}/.test(t)) continue;
    if (/^(星期|周)[一二三四五六日天]/.test(t)) continue;
    if (/^(公众号|文章|链接|反馈|封面|原文|图片来源|参考资料|参考|标签|分类|声明|导语)\s*[:：]/.test(t)) continue;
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
  const codes = [];
  t = t.replace(/\`([^\`\n]+)\`/g, function (m, code) {
    codes.push(code);
    return "\u0000CODE" + (codes.length - 1) + "\u0000";
  });
  t = t.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, function (match, alt, src) {
    var a = (alt || "").trim().toLowerCase();
    var cls = "";
    if (a === "left" || a === "wrap-left" || a === "l") cls = ' class="img-left"';
    else if (a === "right" || a === "wrap-right" || a === "r") cls = ' class="img-right"';
    return '<img src="' + src + '" alt="' + escapeHtml(a) + '"' + cls + '>';
  });
  t = t.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function (m, label, href) {
    const external = /^https?:\/\//i.test(href);
    return '<a href="' + href + '"' + (external ? ' target="_blank" rel="noopener"' : "") + ">" + label + "</a>";
  });
  t = t.replace(/~~([^~\n]+)~~/g, "<del>$1</del>");
  t = t.replace(/\*\*\*([^*\n]+)\*\*\*/g, "<strong><em>$1</em></strong>");
  t = t.replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>");
  t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  t = t.replace(/(^|[^\w])__([^_\n]+)__(?=[^\w]|$)/g, "$1<strong>$2</strong>");
  t = t.replace(/(^|[^\w])_([^_\n]+)_(?=[^\w]|$)/g, "$1<em>$2</em>");
  t = t.replace(/\u0000CODE(\d+)\u0000/g, function (m, idx) { return "<code>" + codes[Number(idx)] + "</code>"; });
  return t;
}
const MD_LIST_RE = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
function mdIndent(s) { return String(s || "").replace(/\t/g, "    ").length; }
function mdTableSplit(line) {
  let s = String(line || "").trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map(function (c) { return c.trim(); });
}
function mdIsTableSep(line) {
  const s = String(line || "").trim();
  if (s.indexOf("-") === -1 || s.indexOf("|") === -1) return false;
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(s);
}
function mdTableAligns(line) {
  return mdTableSplit(line).map(function (c) {
    const l = c.startsWith(":"), r = c.endsWith(":");
    if (l && r) return "center";
    if (r) return "right";
    if (l) return "left";
    return "";
  });
}
function mdListBlock(lines, start) {
  const first = lines[start].match(MD_LIST_RE);
  const base = mdIndent(first[1]);
  let ordered = /^\d/.test(first[2]);
  let startNum = ordered ? parseInt(first[2], 10) : 1;
  let out = ordered ? (startNum !== 1 ? '<ol start="' + startNum + '">' : "<ol>") : "<ul>";
  let i = start;
  let open = false;
  let hasTask = false;
  while (i < lines.length) {
    const line = lines[i];
    const m = line.match(MD_LIST_RE);
    if (m) {
      const indent = mdIndent(m[1]);
      if (indent < base) break;
      if (indent > base) {
        if (!open) { out += "<li>"; open = true; }
        const sub = mdListBlock(lines, i);
        out += sub.html;
        i = sub.next;
        continue;
      }
      if (open) out += "</li>";
      let text = m[3];
      let task = "";
      const tm = text.match(/^\[([ xX])\]\s+(.*)$/);
      if (tm) {
        hasTask = true;
        task = '<input class="task-check" type="checkbox" disabled' + (tm[1].toLowerCase() === "x" ? " checked" : "") + "> ";
        text = tm[2];
      }
      out += "<li" + (task ? ' class="task-item"' : "") + ">" + task + mdInline(text);
      open = true;
      i++;
      continue;
    }
    if (line.trim() === "") {
      let j = i + 1;
      while (j < lines.length && lines[j].trim() === "") j++;
      if (j < lines.length) {
        const nm = lines[j].match(MD_LIST_RE);
        if (nm && mdIndent(nm[1]) >= base) { i = j; continue; }
      }
      break;
    }
    if (open && (line.startsWith(" ") || line.startsWith("\t"))) {
      out += " " + mdInline(line.trim());
      i++;
      continue;
    }
    break;
  }
  if (open) out += "</li>";
  out += ordered ? "</ol>" : "</ul>";
  if (hasTask && !ordered) out = out.replace(/^<ul>/, '<ul class="task-list">');
  return { html: out, next: i };
}
function mdBlocks(lines) {
  const html = [];
  let i = 0;
  let quoteLines = [];
  let codeBuf = null;
  function flushQuote() {
    if (quoteLines.length) {
      html.push("<blockquote>" + mdBlocks(quoteLines) + "</blockquote>");
      quoteLines = [];
    }
  }
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();
    if (codeBuf !== null) {
      if (/^\`\`\`/.test(trimmed)) {
        const langAttr = codeBuf.lang ? ' class="language-' + codeBuf.lang + '"' : "";
        html.push("<pre><code" + langAttr + ">" + escapeHtml(codeBuf.lines.join("\n")) + "</code></pre>");
        codeBuf = null;
      } else {
        codeBuf.lines.push(line);
      }
      i++;
      continue;
    }
    if (/^\`\`\`/.test(trimmed)) { flushQuote(); codeBuf = { lang: trimmed.slice(3).trim(), lines: [] }; i++; continue; }
    if (trimmed === "") { flushQuote(); i++; continue; }
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) { flushQuote(); html.push("<hr>"); i++; continue; }
    const h = trimmed.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (h) { flushQuote(); const lv = h[1].length; html.push("<h" + lv + ">" + mdInline(h[2]) + "</h" + lv + ">"); i++; continue; }
    if (/^>\s?/.test(trimmed)) { quoteLines.push(trimmed.replace(/^>\s?/, "")); i++; continue; }
    flushQuote();
    if (trimmed.startsWith("|") && i + 1 < lines.length && mdIsTableSep(lines[i + 1])) {
      const header = mdTableSplit(trimmed);
      const aligns = mdTableAligns(lines[i + 1]);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(mdTableSplit(lines[i]));
        i++;
      }
      let table = '<div class="table-wrap"><table><thead><tr>';
      header.forEach(function (c, idx) {
        const al = aligns[idx] ? ' style="text-align:' + aligns[idx] + '"' : "";
        table += "<th" + al + ">" + mdInline(c) + "</th>";
      });
      table += "</tr></thead><tbody>";
      rows.forEach(function (row) {
        table += "<tr>";
        for (let c = 0; c < header.length; c++) {
          const al = aligns[c] ? ' style="text-align:' + aligns[c] + '"' : "";
          table += "<td" + al + ">" + mdInline(row[c] || "") + "</td>";
        }
        table += "</tr>";
      });
      table += "</tbody></table></div>";
      html.push(table);
      continue;
    }
    if (MD_LIST_RE.test(line)) {
      const res = mdListBlock(lines, i);
      html.push(res.html);
      i = res.next;
      continue;
    }
    const buf = [line];
    i++;
    while (i < lines.length) {
      const nt = lines[i].trim();
      if (nt === "") break;
      if (/^\`\`\`/.test(nt)) break;
      if (/^#{1,6}\s/.test(nt)) break;
      if (/^>\s?/.test(nt)) break;
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(nt)) break;
      if (MD_LIST_RE.test(lines[i])) break;
      if (nt.startsWith("|") && i + 1 < lines.length && mdIsTableSep(lines[i + 1])) break;
      buf.push(lines[i]);
      i++;
    }
    html.push("<p>" + buf.map(function (l) { return mdInline(l.trim()); }).join(" ") + "</p>");
  }
  flushQuote();
  if (codeBuf !== null) html.push("<pre><code>" + escapeHtml(codeBuf.lines.join("\n")) + "</code></pre>");
  return html.join("\n");
}
function mdToHtml(src) {
  const meta = parseMeta(src);
  const fm = src.match(/^\s*---\s*\n[\s\S]*?\n---\s*(?:\n|$)/);
  const body = fm ? src.slice(fm[0].length) : src;
  return { meta: meta, html: mdBlocks(body.replace(/\r\n?/g, "\n").split("\n")) };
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

// 文章页专用：去重封面、识别日期/创建日期行、把顶部「公众号：链接」摘出来、给首段首字下沉
function prepareArticleBody(html, cover, date) {
  let out = String(html || "");
  if (cover) {
    out = out.replace(/<p>\s*<img[^>]*src="([^"]+)"[^>]*>\s*<\/p>\s*/g, function (m, src) {
      return src === cover ? "" : m;
    });
  }
  const links = [];
  const dateRe = /^(创建日期|创建时间|创建|更新时间|更新日期|日期|发布于|发表于)?\s*[-—–:：]?\s*(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日(?:\s*(?:星期|周)[一二三四五六日天])?\s*$/;
  let stopped = false;
  out = out.replace(/<p>([\s\S]*?)<\/p>/g, function (m, inner) {
    if (stopped) return m;
    const hasImg = /<img\b/i.test(inner);
    const text = inner.replace(/<[^>]+>/g, "").trim();
    if (hasImg && !text) return m;
    const dm = text.match(dateRe);
    if (dm) {
      if (!dm[1]) {
        const parts = String(date || "").split("-").map(function (x) { return parseInt(x, 10); });
        if (parts.length === 3) {
          const same = new RegExp("^" + parts[0] + "\\s*年\\s*0?" + parts[1] + "\\s*月\\s*0?" + parts[2] + "\\s*日");
          if (same.test(text)) return "";
        }
      }
      return '<p class="dateline">' + inner + "</p>";
    }
    if (hasImg) return m;
    if (!text) return m;
    const anchors = inner.match(/<a\b[^>]*>[\s\S]*?<\/a>/g) || [];
    const rest = inner.replace(/<a\b[^>]*>[\s\S]*?<\/a>/g, "").replace(/<[^>]+>/g, "").trim();
    if (anchors.length === 1) {
      const labelMatch = rest.match(/^(公众号链接|公众号|原文链接|原文|文章来源|来源|文章链接|文章)\s*[:：]?\s*$/);
      if (labelMatch) {
        const rawLabel = labelMatch[1];
        const label = /^公众号/.test(rawLabel) ? "公众号" : (/^原文/.test(rawLabel) ? "原文" : "来源");
        links.push({ label: label, anchor: anchors[0] });
        return "";
      }
      if (rest === "") {
        links.push({ label: "原文", anchor: anchors[0] });
        return "";
      }
    }
    stopped = true;
    return m;
  });
  const re = /<p([^>]*)>/g;
  let m;
  while ((m = re.exec(out))) {
    if (/dateline|metaline/.test(m[1])) continue;
    const open = "<p" + m[1] + ">";
    const cls = /class="/.test(m[1])
      ? open.replace(/class="([^"]*)"/, 'class="$1 lede"')
      : '<p class="lede">';
    out = out.slice(0, m.index) + cls + out.slice(m.index + open.length);
    break;
  }
  return { html: out, links: links };
}

// 给文章里的大小标题加上锚点，并生成大纲
function buildToc(html) {
  const items = [];
  let n = 0;
  const out = String(html || "").replace(/<h([1-3])>([\s\S]*?)<\/h\1>/g, function (m, level, inner) {
    const text = inner.replace(/<[^>]+>/g, "").trim();
    if (!text) return m;
    n++;
    const id = "sec-" + n;
    items.push({ level: Number(level), id: id, text: text });
    return "<h" + level + ' id="' + id + '">' + inner + "</h" + level + ">";
  });
  return { html: out, items: items };
}
function renderTocList(items) {
  return "<ul>" + items.map(function (it) {
    return '<li class="toc-l' + it.level + '"><a href="#' + it.id + '">' + escapeHtml(it.text) + "</a></li>";
  }).join("") + "</ul>";
}

function renderPostHtml(entry, prev, next) {
  const title = entry.title || "文章";
  const date = entry.date || "";
  const minutes = entry.minutes || 1;
  const prepared = prepareArticleBody(entry.html, entry.cover, entry.date);
  const toc = buildToc(prepared.html);
  const hasToc = toc.items.length >= 2;
  const linksHtml = prepared.links.length
    ? '<p class="article-links">' + prepared.links.map(function (l) {
        return '<span class="article-link"><span class="article-link-label">' + escapeHtml(l.label) + "</span>" + l.anchor + "</span>";
      }).join("") + "</p>"
    : "";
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
  const tocAside = hasToc
    ? '<aside class="article-toc" aria-label="目录"><p class="toc-title">目录</p>' + renderTocList(toc.items) + "</aside>"
    : "";
  const tocMobile = hasToc
    ? '<details class="toc-mobile"><summary>目录</summary>' + renderTocList(toc.items) + "</details>"
    : "";
  return pageHead(title + " · " + SITE_NAME, entry.summary || "", "page-post") +
    '<article class="article' + (hasToc ? " has-toc" : "") + '">' +
    '<div class="article-top"><a class="crumb" href="/">纪遇的花</a><span class="crumb-sep">/</span><span class="crumb-cur">长文</span></div>' +
    cover +
    '<div class="article-layout' + (hasToc ? " with-toc" : " no-toc") + '">' +
    '<div class="article-main">' +
    '<header class="article-head">' +
    '<p class="kicker">' + escapeHtml(fmtDate(date)) + " · 约 " + minutes + " 分钟</p>" +
    '<h1 class="article-title">' + escapeHtml(title) + "</h1>" +
    dek +
    linksHtml +
    "</header>" +
    tocMobile +
    '<div class="article-body post-content">' + toc.html + "</div>" +
    '<div class="endmark" aria-hidden="true">· · ·</div>' +
    navHtml +
    '<p class="article-back"><a class="crumb" href="/">← 回到花园</a></p>' +
    "</div>" +
    tocAside +
    "</div>" +
    "</article>" + pageFoot;
}
function renderPageHtml(name, meta, html) {
  let title = meta.title || name;
  let body = String(html || "");
  const leadH1 = body.match(/^\s*<h1>([\s\S]*?)<\/h1>\s*/);
  if (leadH1) {
    const t = leadH1[1].replace(/<[^>]+>/g, "").trim();
    if (t) title = t;
    body = body.slice(leadH1[0].length);
  }
  const lead = meta.summary || "";
  return pageHead(title + " · " + SITE_NAME, lead, "page-" + name) +
    '<article class="article page-article">' +
    '<div class="article-top"><a class="crumb" href="/">纪遇的花</a><span class="crumb-sep">/</span><span class="crumb-cur">' + escapeHtml(title) + "</span></div>" +
    '<header class="article-head">' +
    '<h1 class="article-title">' + escapeHtml(title) + "</h1>" +
    (lead ? '<p class="article-dek">' + escapeHtml(lead) + "</p>" : "") +
    "</header>" +
    '<div class="article-body post-content prose">' + prepareBody(body, "") + "</div>" +
    "</article>" + pageFoot;
}

// ================= 随笔 =================
function parseNoteDate(line) {
  const s = String(line || "").trim();
  let m = s.match(/^(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日(?:\s*(?:星期|周)[一二三四五六日天])?$/);
  if (!m) m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!m) return "";
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return "";
  return y + "-" + String(mo).padStart(2, "0") + "-" + String(d).padStart(2, "0");
}
function parseNoteTagLine(line) {
  const s = String(line || "").trim();
  if (!s) return [];
  const parts = s.match(/【[^】\n]+】/g);
  if (!parts) return [];
  if (s.replace(/【[^】\n]+】/g, "").trim() !== "") return [];
  return parts.map(function (x) { return x.slice(1, -1).trim(); }).filter(Boolean);
}
// 一个月份文件可以包含多条随笔：用文件里最高一级的标题分条（#、##、### 都可以），更深的标题留在正文里。
function splitNoteIssue(raw) {
  const src = String(raw || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n").replace(/^\s*---\s*\n[\s\S]*?\n---\s*(?:\n|$)/, "");
  const lines = src.split("\n");
  let entryLevel = 0, inFence = false;
  for (const line of lines) {
    const trimmed = line.trim();
    if (/^```/.test(trimmed)) { inFence = !inFence; continue; }
    if (inFence) continue;
    const hm = line.match(/^(#{1,6})\s+\S/);
    if (hm) {
      const lv = hm[1].length;
      if (!entryLevel || lv < entryLevel) entryLevel = lv;
    }
  }
  if (!entryLevel) return [];
  const headRe = new RegExp("^" + "#".repeat(entryLevel) + "\\s+(.+?)\\s*$");
  const sections = [];
  let current = null;
  inFence = false;
  for (const line of lines) {
    if (/^```/.test(line.trim())) inFence = !inFence;
    const h = !inFence && line.match(headRe);
    if (h) {
      if (current) sections.push(current);
      current = { title: h[1].replace(/\s+#+\s*$/, "").trim(), lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  if (current) sections.push(current);
  return sections.map(function (sec) {
    let date = "", tags = [], i = 0;
    while (i < sec.lines.length) {
      const t = sec.lines[i].trim();
      if (!t) { i++; continue; }
      if (!date) {
        const d = parseNoteDate(t);
        if (d) { date = d; i++; continue; }
      }
      const tt = parseNoteTagLine(t);
      if (tt.length) {
        tt.forEach(function (x) { if (tags.indexOf(x) === -1) tags.push(x); });
        i++;
        continue;
      }
      break;
    }
    return { title: sec.title, date: date, tags: tags, body: sec.lines.slice(i).join("\n").trim() };
  });
}
function issueLabelFromFile(base) {
  const s = String(base || "").replace(/^随笔[\s_\-]*/, "").replace(/份$/, "").trim();
  return s || base || "随笔";
}
function issueAnchorFromLabel(label, fallback) {
  const m = String(label || "").match(/^(\d{4})\s*年\s*(\d{1,2})\s*月$/);
  return m ? "issue-" + m[1] + "-" + String(m[2]).padStart(2, "0") : "issue-" + shortHash(String(fallback || label || "issue"), 6);
}
function noteTagHref(tag) {
  const slug = slugsCache["标签/" + tag] || "tag-" + shortHash(tag, 6);
  return "/tag/" + encodeURIComponent(slug);
}
function renderNoteTags(entry) {
  if (!entry.tags || !entry.tags.length) return "";
  return '<p class="note-tags">' + entry.tags.map(function (tag) {
    return '<a class="note-tag" href="' + noteTagHref(tag) + '">【' + escapeHtml(tag) + '】</a>';
  }).join("") + "</p>";
}
function renderNoteHtml(entry, prev, next) {
  const title = entry.title || "随笔";
  const date = entry.date || "";
  const minutes = entry.minutes || 1;
  const desc = entry.dek || entry.summary || "";
  const url = SITE_URL + "/note/" + encodeURIComponent(entry.slug);
  const kicker = [entry.issue, fmtDate(date), "约 " + minutes + " 分钟"].filter(Boolean).join(" · ");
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
    '<p class="kicker">' + escapeHtml(kicker) + "</p>" +
    '<h1 class="article-title">' + escapeHtml(title) + "</h1>" +
    renderNoteTags(entry) +
    dek +
    "</header>" +
    '<div class="article-body post-content note-body">' + prepareBody(entry.html, entry.cover || "", entry.date) + "</div>" +
    '<div class="endmark" aria-hidden="true">· · ·</div>' +
    navHtml +
    '<p class="article-back"><a class="crumb" href="/notes">← 回到随笔</a></p>' +
    "</article>" + pageFoot;
}

function renderNoteCard(entry) {
  const href = "/note/" + encodeURIComponent(entry.slug);
  return '<article class="note-entry" id="note-' + escapeHtml(entry.slug) + '">' +
    '<header class="note-entry-side">' +
    '<time class="note-entry-date" datetime="' + escapeHtml(entry.date) + '">' + escapeHtml(fmtDate(entry.date)) + "</time>" +
    '<span class="note-entry-weekday">' + escapeHtml(fmtWeekday(entry.date)) + "</span>" +
    '<span class="note-entry-mark" aria-hidden="true"></span>' +
    "</header>" +
    '<div class="note-entry-main">' +
    '<h2 class="note-entry-title"><a href="' + href + '">' + escapeHtml(entry.title) + "</a></h2>" +
    renderNoteTags(entry) +
    (entry.dek ? '<p class="note-entry-dek">' + escapeHtml(entry.dek) + "</p>" : "") +
    '<div class="article-body note-entry-body">' + prepareBody(entry.html, entry.cover || "", entry.date) + "</div>" +
    '<footer class="note-entry-foot"><span>约 ' + entry.minutes + ' 分钟</span><a class="note-permalink" href="' + href + '">打开这篇随笔 <span aria-hidden="true">→</span></a></footer>' +
    "</div></article>";
}

function renderNotesByIssueHtml(entries) {
  const groups = [];
  const byAnchor = {};
  entries.forEach(function (entry) {
    const anchor = entry.issueAnchor || issueAnchorFromLabel(entry.issue, entry.slug);
    if (!byAnchor[anchor]) {
      byAnchor[anchor] = { anchor: anchor, label: entry.issue || "随笔", entries: [] };
      groups.push(byAnchor[anchor]);
    }
    byAnchor[anchor].entries.push(entry);
  });
  return groups.map(function (group) {
    return '<section class="notes-issue" id="' + escapeHtml(group.anchor) + '">' +
      '<header class="notes-issue-head"><h2 class="notes-issue-title">' + escapeHtml(group.label) + "</h2>" +
      '<span class="notes-issue-count">' + group.entries.length + " 篇</span></header>" +
      group.entries.map(renderNoteCard).join("") +
      "</section>";
  }).join("");
}

function renderNotesIndexHtml(entries) {
  const intro = "比碎片完整一点，比长文轻一点。路上想到的，先在这里落下来。";
  const desc = "纪遇的花 · 随笔：" + intro;
  const latest = entries.length ? entries[0].date : "";
  const stats = entries.length ? "共 " + entries.length + " 篇 · 最近更新 " + fmtDate(latest) : "还没有随笔";
  const cards = entries.length ? renderNotesByIssueHtml(entries) : '<p class="notes-empty">这里还没有落下的字。</p>';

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

function renderTagPageHtml(tag, entries) {
  const desc = "纪遇的花 · 随笔标签「" + tag + "」下的 " + entries.length + " 篇随笔。";
  const url = SITE_URL + "/tag/" + encodeURIComponent(slugsCache["标签/" + tag] || "");
  const cards = entries.length ? renderNotesByIssueHtml(entries) : '<p class="notes-empty">这个标签下还没有随笔。</p>';

  return pageHead(tag + " · 随笔标签 · " + SITE_NAME, desc, "page-notes page-tag", socialHead(tag + " · 随笔标签 · " + SITE_NAME, desc, url, "website")) +
    '<article class="article notes-article tag-article">' +
    '<div class="article-top"><a class="crumb" href="/">纪遇的花</a><span class="crumb-sep">/</span><a class="crumb" href="/notes">随笔</a><span class="crumb-sep">/</span><span class="crumb-cur">标签</span></div>' +
    '<header class="notes-head">' +
    '<p class="kicker">Tag · 随笔标签</p>' +
    '<div class="notes-head-row">' +
    '<h1 class="notes-title">' + escapeHtml(tag) + "</h1>" +
    '<p class="notes-intro">带有「' + escapeHtml(tag) + "」这个标签的随笔，按时间从新到旧排列。</p>" +
    "</div>" +
    '<p class="notes-meta"><span>共 ' + entries.length + ' 篇</span><a href="/notes">← 全部随笔</a></p>' +
    "</header>" +
    '<section class="notes-list" aria-label="按标签查看随笔">' + cards + "</section>" +
    "</article>" + pageFoot;
}

async function syncNotes() {
  if (!existsSync(noteSrcDir)) mkdirSync(noteSrcDir, { recursive: true });
  if (!existsSync(noteHtmlDir)) mkdirSync(noteHtmlDir, { recursive: true });
  if (!existsSync(tagHtmlDir)) mkdirSync(tagHtmlDir, { recursive: true });
  const files = existsSync(notesDir)
    ? readdirSync(notesDir).filter(function (f) { return f.toLowerCase().endsWith(".md") && !f.startsWith("_"); })
    : [];
  const records = [];
  const usedSlugs = new Set();
  let entryOrder = 0;
  for (const f of files) {
    const raw = readFileSync(join(notesDir, f), "utf8");
    const meta = parseMeta(raw);
    if (meta.published === false) { console.log("⏭ 跳过（未发布的随笔）: " + f); continue; }
    if (!raw.trim()) { console.log("⏭ 跳过（空白随笔文件）: " + f); continue; }
    const sections = splitNoteIssue(raw);
    if (!sections.length) { console.log("⏭ 跳过（没有一级标题的随笔文件）: " + f); continue; }
    const base = basename(f, ".md");
    const issue = issueLabelFromFile(base);
    const issueAnchor = issueAnchorFromLabel(issue, base);
    const stat = statSync(join(notesDir, f));
    const fallbackDate = stat.birthtime.toISOString().slice(0, 10);
    for (const sec of sections) {
      const title = sec.title;
      if (!title) continue;
      const key = "随笔/" + f + "#" + title;
      let slug = slugsCache[key] || "";
      if (!slug) {
        const legacyKey = "随笔/" + title + ".md";
        if (slugsCache[legacyKey]) slug = slugsCache[legacyKey];
        else if (/^[a-z0-9-]+$/i.test(title)) slug = slugify(title);
        else {
          const en = await translateTitle(title);
          if (en) slug = slugify(en);
        }
      }
      if (!slug) slug = "note-" + shortHash(key, 8);
      if (usedSlugs.has(slug)) slug += "-" + shortHash(key, 4);
      usedSlugs.add(slug);
      slugsCache[key] = slug;
      const date = sec.date || fallbackDate;
      const body = sec.body;
      const rawFirst = firstSentence(body.split("\n"));
      const curated = deks[slug] || "";
      const dek = curated ? cleanSummary(curated, 120) : "";
      const summary = dek || cleanSummary(rawFirst, 96);
      const fm = ["---", "title: " + title, "date: " + date];
      if (sec.tags.length) fm.push("tags: [" + sec.tags.join(", ") + "]");
      fm.push("issue: " + issue);
      if (summary) fm.push("summary: " + summary.replace(/\n/g, " "));
      if (dek) fm.push("dek: " + dek.replace(/\n/g, " "));
      if (meta.cover) fm.push("cover: " + meta.cover);
      fm.push("slug: " + slug, "---", "", body);
      writeFileSync(join(noteSrcDir, slug + ".md"), fm.join("\n") + "\n", "utf8");
      records.push({ slug: slug, title: title, date: date, tags: sec.tags, issue: issue, issueAnchor: issueAnchor, summary: summary, dek: dek, cover: meta.cover || "", order: entryOrder++ });
    }
  }

  const entries = records.map(function (rec) {
    const out = mdToHtml(readFileSync(join(noteSrcDir, rec.slug + ".md"), "utf8"));
    const plain = out.html.replace(/<[^>]+>/g, "");
    return Object.assign({}, rec, { html: out.html, minutes: Math.max(1, Math.round(plain.length / 400)) });
  });
  entries.sort(function (a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    if (a.issueAnchor !== b.issueAnchor) return a.issueAnchor < b.issueAnchor ? -1 : 1;
    return a.order - b.order;
  });

  const activeSlugs = new Set(entries.map(function (e) { return e.slug; }));
  for (const f of readdirSync(noteSrcDir).filter(function (x) { return x.endsWith(".md"); })) {
    if (!activeSlugs.has(f.replace(/\.md$/, ""))) { rmSync(join(noteSrcDir, f)); console.log("已清理旧随笔源: " + f); }
  }
  for (const f of readdirSync(noteHtmlDir).filter(function (x) { return x.endsWith(".html"); })) {
    if (!activeSlugs.has(f.replace(/\.html$/, ""))) { rmSync(join(noteHtmlDir, f)); console.log("已清理旧随笔页: " + f); }
  }

  const tags = [];
  entries.forEach(function (entry) {
    entry.tags.forEach(function (tag) { if (tags.indexOf(tag) === -1) tags.push(tag); });
  });
  const usedTagSlugs = new Set();
  for (const tag of tags) {
    const key = "标签/" + tag;
    let tagSlug = slugsCache[key] || "";
    if (!tagSlug) {
      const en = await translateTitle(tag);
      tagSlug = en ? slugify(en) : "";
      if (!tagSlug) tagSlug = "tag-" + shortHash(key, 6);
    }
    let candidate = tagSlug, n = 2;
    while (usedTagSlugs.has(candidate)) { candidate = tagSlug + "-" + n; n++; }
    usedTagSlugs.add(candidate);
    slugsCache[key] = candidate;
  }
  for (const f of readdirSync(tagHtmlDir).filter(function (x) { return x.endsWith(".html"); })) {
    const slug = f.replace(/\.html$/, "");
    if (!tags.some(function (tag) { return slugsCache["标签/" + tag] === slug; })) { rmSync(join(tagHtmlDir, f)); console.log("已清理旧标签页: " + f); }
  }
  for (const tag of tags) {
    const tagged = entries.filter(function (e) { return e.tags.indexOf(tag) !== -1; });
    writeFileSync(join(tagHtmlDir, slugsCache["标签/" + tag] + ".html"), renderTagPageHtml(tag, tagged), "utf8");
  }

  const publicEntries = entries.map(function (e) {
    return { slug: e.slug, title: e.title, date: e.date, tags: e.tags, issue: e.issue, summary: e.summary, dek: e.dek, minutes: e.minutes };
  });
  writeFileSync(notesDataPath, JSON.stringify(publicEntries, null, 2) + "\n", "utf8");
  for (let i = 0; i < entries.length; i++) {
    const prev = i > 0 ? entries[i - 1] : null;
    const next = i < entries.length - 1 ? entries[i + 1] : null;
    writeFileSync(join(noteHtmlDir, entries[i].slug + ".html"), renderNoteHtml(entries[i], prev, next), "utf8");
  }
  writeFileSync(notesIndexPath, renderNotesIndexHtml(entries), "utf8");
  writeFileSync(slugsPath, JSON.stringify(slugsCache, null, 2) + "\n", "utf8");
  console.log("已渲染 " + entries.length + " 篇随笔 → /notes" + (tags.length ? "；标签：" + tags.join("、") + " → /tag/<slug>" : ""));
}

// ================= 英文笔记（观影查词） =================
// 源文件：english-src/*.md；生成：/english 索引、/english-note/<slug> 详情、english.json
function englishChips(words) {
  return '<div class="english-chips" aria-label="本片词表">' + (words || []).map(function (w) {
    return "<span>" + escapeHtml(w) + "</span>";
  }).join("") + "</div>";
}

function renderEnglishCard(entry) {
  const href = "/english-note/" + encodeURIComponent(entry.slug);
  return '<article class="english-card"><a class="english-card-link" href="' + href + '">' +
    '<div class="english-card-top"><span class="english-card-kicker">' + escapeHtml(entry.kicker || "英文笔记 · 观影查词") + "</span>" +
    '<time class="english-card-date" datetime="' + escapeHtml(entry.date) + '">' + escapeHtml(fmtDate(entry.date)) + "</time></div>" +
    '<h2 class="english-card-title">' + escapeHtml(entry.title) + "</h2>" +
    (entry.movieEn ? '<p class="english-card-en">' + escapeHtml(entry.movieEn) + "</p>" : "") +
    (entry.dek ? '<p class="english-card-dek">' + escapeHtml(entry.dek) + "</p>" : "") +
    englishChips(entry.words) +
    '<div class="english-card-foot"><span>' + (entry.wordCount ? entry.wordCount + " 个词 · " : "") + "约 " + entry.minutes + ' 分钟</span><span class="english-card-more">打开这份笔记 <span aria-hidden="true">→</span></span></div>' +
    "</a></article>";
}

function renderEnglishIndexHtml(entries) {
  const intro = "在电影、对白和字幕里遇见一个词，就把它留下来。这里收着观影查词后的单词笔记：有原句，有解释，也有当时的语境。";
  const desc = "纪遇的花 · 英文笔记：" + intro;
  const latest = entries.length ? entries[0].date : "";
  const wordTotal = entries.reduce(function (n, e) { return n + (e.wordCount || 0); }, 0);
  const stats = entries.length ? "共 " + entries.length + " 份 · " + wordTotal + " 个词 · 最近更新 " + fmtDate(latest) : "还没有英文笔记";
  const cards = entries.length ? entries.map(renderEnglishCard).join("") : '<p class="notes-empty">这里还没有英文笔记。</p>';
  return pageHead("英文笔记 · " + SITE_NAME, desc, "page-english", socialHead("英文笔记 · " + SITE_NAME, desc, SITE_URL + "/english", "website")) +
    '<article class="article english-index">' +
    '<div class="article-top"><a class="crumb" href="/">纪遇的花</a><span class="crumb-sep">/</span><span class="crumb-cur">英文笔记</span></div>' +
    '<header class="notes-head english-head">' +
    '<p class="kicker">English Notes · 观影拾词</p>' +
    '<div class="notes-head-row">' +
    '<h1 class="notes-title">英文笔记</h1>' +
    '<p class="notes-intro">' + intro + "</p>" +
    "</div>" +
    '<p class="notes-meta"><span>' + stats + "</span></p>" +
    "</header>" +
    '<section class="english-list" aria-label="英文笔记列表">' + cards + "</section>" +
    "</article>" + pageFoot;
}

function renderEnglishNoteHtml(entry, prev, next) {
  const title = entry.title || "英文笔记";
  const desc = entry.dek || entry.summary || "";
  const url = SITE_URL + "/english-note/" + encodeURIComponent(entry.slug);
  const kicker = (entry.kicker || "英文笔记 · 观影查词") + " · " + fmtDate(entry.date) + " · 约 " + entry.minutes + " 分钟";
  const facts = [entry.movieEn, entry.wordCount ? entry.wordCount + " 个词" : ""].filter(Boolean).join(" · ");
  const factsHtml = facts ? '<p class="english-note-facts">' + escapeHtml(facts) + "</p>" : "";
  const toc = entry.words && entry.words.length
    ? '<nav class="english-toc" aria-label="词表"><span class="english-toc-label">词表</span>' + entry.words.map(function (w, i) {
        return '<a href="#word-' + slugify(w) + '"><span class="english-toc-num">' + String(i + 1).padStart(2, "0") + '</span><span class="english-toc-word">' + escapeHtml(w) + "</span></a>";
      }).join("") + "</nav>"
    : "";
  const navHtml = (prev || next)
    ? '<nav class="post-nav english-nav">' +
      (prev ? '<a class="prev" href="/english-note/' + encodeURIComponent(prev.slug) + '"><span class="dir">上一篇英文笔记</span><span class="ttl">' + escapeHtml(prev.title) + "</span></a>" : "<span></span>") +
      (next ? '<a class="next" href="/english-note/' + encodeURIComponent(next.slug) + '"><span class="dir">下一篇英文笔记</span><span class="ttl">' + escapeHtml(next.title) + "</span></a>" : "<span></span>") +
      "</nav>"
    : "";
  return pageHead(title + " · 英文笔记 · " + SITE_NAME, desc, "page-english page-english-note", socialHead(title + " · 英文笔记 · " + SITE_NAME, desc, url, "article")) +
    '<article class="article english-article">' +
    '<div class="article-top"><a class="crumb" href="/">纪遇的花</a><span class="crumb-sep">/</span><a class="crumb" href="/english">英文笔记</a><span class="crumb-sep">/</span><span class="crumb-cur">' + escapeHtml(title) + "</span></div>" +
    '<header class="article-head">' +
    '<p class="kicker">' + escapeHtml(kicker) + "</p>" +
    '<h1 class="article-title">' + escapeHtml(title) + "</h1>" +
    (entry.dek ? '<p class="article-dek">' + escapeHtml(entry.dek) + "</p>" : "") +
    factsHtml +
    "</header>" +
    toc +
    '<div class="article-body english-note-body">' + entry.html + "</div>" +
    '<div class="endmark" aria-hidden="true">· · ·</div>' +
    navHtml +
    '<p class="article-back"><a class="crumb" href="/english">← 回到英文笔记</a></p>' +
    "</article>" + pageFoot;
}

function syncEnglishNotes() {
  if (!existsSync(englishSrcDir)) return;
  if (!existsSync(englishHtmlDir)) mkdirSync(englishHtmlDir, { recursive: true });
  const entries = [];
  for (const f of readdirSync(englishSrcDir).filter(function (x) { return x.endsWith(".md") && !x.startsWith("_"); })) {
    const src = readFileSync(join(englishSrcDir, f), "utf8");
    const meta = parseMeta(src);
    if (meta.published === false) continue;
    const out = mdToHtml(src);
    const words = [];
    let hm;
    const hre = /<h2>([^<]+)<\/h2>/g;
    while ((hm = hre.exec(out.html))) words.push(hm[1].trim());
    const decorated = out.html.replace(/<h2>([^<]+)<\/h2>/g, function (m, heading) {
      return '<h2 class="english-word-title" id="word-' + slugify(heading.trim()) + '">' + heading.trim() + "</h2>";
    });
    const plain = decorated.replace(/<[^>]+>/g, "");
    const date = meta.date || statSync(join(englishSrcDir, f)).mtime.toISOString().slice(0, 10);
    const slug = slugify(meta.slug || basename(f, ".md"));
    entries.push({
      slug: slug,
      title: meta.title || basename(f, ".md"),
      date: date,
      year: String(date).slice(0, 4),
      kicker: meta.kicker || "英文笔记 · 观影查词",
      summary: meta.summary || "",
      dek: meta.dek || meta.summary || "",
      movie: meta.movie || "",
      movieEn: meta.movie_en || "",
      wordCount: meta.word_count || words.length,
      minutes: meta.reading_minutes || Math.max(1, Math.round(plain.length / 400)),
      words: words,
      html: decorated
    });
  }
  entries.sort(function (a, b) { return a.date !== b.date ? (a.date < b.date ? 1 : -1) : (a.slug < b.slug ? -1 : 1); });
  const publicEntries = entries.map(function (e) {
    return { slug: e.slug, title: e.title, date: e.date, year: e.year, kicker: e.kicker, summary: e.summary, dek: e.dek, movie: e.movie, movieEn: e.movieEn, wordCount: e.wordCount, minutes: e.minutes, words: e.words };
  });
  writeFileSync(englishDataPath, JSON.stringify(publicEntries, null, 2) + "\n", "utf8");
  for (let i = 0; i < entries.length; i++) {
    const prev = i > 0 ? entries[i - 1] : null;
    const next = i < entries.length - 1 ? entries[i + 1] : null;
    writeFileSync(join(englishHtmlDir, entries[i].slug + ".html"), renderEnglishNoteHtml(entries[i], prev, next), "utf8");
  }
  const active = new Set(entries.map(function (e) { return e.slug + ".html"; }));
  for (const f of readdirSync(englishHtmlDir).filter(function (x) { return x.endsWith(".html"); })) {
    if (!active.has(f)) rmSync(join(englishHtmlDir, f));
  }
  writeFileSync(englishIndexPath, renderEnglishIndexHtml(entries), "utf8");
  console.log("已渲染 " + entries.length + " 份英文笔记 → /english；详情 → /english-note/<slug>");
}

// 「纪遇的花」里的 page-*.md → 独立页面（关于 / 在场 / 发现 / 友链）
function syncCardPages() {
  if (pagesFrom === "blog") return;
  if (!cardsDir || !existsSync(cardsDir)) {
    console.log("⚠ 未找到博客卡片文件夹: " + cardsDir);
    return;
  }
  const files = readdirSync(cardsDir).filter(function (f) { return /^page-.*\.md$/i.test(f); });
  const active = new Set();
  for (const f of files) {
    const raw = readFileSync(join(cardsDir, f), "utf8");
    const meta = parseMeta(raw);
    if (meta.published === false) { console.log("⏭ 跳过（未发布的页面）: " + f); continue; }
    const target = f.replace(/^page-/i, "");
    active.add(target);
    writeFileSync(join(pagesDir, target), raw.replace(/^\uFEFF/, "").trim() + "\n", "utf8");
    console.log("已同步页面卡片: " + f + " → pages/" + target);
  }
  for (const f of readdirSync(pagesDir).filter(function (x) { return x.endsWith(".md"); })) {
    if (!active.has(f)) {
      rmSync(join(pagesDir, f));
      const htmlPath = join(root, f.replace(/\.md$/, ".html"));
      if (existsSync(htmlPath)) rmSync(htmlPath);
      console.log("已清理页面: " + f);
    }
  }
}

function writeNowJson() {
  const p = join(pagesDir, "now.md");
  if (!existsSync(p)) return;
  const raw = readFileSync(p, "utf8");
  const meta = parseMeta(raw);
  const out = mdToHtml(raw);
  const chunks = [];
  const blockRe = /<h1[^>]*>([\s\S]*?)<\/h1>|<p>([\s\S]*?)<\/p>/g;
  let m;
  while ((m = blockRe.exec(out.html))) {
    if (m[1]) {
      if (/碎片记录|Small Records/i.test(m[1].replace(/<[^>]+>/g, ""))) break;
      continue;
    }
    if (!m[2] || /<img\b/i.test(m[2])) continue;
    const t = m[2].replace(/<[^>]+>/g, "").trim();
    if (!t) continue;
    if (/^\d{4}\s*年\s*\d{1,2}\s*月\s*\d{1,2}\s*日/.test(t)) continue;
    if (/^这里是「?Now」?页面/.test(t)) continue;
    if (/^(创建|更新|发布)/.test(t) && /\d{4}/.test(t)) continue;
    chunks.push(t);
  }
  const text = chunks.join("");
  const three = text.match(/^[\s\S]*?。[\s\S]*?。[\s\S]*?。/);
  let excerpt = (three ? three[0] : text).trim();
  if (excerpt.length > 220) excerpt = excerpt.slice(0, 220).trim() + "…";
  const dm = String(raw).match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
  const updated = dm
    ? dm[1] + "-" + String(dm[2]).padStart(2, "0") + "-" + String(dm[3]).padStart(2, "0")
    : statSync(p).mtime.toISOString().slice(0, 10);
  writeFileSync(join(root, "now.json"), JSON.stringify({ title: meta.title || "在场", updated: updated, excerpt: excerpt }, null, 2) + "\n", "utf8");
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
  syncCardPages();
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
  writeNowJson();
  writeFileSync(join(root, "site.json"), JSON.stringify({ built: new Date().toISOString() }, null, 2) + "\n", "utf8");

  // 写作库「随笔」文件夹 → 独立随笔流
  await syncNotes();
  // 英文笔记（观影查词）：english-src/*.md → /english 与 /english-note/<slug>
  syncEnglishNotes();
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
// 直连 github.com 被墙时，用 GitHub API 把本地树推上去（不依赖本地远端历史）
async function pushViaApi() {
  const token = readFileSync(tokenPath, "utf8").trim();
  const owner = config.github.owner;
  const repo = config.github.repo;
  const headers = {
    Authorization: "Bearer " + token,
    "User-Agent": "jiyu-blog-publish",
    Accept: "application/vnd.github+json",
    "Content-Type": "application/json"
  };
  async function api(method, url, body) {
    const res = await fetch("https://api.github.com" + url, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    if (!res.ok) throw new Error(method + " " + url + " -> " + res.status + " " + text.slice(0, 200));
    return text ? JSON.parse(text) : {};
  }
  const ref = await api("GET", "/repos/" + owner + "/" + repo + "/git/ref/heads/main");
  const remoteSha = ref.object.sha;
  const localSha = execSync("git rev-parse HEAD", { cwd: root, stdio: "pipe" }).toString().trim();
  if (remoteSha === localSha) { console.log("API：远端与本地已经一致。"); return true; }
  const remoteCommit = await api("GET", "/repos/" + owner + "/" + repo + "/git/commits/" + remoteSha);
  const remoteTreeSha = remoteCommit.tree.sha;
  const remoteTree = await api("GET", "/repos/" + owner + "/" + repo + "/git/trees/" + remoteTreeSha + "?recursive=1");
  const remoteMap = new Map();
  for (const item of (remoteTree.tree || [])) { if (item.type === "blob") remoteMap.set(item.path, item.sha); }
  const localOut = execSync("git -c core.quotepath=false ls-tree -r HEAD", { cwd: root, stdio: "pipe" }).toString();
  const localMap = new Map();
  for (const line of localOut.split("\n")) {
    const mm = line.match(/^(\d+) blob ([0-9a-f]+)\t(.+)$/);
    if (mm) localMap.set(mm[3], { sha: mm[2], mode: mm[1] });
  }
  const entries = [];
  for (const [p, info] of localMap) {
    if (remoteMap.get(p) === info.sha) continue;
    const buf = execSync("git cat-file blob " + info.sha, { cwd: root, maxBuffer: 200 * 1024 * 1024 });
    const blob = await api("POST", "/repos/" + owner + "/" + repo + "/git/blobs", { content: Buffer.from(buf).toString("base64"), encoding: "base64" });
    entries.push({ path: p, mode: info.mode === "100755" ? "100755" : "100644", type: "blob", sha: blob.sha });
  }
  for (const p of remoteMap.keys()) {
    if (!localMap.has(p)) entries.push({ path: p, mode: "100644", type: "blob", sha: null });
  }
  if (!entries.length) { console.log("API：文件已经一致（只是提交不同），无需再推。"); return true; }
  const tree = await api("POST", "/repos/" + owner + "/" + repo + "/git/trees", { base_tree: remoteTreeSha, tree: entries });
  const commit = await api("POST", "/repos/" + owner + "/" + repo + "/git/commits", {
    message: "publish: posts update " + new Date().toISOString().slice(0, 10),
    tree: tree.sha,
    parents: [remoteSha]
  });
  await api("PATCH", "/repos/" + owner + "/" + repo + "/git/refs/heads/main", { sha: commit.sha, force: false });
  console.log("已通过 GitHub API 推送（" + entries.length + " 个文件变更）。");
  return true;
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
  if (!pushed) {
    try {
      if (await pushViaApi()) pushed = true;
    } catch (e) {
      console.log("GitHub API 推送也失败：", String(e).slice(0, 200));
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
