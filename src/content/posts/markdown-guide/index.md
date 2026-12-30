---
title: Markdown 排版示例
published: 2026-12-10
description: 对照源码看引用、提示框、表格、公式和折叠栏的效果，再用一段 JavaScript 核对计算结果。
image: "./cover.webp"
imageColor: "#8cb8ba"
category: 写作练习
tags: [Markdown, KaTeX, 排版]
draft: false
aiPolished: true
---

打开 `src/content/posts/markdown-guide/index.md`，把源码和网页并排放。下面用同一组雨滴计数演示表格、公式和代码块，方便逐项对照。

## 标题、引用和强调

文章标题取自文件开头的 `title`。正文从二级标题 `##` 写起，井号后面留一个空格。在段落开头加 `>`，就能排成引用。

> 每次观察四分钟，只记录落在窗沿标记内的雨滴。

用 `**四分钟**` 标出**四分钟**，用 `~~五分钟~~` 保留删改痕迹。例如，把观察时长从~~五分钟~~改为**四分钟**。

## 表格与提示框

表格的第二行决定对齐方式。左侧一列用 `:---` 左对齐，两列数字用 `---:` 右对齐。

| 观察时段 | 时长（分钟） | 雨滴数 |
| :--- | ---: | ---: |
| 00:00–04:00 | 4 | 12 |
| 04:00–08:00 | 4 | 36 |
| 08:00–12:00 | 4 | 24 |

在引用的第一行写 `> [!NOTE]`，接下来每行仍以 `>` 开头。把 `NOTE` 换成 `TIP`，可以比较两种提示框的样式。

> [!NOTE]
> 这组数字用于演示排版。雨滴大小不一，单凭滴数无法算出降雨量。

## 公式和折叠栏

行内公式 `$N$` 显示为 $N$。把单独成行的公式放在两行 `$$` 之间。这里用总滴数 $N$ 除以总分钟数 $t$，求每分钟的平均滴数。

$$
r = \frac{N}{t} = \frac{12 + 36 + 24}{4 + 4 + 4}
$$

<details>
<summary>展开查看计算结果</summary>

<p>72 滴除以 12 分钟，平均每分钟 6 滴。第二段最密，每分钟 9 滴。</p>

</details>

折叠栏使用 HTML 的 `<details>` 元素。把收起时要显示的问题放在 `<summary>` 里。

```html
<details>
  <summary>只看最后四分钟，结果是多少？</summary>
  <p>24 滴除以 4 分钟，平均每分钟 6 滴。</p>
</details>
```

## 带文件名的代码块

在开头的三个反引号后写 `js title="rain.mjs"`。其中 `js` 决定语法高亮，`title` 显示文件名。将代码保存为 `rain.mjs`，在同一目录运行 `node rain.mjs`。

```js title="rain.mjs"
const drops = [12, 36, 24]
const minutes = drops.length * 4
const total = drops.reduce((sum, count) => sum + count, 0)

console.log(`每分钟平均 ${total / minutes} 滴`)
```

把第一项从 `12` 改成 `0` 再运行一次。总时长仍是 12 分钟，结果会变成每分钟 5 滴。

## 页面链接和文章引用

普通链接 `[归档](/archive/)` 会显示为[归档](/archive/)。引用站内已发布的文章还可以用双中括号，竖线左边写文章目录名，右边写链接文字。

`[[first-post|Aemeath 上手指南]]` 的显示效果如下。

[[first-post|Aemeath 上手指南]]

想在文章前面加一段可以翻页的画册，见[十二月刊 · 七张明信片](/posts/monthly-2026-12/)。
