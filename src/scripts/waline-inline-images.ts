import { compressCommentImageData } from "@/utils/comment-images";

const IMAGE_TOKEN = /〈图片 ([a-f0-9]{12})〉/gu;
const DB_NAME = "rainzt-comment-images";
const STORE = "images";

const openImageStore = () =>
	new Promise<IDBDatabase>((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, 1);
		request.onupgradeneeded = () => request.result.createObjectStore(STORE);
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});

const saveImage = async (id: string, data: string) => {
	const db = await openImageStore();
	try {
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE, "readwrite");
			tx.objectStore(STORE).put(data, id);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
};

const readImage = async (id: string) => {
	const db = await openImageStore();
	try {
		return await new Promise<string | undefined>((resolve, reject) => {
			const request = db.transaction(STORE).objectStore(STORE).get(id);
			request.onsuccess = () => resolve(request.result as string | undefined);
			request.onerror = () => reject(request.error);
		});
	} finally {
		db.close();
	}
};

const deleteImage = async (id: string) => {
	const db = await openImageStore();
	try {
		await new Promise<void>((resolve, reject) => {
			const tx = db.transaction(STORE, "readwrite");
			tx.objectStore(STORE).delete(id);
			tx.oncomplete = () => resolve();
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
};

export const stripInlineImageTokens = (value: string): string =>
	value.replace(IMAGE_TOKEN, "");

type InlineImages = {
	upload: (file: File) => Promise<string>;
	expandComment: (comment: string) => Promise<string>;
	renderPreviewImages: (content: HTMLElement) => Promise<void>;
	cleanup: () => void;
};

type InlineEditorAdapter = {
	editor: HTMLElement;
	focus: (options?: FocusOptions) => void;
	blur: () => void;
	insertText: (value: string) => void;
	prepareExternalInput: () => void;
};

const inlineEditorAdapters = new WeakMap<
	HTMLTextAreaElement,
	InlineEditorAdapter
>();

export const focusWalineInlineEditor = (
	textarea: HTMLTextAreaElement | null | undefined,
): void => {
	if (!textarea) return;
	const adapter = inlineEditorAdapters.get(textarea);
	if (adapter) adapter.focus({ preventScroll: true });
	else textarea.focus({ preventScroll: true });
};

export const blurWalineInlineEditor = (
	textarea: HTMLTextAreaElement | null | undefined,
): void => {
	if (!textarea) return;
	const adapter = inlineEditorAdapters.get(textarea);
	if (adapter) adapter.blur();
	else textarea.blur();
};

export const insertWalineInlineText = (
	textarea: HTMLTextAreaElement | null | undefined,
	value: string,
): void => {
	if (!textarea) return;
	const adapter = inlineEditorAdapters.get(textarea);
	if (adapter) {
		adapter.insertText(value);
		return;
	}
	const start = textarea.selectionStart ?? textarea.value.length;
	const end = textarea.selectionEnd ?? start;
	textarea.setRangeText(value, start, end, "end");
	textarea.dispatchEvent(
		new InputEvent("input", { bubbles: true, data: value }),
	);
};

export const setupWalineInlineImages = (
	root: HTMLElement,
	compress: (file: File) => Promise<string>,
): InlineImages => {
	const abort = new AbortController();
	let lastEditor: HTMLTextAreaElement | null = null;
	let disposed = false;
	const timers = new Set<number>();
	const normalizing = new WeakSet<HTMLTextAreaElement>();
	const editorCleanups = new Map<HTMLTextAreaElement, () => void>();
	let hoveredToken: HTMLElement | undefined;
	let hoverPreview: HTMLElement | undefined;

	const rememberEditor = (event: Event) => {
		const target = event.target;
		if (!(target instanceof Element)) return;
		const editor = target
			.closest(".wl-panel")
			?.querySelector<HTMLTextAreaElement>(".wl-editor");
		if (editor) lastEditor = editor;
	};
	for (const event of ["focusin", "click", "change", "paste", "drop"]) {
		root.addEventListener(event, rememberEditor, {
			capture: true,
			signal: abort.signal,
		});
	}

	const openPreview = async (id: string, index: number) => {
		try {
			const data = await readImage(id);
			if (!data) throw new Error();
			const dialog = document.createElement("dialog");
			dialog.className = "waline-inline-image-dialog";
			dialog.setAttribute("aria-label", `图片 ${index + 1} 预览`);
			const header = document.createElement("div");
			header.className = "waline-inline-image-dialog__header";
			const title = document.createElement("span");
			title.textContent = `图片预览 · ${index + 1}`;
			const close = document.createElement("button");
			close.type = "button";
			close.className = "waline-inline-image-dialog__close";
			close.setAttribute("aria-label", "关闭图片预览");
			close.textContent = "×";
			close.onclick = () => dialog.close();
			header.append(title, close);
			const image = document.createElement("img");
			image.src = data;
			image.alt = `评论图片 ${index + 1}`;
			const imageArea = document.createElement("div");
			imageArea.className = "waline-inline-image-dialog__body";
			imageArea.append(image);
			dialog.append(header, imageArea);
			dialog.addEventListener("click", (event) => {
				if (event.target === dialog) dialog.close();
			});
			dialog.addEventListener("close", () => dialog.remove(), { once: true });
			document.body.append(dialog);
			dialog.showModal();
		} catch {
			window.alert("图片无法读取，请重新添加这张图片。");
		}
	};
	const hideHoverPreview = () => {
		hoveredToken = undefined;
		hoverPreview?.remove();
		hoverPreview = undefined;
	};
	const positionHoverPreview = (preview: HTMLElement, token: HTMLElement) => {
		const rect = token.getBoundingClientRect();
		const bounds = preview.getBoundingClientRect();
		const left = Math.max(
			8,
			Math.min(rect.left, window.innerWidth - bounds.width - 8),
		);
		const above = rect.top - bounds.height - 8;
		const top =
			above >= 8
				? above
				: Math.min(rect.bottom + 8, window.innerHeight - bounds.height - 8);
		preview.style.left = `${left}px`;
		preview.style.top = `${Math.max(8, top)}px`;
	};
	const showHoverPreview = async (token: HTMLElement) => {
		const id = token.dataset.walineImageToken || "";
		if (!id) return;
		hideHoverPreview();
		hoveredToken = token;
		const preview = document.createElement("div");
		preview.className = "waline-image-token-tooltip";
		preview.setAttribute("role", "tooltip");
		preview.textContent = "正在读取图片…";
		const previewHost =
			token.closest<HTMLElement>("[popover]") || document.body;
		previewHost.append(preview);
		hoverPreview = preview;
		positionHoverPreview(preview, token);
		try {
			const data = await readImage(id);
			if (!data || hoveredToken !== token || !preview.isConnected) return;
			const image = document.createElement("img");
			image.src = data;
			image.alt = "已上传图片预览";
			image.addEventListener(
				"load",
				() => positionHoverPreview(preview, token),
				{
					once: true,
				},
			);
			preview.replaceChildren(image);
			positionHoverPreview(preview, token);
		} catch {
			if (hoveredToken === token && preview.isConnected)
				preview.textContent = "图片暂时无法读取";
		}
	};

	const getEditorCaretOffset = (editor: HTMLElement) => {
		const selection = window.getSelection();
		if (!selection?.rangeCount || !editor.contains(selection.anchorNode))
			return 0;
		// A plain single text node already uses the textarea's UTF-16 offsets.
		if (
			editor.childNodes.length === 1 &&
			selection.anchorNode === editor.firstChild &&
			selection.anchorNode?.nodeType === Node.TEXT_NODE
		) {
			return selection.anchorOffset;
		}
		const range = selection.getRangeAt(0).cloneRange();
		range.selectNodeContents(editor);
		range.setEnd(selection.anchorNode as Node, selection.anchorOffset);
		return range.toString().length;
	};
	const setEditorCaretOffset = (editor: HTMLElement, offset: number) => {
		const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
		let remaining = Math.max(0, offset);
		let node = walker.nextNode();
		while (node) {
			const length = node.textContent?.length ?? 0;
			const token = node.parentElement?.closest<HTMLElement>(
				"[data-waline-image-token]",
			);
			if (token) {
				if (remaining <= length) {
					const range = document.createRange();
					if (remaining < length / 2) range.setStartBefore(token);
					else range.setStartAfter(token);
					range.collapse(true);
					const selection = window.getSelection();
					selection?.removeAllRanges();
					selection?.addRange(range);
					return;
				}
				remaining -= length;
				node = walker.nextNode();
				continue;
			}
			if (remaining <= length) {
				const range = document.createRange();
				range.setStart(node, remaining);
				range.collapse(true);
				const selection = window.getSelection();
				selection?.removeAllRanges();
				selection?.addRange(range);
				return;
			}
			remaining -= length;
			node = walker.nextNode();
		}
		const range = document.createRange();
		range.selectNodeContents(editor);
		range.collapse(false);
		const selection = window.getSelection();
		selection?.removeAllRanges();
		selection?.addRange(range);
	};
	const serializeEditor = (editor: HTMLElement) => {
		const readNode = (node: Node): string => {
			if (node.nodeType === Node.TEXT_NODE) return node.textContent || "";
			if (!(node instanceof HTMLElement)) return "";
			if (node.matches("[data-waline-image-token]"))
				return `〈图片 ${node.dataset.walineImageToken}〉`;
			if (node.tagName === "BR") return "\n";
			return Array.from(node.childNodes, readNode).join("");
		};
		return Array.from(editor.childNodes, readNode).join("").replace(/\r/gu, "");
	};
	const renderEditor = (editor: HTMLElement, value: string, caret?: number) => {
		const fragment = document.createDocumentFragment();
		let cursor = 0;
		for (const match of value.matchAll(IMAGE_TOKEN)) {
			const index = match.index;
			if (index > cursor)
				fragment.append(document.createTextNode(value.slice(cursor, index)));
			const token = document.createElement("span");
			token.className = "waline-image-token";
			token.dataset.walineImageToken = match[1];
			token.setAttribute("role", "button");
			token.setAttribute("tabindex", "0");
			token.setAttribute(
				"aria-label",
				"已上传图片；悬停预览，点击或按 Enter 查看大图，按删除键移除",
			);
			token.contentEditable = "false";
			token.textContent = match[0];
			fragment.append(token);
			cursor = index + match[0].length;
		}
		if (cursor < value.length)
			fragment.append(document.createTextNode(value.slice(cursor)));
		editor.replaceChildren(fragment);
		if (caret !== undefined)
			setEditorCaretOffset(editor, Math.min(caret, value.length));
	};
	const getTokenRanges = (value: string) =>
		[...value.matchAll(IMAGE_TOKEN)].map((match) => ({
			start: match.index,
			end: match.index + match[0].length,
		}));
	const removeUnusedImages = (previousValue: string, nextValue: string) => {
		const nextIds = new Set(
			[...nextValue.matchAll(IMAGE_TOKEN)].map((match) => match[1]),
		);
		for (const match of previousValue.matchAll(IMAGE_TOKEN)) {
			if (!nextIds.has(match[1])) void deleteImage(match[1]).catch(() => {});
		}
	};

	const attachInlineEditor = (textarea: HTMLTextAreaElement) => {
		if (editorCleanups.has(textarea)) return;
		const editor = document.createElement("div");
		editor.className = "wl-editor waline-inline-editor";
		editor.contentEditable = "plaintext-only";
		editor.dataset.placeholder = textarea.placeholder;
		editor.setAttribute("role", "textbox");
		editor.setAttribute("aria-label", textarea.placeholder || "评论内容");
		editor.setAttribute("aria-multiline", "true");
		editor.setAttribute("spellcheck", "true");
		editor.tabIndex = 0;
		textarea.after(editor);
		textarea.hidden = true;
		textarea.setAttribute("aria-hidden", "true");
		textarea.tabIndex = -1;

		let syncingFromEditor = false;
		let restoreFocusAfterSourceInput = false;
		let lastCaretOffset = textarea.value.length;
		const panel = textarea.closest<HTMLElement>(".wl-panel");
		const updatePreviewVisibility = () => {
			const preview = panel?.querySelector<HTMLElement>(":scope > .wl-preview");
			if (editor.dataset.placeholder !== textarea.placeholder)
				editor.dataset.placeholder = textarea.placeholder;
			const visible = Boolean(
				preview &&
					!preview.hidden &&
					preview.style.display !== "none" &&
					getComputedStyle(preview).display !== "none",
			);
			if (editor.hidden !== visible) editor.hidden = visible;
			const content = preview?.querySelector<HTMLElement>(".wl-content");
			if (content && editor.hidden) void renderPreviewImages(content);
		};
		const syncFromEditor = (focus = false, caretOverride?: number) => {
			const value = serializeEditor(editor);
			const caret = caretOverride ?? getEditorCaretOffset(editor);
			const previousValue = textarea.value;
			lastCaretOffset = caret;
			lastEditor = textarea;
			if (textarea.value !== value) {
				textarea.value = value;
				textarea.setSelectionRange(caret, caret);
				syncingFromEditor = true;
				textarea.dispatchEvent(
					new InputEvent("input", {
						bubbles: true,
						inputType: "insertText",
					}),
				);
				syncingFromEditor = false;
				removeUnusedImages(previousValue, value);
			}
			if (focus) editor.focus({ preventScroll: true });
			const tokenCount = editor.querySelectorAll(
				"[data-waline-image-token]",
			).length;
			if (tokenCount !== getTokenRanges(value).length) {
				renderEditor(editor, value, caret);
				if (focus) editor.focus({ preventScroll: true });
			}
		};
		const handleSourceInput = () => {
			if (syncingFromEditor || disposed) return;
			const previousValue = serializeEditor(editor);
			const caret = textarea.selectionStart ?? textarea.value.length;
			lastCaretOffset = caret;
			renderEditor(editor, textarea.value, caret);
			removeUnusedImages(previousValue, textarea.value);
			if (textarea.value.includes("data:image/"))
				void normalizeExistingImages(textarea);
			if (restoreFocusAfterSourceInput && !editor.hidden) {
				restoreFocusAfterSourceInput = false;
				editor.focus({ preventScroll: true });
			}
		};
		const insertText = (value: string) => {
			const selection = window.getSelection();
			let range =
				selection?.rangeCount && editor.contains(selection.anchorNode)
					? selection.getRangeAt(0)
					: undefined;
			if (!range) {
				setEditorCaretOffset(
					editor,
					Math.min(
						textarea.selectionStart ?? lastCaretOffset,
						textarea.value.length,
					),
				);
				range = selection?.rangeCount ? selection.getRangeAt(0) : undefined;
			}
			if (!range) return;
			range.deleteContents();
			const text = document.createTextNode(value);
			range.insertNode(text);
			range.setStart(text, value.length);
			range.collapse(true);
			selection?.removeAllRanges();
			selection?.addRange(range);
			editor.focus({ preventScroll: true });
			restoreFocusAfterSourceInput = false;
			syncFromEditor();
		};
		const removeTokenAt = (
			offset: number,
			direction: "backward" | "forward",
		) => {
			const ranges = getTokenRanges(textarea.value);
			const tokenIndex = ranges.findIndex((range) =>
				direction === "backward"
					? range.end === offset
					: range.start === offset,
			);
			if (tokenIndex < 0) return false;
			const token = editor.querySelectorAll<HTMLElement>(
				"[data-waline-image-token]",
			)[tokenIndex];
			if (!token) return false;
			token.remove();
			syncFromEditor(true, ranges[tokenIndex].start);
			return true;
		};
		const handleBeforeInput = (event: InputEvent) => {
			if (
				event.inputType === "insertParagraph" ||
				event.inputType === "insertLineBreak"
			) {
				event.preventDefault();
				insertText("\n");
				return;
			}
			if (event.inputType === "deleteContentBackward") {
				const caret = getEditorCaretOffset(editor);
				if (removeTokenAt(caret, "backward")) event.preventDefault();
			} else if (event.inputType === "deleteContentForward") {
				const caret = getEditorCaretOffset(editor);
				if (removeTokenAt(caret, "forward")) event.preventDefault();
			}
		};
		const handlePaste = (event: ClipboardEvent) => {
			event.preventDefault();
			const text = event.clipboardData?.getData("text/plain") || "";
			insertText(text);
		};
		const handleKeydown = (event: KeyboardEvent) => {
			const target = (event.target as Element | null)?.closest<HTMLElement>(
				"[data-waline-image-token]",
			);
			if (target && (event.key === "Enter" || event.key === " ")) {
				event.preventDefault();
				const tokens = [
					...editor.querySelectorAll<HTMLElement>("[data-waline-image-token]"),
				];
				void openPreview(
					target.dataset.walineImageToken || "",
					tokens.indexOf(target),
				);
				return;
			}
			if (target && (event.key === "Backspace" || event.key === "Delete")) {
				event.preventDefault();
				const tokenIndex = [
					...editor.querySelectorAll<HTMLElement>("[data-waline-image-token]"),
				].indexOf(target);
				const start = getTokenRanges(textarea.value)[tokenIndex]?.start ?? 0;
				target.remove();
				syncFromEditor(true, start);
				return;
			}
			if (
				(event.ctrlKey || event.metaKey) &&
				event.key === "Enter" &&
				!event.isComposing
			) {
				event.preventDefault();
				panel?.querySelector<HTMLButtonElement>(".wl-btn.primary")?.click();
			}
		};
		const handleSelectionChange = () => {
			if (document.activeElement !== editor) return;
			const offset = Math.min(
				getEditorCaretOffset(editor),
				textarea.value.length,
			);
			lastCaretOffset = offset;
			if (
				textarea.selectionStart !== offset ||
				textarea.selectionEnd !== offset
			)
				textarea.setSelectionRange(offset, offset);
			lastEditor = textarea;
		};
		const handleTokenPointerOver = (event: PointerEvent) => {
			const token = (event.target as Element | null)?.closest<HTMLElement>(
				"[data-waline-image-token]",
			);
			if (token && !token.contains(event.relatedTarget as Node | null))
				void showHoverPreview(token);
		};
		const handleTokenPointerOut = (event: PointerEvent) => {
			const token = (event.target as Element | null)?.closest<HTMLElement>(
				"[data-waline-image-token]",
			);
			if (token && !token.contains(event.relatedTarget as Node | null))
				hideHoverPreview();
		};
		const handleTokenClick = (event: MouseEvent) => {
			const token = (event.target as Element | null)?.closest<HTMLElement>(
				"[data-waline-image-token]",
			);
			if (!token) return;
			event.preventDefault();
			hideHoverPreview();
			const tokens = [
				...editor.querySelectorAll<HTMLElement>("[data-waline-image-token]"),
			];
			void openPreview(
				token.dataset.walineImageToken || "",
				tokens.indexOf(token),
			);
		};

		renderEditor(editor, textarea.value);
		textarea.addEventListener("input", handleSourceInput, {
			signal: abort.signal,
		});
		editor.addEventListener("input", () => syncFromEditor(), {
			signal: abort.signal,
		});
		editor.addEventListener("beforeinput", handleBeforeInput, {
			signal: abort.signal,
		});
		editor.addEventListener("paste", handlePaste, { signal: abort.signal });
		editor.addEventListener("keydown", handleKeydown, { signal: abort.signal });
		editor.addEventListener("pointerover", handleTokenPointerOver, {
			signal: abort.signal,
		});
		editor.addEventListener("pointerout", handleTokenPointerOut, {
			signal: abort.signal,
		});
		editor.addEventListener("click", handleTokenClick, {
			signal: abort.signal,
		});
		document.addEventListener("selectionchange", handleSelectionChange, {
			signal: abort.signal,
		});
		// Waline toggles the preview with v-show. Editing text and refreshing
		// the counter must not force a computed-style read on every keystroke.
		const previewObserver = new MutationObserver((mutations) => {
			for (const mutation of mutations) {
				if (
					(mutation.target === textarea &&
						mutation.attributeName === "placeholder") ||
					(mutation.target instanceof Element &&
						(mutation.target.matches(".wl-preview") ||
							(editor.hidden && mutation.target.closest(".wl-preview")))) ||
					(mutation.target === panel &&
						[...mutation.addedNodes, ...mutation.removedNodes].some(
							(node) => node instanceof Element && node.matches(".wl-preview"),
						))
				) {
					updatePreviewVisibility();
					break;
				}
			}
		});
		if (panel) {
			previewObserver.observe(panel, {
				attributes: true,
				attributeFilter: ["class", "style", "hidden", "placeholder"],
				childList: true,
				subtree: true,
			});
		}
		updatePreviewVisibility();
		inlineEditorAdapters.set(textarea, {
			editor,
			focus: (options) => editor.focus(options),
			blur: () => editor.blur(),
			insertText,
			prepareExternalInput: () => {
				restoreFocusAfterSourceInput = true;
				if (editor.contains(window.getSelection()?.anchorNode || null))
					lastCaretOffset = Math.min(
						getEditorCaretOffset(editor),
						textarea.value.length,
					);
				textarea.setSelectionRange(lastCaretOffset, lastCaretOffset);
			},
		});
		editorCleanups.set(textarea, () => {
			previewObserver.disconnect();
			editor.remove();
			textarea.hidden = false;
			textarea.removeAttribute("aria-hidden");
			textarea.removeAttribute("tabindex");
			inlineEditorAdapters.delete(textarea);
		});
	};
	root.addEventListener(
		"click",
		(event) => {
			const target = (event.target as Element | null)?.closest<HTMLElement>(
				".wl-action, .wl-tab-wrapper button, .waline-lottie-picker__item, .waline-kaomoji-picker__item",
			);
			if (target) {
				const panel = target.closest(".wl-panel");
				lastEditor =
					panel?.querySelector<HTMLTextAreaElement>("textarea.wl-editor") ||
					lastEditor;
				const adapter = lastEditor
					? inlineEditorAdapters.get(lastEditor)
					: undefined;
				if (adapter) {
					adapter.prepareExternalInput();
				}
				const nativeEmoji = target.closest<HTMLButtonElement>(
					".wl-tab-wrapper button",
				);
				if (nativeEmoji && adapter) {
					const name =
						nativeEmoji.querySelector<HTMLImageElement>(".wl-emoji")?.alt ||
						nativeEmoji.title;
					if (name) {
						event.preventDefault();
						event.stopImmediatePropagation();
						adapter.insertText(`:${name}:`);
					}
				}
			}
		},
		{ capture: true, signal: abort.signal },
	);
	const normalizeExistingImages = async (editor: HTMLTextAreaElement) => {
		if (normalizing.has(editor)) return;
		normalizing.add(editor);
		try {
			const pattern =
				/!\[[^\]]*\]\((data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=]+)\)/u;
			let match = pattern.exec(editor.value);
			while (match && !disposed && editor.isConnected) {
				const id = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
				await saveImage(id, match[1]);
				const index = editor.value.indexOf(match[0]);
				if (index < 0) break;
				editor.setRangeText(
					`〈图片 ${id}〉`,
					index,
					index + match[0].length,
					"preserve",
				);
				editor.dispatchEvent(new Event("input", { bubbles: true }));
				match = pattern.exec(editor.value);
			}
		} catch {
			// Keep the original draft intact when browser storage is unavailable.
		} finally {
			normalizing.delete(editor);
		}
	};
	root.addEventListener(
		"focusin",
		(event) => {
			if (
				event.target instanceof HTMLTextAreaElement &&
				event.target.matches(".wl-editor")
			) {
				void normalizeExistingImages(event.target);
			}
		},
		{ signal: abort.signal },
	);

	root.addEventListener(
		"beforeinput",
		(event) => {
			const editor = event.target;
			if (
				!(editor instanceof HTMLTextAreaElement) ||
				!editor.matches(".wl-editor")
			)
				return;
			const input = event as InputEvent;
			let start = editor.selectionStart;
			let end = editor.selectionEnd;
			for (const match of editor.value.matchAll(IMAGE_TOKEN)) {
				const left = match.index;
				const right = left + match[0].length;
				const overlaps = start < right && end > left;
				const caretInside = start === end && start > left && start < right;
				const backspace =
					start === end &&
					start === right &&
					input.inputType === "deleteContentBackward";
				const forward =
					start === end &&
					start === left &&
					input.inputType === "deleteContentForward";
				if (overlaps || caretInside || backspace || forward) {
					start = Math.min(start, left);
					end = Math.max(end, right);
				}
			}
			if (start === editor.selectionStart && end === editor.selectionEnd)
				return;
			editor.setSelectionRange(start, end);
		},
		{ capture: true, signal: abort.signal },
	);

	const upload = async (file: File) => {
		const editor =
			lastEditor || root.querySelector<HTMLTextAreaElement>(".wl-editor");
		if (!editor) throw new Error("无法找到评论框，请重试。");
		const data = await compress(file);
		const id = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
		try {
			await saveImage(id, data);
		} catch {
			throw new Error("无法保存图片草稿，请检查浏览器存储空间。");
		}
		const address = `waline-image-${id}`;
		let tries = 0;
		const replace = () => {
			if (disposed || !editor.isConnected) return;
			const marker = `〈图片 ${id}〉`;
			// Waline inserts a newline before every completed upload. Remove only
			// that added newline; any newline already typed by the visitor remains.
			const pattern = new RegExp(`\\r?\\n!\\[[^\\n]*?\\]\\(${address}\\)`, "u");
			const match = pattern.exec(editor.value);
			if (match) {
				editor.setRangeText(
					marker,
					match.index,
					match.index + match[0].length,
					"preserve",
				);
				editor.dispatchEvent(new Event("input", { bubbles: true }));
				return;
			}
			if (++tries < 100) {
				const timer = window.setTimeout(() => {
					timers.delete(timer);
					replace();
				}, 30);
				timers.add(timer);
			}
		};
		const timer = window.setTimeout(() => {
			timers.delete(timer);
			replace();
		}, 0);
		timers.add(timer);
		return address;
	};

	const expandComment = async (comment: string) => {
		const matches = [...comment.matchAll(IMAGE_TOKEN)];
		let expanded = comment;
		for (const match of matches) {
			const data = await readImage(match[1]);
			if (!data)
				throw new Error("评论图片草稿已失效，请删除图片标记后重新添加。");
			expanded = expanded.replace(match[0], `![图片](${data})`);
		}
		if (/waline-image-[a-f0-9]{12}/u.test(expanded))
			throw new Error("图片仍在处理中，请稍后再试。");
		// Older drafts may contain unbounded GIFs or 1600px WebP images. Apply
		// the current policy at submission too, including pasted data images.
		const images = expanded.matchAll(
			/!\[[^\]]*\]\((data:image\/[\w.+-]+;base64,[A-Za-z0-9+/=]+)\)/gu,
		);
		for (const image of images) {
			const data = await compressCommentImageData(image[1]);
			expanded = expanded.replace(image[0], `![图片](${data})`);
		}
		return expanded;
	};

	const renderPreviewImages = async (content: HTMLElement) => {
		const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
		const textNodes: Text[] = [];
		while (walker.nextNode()) {
			if (walker.currentNode.textContent?.match(IMAGE_TOKEN))
				textNodes.push(walker.currentNode as Text);
		}

		for (const node of textNodes) {
			const source = node.textContent || "";
			const matches = [...source.matchAll(IMAGE_TOKEN)];
			if (!matches.length) continue;

			const fragment = document.createDocumentFragment();
			let cursor = 0;
			for (const match of matches) {
				const id = match[1];
				let imageData: string | undefined;
				try {
					imageData = await readImage(id);
				} catch {
					continue;
				}
				if (!imageData) continue;

				const before = source.slice(cursor, match.index);
				if (before) fragment.append(document.createTextNode(before));
				const preview = document.createElement("button");
				preview.type = "button";
				preview.className = "waline-inline-image-preview";
				preview.dataset.walineInlineImageId = id;
				preview.setAttribute("aria-label", "查看评论图片");
				const image = document.createElement("img");
				image.src = imageData;
				image.alt = "评论图片预览";
				image.loading = "lazy";
				preview.append(image);
				fragment.append(preview);
				cursor = match.index + match[0].length;
			}

			if (cursor === 0 || !node.isConnected || node.textContent !== source)
				continue;
			const after = source.slice(cursor);
			if (after) fragment.append(document.createTextNode(after));
			node.replaceWith(fragment);
		}
	};
	root.addEventListener(
		"click",
		(event) => {
			const preview = (event.target as Element | null)?.closest<HTMLElement>(
				".waline-inline-image-preview[data-waline-inline-image-id]",
			);
			if (!preview || !root.contains(preview)) return;
			const index = Array.from(
				root.querySelectorAll(".waline-inline-image-preview"),
			).indexOf(preview);
			void openPreview(preview.dataset.walineInlineImageId || "", index);
		},
		{ signal: abort.signal },
	);

	root
		.querySelectorAll<HTMLTextAreaElement>("textarea.wl-editor")
		.forEach((editor) => {
			attachInlineEditor(editor);
			void normalizeExistingImages(editor);
		});
	const registerEditor = (editor: HTMLTextAreaElement) => {
		attachInlineEditor(editor);
		void normalizeExistingImages(editor);
	};
	const editorObserver = new MutationObserver((mutations) => {
		for (const mutation of mutations) {
			for (const node of mutation.addedNodes) {
				if (!(node instanceof Element)) continue;
				if (node.matches("textarea.wl-editor"))
					registerEditor(node as HTMLTextAreaElement);
				node
					.querySelectorAll<HTMLTextAreaElement>("textarea.wl-editor")
					.forEach(registerEditor);
			}
		}
	});
	editorObserver.observe(root, { childList: true, subtree: true });
	return {
		upload,
		expandComment,
		renderPreviewImages,
		cleanup: () => {
			disposed = true;
			hideHoverPreview();
			editorObserver.disconnect();
			editorCleanups.forEach((cleanup) => {
				cleanup();
			});
			editorCleanups.clear();
			abort.abort();
			timers.forEach(clearTimeout);
		},
	};
};
