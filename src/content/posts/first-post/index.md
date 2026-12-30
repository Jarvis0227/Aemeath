---
title: 从一张海边的照片开始，搭好你的 Aemeath 博客
published: 2026-12-01
description: 给站点取名，试试手帐和玻璃卡片，再把第一篇图文放进归档。文中的文件路径都可以在项目里直接找到。
image: "./cover.webp"
imageColor: "#779ec2"
category: 建站笔记
tags: [Aemeath, Astro, 快速开始]
pinned: true
pinnedOrder: 1
draft: false
aiPolished: true
---

假如相册里有一张舍不得删的海边照片，你会怎么把它寄给一年后的自己？我想把博客叫作「海风来信」，每次散步回来，选一张照片，写两三句话。等到明年，打开归档就能沿着原路再走一遍。

## 先让首页认得你

在项目根目录运行 `pnpm install --frozen-lockfile` 和 `pnpm dev`，打开终端显示的地址。把首页和编辑器并排放好，先改 `src/config/` 里的三个文件。

| 文件 | 改哪里 | 去哪里看 |
| --- | --- | --- |
| `siteConfig.ts` | 把 `title`、`navbar.title` 改成「海风来信」，再写一句 `subtitle` | 浏览器标签、导航栏和首页卡片 |
| `profileConfig.ts` | 填自己的 `name`、`bio`、`avatar` 和 `links` | 个人资料和社交入口 |
| `navBarConfig.ts` | 在 `getDynamicNavBarConfig` 里调整链接顺序 | 桌面导航与手机菜单 |

站点地址也要改。把 `siteConfig.ts` 的 `site_url` 换成最终访问地址，例如 `https://blog.example.com`。发布前打开 [RSS 订阅](/rss.xml)，检查文章链接的域名。

## 给照片留一点位置

![海天交界处的一线粉色落日，风把银色长发吹向左侧](./cover.webp)

这张图的主体偏右。桌面上能看见远处的云，到了手机竖屏，画面两侧就容易被裁掉。可以在 `backgroundWallpaper.ts` 里分别设置 `src.desktop` 和 `src.mobile`。图片放在 `public/images/sea.webp` 时，配置里写 `/images/sea.webp`。

> [!TIP]
> 手帐上的示例站名画在 `public/images/summer/journal.webp` 里。修改 `title` 后，卡片会用纸签显示新标题。可以换一张同尺寸的手绘图，也可以在「显示设置 → 首页卡片」选「透明玻璃」，直接显示配置里的站名。

「站点主题」还可以切换 Aemeath 和 Pure。试着在这篇文章里切换一次，看看同一张照片在两种版式下的样子。要让新访客先看见 Pure，就把 `siteThemeConfig.ts` 的 `defaultTheme` 改为 `"pure"`。浏览器会记住上次的选择，用新的隐私窗口更容易看出默认值的变化。

## 寄出第一封信

在项目根目录新开一个终端，运行 `pnpm new-post sea-letter/index`。打开生成的 `src/content/posts/sea-letter/index.md`，把自己的照片放在旁边，命名为 `sea.webp`。下面的内容可以直接替换新文件里的模板。

```markdown
---
title: 海风来信第一封
published: 2026-12-01
image: "./sea.webp"
tags: [散步, 海边]
category: 日常
draft: true
---

![退潮后的石阶](./sea.webp)

下午四点，海水退到了第七级台阶。回来时只剩三级了。
```

保存后，在开发站点打开 `/posts/sea-letter/`。照片和正文都正常，就把 `draft` 改为 `false`。想把这篇放到最前面，可以加上 `pinned: true`，同时取消本篇的置顶。

## 把示例换成自己的故事

在 `src/content/posts/` 里，先把不想展示的示例设为草稿，再检查正文里指向它们的链接。运行 `pnpm build`，完成后用 `pnpm preview` 打开生产预览。去[归档](/archive/)找找第一封信，再搜一搜「第七级台阶」。

草稿仍然保存在源码里。准备公开仓库时，请把私人文字和照片移到仓库之外。

下一次下雨，可以试试[用 Markdown 写一篇窗边手记](/posts/markdown-guide/)。等攒够一年的照片，再翻翻[十二月刊](/posts/monthly-2026-12/)，想想哪些日子值得重读。
