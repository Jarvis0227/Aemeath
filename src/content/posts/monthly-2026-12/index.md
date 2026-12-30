---
title: 十二月刊 · 七张明信片
published: 2026-12-24
image: ./cover.webp
imageColor: "#5484b5"
description: 八月的掌机有两个能按的键。打开画册试试翻面和跳转，再看七张插画如何排成一期月刊。
tags: [明信片, 年度回顾]
category: 月刊
aiPolished: true
draft: false
---

*十二月刊 · 画册制作笔记*

序章里那台掌机可以按。打开「手记目录」，选八月。按 **A**，车厢里的夕阳会换成汽车驾驶座的侧影。再按一次，切回车厢。按 **B**，就能翻到九月。

> 如果打开文章时直接到了这里，向上滚到封面，点「回看」。只想看图，可以打开[明信片相册](/gallery/postcards/)。

### 七张图怎么排

这期画册从六月排到十二月，每个月用一张主题壁纸。六月的树荫和七月的圆窗都留出了大片亮色。八月换成夕阳下的车厢，九月靠窗的雏菊又把画面提亮。最后三张依次是夜里的屏幕、桌上的点心和驾驶座。

七张图的顺序写在 `public/monthly-2026-12/issue.js` 的 `window.albumArt` 里。前七项依次对应六月到十二月。比如八月用的是第三项 `wallpaper(17)`，它会加载 `wallpaper-17.webp`。

### 换一张卡片

先改八月，方便对照正反两面。

1. 在 `window.albumNotes` 里找到日期 `2026.08.02`。修改 `title` 和 `paragraphs`，目录和手记会一起更新。
2. 把横版图片放进 `public/images/`。要换掉掌机背面的驾驶座，在 `issue.js` 末尾加一行 `window.albumArt[11] = "../images/august.webp"`，文件名与图片保持一致。
3. 重新打开画册，按 **A** 检查翻面效果。要同步更换相册里的正面图，还需修改 `public/gallery/postcards/urls.txt` 中的第三行。

### 读完以后

翻到末页，点「正文」。浏览器会记住这次阅读，下次打开文章时直接显示正文。带锚点的链接也会跳过序章，方便分享具体段落。系统开启「减少动态效果」时，可以从封面手动播放。

---

这篇正文在 `src/content/posts/monthly-2026-12/index.md`。序章按文章目录名启用，修改标题不会影响播放。普通文章的创建方法见 [Aemeath 上手指南](/posts/first-post/)。
