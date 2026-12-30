<div align="center">
  <h1>Aemeath</h1>
  <p><strong>朝朝听雨 · 物物而不物于物，念念而不念于念</strong></p>
  <p>一套文章，两种读法。用 Aemeath 做一本有插画的手帐，用 Pure 安静地读长文。</p>
  <p>
    <a href="https://rainzt.cn/?siteTheme=aemeath">体验手帐首页</a> ·
    <a href="https://rainzt.cn/?siteTheme=pure">体验 Pure</a> ·
    <a href="https://rainzt.cn/blog-changelog/">版本记录</a> ·
    <a href="https://github.com/Jarvis0227/Aemeath/issues">问题反馈</a>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Aemeath-V4.17.3-4A67D6" alt="Aemeath V4.17.3">
    <a href="https://astro.build/"><img src="https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white" alt="Astro 7"></a>
    <a href="https://svelte.dev/"><img src="https://img.shields.io/badge/Svelte-5-FF3E00?logo=svelte&logoColor=white" alt="Svelte 5"></a>
    <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.23.4-339933?logo=node.js&logoColor=white" alt="Node.js 22.23.4 或更高">
    <img src="https://img.shields.io/badge/pnpm-9.14.4-F69220?logo=pnpm&logoColor=white" alt="pnpm 9.14.4">
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-97CA00" alt="MIT License"></a>
  </p>
  <p><strong>简体中文</strong> · <a href="README.en.md">English</a></p>
</div>

<p align="center">
  <a href="#双主题预览">主题预览</a> ·
  <a href="#功能特性">功能特性</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#示例导览">示例导览</a> ·
  <a href="#内容与配置">内容与配置</a> ·
  <a href="#写作指南">写作指南</a> ·
  <a href="#静态部署">静态部署</a> ·
  <a href="#常用命令">常用命令</a>
</p>

