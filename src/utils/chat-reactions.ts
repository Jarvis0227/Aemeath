const imageBase = `${import.meta.env.BASE_URL}images/chat/reactions/`;
export interface ChatReactionArt { key: string; label: string; image: string; }
export const chatReactions: readonly ChatReactionArt[] = [
	{ key: "❤️", label: "喜欢", image: `${imageBase}heart-v1.webp` },
	{ key: "👍", label: "点赞", image: `${imageBase}like-v1.webp` },
	{ key: "🍵", label: "喝茶", image: `${imageBase}tea-v1.webp` },
	{ key: "hug", label: "抱抱", image: `${imageBase}hug-v1.webp` },
	{ key: "happy", label: "开心", image: `${imageBase}happy-v1.webp` },
	{ key: "night", label: "晚安", image: `${imageBase}night-v1.webp` },
];
export const chatReaction = (key: string): ChatReactionArt | undefined => chatReactions.find((reaction) => reaction.key === key);
