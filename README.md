<div align="center">
  <h1>朝码夕拾 · GleanBlog</h1>
  <p><strong>好好学习，天天向上</strong></p>
  <p>基于 Astro 7 与 Svelte 的个人博客，内置 GleanBlog / Pure 两套站点主题。</p>
  <p>
    <a href="https://example.com/">访问博客</a> ·
    <a href="https://github.com/LdyTima/GleanBlog">GitHub 仓库</a> ·
    <a href="https://github.com/LdyTima/GleanBlog/issues">反馈问题</a>
  </p>
  <p>
    <a href="https://astro.build/"><img src="https://img.shields.io/badge/Astro-7-BC52EE?logo=astro&logoColor=white" alt="Astro 7"></a>
    <img src="https://img.shields.io/badge/GleanBlog-V1.0.0-4A67D6" alt="GleanBlog V1.0.0">
    <a href="https://svelte.dev/"><img src="https://img.shields.io/badge/Svelte-UI-FF3E00?logo=svelte&logoColor=white" alt="Svelte UI"></a>
    <img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white" alt="TypeScript">
    <img src="https://img.shields.io/badge/Node.js-%3E%3D22.12-339933?logo=node.js&logoColor=white" alt="Node.js 22.12+">
    <img src="https://img.shields.io/badge/pnpm-9-F69220?logo=pnpm&logoColor=white" alt="pnpm 9">
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-97CA00" alt="MIT License"></a>
  </p>
  <p><strong>简体中文</strong> · <a href="README.en.md">English</a></p>
</div>

<p align="center">
  <a href="#双主题预览">双主题预览</a> ·
  <a href="#功能一览">功能一览</a> ·
  <a href="#快速开始">快速开始</a> ·
  <a href="#内容与配置">内容与配置</a> ·
  <a href="#图片与素材">图片与素材</a> ·
  <a href="#仓库结构">仓库结构</a> ·
  <a href="#版权与致谢">版权与致谢</a>
</p>

## 双主题预览

### GleanBlog · 壁纸、卡片与个人主页

全屏壁纸搭配个人介绍卡片、角色装饰和侧栏组件，保留博客的个性与氛围。

<p align="center">
  <img src="docs/images/home-aemeath.png" alt="GleanBlog 主题主页：全屏壁纸、个人介绍卡片、顶部导航与角色装饰" width="100%">
</p>

### Pure · 简洁导航与文章阅读

以留白、文章列表和轻边框卡片组织内容，配合简洁导航、个人资料与最新评论侧栏。

<p align="center">
  <img src="docs/images/home-pure.png" alt="Pure 主题主页：简洁导航、文章列表、渐隐封面与个人资料侧栏" width="100%">
</p>

| | GleanBlog | Pure |
| --- | --- | --- |
| 主页 | 壁纸与个人介绍，卡片式内容区 | 文章列表，简介与封面 |
| 布局 | 多侧栏与装饰组件 | 简洁导航与阅读侧栏 |
| 外观 | 壁纸、色相、卡片与显示偏好 | 留白、轻边框与正文层次 |
| 共用内容 | 文章、页面、导航、评论和配置共用一套 | 切换主题后沿用相同内容与路由 |

两套布局都可以在**外观设置 → 站点主题**里切换，主题选择与深浅色模式分别保存。默认主题在 [`src/config/siteThemeConfig.ts`](src/config/siteThemeConfig.ts) 中设置，更多说明见 [双主题文档](docs/site-themes.md)。

> 截图取自本项目的实际页面，用于展示两套布局的效果。

## 项目简介

GleanBlog 是个人博客「朝码夕拾」的源码。项目基于 **Astro 7、Svelte 和 TypeScript**，用 Markdown / MDX 管理内容，把文章阅读、个人展示和日常记录放在同一个站点里。

两套主题提供不同的浏览体验，而文章与配置只需维护一份。替换头像、壁纸和站点资料后即可上线，再逐步补充文章、友链、项目与书签导航等内容。

