import * as path from "node:path";
import type { ImageMetadata } from "astro";

// 构建期一次性收集 src 下的图片资源，用于把 frontmatter 里的相对路径解析成
// Astro 构建后的真实 URL。只允许被服务端 .astro 组件导入（构建期），
// 不要被客户端 .svelte 引用，否则会把 import.meta.glob 带进客户端 bundle。
const localImages = import.meta.glob<ImageMetadata>(
	"/src/**/*.{png,jpg,jpeg,webp,avif,gif,svg}",
	{ import: "default" },
);

// 查找 src 内相对路径对应的 ImageMetadata；找不到返回 null
export async function loadLocalImage(
	src: string,
	basePath: string,
): Promise<ImageMetadata | null> {
	const rel = src.replace(/^\.\//, "");
	const full = path
		.normalize(path.join(basePath || "", rel))
		.replace(/\\/g, "/");
	const key = `/src/${full}`;
	const loader = localImages[key];
	if (!loader) {
		console.error(
			`[image] 未找到本地图片资源: ${key}（src="${src}", basePath="${basePath}"）`,
		);
		return null;
	}
	return loader();
}
