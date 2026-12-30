import type { ChatConfig } from "@/types/chat";

export const chatConfig: ChatConfig = {
	// 开发时可运行 examples/tea-room，生产环境需自备服务。详见 docs/tea-room.md。
	enabled: false,
	// 点歌台另需提供音乐接口和已获授权的内容。
	musicEnabled: false,
	title: "听雨茶室",
	description: "听雨茶室是本站的公开聊天室。",
	apiBase: "/chat-api",
	matrixMentionOwners: [],
	rules: [
		"请勿辱骂或骚扰其他访客。",
		"请勿刷屏、发布广告或透露他人的隐私。",
		"消息公开可见，请勿发送密码或联系方式。",
	],
};
