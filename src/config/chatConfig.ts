import type { ChatConfig } from "@/types/chat";

export const chatConfig: ChatConfig = {
	// 公开版仅提供客户端。接入同源 HTTP 与 Socket.IO 服务后再开启。
	enabled: false,
	// 点歌台另需提供音乐接口和已获授权的内容。
	musicEnabled: false,
	title: "听雨茶室",
	description: "听一会儿雨，和偶然相遇的人聊聊天。",
	apiBase: "/chat-api",
	matrixMentionOwners: [],
	rules: [
		"友善交流，尊重每一种不同的声音。",
		"请勿刷屏、发布广告或透露他人的隐私。",
		"这里是公开的茶室，请保管好自己的个人信息。",
	],
};
