# 纪遇的花

一座慢慢生长的个人花园。纸色的页面、衬线字、图片和留白，像一本不定期出的刊物。
在线地址：https://jiyusflowers.com

## 日常发布

1. 在 Obsidian 的写作库根目录写长文，或在「随笔」文件夹写每月随笔，或在「纪遇的花」文件夹改页面卡片；
2. 双击 [一键发布.bat](一键发布.bat)（桌面上的「发布博客」快捷方式也是它）；
3. 脚本会：整理文章与随笔 → 生成静态页 → 重建索引 → 提交 → 推送；
4. 等 1–3 分钟，刷新网站。

## 文章怎么写

文件放在写作库根目录即可（子文件夹不会被扫描）。开头的信息卡片：

```yaml
---
title: 文章标题
date: 2026-11-28
summary: 一句话导语（可省，省了自动取正文第一句）
cover: https://……jpg      # 封面图（可省；省了取正文第一张网络图片）
featured: false            # 旧字段，现在不显示
lead: false                # true = 指定为首页「本期主文」
published: true            # false = 不发布
---
```

- `_` 开头的文件不发布；
- `page-` 开头的文件是独立页面（现在默认不从写作库同步，见下）；
- `[[双链]]` 会自动转成站内 `/post/<slug>` 链接；
- 网址由 `slugs.json` 记住，标题改了网址不变。

## 随笔怎么写

把 Markdown 文件放进 `E:\Obsidian\信息流\随笔`（路径由 `publish-config.json` 的 `notesDir` 指定）。**一份月度文件是一期，里面的每个一级标题是一条随笔**，不再需要一条随笔建一张卡片：

```markdown
# 自罪自证

2026年12月19日 星期六

【文学想法】

正文……
```

- 每期文件按月份归组，组内按每条随笔的日期从新到旧排列；文件名默认是期名（如 `随笔2026年12月份.md` 会显示为「2026年12月」）；
- 标题下一行的 `YYYY年M月D日 星期X` 会作为这条随笔的日期，不写则用文件创建日期；这一行不会重复出现在正文里；
- 单独一行的 `【文学想法】`、`【文学想法】【创作】` 会成为博客标签，点击进入 `/tag/<slug>` 标签页；它们不是 Obsidian 的 `#标签`；
- 每条随笔仍有独立地址 `/note/<slug>`，带标题、简介和链接预览信息；`/notes` 是按月分组的随笔流，首页会显示最新两条；
- 简介取 `deks.json` 中对应 slug 的一句，没有则取正文第一句；`published: false`、`_` 开头的文件和空白文件不会发布；
- 已删除的随笔或标签，其旧页面会从站点清理；一条随笔的英文网址由 `slugs.json` 记住。

随笔里的图片上传还没有接通：目前不要把本地图片当作正文图片发布，等图片链路做好后再使用。

`notes.html`、`note/`、`tag/`、`note-src/`、`notes.json` 都由发布脚本生成，不要手改。

## 英文笔记（观影查词）

- 发布源放在 `english-src/<slug>.md`，一份 Markdown 是一张观影单词笔记；开头写 `kind: english-note`，以及 `title / date / slug / summary / dek / movie / movie_en / word_count / reading_minutes`。
- 正文以 `## 单词` 组织每个词，下面可以放列表、引用和 `### / ####` 小标题。发布脚本会渲染 `/english` 索引、`/english-note/<slug>` 详情页和 `english.json`；首页显示最新一份。
- 目前这张《蜘蛛侠：英雄无归》笔记的原始卡片先暂存在 `E:\Obsidian\信息流\1 Inbox\《蜘蛛侠：英雄无归》英文单词笔记.md`，后续再迁移；博客发布副本在 `english-src/`。
- 首页的「英文笔记」栏和全站导航会自动出现；自动发布守望也会盯着 `english-src/`。

## 页面卡片与碎片

