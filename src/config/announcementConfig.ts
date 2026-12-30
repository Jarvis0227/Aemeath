import type { AnnouncementConfig } from "../types/announcementConfig";

export const announcementConfig: AnnouncementConfig = {
	title: "欢迎使用 Aemeath",
	content: "欢迎翻阅示例站。先读一篇上手指南，再试着把首页改成自己的样子。",
	closable: true,
	links: [{ enable: true, text: "上手指南", url: "/posts/first-post/", external: false }],
};
