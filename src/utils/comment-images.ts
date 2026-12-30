export const COMMENT_IMAGE_MAX_WIDTH = 1280;
export const COMMENT_IMAGE_MAX_HEIGHT = 960;
export const COMMENT_IMAGE_MAX_BYTES: number = 1024 * 1024;

export const fitCommentImage = (
	width: number,
	height: number,
): { width: number; height: number } => {
	const scale = Math.min(
		1,
		COMMENT_IMAGE_MAX_WIDTH / width,
		COMMENT_IMAGE_MAX_HEIGHT / height,
	);
	return {
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale)),
	};
};

const fileToDataUrl = (file: Blob): Promise<string> =>
	new Promise((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => {
			if (typeof reader.result === "string") resolve(reader.result);
			else reject(new Error("无法读取这张图片"));
		};
		reader.onerror = () => reject(new Error("读取图片失败，请重试"));
		reader.readAsDataURL(file);
	});

export const compressCommentImage = async (file: File): Promise<string> => {
	if (
		!["image/jpeg", "image/png", "image/webp", "image/gif"].includes(file.type)
	)
		throw new Error("请选择 JPG、PNG、WebP 或 GIF 图片");
	if (file.size > 12 * COMMENT_IMAGE_MAX_BYTES)
		throw new Error("图片原文件不能超过 12 MB");
	if (file.type === "image/gif") {
		const bytes = new Uint8Array(await file.slice(0, 10).arrayBuffer());
		const signature = String.fromCharCode(...bytes.slice(0, 6));
		const width = bytes[6] | (bytes[7] << 8);
		const height = bytes[8] | (bytes[9] << 8);
		if (!["GIF87a", "GIF89a"].includes(signature) || !width || !height)
			throw new Error("无法读取这张 GIF 图片");
		if (width > COMMENT_IMAGE_MAX_WIDTH || height > COMMENT_IMAGE_MAX_HEIGHT)
			throw new Error("GIF 请先缩小到 1280×960 以内，以保留动画后再上传");
		if (file.size > COMMENT_IMAGE_MAX_BYTES)
			throw new Error("GIF 为保留动画，文件不能超过 1 MB");
		return fileToDataUrl(file);
	}

	let bitmap: ImageBitmap;
	try {
		bitmap = await createImageBitmap(file);
	} catch {
		throw new Error("浏览器无法解码这张图片，请改用 JPG、PNG 或 WebP");
	}
	try {
		const size = fitCommentImage(bitmap.width, bitmap.height);
		// Avoid recompressing existing JPEG/PNG drafts that already meet the limits.
		if (
			file.type !== "image/webp" &&
			size.width === bitmap.width &&
			size.height === bitmap.height &&
			file.size <= COMMENT_IMAGE_MAX_BYTES
		)
			return fileToDataUrl(file);
		const canvas = document.createElement("canvas");
		canvas.width = size.width;
		canvas.height = size.height;
		const context = canvas.getContext("2d");
		if (!context) throw new Error("浏览器无法压缩这张图片");
		const draw = (whiteBackground = false) => {
			context.imageSmoothingEnabled = true;
			context.imageSmoothingQuality = "high";
			if (whiteBackground) {
				context.fillStyle = "#fff";
				context.fillRect(0, 0, canvas.width, canvas.height);
			}
			context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
		};
		const encode = (type: string, quality?: number) =>
			new Promise<Blob | null>((resolve) =>
				canvas.toBlob(resolve, type, quality),
			);
		draw();
		// Lossless PNG keeps screenshot text and transparency sharp. JPEG is the
		// fallback for large photos; both formats also work in email clients.
		const png = await encode("image/png");
		if (png && png.size <= COMMENT_IMAGE_MAX_BYTES) return fileToDataUrl(png);
		for (let attempt = 0; attempt < 5; attempt += 1) {
			if (attempt > 0) {
				canvas.width = Math.max(1, Math.round(size.width * 0.85 ** attempt));
				canvas.height = Math.max(1, Math.round(size.height * 0.85 ** attempt));
			}
			draw(true);
			const jpeg = await encode(
				"image/jpeg",
				Math.max(0.72, 0.9 - attempt * 0.04),
			);
			if (jpeg && jpeg.size <= COMMENT_IMAGE_MAX_BYTES)
				return fileToDataUrl(jpeg);
		}
		throw new Error("图片压缩后仍超过 1 MB，请换一张较小的图片");
	} finally {
		bitmap.close();
	}
};

export const compressCommentImageData = async (
	data: string,
): Promise<string> => {
	const match =
		/^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/=]+)$/u.exec(
			data,
		);
	if (!match) throw new Error("评论图片格式无效，请重新添加图片。");
	const bytes = Uint8Array.from(atob(match[2]), (character) =>
		character.charCodeAt(0),
	);
	return compressCommentImage(
		new File([bytes], "comment-image", { type: match[1] }),
	);
};