- 「纪遇的花」文件夹里的 `page-*.md` 会同步成独立页面：`page-about.md` → `/about`、`page-now.md` → `/now`、`page-links.md` → `/links` 等。
- 首页「在场」显示的是 `/now` 的摘要（自动生成 `now.json`），改完 `page-now.md` 后首页也会跟着更新。
- 碎片卡片：文件名不限，但开头写 `title: 碎片`（例如 `page-small records.md`）就会被识别为碎片页，自动生成 `talk.json` 与 `sparks.json`，页面在 `/talk`、首页显示最新一条。碎片按 `YYYY.MM.DD` 日期行分段，日期后面可以直接写内容，也可以另起一段。
- 文章开头的 `公众号：链接`、`原文：链接` 会自动从正文移到标题下方的小字「公众号 / 原文」；正文首图如果和 `cover` 相同会自动去重。

## 自动发布（已装好）

后台有一个守望进程 `tools/watch.mjs`：

- 开机自启（启动文件夹里的 `jiyu-blog-autopublish.vbs`，静默运行）；
- 盯着写作库根目录、`notesDir`（随笔）、`cardsDir`（「纪遇的花」页面卡片）和 `english-src/`（英文笔记）里的 `.md`，**停手 3 分钟**后自动跑一次发布；
- 失败每 10 分钟重试，最多 6 次；开机时会补发一次（关机期间写的东西也能上去）；
- 日志在 `tools/publish.log`（超过 300KB 自动清空）；

想停掉：删掉启动文件夹里的 `jiyu-blog-autopublish.vbs`，再在任务管理器里结束那个 node 进程。

## 目录结构

- `index.html` —— 首页（刊头 / 主文 / 图版 / 随笔 / 碎片 / 在场 / 项目 / 文章）
- `archives.html` —— 文章，按年份列出全部文章
- `notes.html` —— 按月分组的随笔流（自动生成）；`note/<slug>.html` —— 每条随笔的独立页；`tag/<slug>.html` —— 标签页；`notes.json` —— 首页用的随笔索引（均自动生成）
- `pages/*.md` —— 由 Obsidian「纪遇的花」里的 `page-*.md` 同步而来（关于 / 在场 / 发现 / 友链），再渲染成 about.html / now.html / discover.html / links.html
- `talk.html` —— 碎片页，内容来自 `talk.json`（由碎片卡片生成）
- `css/style.css` —— 全站样式（v6 纸上刊物）
- `js/common.js` —— 顶栏与页脚；`js/app.js` —— 首页；`js/archives.js` —— 文章；`js/talk.js` —— 碎片
- `posts/*.md` + `posts/index.json` —— 文章源与索引（自动生成）
- `post/<slug>.html` —— 每篇文章的静态页（自动生成）
- `note-src/*.md` —— 规范化后的随笔源（自动生成）
- `tag/<slug>.html` —— 点击随笔标签后进入的标签页（自动生成）
- `english-src/*.md` —— 英文笔记发布源；`english-note/<slug>.html`、`english.html`、`english.json` 是生成的详情页、索引和首页数据
- `deks.json` —— 首页导语（按 slug 写一句，会显示在卡片和文章页）
- `talk.json` / `sparks.json` —— 碎片（由卡片自动生成）
- `now.json` / `site.json` —— 首页「在场」摘要与构建时间（自动生成）
- `tools/publish.mjs` —— 发布脚本
- `publish-config.json`、`.publish-token.txt` —— 本地配置与令牌（不进版本库）

## 页面从哪里来

默认 `pagesFrom: "cards"`：关于、在场、发现、友链等页面从 Obsidian 的 `E:\Obsidian\信息流\纪遇的花`（`publish-config.json` 的 `cardsDir`）里读取 `page-*.md`。
要新增一个独立页面，就在该文件夹里新建 `page-xxx.md`，它会成为 `/xxx`。友情链接也是其中一张 `page-links.md` 卡片。
如果临时改回直接维护本目录的 `pages/*.md`，可设 `"pagesFrom": "blog"`。

## 首页主文怎么选

1. 有 `lead: true` 的优先；
2. 否则取最新一篇有封面的；
3. 都没有就取最新一篇（纯文字版式）。

## 本地预览

双击 [start.bat](start.bat)，浏览器打开 http://127.0.0.1:8765

## 设计约定

- 纸色 `#fbf9f2`、墨色 `#1c1914`、印泥红 `#9c4229`
- 全站统一霞鹜文楷（只有代码块用等宽字体）
- 随笔按原稿的【】显示标签并生成标签页，但不做标签云、目录墙；仍以少组件、留白为主
