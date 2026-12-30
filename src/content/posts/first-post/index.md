---
title: Aemeath 上手指南
published: 2026-12-01
description: 从修改首页站名开始，新建一篇带封面的文章，再用归档、搜索和 RSS 检查发布结果。
image: "./cover.webp"
imageColor: "#779ec2"
category: 建站笔记
tags: [Aemeath, Astro, 快速开始]
pinned: true
pinnedOrder: 1
draft: false
aiPolished: true
---

首页卡片上的站名改了，导航栏怎么还写着「朝朝听雨」？这两个位置各有一个标题。打开 `src/config/siteConfig.ts`，把 `title` 和 `navbar.title` 一起改掉。

## 改站名、头像和导航

在项目根目录依次运行 `pnpm install --frozen-lockfile` 和 `pnpm dev`，打开终端显示的地址。下表中的文件都在 `src/config/` 下。

| 文件 | 修改内容 | 检查位置 |
| --- | --- | --- |
| `siteConfig.ts` | 站名、导航标题和副标题 `subtitle` | 首页卡片、导航栏、浏览器标签页 |
| `profileConfig.ts` | 昵称 `name`、简介 `bio`、头像 `avatar` 和链接 `links` | 个人资料卡、首页书签 |
| `navBarConfig.ts` | 调整 `getDynamicNavBarConfig` 中的链接顺序 | 桌面导航、手机菜单 |

在 `siteConfig.ts` 里把 `site_url` 改成博客最终使用的地址，例如 `https://blog.example.com`。生成 RSS 时，文章链接会用到这个域名。

## 选首页壁纸和卡片

![海边的落日和随风扬起的银色长发](./cover.webp)

拿这张封面做壁纸时，先看手机上的裁切效果。人物在画面右侧，竖屏居中裁切容易把脸切掉。可以另存一张竖版，在 `backgroundWallpaper.ts` 里分别设置 `src.desktop` 和 `src.mobile`。放在 `public/images/sea.webp` 的图片，路径写成 `/images/sea.webp`。

> [!TIP]
> 手帐上的「朝朝听雨」画在 `public/images/summer/journal.webp` 里。改名后，卡片会用纸签盖住原字。想直接显示文字，可以在「显示设置 → 首页卡片」里选「透明玻璃」。

想让首页直接列出文章，可以把 `siteThemeConfig.ts` 的 `defaultTheme` 改为 `"pure"`。浏览器会记住访客上次选择的主题，检查新默认值时请用隐私窗口。

## 写一篇带图的文章

另开一个终端，在项目根目录运行 `pnpm new-post sea-letter/index`。命令会创建 `src/content/posts/sea-letter/index.md`。把本文目录里的 `cover.webp` 复制到新目录，改名为 `sea.webp`，再将下面的内容写入新文章。

```markdown
---
title: 海边的傍晚
published: 2026-12-01
image: "./sea.webp"
tags: [海边, 插画]
category: 图集
draft: true
---

![落日下的海岸](./sea.webp)

海平线上有一条粉色光带，云的边缘也被照亮了。
```

打开 `/posts/sea-letter/`。文章顶部的封面由 `image` 指定，正文里的图片由 `![落日下的海岸](./sea.webp)` 插入。只想显示一次，删掉正文里的图片语法即可。

## 发布前检查

新建文章默认公开。上面的示例把 `draft` 设为 `true`，方便在本地预览。确认发布后改成 `false`，依次运行 `pnpm build` 和 `pnpm preview`。在预览站点检查三处。

1. 打开[归档](/archive/)，确认日期和标题。
2. 在站内搜索「粉色光带」，检查正文能否搜到。
3. 打开 [RSS](/rss.xml)，核对新文章链接的域名和路径。

本文设置了 `pinned: true`。如果新文章没有排到首页第一位，可以先取消本文置顶。把示例设为草稿时，也要更新指向它的链接。草稿仍然保存在 Git 仓库里，私人文字和图片请留在仓库外。

继续阅读 [Markdown 排版示例](/posts/markdown-guide/)，或打开[十二月刊](/posts/monthly-2026-12/)试试带动画的文章。
