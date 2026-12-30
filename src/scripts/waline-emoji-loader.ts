import { setupEmojiHoverPreview } from "@/utils/emoji-hover-preview";
import { setupEmojiMessagePreview } from "@/utils/emoji-message-preview";

const PICKER_IMAGES = ".wl-tab-wrapper img.wl-emoji";
const EMPTY_IMAGE =
	"data:image/gif;base64,R0lGODlhAQABAAD/ACwAAAAAAQABAAACADs=";

/** Native lazy images prefetch well beyond a small scrolling picker. Limit
 * sticker downloads to images intersecting its visible, clipped viewport. */
export const setupWalineEmojiLoading = (root: HTMLElement): (() => void) => {
	const disposeMessagePreview = setupEmojiMessagePreview(root, {
		selector: ".wl-content img.wl-emoji, .wl-content .waline-lottie-emoji[data-waline-lottie-name]",
		enhance: true,
		resolve: (element) => {
			const label = (element.getAttribute("alt") || element.getAttribute("aria-label") || "表情").replace(/^(?:younuo|anbao)_/u, "").replace(/，(?:单击|双击)或按 Enter 放大查看$/u, "");
			return element.dataset.walineLottieName ? { label, lottie: element.dataset.walineLottieName } : element instanceof HTMLImageElement ? { label, src: element.dataset.emojiFullSrc || element.getAttribute("src") || "" } : null;
		},
	});
	const disposePreview = setupEmojiHoverPreview(root, {
		selector: ".wl-tab-wrapper button",
		resolve: (button) => {
			const image = button.querySelector<HTMLImageElement>("img.wl-emoji");
			if (!image) return null;
			return { src: image.dataset.emojiFullSrc || image.getAttribute("src") || "", label: image.alt.replace(/^(?:younuo|anbao)_/u, "") || "表情预览" };
		},
	});
	if (!("IntersectionObserver" in window)) return () => { disposeMessagePreview(); disposePreview(); };
	const pending = new Map<HTMLImageElement, string>();
	const seen = new WeakSet<HTMLImageElement>();
	const visible = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (!entry.isIntersecting) continue;
				const image = entry.target as HTMLImageElement;
				const source = pending.get(image);
				if (!source) continue;
				pending.delete(image);
				visible.unobserve(image);
				image.loading = "eager";
				image.src = source;
			}
		},
		{ threshold: 0.01 },
	);

	const defer = (image: HTMLImageElement) => {
		if (seen.has(image)) return;
		const source = image.getAttribute("src");
		if (!source || source.startsWith("data:")) return;
		seen.add(image);
		image.dataset.emojiFullSrc = source;
		const previewSource = source.replace(/(\/assets\/waline-emojis\/(?:younuo|anbao)\/)(?!thumbs\/)([^/]+\.webp)(\?.*)?$/u, "$1thumbs/$2$3");
		pending.set(image, previewSource);
		image.decoding = "async";
		// Run in the mutation microtask, before native lazy loading starts.
		image.src = EMPTY_IMAGE;
		visible.observe(image);
	};
	const scan = (node: Node) => {
		if (!(node instanceof Element)) return;
		if (node instanceof HTMLImageElement && node.matches(PICKER_IMAGES))
			defer(node);
		node.querySelectorAll<HTMLImageElement>(PICKER_IMAGES).forEach(defer);
	};
	const observer = new MutationObserver((mutations) => {
		for (const mutation of mutations) mutation.addedNodes.forEach(scan);
		if (
			mutations.some((mutation) =>
				[...mutation.removedNodes].some((node) => node instanceof Element),
			)
		) {
			for (const image of pending.keys()) {
				if (root.contains(image)) continue;
				visible.unobserve(image);
				pending.delete(image);
			}
		}
	});
	observer.observe(root, { childList: true, subtree: true });
	scan(root);
	return () => {
		disposeMessagePreview();
		disposePreview();
		observer.disconnect();
		visible.disconnect();
		pending.clear();
	};
};
