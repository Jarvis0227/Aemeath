import type { AnnouncementConfig } from "../types/announcementConfig";
import { projectRepoUrl } from "./projectConfig";

export const announcementConfig: AnnouncementConfig = {
	title: "欢迎来访",
	content: "请先填写 src/config 中的站点配置，再添加自己的文章和数据。",
	closable: true,
	links: [{ enable: true, text: "项目源码", url: projectRepoUrl, external: true }],
};
