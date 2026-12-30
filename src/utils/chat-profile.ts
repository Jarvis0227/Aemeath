import type { ChatUser } from "@/types/chat";

export const CHAT_BIO_LIMIT = 30;
const bioCharacters = new Intl.Segmenter("zh", { granularity: "grapheme" });

export const chatBioLength = (bio: string): number =>
	Array.from(bioCharacters.segment(bio.trim())).length;

export function chatBioPreview(bio: string): string {
	const characters = Array.from(bioCharacters.segment(bio.trim().replace(/\s+/gu, " ")));
	return characters.slice(0, CHAT_BIO_LIMIT).map(({ segment }) => segment).join("");
}

export const openChatProfile = (id: string): void => {
	window.dispatchEvent(new CustomEvent("tingyu:profile-open", { detail: { id } }));
};

export const chatPrimaryLabel = (person: ChatUser): string =>
	person.primaryLabel ||
	(person.kind === "admin" ? "站长" : person.kind === "member" ? "成员" : "访客");

export const chatIdentityTone = (person: ChatUser): "owner" | "recommended" | "default" =>
	person.kind === "admin" ? "owner" : chatPrimaryLabel(person) === "推荐友链" ? "recommended" : "default";

export async function compressChatAvatar(file: File): Promise<Blob> {
	if (!file.type.startsWith("image/") || file.type === "image/svg+xml")
		throw new Error("请选择 PNG、JPEG、WebP 等图片");
	if (file.size > 10 * 1024 * 1024) throw new Error("头像原图不能超过 10 MB");
	const bitmap = await createImageBitmap(file);
	try {
		if (bitmap.width * bitmap.height > 25000000) throw new Error("头像图片尺寸过大，请使用 2500 万像素以内的图片");
		const side = Math.min(bitmap.width, bitmap.height);
		const canvas = document.createElement("canvas");
		canvas.width = canvas.height = Math.min(256, side);
		const context = canvas.getContext("2d");
		if (!context) throw new Error("当前浏览器无法处理图片");
		context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, canvas.width, canvas.height);
		for (const quality of [0.78, 0.62, 0.45]) {
			const blob = await new Promise<Blob | null>((accept) => canvas.toBlob(accept, "image/webp", quality));
			if (!blob || blob.type !== "image/webp") throw new Error("当前浏览器不支持 WebP 压缩");
			if (blob.size <= 128 * 1024) return blob;
		}
		throw new Error("头像压缩后仍然过大，请换一张图片");
	} finally { bitmap.close(); }
}
