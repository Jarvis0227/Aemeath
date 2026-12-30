export type ComposerPart =
	| { kind: "text"; text: string }
	| { kind: "image"; file: File };

export function chatImageLimitLabel(maxKB: number): string {
	return maxKB >= 1024 && maxKB % 1024 === 0 ? `${maxKB / 1024} MB` : `${maxKB} KB`;
}

export function prepareChatImage(file: File, maxKB: number): Blob {
	if (!["image/png", "image/jpeg", "image/webp", "image/gif", "image/avif"].includes(file.type))
		throw new Error("请选择 PNG、JPEG、WebP、GIF 或 AVIF 图片");
	if (file.size > maxKB * 1024) throw new Error(`图片超过茶室设置的 ${chatImageLimitLabel(maxKB)} 上限`);
	return file;
}

export async function compressChatImage(file: File, maxKB = 1024): Promise<Blob> {
	if (!file.type.startsWith("image/") || file.type === "image/svg+xml")
		throw new Error("请选择 PNG、JPEG、WebP 等图片");
	if (file.size > 20 * 1024 * 1024) throw new Error("原图不能超过 20 MB");
	const bitmap = await createImageBitmap(file);
	try {
		const scale = Math.min(1, 1280 / bitmap.width, 960 / bitmap.height);
		const canvas = document.createElement("canvas");
		canvas.width = Math.max(1, Math.round(bitmap.width * scale));
		canvas.height = Math.max(1, Math.round(bitmap.height * scale));
		const context = canvas.getContext("2d");
		if (!context) throw new Error("当前浏览器无法处理图片");
		context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		for (const quality of [0.82, 0.68, 0.5, 0.35]) {
			const blob = await new Promise<Blob | null>((accept) =>
				canvas.toBlob(accept, "image/webp", quality),
			);
			if (!blob || blob.type !== "image/webp")
				throw new Error("当前浏览器不支持 WebP 压缩");
			if (blob.size <= maxKB * 1024) return blob;
		}
		throw new Error(`图片压缩后仍超过 ${chatImageLimitLabel(maxKB)}，请换一张较小的图片`);
	} finally {
		bitmap.close();
	}
}

/** Read clipboard HTML only as an inert tree; never insert its markup or remote images. */
export function clipboardImageParts(data: DataTransfer): ComposerPart[] {
	const files = Array.from(data.files).filter((file) =>
		file.type.startsWith("image/"),
	);
	if (!files.length) return [];
	const parts: ComposerPart[] = [];
	let imageIndex = 0;
	let buffer = "";
	const flush = () => {
		if (buffer.trim()) parts.push({ kind: "text", text: buffer });
		buffer = "";
	};
	const html = data.getData("text/html");
	if (html) {
		const template = document.createElement("template");
		template.innerHTML = html;
		const visit = (node: Node) => {
			if (node.nodeType === Node.TEXT_NODE) {
				buffer += node.textContent || "";
				return;
			}
			if (!(node instanceof Element)) return;
			if (["SCRIPT", "STYLE", "META", "LINK"].includes(node.tagName)) return;
			if (node.tagName === "IMG") {
				flush();
				if (files[imageIndex])
					parts.push({ kind: "image", file: files[imageIndex++] });
				return;
			}
			if (node.tagName === "BR") buffer += "\n";
			node.childNodes.forEach(visit);
			if (["DIV", "P", "LI"].includes(node.tagName)) buffer += "\n";
		};
		template.content.childNodes.forEach(visit);
		flush();
	} else {
		const plain = data.getData("text/plain");
		const items = Array.from(data.items);
		const imageFirst =
			items.findIndex((item) => item.kind === "file") <
			items.findIndex((item) => item.type === "text/plain");
		if (plain && !imageFirst) parts.push({ kind: "text", text: plain });
		for (const file of files) parts.push({ kind: "image", file });
		if (plain && imageFirst) parts.push({ kind: "text", text: plain });
		return parts;
	}
	while (imageIndex < files.length)
		parts.push({ kind: "image", file: files[imageIndex++] });
	return parts;
}
