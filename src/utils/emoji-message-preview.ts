import "@/styles/emoji-message-preview.css";
import type { LottieAnimation } from "./chat-emojis";

interface EmojiMessagePreview {
	label: string;
	src?: string;
	lottie?: string;
}

let active: { owner: HTMLElement; close: () => void } | undefined;

/** A single modal shared by chat and comments, created only when requested. */
function openPreview(item: EmojiMessagePreview, owner: HTMLElement) {
	if (active?.owner === owner) return;
	if (!item.lottie && !item.src) return;
	if (item.lottie && !/^[\w-]+$/u.test(item.lottie)) return;
	if (item.src) {
		try {
			if (!["https:", "http:"].includes(new URL(item.src, document.baseURI).protocol)) return;
		} catch { return; }
	}
	active?.close();
	const dialog = document.createElement("dialog");
	dialog.className = "emoji-message-preview";
	dialog.setAttribute("aria-label", `表情放大预览：${item.label}`);
	const heading = document.createElement("h2");
	heading.className = "emoji-message-preview__caption";
	heading.textContent = item.label;
	const close = document.createElement("button");
	close.type = "button";
	close.className = "emoji-message-preview__close";
	close.setAttribute("aria-label", "关闭表情预览");
	close.textContent = "×";
	const stage = document.createElement("div");
	stage.className = "emoji-message-preview__stage";
	const status = document.createElement("p");
	status.className = "emoji-message-preview__status";
	status.setAttribute("role", "status");
	status.textContent = "正在加载表情…";
	stage.append(status);
	dialog.append(close, stage, heading);
	let animation: LottieAnimation | undefined;
	let disposed = false;
	const cleanup = () => {
		if (disposed) return;
		disposed = true;
		animation?.destroy();
		dialog.remove();
		if (active?.owner === owner) active = undefined;
	};
	const dismiss = () => { if (dialog.open) dialog.close(); cleanup(); };
	active = { owner, close: dismiss };
	close.addEventListener("click", dismiss);
	dialog.addEventListener("close", cleanup, { once: true });
	dialog.addEventListener("click", (event) => {
		if (event.target !== dialog) return;
		const rect = dialog.getBoundingClientRect();
		if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dismiss();
	});
	document.body.append(dialog);
	dialog.showModal();
	close.focus({ preventScroll: true });
	if (item.lottie) {
		const container = document.createElement("div");
		container.className = "emoji-message-preview__animation";
		container.setAttribute("role", "img");
		container.setAttribute("aria-label", item.label);
		stage.append(container);
		void import("./chat-emojis").then(async ({ loadChatLottie, emojiPreviewStyle }) => {
			if (disposed) return;
			container.style.cssText = emojiPreviewStyle(item.lottie!);
			const runtime = await loadChatLottie();
			if (disposed) return;
			const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
			animation = runtime.loadAnimation({ container, renderer: "svg", loop: !reduced, autoplay: !reduced, path: `/lottie/${item.lottie}.json` });
			if (reduced) animation.goToAndStop(0, true);
			status.hidden = true;
		}).catch(() => { if (!disposed) status.textContent = "动态预览暂不可用，显示静态表情"; });
	} else {
		const image = document.createElement("img");
		image.alt = item.label;
		image.decoding = "async";
		image.referrerPolicy = "no-referrer";
		image.addEventListener("load", () => { image.classList.add("is-ready"); status.hidden = true; });
		image.addEventListener("error", () => { status.textContent = "表情加载失败，请稍后再试"; image.hidden = true; });
		image.src = item.src!;
		stage.append(image);
	}
}

export function setupEmojiMessagePreview(
	root: HTMLElement,
	options: { selector: string; resolve: (element: HTMLElement) => EmojiMessagePreview | null; enhance?: boolean },
): () => void {
	const targetFor = (event: Event) => {
		const target = event.target instanceof Element ? event.target.closest<HTMLElement>(options.selector) : null;
		return target && root.contains(target) ? target : null;
	};
	const open = (target: HTMLElement, event: Event) => {
		const item = options.resolve(target);
		if (!item) return;
		event.preventDefault();
		event.stopPropagation();
		openPreview(item, target);
	};
	const click = (event: MouseEvent) => { const target = targetFor(event); if (target) open(target, event); };
	const key = (event: KeyboardEvent) => {
		if (event.key !== "Enter" && event.key !== " ") return;
		const target = targetFor(event); if (target) open(target, event);
	};
	const attributes = ["role", "tabindex", "aria-haspopup", "aria-label", "title", "data-emoji-message-preview"];
	const enhanced = new Map<HTMLElement, (string | null)[]>();
	const restore = (element: HTMLElement, values: (string | null)[]) => {
		attributes.forEach((name, index) => { if (values[index] === null) element.removeAttribute(name); else element.setAttribute(name, values[index]); });
	};
	const enhance = (element: HTMLElement) => {
		if (enhanced.has(element) || !options.resolve(element)) return;
		enhanced.set(element, attributes.map((name) => element.getAttribute(name)));
		element.setAttribute("role", "button");
		element.tabIndex = 0;
		element.setAttribute("aria-haspopup", "dialog");
		element.setAttribute("aria-label", `${options.resolve(element)!.label}，单击或按 Enter 放大查看`);
		element.title = "单击放大查看";
		element.setAttribute("data-emoji-message-preview", "");
	};
	const scan = (node: Node) => {
		if (!(node instanceof HTMLElement)) return;
		if (node.matches(options.selector)) enhance(node);
		node.querySelectorAll<HTMLElement>(options.selector).forEach(enhance);
	};
	const observer = options.enhance ? new MutationObserver((mutations) => {
		for (const mutation of mutations) mutation.addedNodes.forEach(scan);
		for (const [element, values] of enhanced) if (!root.contains(element)) { restore(element, values); enhanced.delete(element); if (active?.owner === element) active.close(); }
	}) : undefined;
	if (observer) { scan(root); observer.observe(root, { childList: true, subtree: true }); }
	root.addEventListener("click", click);
	root.addEventListener("keydown", key);
	return () => {
		if (active && root.contains(active.owner)) active.close();
		observer?.disconnect();
		enhanced.forEach((values, element) => restore(element, values));
		enhanced.clear();
		root.removeEventListener("click", click);
		root.removeEventListener("keydown", key);
	};
}
