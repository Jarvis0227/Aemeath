---
title: "示例项目"
slug: example-project
published: 2026-11-16
draft: false
order: 1
description: "本文档介绍项目集合的 frontmatter 字段与状态键值，供你在 src/content/projects/ 下编写自己的项目。"
image: ""
status: "planning"
tags:
  - 文档
  - 指南
---

## 项目页使用指南

在 `src/content/projects/` 下新建一个 `.md` 或 `.mdx` 文件即可创建一个项目。**正文就是项目 README**，渲染在详情页底部；**frontmatter** 里的字段用于列表卡片与详情页顶部展示。

## Frontmatter 字段

| 字段 | 类型 | 说明 |
|---|---|---|
| `title` | string | 必填。项目名称。 |
| `slug` | string | 可选，自定义访问路径。 |
| `published` | date | 必填。发布 / 更新日期，如 `2026-11-16`。用于排序。 |
| `draft` | boolean | 可选，默认 `false`。设为 `true` 时生产构建会隐藏该页。 |
| `order` | number | 可选。手动排序权重，**越大越靠前**；未设置则按 `published` 降序。 |
| `description` | string | 可选。卡片简介 + 详情页描述。 |
| `image` | string | 可选。封面图，支持完整 URL、公共根路径（`/images/xxx.png`）、相对本文件的路径（`images/xxx.png`）。 |
| `tags` | string[] | 可选。标签，列表页与详情页显示。 |
| `link` | array | 可选。外链按钮：`{ label, icon, value }`，`icon` 可用 astro-icon 名（如 `fa7-brands:github`）、图片 URL，或留空用首字母。 |
| `status` | string | 可选。项目状态，使用下表中的标准 key。 |
| `lang` | string | 可选。页面语言，如 `zh_CN`。 |

### 完整示例

````yaml
---
title: "自动上架系统"
slug: auto-listing
published: 2026-07-09
order: 100
description: "用 Playwright 构建的批量上架流程。"
image: ""
status: "published"
tags:
  - 自动化
  - Node.js
link:
  - label: "GitHub"
    icon: "fa7-brands:github"
    value: "https://github.com/"
---
````

## 状态键值（status）

`status` 使用**标准 key**，前台会按站点语言显示本地化文案，并自动配色 + 加图标：

| key | 含义 | 中文文案 |
|---|---|---|
| `planning` | 计划中 | 计划中 |
| `developing` | 开发中 | 开发中 |
| `published` | 已发布 | 已发布 |
| `archived` | 已归档 | 已归档 |

未知或自定义字符串会原样显示（中性灰），且不参与列表页的状态筛选。

> 列表页顶部支持**按状态筛选**，也可以按名称、描述、标签**搜索**项目。
