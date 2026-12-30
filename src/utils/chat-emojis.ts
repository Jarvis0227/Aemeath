import anbao from "../../public/assets/waline-emojis/anbao/info.json";
import bilibili from "../../public/assets/waline-emojis/bilibili/info.json";
import younuo from "../../public/assets/waline-emojis/younuo/info.json";
import qqIndex from "../../public/lottie/qq-index.json";
import previewNames from "@/constants/lottie-preview-names.json";
import {
	curatedLottieQqEmojiIds,
	featuredLottieEmojis,
	qqLottieEmojiLabels,
} from "@/constants/lottieEmojis";

export interface ChatEmoji {
	token: string;
	label: string;
	url?: string;
	previewUrl?: string;
	lottie?: string;
}
export interface ChatEmojiGroup {
	name: string;
	sticker?: boolean;
	items: ChatEmoji[];
}
export const localEmojiGroups: ChatEmojiGroup[] = [
	{
		name: anbao.name,
		sticker: true,
		items: anbao.items.map((item) => ({
			token: `:${anbao.prefix}${item}:`,
			label: item,
			url: `${import.meta.env.BASE_URL}assets/waline-emojis/anbao/${encodeURIComponent(anbao.prefix + item)}.${anbao.type}`,
			previewUrl: `${import.meta.env.BASE_URL}assets/waline-emojis/anbao/thumbs/${encodeURIComponent(anbao.prefix + item)}.${anbao.type}`,
		})),
	},
	{
		name: younuo.name,
		sticker: true,
		items: younuo.items.map((item) => ({
			token: `:${younuo.prefix}${item}:`,
			label: item,
			url: `${import.meta.env.BASE_URL}assets/waline-emojis/younuo/${encodeURIComponent(younuo.prefix + item)}.${younuo.type}`,
			previewUrl: `${import.meta.env.BASE_URL}assets/waline-emojis/younuo/thumbs/${encodeURIComponent(younuo.prefix + item)}.${younuo.type}`,
		})),
	},
	{
		name: "QQ",
		items: [
			...featuredLottieEmojis.map((item) => ({
				token: `:lottie_${item.name}:`,
				label: item.label,
				lottie: item.name,
			})),
			...qqIndex.items
				.filter((item) => curatedLottieQqEmojiIds.has(item.emojiId))
				.map((item) => ({
					token: `:lottie_${item.name}:`,
					label:
						item.describe?.replace(/^\//u, "") ||
						qqLottieEmojiLabels[item.emojiId] ||
						item.name,
					lottie: item.name,
				})),
		],
	},
	{
		name: "Bilibili",
		items: bilibili.items.map((item) => ({
			token: `:${bilibili.prefix}${item}:`,
			label: item,
			url: `/assets/waline-emojis/bilibili/${bilibili.prefix}${item}.${bilibili.type}`,
		})),
	},
];

export async function loadChatEmojiGroups(
	sources: string[],
): Promise<ChatEmojiGroup[]> {
	const results = await Promise.allSettled(
		sources
			.filter((source) => !/\/(?:bilibili|younuo|anbao)\/?$/u.test(source))
			.map(async (source): Promise<ChatEmojiGroup> => {
				const base = source.replace(/\/$/u, "");
				const response = await fetch(`${base}/info.json`, {
					signal: AbortSignal.timeout(8000),
				});
				if (!response.ok) throw new Error("表情包暂时无法加载");
				const info = await response.json();
				if (
					!Array.isArray(info.items) ||
					typeof info.prefix !== "string" ||
					!["png", "jpg", "jpeg", "gif", "webp"].includes(info.type)
				)
					throw new Error("表情包格式不受支持");
				return {
					name: String(info.name || "表情"),
					items: info.items
						.filter((item: unknown): item is string => typeof item === "string")
						.map((item: string) => ({
							token: `:${info.prefix}${item}:`,
							label: item,
							url: `${base}/${encodeURIComponent(info.prefix + item)}.${info.type}`,
						})),
				};
			}),
	);
	return [
		...localEmojiGroups,
		...results.flatMap((result) =>
			result.status === "fulfilled" ? [result.value] : [],
		),
	];
}

export function emojiPreviewStyle(name: string): string {
	const index = previewNames.indexOf(name);
	if (index < 0) return "";
	const rows = Math.ceil(previewNames.length / 12);
	return `background-image:url('/lottie/preview-sprite.webp');background-size:1200% ${rows * 100}%;background-position:${((index % 12) / 11) * 100}% ${(Math.floor(index / 12) / Math.max(1, rows - 1)) * 100}%`;
}

export type LottieAnimation = {
	destroy(): void;
	play(): void;
	pause(): void;
	goToAndStop(frame: number, isFrame: boolean): void;
};
type LottieRuntime = {
	loadAnimation(options: {
		container: HTMLElement;
		renderer: string;
		loop: boolean;
		autoplay: boolean;
		path: string;
	}): LottieAnimation;
};
let runtimePromise: Promise<LottieRuntime> | undefined;
export function loadChatLottie(): Promise<LottieRuntime> {
	const runtimeWindow = window as Window & { lottie?: LottieRuntime };
	if (runtimeWindow.lottie) return Promise.resolve(runtimeWindow.lottie);
	if (!runtimePromise)
		runtimePromise = new Promise<LottieRuntime>((accept, reject) => {
			const existing = document.querySelector<HTMLScriptElement>(
				"script[data-rainzt-lottie-runtime]",
			);
			const script = existing || document.createElement("script");
			script.addEventListener(
				"load",
				() =>
					runtimeWindow.lottie
						? accept(runtimeWindow.lottie)
						: reject(new Error("动画加载失败")),
				{ once: true },
			);
			script.addEventListener(
				"error",
				() => {
					runtimePromise = undefined;
					reject(new Error("动画加载失败"));
				},
				{ once: true },
			);
			if (!existing) {
				script.src = "/assets/lottie-web-5.12.2.min.js";
				script.dataset.rainztLottieRuntime = "true";
				document.head.append(script);
			}
		});
	return runtimePromise;
}
