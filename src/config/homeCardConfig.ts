import type { HomeCardConfig } from "@/types/homeCardConfig";

/**
 * 首页壁纸卡片：站名 / 副标题下方那一行快捷链接，以及周边的贴纸开关
 *
 * quickLinks 留空 → 整行快捷链接不渲染（含「文章 / 友链 / 朋友圈 / 留言板 / 关于」）
 * showRss 为 false → 不渲染 RSS 订阅图标
 * showWelcomeNote 为 false → 不渲染壁纸上那张「欢迎访问」便签贴纸
 *
 * 想加回来时按下面注释的格式填即可，href 写站内路径（/archive/）或完整外链（https://...）
 */
export const homeCardConfig: HomeCardConfig = {
	quickLinks: [
		// { label: "文章", href: "/archive/" },
		// { label: "友链", href: "/friends/" },
		// { label: "朋友圈", href: "/moments/" },
		// { label: "留言板", href: "/guestbook/" },
		// { label: "关于", href: "/about/" },
	],
	showRss: false,
	// 壁纸上那张倾斜的「欢迎访问」便签贴纸
	showWelcomeNote: false,
	// 首页壁纸上的所有装饰贴纸（public/images/home-stickers 下的角色图与金色挂件）
	showStickers: false,
};
