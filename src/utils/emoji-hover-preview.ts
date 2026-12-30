import "@/styles/emoji-hover-preview.css";

interface EmojiPreviewItem { src: string; label: string; }

/** A top-layer preview stays outside the picker's scroll and clipping areas. */
export function setupEmojiHoverPreview(
	root: HTMLElement,
	options: { selector: string; resolve: (button: HTMLElement) => EmojiPreviewItem | null },
): () => void {
	const preview = document.createElement("div");
	preview.className = "emoji-hover-preview";
	preview.popover = "manual";
	preview.id = `emoji-hover-${crypto.randomUUID()}`;
	preview.setAttribute("role", "tooltip");
	const image = document.createElement("img");
	image.alt = "";
	image.decoding = "async";
	image.referrerPolicy = "no-referrer";
	const caption = document.createElement("span");
	preview.append(image, caption);
	document.body.append(preview);
	let target: HTMLElement | null = null;
	let pending: HTMLElement | null = null;
	let description: string | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const hovering = window.matchMedia("(hover: hover) and (pointer: fine)");

	const hide = () => {
		clearTimeout(timer); pending = null;
		if (target) {
			if (description === null) target.removeAttribute("aria-describedby");
			else target.setAttribute("aria-describedby", description);
		}
		target = null;
		if (preview.matches(":popover-open")) preview.hidePopover();
	};
	const position = (button: HTMLElement) => {
		const anchor = button.getBoundingClientRect();
		const bounds = preview.getBoundingClientRect();
		const gap = 12;
		let left = anchor.right + gap;
		if (left + bounds.width > window.innerWidth - 10) left = anchor.left - bounds.width - gap;
		if (left < 10) left = anchor.left + anchor.width / 2 - bounds.width / 2;
		preview.style.left = `${Math.max(10, Math.min(left, window.innerWidth - bounds.width - 10))}px`;
		preview.style.top = `${Math.max(10, Math.min(anchor.top + anchor.height / 2 - bounds.height / 2, window.innerHeight - bounds.height - 10))}px`;
	};
	const show = (button: HTMLElement) => {
		if (target === button || pending === button) return;
		hide();
		const item = options.resolve(button);
		if (!item || !item.src || item.src.startsWith("data:")) return;
		pending = button;
		timer = setTimeout(() => {
			if (!root.contains(button) || !button.getClientRects().length) { hide(); return; }
			pending = null; target = button;
			description = button.getAttribute("aria-describedby");
			button.setAttribute("aria-describedby", [description, preview.id].filter(Boolean).join(" "));
			caption.textContent = item.label;
			preview.classList.remove("is-error");
			preview.classList.add("is-loading");
			image.src = item.src;
			preview.showPopover();
			position(button);
			if (image.complete && image.naturalWidth > 0) preview.classList.remove("is-loading");
		}, 120);
	};
	image.onload = () => preview.classList.remove("is-loading");
	image.onerror = () => { preview.classList.remove("is-loading"); preview.classList.add("is-error"); };
	const buttonFor = (event: Event) => event.target instanceof Element ? event.target.closest<HTMLElement>(options.selector) : null;
	const over = (event: PointerEvent) => {
		if (!hovering.matches || event.pointerType === "touch") return;
		const button = buttonFor(event); if (button && root.contains(button)) show(button);
	};
	const out = (event: PointerEvent) => {
		const button = buttonFor(event);
		if (button && (!(event.relatedTarget instanceof Node) || !button.contains(event.relatedTarget))) hide();
	};
	const focus = (event: FocusEvent) => { const button = buttonFor(event); if (button?.matches(":focus-visible")) show(button); };
	const key = (event: KeyboardEvent) => { if (event.key === "Escape") hide(); };
	const observer = new MutationObserver(() => {
		const button = target || pending;
		if (button && (!root.contains(button) || !button.getClientRects().length)) hide();
	});
	observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ["class", "hidden", "style"] });
	root.addEventListener("pointerover", over);
	root.addEventListener("pointerout", out);
	root.addEventListener("focusin", focus);
	root.addEventListener("focusout", hide);
	root.addEventListener("pointerdown", hide);
	root.addEventListener("keydown", key);
	root.addEventListener("scroll", hide, true);
	window.addEventListener("resize", hide);
	window.addEventListener("scroll", hide, true);
	return () => {
		hide(); observer.disconnect(); preview.remove();
		root.removeEventListener("pointerover", over);
		root.removeEventListener("pointerout", out);
		root.removeEventListener("focusin", focus);
		root.removeEventListener("focusout", hide);
		root.removeEventListener("pointerdown", hide);
		root.removeEventListener("keydown", key);
		root.removeEventListener("scroll", hide, true);
		window.removeEventListener("resize", hide);
		window.removeEventListener("scroll", hide, true);
	};
}
