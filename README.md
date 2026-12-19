# 纪遇的花

一座慢慢生长的个人花园。纸色的页面、衬线字、图片和留白，像一本不定期出的刊物。
在线地址：https://jiyusflowers.com

## 日常发布

1. 在 Obsidian 的写作库根目录写长文，或在「随笔」文件夹写一张卡片；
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

把 Markdown 文件放进 `E:\Obsidian\信息流\随笔`（路径由 `publish-config.json` 的 `notesDir` 指定），它会成为「随笔」：

- 首页会显示最新随笔，`/notes` 是可直接往下读的随笔流；
- 每篇随笔有独立地址 `/note/<slug>`，带标题、简介和链接预览信息，可以直接复制分享；
- 文件名就是默认标题；没写日期时取文件创建日期；简介取 `deks.json` 中对应 slug 的一句，没有则取正文第一句；
- 可选 frontmatter 与长文相同：`title`、`date`、`summary`、`slug`、`cover`、`published: false`；
- `_` 开头的文件和 `published: false` 的随笔不会发布；已经发布的随笔被删除或设为不发布后，旧页面会从站点清理。

随笔里的图片上传还没有接通：目前不要把本地图片当作正文图片发布，等图片链路做好后再使用。

`notes.html`、`note/`、`note-src/`、`notes.json` 都由发布脚本生成，不要手改。

## 自动发布（已装好）

后台有一个守望进程 `tools/watch.mjs`：

- 开机自启（启动文件夹里的 `jiyu-blog-autopublish.vbs`，静默运行）；
- 盯着写作库根目录、以及 `notesDir` 的 `.md`，**停手 3 分钟**后自动跑一次发布；
- 失败每 10 分钟重试，最多 6 次；开机时会补发一次（关机期间写的东西也能上去）；
- 日志在 `tools/publish.log`（超过 300KB 自动清空）；
- `page-*.md` 的改动不会触发（页面走 `pages/`）。

想停掉：删掉启动文件夹里的 `jiyu-blog-autopublish.vbs`，再在任务管理器里结束那个 node 进程。

## 目录结构

- `index.html` —— 首页（刊头 / 主文 / 图版 / 最新随笔 / 碎片 / 在场 7·项目 3 / 最近三年）
- `archives.html` —— 年表，按年份列出全部文章
- `notes.html` —— 随笔流（自动生成）；`note/<slug>.html` —— 每篇随笔的独立页（自动生成）；`notes.json` —— 首页用的随笔索引
- `pages/about.md`、`pages/now.md`、`pages/links.md` —— 关于、在场、友链（Markdown，脚本渲染成 about.html / now.html / links.html）
- `talk.html` —— 碎片页，内容来自 `sparks.json`
- `css/style.css` —— 全站样式（v6 纸上刊物）
- `js/common.js` —— 顶栏与页脚；`js/app.js` —— 首页；`js/archives.js` —— 年表；`js/talk.js` —— 碎片
- `posts/*.md` + `posts/index.json` —— 文章源与索引（自动生成）
- `post/<slug>.html` —— 每篇文章的静态页（自动生成）
- `note-src/*.md` —— 规范化后的随笔源（自动生成）
- `deks.json` —— 首页导语（按 slug 写一句，会显示在卡片和文章页）
- `sparks.json` —— 碎片
- `tools/publish.mjs` —— 发布脚本
- `publish-config.json`、`.publish-token.txt` —— 本地配置与令牌（不进版本库）

## 页面从哪里来

默认 `pagesFrom: "blog"`：关于 / 在场 直接改本目录的 `pages/*.md`，写作库里的 `page-about.md` 等不参与。
想回到「在 Obsidian 里改页面」，在 `publish-config.json` 里加 `"pagesFrom": "vault"`。

## 首页主文怎么选

1. 有 `lead: true` 的优先；
2. 否则取最新一篇有封面的；
3. 都没有就取最新一篇（纯文字版式）。

## 本地预览

双击 [start.bat](start.bat)，浏览器打开 http://127.0.0.1:8765

## 设计约定

- 纸色 `#f7f3e8`、墨色 `#1c1914`、印泥红 `#9c4229`
- 正文字体霞鹜文楷；数字用 Georgia
- 不放标签、不放目录墙、少组件
