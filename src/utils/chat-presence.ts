import type { ChatUser } from "@/types/chat";

export function chatPresenceLabel(person: ChatUser & { online?: boolean }): string {
	if (!person.source) return person.online ? "在线" : "离线";
	if (person.isBridge) return "转发账号";
	return { online: "在线", unavailable: "离开", offline: "离线", unknown: "未知" }[person.presence || "unknown"];
}
