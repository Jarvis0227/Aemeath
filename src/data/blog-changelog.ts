/** 颜色表达更新性质与影响程度，按每条记录的主要变化人工标注。 */
export type BlogChangelogTone =
	| "major"
	| "feature"
	| "minor"
	| "fix"
	| "content";

export type BlogChangelogEntry = {
	date: string;
	version: string;
	displayDate: string;
	kind: string;
	title: string;
	summary: string;
	details: string[];
	tags: string[];
	tone: BlogChangelogTone;
};

// 博客更新示例，按日期从新到旧排列。
export const blogChangelogEntries: BlogChangelogEntry[] = [
	{
		date: "2026-12-28",
		version: "V4.17.3",
		displayDate: "2026 年 12 月 28 日",
		kind: "修复",
		title: "读过的月刊直接打开正文",
		summary: "读到末页并进入正文后，浏览器会记住阅读状态。",
		details: [
			"可在封面附近选择「回看」，带锚点的链接会直接进入正文。"
		],
		tags: [
			"月刊",
			"阅读"
		],
		tone: "fix"
	},
	{
		date: "2026-12-27",
		version: "V4.17.0",
		displayDate: "2026 年 12 月 27 日",
		kind: "功能",
		title: "十二月刊新增七张可翻页的明信片",
		summary: "年度月刊加入独立序章、手记和目录。",
		details: [
			"滚动或触摸翻页，打开每个月的手记。序章资源不可用时仍能阅读正文。"
		],
		tags: [
			"月刊",
			"动效"
		],
		tone: "feature"
	},
	{
		date: "2026-12-26",
		version: "V4.16.0",
		displayDate: "2026 年 12 月 26 日",
		kind: "功能",
		title: "Waline 信笺与收信回执",
		summary: "Waline 评论区加入信笺样式和收信回执。",
		details: [
			"配置自己的服务后即可体验。两套布局沿用相同的评论路径。"
		],
		tags: [
			"评论",
			"阅读"
		],
		tone: "feature"
	},
	{
		date: "2026-12-22",
		version: "V4.15.0",
		displayDate: "2026 年 12 月 22 日",
		kind: "首页",
		title: "盛夏手帐与玻璃卡片",
		summary: "首页加入手帐卡片、书签和六枚角色贴纸。",
		details: [
			"在显示设置里切换卡片，进入纯享模式欣赏壁纸，按 Esc 返回。"
		],
		tags: [
			"首页",
			"动效"
		],
		tone: "major"
	}
];
