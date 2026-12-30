import type { ChatMessage } from "@/types/chat";

export function chatDeletionLabel(message: ChatMessage, selfId?: string): string {
	if (message.retractedAt) return `${message.author.id === selfId ? "你" : message.author.nick}撤回了一条消息`;
	if (message.deletedOrigin === "matrix") return "这条消息已在来源站点删除";
	if (message.author.source && message.deletedOrigin !== "local") return "这条消息已被删除";
	return "这条消息已被管理员删除";
}