**Aemeath** 是个人博客 [朝朝听雨](https://rainzt.cn/) 的开源版本，基于 [CuteLeaf / Firefly](https://github.com/CuteLeaf/Firefly) 继续开发。Astro 负责生成静态页面，Svelte 负责搜索、外观设置等交互。文章保存在仓库里，用 Markdown 或 MDX 写作。

第一次使用可以直接运行示例站。三篇带封面的文章、一册插画、三张友链卡片和一条版本时间线都已配好，无需申请服务密钥。想边看边改，先打开[上手文章的源码](src/content/posts/first-post/index.md)。

## 双主题预览

### Aemeath · 盛夏手帐

树荫下的手帐卡片放着站名、快捷导航和书签。打开右上角的调色板，可以改用透明玻璃卡片。点击「纯享模式」隐藏页面控件，按 Esc 或向下滚动即可返回。

<p align="center">
  <a href="https://rainzt.cn/?siteTheme=aemeath">
    <img src="docs/images/home-aemeath.png" alt="朝朝听雨的盛夏首页，树荫下的手帐卡片、五枚书签与六个角色贴纸" width="100%">
  </a>
</p>

<p align="center"><a href="https://rainzt.cn/?siteTheme=aemeath">查看 Aemeath 主题 →</a></p>

### Pure · 从文章列表开始

首页直接展示文章、摘要和渐隐封面。进入长文后，可以沿着分级目录定位章节。切换布局时文章地址保持不变，深浅色偏好单独保存。

<p align="center">
  <a href="https://rainzt.cn/?siteTheme=pure">
    <img src="docs/images/home-pure.png" alt="Pure 首页的紧凑导航、文章列表、渐隐封面与个人资料侧栏" width="100%">
  </a>
</p>

<p align="center"><a href="https://rainzt.cn/?siteTheme=pure">查看 Pure 主题 →</a></p>

> 两张大图来自作者站。公开版使用独立的示例内容，默认关闭评论、定位、访问统计和听雨茶室。截图中的访客身份、城市、评论和访问量来自作者站的服务。

### 友链与移动端预览

以下图片截自公开版。友链页用三个开源项目演示推荐标签、头像取色与普通卡片，点击图片可看原图。

[![桌面端友链示例，三张项目卡片与两侧栏](docs/images/demo-friends.png)](docs/images/demo-friends.png)


<table>
  <tr>
    <td width="33%"><a href="docs/images/demo-home.png"><img src="docs/images/demo-home.png" alt="手机端手帐首页" width="100%"></a></td>
    <td width="33%"><a href="docs/images/demo-article.png"><img src="docs/images/demo-article.png" alt="手机端 Markdown 手记" width="100%"></a></td>
    <td width="33%"><a href="docs/images/demo-gallery.png"><img src="docs/images/demo-gallery.png" alt="手机端明信片相册" width="100%"></a></td>
  </tr>
  <tr><td align="center">手帐首页</td><td align="center">文章阅读</td><td align="center">插画相册</td></tr>
</table>

## 功能特性

| 模块 | 可以做什么 |
| --- | --- |
| 首页与外观 | 在手帐和玻璃卡片之间切换，分别设置电脑与手机壁纸，调整字体、主题色、网格和列表布局。 |
| 文章与阅读 | 用分类、标签和归档组织文章。阅读时可通过目录、阅读进度、相关文章和站内双链继续浏览。 |
| 月刊与专题 | 首页提示最近一期月刊。年度示例把七个月的手记做成能翻页的序章，正文保持独立可读。 |
| 搜索与订阅 | 构建时生成 Pagefind 全文索引、RSS 和站点地图。朋友圈可以汇总友链的 RSS 或 Atom 更新。 |
| 友链与留言 | 支持推荐月份、标签筛选、随机漫游、头像取色和延迟快照。接入 Waline 后可使用信笺式留言和友链申请模板。 |
| 个人页面 | 编辑关于页、相册、工具推荐和博客日志。追番、账单、赞助等页面按需启用。 |

**V4.17.3 的阅读体验**　首次打开十二月刊可以翻阅序章。读到末页进入正文后，同一浏览器再次打开会直达文章。想重看时，在封面附近点「回看」。带章节锚点的链接会直接定位，系统开启「减少动态效果」时可手动播放。序章资源加载失败时仍可阅读正文。

## 快速开始

准备 Git、**Node.js 22.23.4 或更高版本**和 **pnpm 9.14.4**。依赖和包管理器版本见 [package.json](package.json)。还没有 pnpm 时，可先运行 `npm install --global pnpm@9.14.4`。

```sh
git clone https://github.com/Jarvis0227/Aemeath.git
cd Aemeath
pnpm install --frozen-lockfile
pnpm dev
```

打开终端给出的地址，默认是 [localhost:4321](http://localhost:4321/)。第一次启动建议试三件事。

1. 依次打开 [Aemeath](http://localhost:4321/?siteTheme=aemeath) 和 [Pure](http://localhost:4321/?siteTheme=pure)，对照同一批文章在两种布局中的位置。
2. 打开[第一篇文章](http://localhost:4321/posts/first-post/)，在编辑器里改动它的 `title`，保存后观察标题、归档和首页卡片。
3. 打开[十二月刊](http://localhost:4321/posts/monthly-2026-12/)，翻阅序章。要体验完整搜索，请继续做一次[生产构建](#静态部署)。

## 示例导览

下表的网址相对于你刚启动的站点。右栏链接直达仓库中的文件。

| 页面 | 演示内容 | 从哪里修改 |
| --- | --- | --- |
| `/posts/first-post/` | 置顶的建站指南，含本地封面和正文插图 | [上手文章](src/content/posts/first-post/index.md) |
| `/posts/markdown-guide/` | 一场雨的观察手记，含表格、公式、折叠答案和可执行的 JS 示例 | [排版示例](src/content/posts/markdown-guide/index.md) |
| `/posts/monthly-2026-12/` | 七张明信片与可回看的年度序章 | [正文](src/content/posts/monthly-2026-12/index.md) · [手记与配图](public/monthly-2026-12/issue.js) |
| `/gallery/postcards/` | 同一组插画的相册视图 | [相册配置](src/config/galleryConfig.ts) · [图片清单](public/gallery/postcards/urls.txt) |
| `/friends/` | Firefly、Astro Theme Pure 和 Fuwari 的项目推荐卡，演示普通与推荐样式 | [卡片数据](src/config/friendsConfig.ts) · [申请说明](src/content/spec/friends.mdx) |
| `/about/`、`/guestbook/` | 个人简介、开源致谢和留言邀请 | [关于](src/content/spec/about.md) · [项目](src/content/spec/about-open-source.md) · [留言板](src/content/spec/guestbook.md) |
| `/blog-changelog/` | 版本时间线、标签与相关更新 | [四条版本记录](src/data/blog-changelog.ts) |

### 如何替换示例

- **保留文章地址**时，直接改写对应目录的 `index.md` 并替换同目录的封面。删除示例时，同时检查[资料书签](src/config/profileConfig.ts)、[侧栏公告](src/config/announcementConfig.ts)、关于页和其他文章里的链接。
- **保留月刊序章**时，沿用 `monthly-2026-12` 目录名。[文章路由](src/pages/posts/%5B...slug%5D.astro) 按这个标识加载[序章组件](src/components/article/DecemberOpening.astro)。在 `issue.js` 中改写七篇手记和结尾，按注释顺序替换配图。普通月刊可用 `monthly-YYYY-MM` 命名，首页会选取日期已到的最新非草稿月刊。
- **换一册照片**时，在 `galleryConfig.ts` 填写相册 `id`，将图片放进 `public/gallery/<id>/`，也可以在其中的 `urls.txt` 每行写一条图片路径。封面依次采用配置中的 `cover`、目录中的 `cover.*`、第一张图片。
- **改写独立页面**时，保留 `src/content/spec/` 下的文件名。关于页、友链和留言板按文件名读取内容。关于页的项目卡与兴趣标签可在 [about.astro](src/pages/about.astro) 中修改。

## 内容与配置

建议先换掉域名、站名和个人资料，再调整布局。配置文件集中在 [src/config](src/config/README.md)，对应类型可在 [src/types](src/types/) 查阅。

| 目标 | 入口和字段 |
| --- | --- |
| 站点身份 | [siteConfig.ts](src/config/siteConfig.ts) 的 `title`、`navbar.title`、`subtitle`、`description`、`siteStartDate` 和 `timezone`。将 `site_url` 的 `https://example.com` 改为正式域名。 |
| 语言 | 在同一文件修改 `SITE_LANG`。如需英文界面，设为 `"en"`，并翻译自定义菜单、示例文章和独立页面。 |
| 头像与书签 | [profileConfig.ts](src/config/profileConfig.ts) 管理昵称、头像、简介和链接。导航头像和浏览器图标另见 `siteAvatarIcon`、`navbar.logo` 和 `favicon`。 |
| 布局与首屏 | [siteThemeConfig.ts](src/config/siteThemeConfig.ts) 控制默认布局和切换入口。[backgroundWallpaper.ts](src/config/backgroundWallpaper.ts) 分别配置桌面与手机图片。[homePortfolioIntro.ts](src/config/homePortfolioIntro.ts) 控制开屏偏好。 |
| 菜单与侧栏 | 在 [navBarConfig.ts](src/config/navBarConfig.ts) 调整链接顺序，用 [sidebarConfig.ts](src/config/sidebarConfig.ts) 布置组件，按需修改 `siteConfig.pages` 中的页面开关。 |
| 字体与页脚 | [fontConfig.ts](src/config/fontConfig.ts) 管理字体与子集。[footerConfig.ts](src/config/footerConfig.ts) 的 `records` 用于填写自己的备案链接。 |
| 音乐、赞助与账单 | [音乐列表](src/config/musicConfig.ts)、[赞助配置](src/config/sponsorConfig.ts)、[账单模板](src/data/billsSummary.json) 均由站长自行填写。添加有权使用的音频后，再开启播放器入口。 |

手帐上的原始题字绘制在 [journal.webp](public/images/summer/journal.webp) 里。更改 `siteConfig.title` 后，手帐会用一张纸签显示新标题。透明玻璃卡片直接读取配置文字。若换了默认布局却看不到变化，请用新的浏览器隐私窗口测试，已有访客的选择会优先保留。

### 友链与朋友圈

在 [friendsConfig.ts](src/config/friendsConfig.ts) 的 `friendsConfig` 数组中添加对象。下面的域名和头像是示例，使用前请替换。

```ts
{
    title: "海风来信",
    siteurl: "https://blog.example.com/",
    imgurl: "/images/demo/friends/firefly.svg",
    desc: "海边散步和每月读书笔记。",
    tags: ["随笔", "阅读"],
    rss: "https://blog.example.com/rss.xml",
    weight: 10,
    enabled: true,
}
```

`rss` 可填单个地址或地址数组。省略时尝试发现订阅源，显式写 `rss: []` 则跳过探测。随仓库提供的三个项目都采用空数组，表示资源推荐。接入订阅源后，生产构建会刷新朋友圈，读取失败时可沿用已有快照。开发模式下友链页优先使用本地快照。

### 按需接入服务

静态站可以独立运行。以下功能需要你自己的服务或公开连接参数。

| 功能 | 如何开启 |
| --- | --- |
| 评论与留言 | [commentConfig.ts](src/config/commentConfig.ts) 默认 `type: "none"`。可选 Waline、Twikoo、Artalk、Giscus 或 Disqus。使用信笺界面时选 `"waline"`，并设置 `waline.serverURL`。 |
| 访问统计 | 在 [analyticsConfig.ts](src/config/analyticsConfig.ts) 配置统计脚本。Umami 公开统计页需要 `websiteId`、`shareId` 和 `shareApiBase`。 |
| 访客位置与状态 | [serviceConfig.ts](src/config/serviceConfig.ts) 集中管理位置、服务器状态、友链可见性和评论扩展接口。默认留空。 |
| 听雨茶室 | 公开版提供[客户端](src/components/chat/)和[配置](src/config/chatConfig.ts)。接入兼容的 HTTP 接口 `/chat-api` 与 Socket.IO 路径 `/chat-api/socket.io` 后设置 `enabled: true`。点歌台另受 `musicEnabled` 控制。 |

茶室开启后，[开发代理](astro.config.mjs) 默认转发到 `http://127.0.0.1:8788`。部署时需要在自己的主机上提供对应的 HTTP 和 WebSocket 路由。仓库不包含作者站的服务端、账户、聊天记录、审核数据或生产凭据。

## 写作指南

```sh
pnpm new-post seaside/index
```

命令会生成 `src/content/posts/seaside/index.md`，对应 `/posts/seaside/`。指定 `.mdx` 后缀可新建 MDX。同名文件已存在时，脚本会停止并保留原文。生成模板中的 `draft` 默认为 `false`，未写完时记得先改为 `true`。

### Frontmatter

```markdown
---
title: 海边的第七级台阶
published: 2026-12-12
description: 傍晚的潮水，在相同的位置留下了两条线。
category: 散步
tags: [海边, 随笔]
draft: true
aiPolished: false
---

## 四点到五点

去的时候有七级台阶露在水面上。回来时，只剩下三级。
```

| 字段 | 用法 |
| --- | --- |
| `title`、`published` | 必填。日期写作不带引号的 `YYYY-MM-DD`。修订日期可另填 `updated`。 |
| `description`、`aiSummary` | 列表简介和可选的 AI 摘要。文章页优先显示非空的 `aiSummary`。 |
| `image`、`imageColor` | 封面可写 `./cover.webp`，与文章放在一起。Pure 可用 `imageColor: "#5484b5"` 调整文章页的背景色。 |
| `tags`、`category` | 标签为字符串数组，分类为单个字符串。 |
| `pinned`、`pinnedOrder` | 将文章置顶，并指定多篇置顶文章的排列顺序。 |
| `draft`、`comment` | 前者控制生产站是否展示，后者控制文章评论入口。 |
| `aiPolished` | 控制 AI 辅助创作标识，默认开启。请按实际创作方式填写。 |
| `author`、`sourceLink`、`licenseName`、`licenseUrl` | 为单篇文章标注作者、出处与授权。 |

完整规则见 [内容集合定义](src/content.config.ts)。草稿即使没有出现在生产站，提交到公开仓库的原文仍可被阅读。私人内容、服务密钥和真实账单请保存在仓库之外。

### Markdown 扩展

把[排版示例源码](src/content/posts/markdown-guide/index.md)和本地页面并排打开，可以直接对照这些写法。

| 想表达的内容 | 写法 |
| --- | --- |
| 提示信息 | 引用第一行写 `> [!TIP]`，下一行用 `> ` 开头写正文。 |
| 数学公式 | 行内用 `$v = s/t$`，独立公式用一对 `$$` 包住内容。 |
| 可折叠答案 | 使用 `<details>` 和 `<summary>`，适合长注释或练习题。 |
| 代码示例 | 在代码围栏后写语言和文件名，例如 `js title="rain.mjs"`。 |
| 文章互链 | 写成 `[[first-post\|搭好你的博客]]`。竖线左侧是文章标识，右侧是链接文字。 |

## 静态部署

```sh
pnpm check
pnpm type-check
pnpm build
pnpm preview
```

| 托管设置 | 值 |
| --- | --- |
| 项目目录 | 包含 `package.json` 的仓库根目录 |
| 安装命令 | `pnpm install --frozen-lockfile` |
| 构建命令 | `pnpm build` |
| 发布目录 | `dist/` |
| 访问路径 | 默认使用域名根目录 `/`，支持目录索引和末尾斜杠 |

构建会生成图标、图片占位和头像配色，再输出静态页面、字体子集和搜索索引。将整个 `dist/` 交给静态主机，包括 `_astro/` 和 `pagefind/`，并将找不到的路径交给 `404.html`。仓库的 [GitHub Actions](.github/workflows/build.yml) 负责检查和构建，发布目标由你配置。

### 上线前自检

- [ ] 直接访问一篇文章，再刷新页面。确认封面、导航和目录锚点可用。
- [ ] 打开 `/search/`，搜索示例正文中的「第七级台阶」。如果开发模式下只搜到标题，请用生产预览核对 Pagefind 索引。
- [ ] 检查 `/rss.xml`、`/sitemap-index.xml` 和 `/robots.txt` 中的域名，确认已经替换 `example.com`。
- [ ] 在手机和桌面各切换一次主题。核对头像、书签、页脚与示例文章链接。
- [ ] 确认只启用了已经接入的服务。检查 Git 变更，排除本地环境文件、访问凭据和个人数据。

## 常用命令

| 命令 | 用途 |
| --- | --- |
| `pnpm dev` / `pnpm start` | 补齐头像配色，启动开发服务器。 |
| `pnpm new-post <路径>` | 创建 Markdown 或 MDX 文章。 |
| `pnpm post-studio` | 启动本地文章编辑工具，默认端口 4323。仅在可信开发环境使用。 |
| `pnpm check` / `pnpm type-check` | 分别执行 Astro 诊断和 TypeScript 检查。 |
| `pnpm build` / `pnpm preview` | 构建静态站并在本机预览产物。 |
| `pnpm friend-colors --refresh` | 头像地址未变但图片已更新时重新取色。 |
| `pnpm friend-latency` | 在运行命令的机器上测量友链响应时间，写入本地快照。 |
| `pnpm format` / `pnpm lint` | 用 Biome 格式化或执行安全修复。两个命令都会写回文件。 |

## 参与开发

页面路由在 [src/pages](src/pages/)，公共界面在 [src/components](src/components/)，布局和样式分别位于 [src/layouts](src/layouts/) 与 [src/styles](src/styles/)。[scripts](scripts/) 存放构建和内容工具。处理双主题问题时，请说明布局、屏幕尺寸和复现路径。涉及视觉变化时请附前后截图。提交前运行上面的检查和构建命令。

## 致谢与许可

Aemeath 延续了 [CuteLeaf / Firefly](https://github.com/CuteLeaf/Firefly) 与 [saicaca / Fuwari](https://github.com/saicaca/fuwari) 的工作。感谢上游作者和每一位贡献者。

- 主题代码采用 [MIT 许可](LICENSE)，请保留相关版权及许可声明。
- Pure 布局参考并适配 [Astro Theme Pure](https://github.com/cworld1/astro-theme-pure)，随仓库提供 [Apache 2.0 许可](docs/licenses/astro-theme-pure-LICENSE.txt)。
- 账单组件改编自 [dumplingandcakeblog](https://github.com/tianshihao2003/dumplingandcakeblog)，详见[来源说明](docs/licenses/dumplingandcakeblog-NOTICE.md)与 [MIT 许可](docs/licenses/dumplingandcakeblog-MIT.txt)。
- 其他声明见 [Liquid Glass](public/licenses/liquid-glass.txt) 与[月刊字体许可](public/monthly-2026-12/assets/OFL.txt)。角色、插画、音乐和其他第三方素材各有权利归属，使用前请核对相应授权。