> **基于 [Aemeath](https://github.com/Jarvis0227/Aemeath) 的再次开发。** 本项目沿用上游 Aemeath 的双主题机制与大部分页面能力，在此基础上调整了主题入口（移入外观设置）、精简了外观选项、补充了项目与书签导航页面，并替换为本站的品牌信息。上游项目又基于 [CuteLeaf / Firefly](https://github.com/CuteLeaf/Firefly) 与 [saicaca / Fuwari](https://github.com/saicaca/fuwari) 开发，一并致谢。

## 功能一览

<table>
  <tr>
    <td width="33%"><strong>🎨 双主题与外观</strong><br>两套站点布局切换、深浅色、字体、色相、卡片样式、壁纸与响应式布局。</td>
    <td width="33%"><strong>✍️ 写作与阅读</strong><br>Markdown / MDX、分类、标签、归档、Pagefind 全文搜索、RSS 与阅读目录。</td>
    <td width="33%"><strong>🧭 个人页面</strong><br>关于、项目、书签导航、友链、朋友圈、留言板、工具与更新日志。</td>
  </tr>
  <tr>
    <td><strong>🖼️ 兴趣与记录</strong><br>相册、追番、音乐、赞助与账单可视化，按自己的需要填写内容。</td>
    <td><strong>💬 评论与站点数据</strong><br>评论系统、表情与标签展示、访问统计、友链响应探测及状态展示。</td>
    <td><strong>📝 本地内容维护</strong><br>文章脚手架、本地编辑工具、内容类型检查、图片与字体处理、静态构建。</td>
  </tr>
</table>

评论、统计及部分状态展示需要配置自己的服务。未配置时，相关页面保留说明或空状态。

## 快速开始

环境要求：**Node.js 22.12 或更高版本**、**pnpm 9**。

```sh
git clone https://github.com/LdyTima/GleanBlog.git
cd GleanBlog
pnpm install
pnpm dev
```

开发服务器默认运行在 `http://localhost:4321`。首次启动后，先填写站点资料，再创建自己的第一篇文章。

### 常用命令

| 命令 | 用途 |
| --- | --- |
| `pnpm dev` | 启动本地开发服务器 |
| `pnpm new-post <文件名>` | 在 `src/content/posts/` 创建文章 |
| `pnpm post-studio` | 启动本地文章编辑工具 |
| `pnpm check` | 运行 Astro 诊断并同步内容类型 |
| `pnpm type-check` | 运行 TypeScript 检查 |
| `pnpm build` | 生成网站、优化资源和 Pagefind 搜索索引 |
| `pnpm preview` | 预览生产构建 |
| `pnpm friend-latency` | 生成友链响应探测快照 |

## 内容与配置

### 先配置自己的站点

| 配置入口 | 用途 |
| --- | --- |
| [`siteConfig.ts`](src/config/siteConfig.ts) | 标题、域名、语言、建站日期与页面开关 |
| [`profileConfig.ts`](src/config/profileConfig.ts) | 昵称、头像、简介与社交链接 |
| [`projectConfig.ts`](src/config/projectConfig.ts) | 本项目仓库地址与名称（页脚、关于页、RSS 等共用） |
| [`siteThemeConfig.ts`](src/config/siteThemeConfig.ts) | 默认主题与主题切换开关 |
| [`navBarConfig.ts`](src/config/navBarConfig.ts) | 导航名称、顺序与菜单 |
| [`booknavConfig.ts`](src/config/booknavConfig.ts) | 书签导航的分类与站点 |
| [`backgroundWallpaper.ts`](src/config/backgroundWallpaper.ts)、[`fontConfig.ts`](src/config/fontConfig.ts) | 壁纸、背景视频与字体 |
| [`friendsConfig.ts`](src/config/friendsConfig.ts)、[`galleryConfig.ts`](src/config/galleryConfig.ts) | 友链、RSS 与相册 |
| [`commentConfig.ts`](src/config/commentConfig.ts)、[`analyticsConfig.ts`](src/config/analyticsConfig.ts) | 评论与访问统计服务 |
| [`serviceConfig.ts`](src/config/serviceConfig.ts) | 可选的服务器状态、友链状态、评论标签、管理入口与位置服务 |
| [`footerConfig.ts`](src/config/footerConfig.ts)、[`FooterConfig.html`](src/config/FooterConfig.html) | 页脚内容与备案链接 |
| [`musicConfig.ts`](src/config/musicConfig.ts)、[`sponsorConfig.ts`](src/config/sponsorConfig.ts) | 音乐列表与赞助方式 |
| [`billsSummary.json`](src/data/billsSummary.json) | 账单数据模板 |

将 `site_url` 从 `https://example.com` 改为自己的域名，把 `projectConfig.ts` 里的仓库改成本人仓库，并设置自己的建站日期。关于、友链与留言板的独立内容位于 [`src/content/spec/`](src/content/spec/)，关于页项目和工具页列表也可自行填写。

### 添加第一篇文章

运行 `pnpm new-post my-first-post.md`，然后在 [`src/content/posts/`](src/content/posts/) 中编写 Markdown 或 MDX。一个最小 frontmatter 示例：

```yaml
---
title: 我的第一篇文章
published: 2026-11-16
description: 用一句话介绍文章内容
image: ""
tags: [随笔]
category: 日常
draft: true
---
```

准备发布时，将 `draft` 改为 `false`，运行 `pnpm check`、`pnpm type-check` 和 `pnpm build` 检查生成结果。

### 项目与书签导航

- 项目：在 [`src/content/projects/`](src/content/projects/) 下新建 Markdown 文件，正文即项目说明，frontmatter 控制卡片与详情页。
- 书签导航：在 [`src/config/booknavConfig.ts`](src/config/booknavConfig.ts) 里按分类维护站点列表。

两者都受 `siteConfig.pages.projects` / `pages.booknav` 开关控制。

### 接入服务与数据

评论和统计默认关闭，在对应配置文件中填写自己的服务信息后启用。`serviceConfig.ts` 的地址默认留空；自定义评论标签、友链状态等功能需要兼容的后端服务。

## 图片与素材

站点里所有可替换的图片（头像、壁纸、封面、开屏角色、favicon、赞助码等）都整理在 [`docs/图片替换清单.md`](docs/图片替换清单.md)，按清单替换即可，不需要改组件代码。

## 仓库结构

```text
src/
├── config/       站点与主题配置
├── content/      文章、项目与独立页面内容
├── components/   Astro 与 Svelte 组件
├── layouts/      页面布局
├── pages/        页面路由与静态 API
├── styles/       全局与组件样式
└── data/         站点数据模板
public/           网站静态资源
scripts/          构建与内容辅助工具
docs/
├── images/       README 主题预览图
└── licenses/     第三方许可与版权说明
```

## 版权与致谢

GleanBlog 是基于 [Aemeath](https://github.com/Jarvis0227/Aemeath) 的再次开发：双主题架构、页面组件与内容组织方式来自上游，本项目在其之上做站点化改造。Aemeath 又在 [CuteLeaf / Firefly](https://github.com/CuteLeaf/Firefly) 与 [saicaca / Fuwari](https://github.com/saicaca/fuwari) 的基础上继续开发，感谢原作者与贡献者。Pure 布局参考并适配 [Astro Theme Pure](https://github.com/cworld1/astro-theme-pure)，保留其 [Apache-2.0 许可声明](docs/licenses/astro-theme-pure-LICENSE.txt)。

项目代码许可见 [MIT License](LICENSE)，第三方声明见 [`docs/licenses/`](docs/licenses/)。角色、壁纸、音乐和其他第三方素材的权利属于对应权利人，使用与再分发时请分别核对其适用许可。
