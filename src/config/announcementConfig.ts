import type { AnnouncementConfig } from "../types/announcementConfig";

export const announcementConfig: AnnouncementConfig = {
	title: "欢迎使用 Aemeath",
	content: "第一次使用？上手指南介绍如何改站名、换壁纸和发布文章。",
	closable: true,
	links: [{ enable: true, text: "上手指南", url: "/posts/first-post/", external: false }],
};
