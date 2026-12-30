import tokens from "@/data/chat/stickers.json";

const directStickers = new Set<string>(tokens);

/** Shared with the server: only these built-in stickers are sent immediately. */
export function isDirectChatSticker(token: string): boolean {
	return directStickers.has(token);
}
