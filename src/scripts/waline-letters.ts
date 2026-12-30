const resizing = new WeakMap<HTMLElement, Animation>();

// Animate the measured change (including wrapped replies) and leave sizing to
// the content afterwards. Rapid clicks start at the current rendered height.
export function resizeLetter(element: HTMLElement, change: () => void): void {
	const before = element.offsetHeight;
	resizing.get(element)?.cancel();
	change();
	if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
	const after = element.offsetHeight;
	if (!before || !after || before === after) return;
	const motion = element.animate(
		[
			{ height: `${before}px`, overflow: "clip" },
			{ height: `${after}px`, overflow: "clip" },
		],
		{
			duration: after > before ? 280 : 200,
			easing: "cubic-bezier(.22,.75,.2,1)",
		},
	);
	resizing.set(element, motion);
	motion.onfinish = () => resizing.delete(element);
}

// Keep Waline's existing buttons and listeners in place, including when Vue
// changes the available actions after login, moderation or an inline edit.
export function syncLetterActions(head: HTMLElement): void {
	const actions = head.querySelector<HTMLElement>(
		":scope > .wl-comment-actions",
	);
	if (!actions) return;
	const edit = actions.querySelector(".wl-edit");
	const remove = actions.querySelector(".wl-delete");
	const rss = actions.querySelector(".wl-rss");
	edit?.setAttribute("aria-label", "编辑评论");
	remove?.setAttribute("aria-label", "删除评论");
	rss?.setAttribute("aria-label", "订阅回复");
	const moderation = head.parentElement?.querySelector(
		":scope > .wl-admin-actions",
	);
	moderation?.setAttribute("role", "group");
	moderation?.setAttribute("aria-label", "审核与置顶");
	const hasDetails = Boolean(edit || remove || rss || moderation);
	let more = actions.querySelector<HTMLButtonElement>(".letter-more");
	if (!hasDetails) {
		more?.remove();
		return;
	}
	if (!more) {
		more = document.createElement("button");
		more.type = "button";
		more.className = "letter-more";
		more.textContent = "管理";
		more.title = "展开评论操作";
		more.setAttribute("aria-expanded", "false");
		more.setAttribute("aria-label", "管理评论");
		actions.prepend(more);
	}
}

export function setupLetterControls(
	root: HTMLElement,
	signal: AbortSignal,
): void {
	let expanded: HTMLButtonElement | null = null;
	const setOpen = (button: HTMLButtonElement, open: boolean) => {
		const card = button.closest<HTMLElement>(".wl-card");
		if (!card) return;
		resizeLetter(card, () => {
			button.setAttribute("aria-expanded", String(open));
			button.title = open ? "收起评论操作" : "展开评论操作";
		});
	};
	const close = () => {
		if (expanded) setOpen(expanded, false);
		expanded = null;
	};
	document.addEventListener(
		"click",
		(event) => {
			if (!(event.target instanceof Element)) return;
			const more = event.target.closest<HTMLButtonElement>(".letter-more");
			if (more && root.contains(more)) {
				const opening = expanded !== more;
				close();
				if (opening) {
					expanded = more;
					setOpen(more, true);
				}
			} else if (
				expanded &&
				(event.target.closest(".wl-card") !== expanded.closest(".wl-card") ||
					(event.target.closest("button, a") &&
						!event.target.closest(".wl-admin-actions, .wl-rss")))
			) {
				close();
			}
		},
		{ signal },
	);
	// After a successful status change Waline disables the selected button.
	// The browser may then move focus to the document body.
	document.addEventListener(
		"keydown",
		(event) => {
			if (
				event.key === "Escape" &&
				!event.defaultPrevented &&
				expanded?.isConnected &&
				(event.target === document.body ||
					(event.target instanceof Node && root.contains(event.target)))
			) {
				expanded.focus({ preventScroll: true });
				close();
			}
		},
		{ signal },
	);

	// Keep the same live editor while expanding. A pointer press on an emoji
	// or upload must finish before the toolbar moves to the next line.
	const main = () =>
		root.querySelector<HTMLElement>("[data-waline] > .wl-comment");
	root.addEventListener(
		"click",
		(event) => {
			const button =
				event.target instanceof Element &&
				event.target.closest(".wl-btn.primary");
			const composer = main();
			if (
				!button ||
				!composer?.contains(button) ||
				root.hasAttribute("data-waline-mobile")
			)
				return;
			const editor = composer.querySelector<HTMLElement>(
				".waline-inline-editor:empty",
			);
			if (!editor) return;
			event.preventDefault();
			event.stopPropagation();
			editor.focus();
		},
		{ capture: true, signal },
	);
	root.addEventListener(
		"focusin",
		(event) => {
			if (
				event.target instanceof Element &&
				event.target.matches(".wl-editor")
			) {
				const composer = main();
				if (
					composer?.contains(event.target) &&
					!root.hasAttribute("data-waline-mobile")
				) {
					resizeLetter(composer, () => {
						composer.dataset.writing = "";
					});
				}
			}
		},
		{ signal },
	);
	root.addEventListener(
		"focusout",
		(event) => {
			const composer = main();
			if (
				composer?.hasAttribute("data-writing") &&
				!(
					event.relatedTarget instanceof Node &&
					composer.contains(event.relatedTarget)
				)
			) {
				resizeLetter(composer, () => {
					delete composer.dataset.writing;
				});
			}
		},
		{ signal },
	);
}
