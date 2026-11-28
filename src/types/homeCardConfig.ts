/**
 * 首页壁纸卡片配置
 * 控制站名、副标题下方那一行快捷链接，以及快捷链接下方的社交 / RSS 图标。
 */

export type HomeCardQuickLink = {
	/** 显示文字 */
	label: string;
	/** 站内路径（以 / 开头）或完整外链 */
	href: string;
};

export type HomeCardConfig = {
	/** 快捷链接。留空数组即隐藏整行 */
	quickLinks: HomeCardQuickLink[];
	/** 是否显示 RSS 订阅图标（默认关闭） */
	showRss: boolean;
	/** 是否显示壁纸上那张「欢迎访问」便签贴纸（默认关闭） */
	showWelcomeNote: boolean;
	/** 是否显示首页壁纸上的装饰贴纸与金色挂件（public/images/home-stickers，默认关闭） */
	showStickers: boolean;
};
