type LikeStatus = { objectId: number; like: number; liked: boolean };

export function setupWalineCommentLikes(
	root: HTMLElement,
	serverURL: string,
): () => void {
	const endpoint = `${serverURL.replace(/\/+$/u, "")}/api`;
	const controller = new AbortController();
	const statuses = new Map<string, LikeStatus>();
	const controls = new Map<HTMLButtonElement, HTMLButtonElement>();
	const pending = new Set<string>();
	const busy = new Set<string>();
	const readVersions = new Map<string, number>();
	let frame: number | undefined;
	let disposed = false;

	const update = (button: HTMLButtonElement, state?: LikeStatus) => {
		const id = button.dataset.walineLikeId || "";
		button.disabled = busy.has(id);
		button.setAttribute("aria-busy", String(busy.has(id)));
		if (!state) return;
		button.setAttribute("aria-pressed", String(state.liked));
		button.title = state.liked ? "取消喜欢" : "喜欢";
		button.setAttribute("aria-label", `${button.title}，${state.like} 赞`);
		const icon = button.querySelector("svg");
		icon?.setAttribute("fill", state.liked ? "#f43f5e" : "none");
		icon?.setAttribute("stroke", state.liked ? "#f43f5e" : "currentColor");
		const count = button.querySelector("span");
		if (count && count.textContent !== String(state.like))
			count.textContent = String(state.like);
	};
	const render = () => {
		for (const button of controls.values())
			update(button, statuses.get(button.dataset.walineLikeId || ""));
	};
	const readStatuses = async (ids: string[]) => {
		const versions = new Map<string, number>();
		for (const id of ids) {
			const version = (readVersions.get(id) || 0) + 1;
			readVersions.set(id, version);
			versions.set(id, version);
		}
		const response = await fetch(
			`${endpoint}/comment?path=%2F&type=like-status&ids=${ids.join(",")}`,
			{
				cache: "no-store",
				signal: controller.signal,
			},
		);
		const body = await response.json();
		if (!response.ok || body.errno !== 0 || !Array.isArray(body.data))
			throw new Error("点赞状态加载失败，请稍后重试。");
		for (const state of body.data as LikeStatus[]) {
			if (
				readVersions.get(String(state.objectId)) ===
					versions.get(String(state.objectId)) &&
				typeof state.liked === "boolean" &&
				Number.isSafeInteger(state.like) &&
				state.like >= 0
			)
				statuses.set(String(state.objectId), state);
		}
	};
	const showError = (button: HTMLButtonElement, message: string) => {
		let note = button.nextElementSibling;
		if (!note?.matches("[data-waline-like-error]")) {
			note = document.createElement("span");
			note.setAttribute("data-waline-like-error", "");
			note.setAttribute("role", "status");
			button.after(note);
		}
		note.textContent = message;
	};
	const sync = () => {
		frame = undefined;
		if (disposed) return;
		const missing = new Set<string>();
		root
			.querySelectorAll<HTMLButtonElement>(
				".wl-like:not([data-waline-like-id])",
			)
			.forEach((original) => {
				const id = original.closest<HTMLElement>(".wl-card-item")?.id;
				if (!id || !/^[1-9]\d*$/u.test(id)) return;
				let button = controls.get(original);
				if (!button?.isConnected) {
					button = document.createElement("button");
					button.type = "button";
					button.className = "wl-like";
					button.dataset.walineLikeId = id;
					button.innerHTML =
						'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/></svg><span></span>';
					original.after(button);
					controls.set(original, button);
				}
				original.hidden = true;
				update(button, statuses.get(id));
				if (!statuses.has(id) && !pending.has(id)) missing.add(id);
			});
		for (const [original, button] of controls) {
			if (!original.isConnected) {
				button.remove();
				controls.delete(original);
			}
		}
		const ids = [...missing];
		for (let start = 0; start < ids.length; start += 100) {
			const batch = ids.slice(start, start + 100);
			batch.forEach((id) => {
				pending.add(id);
			});
			void readStatuses(batch)
				.then(render)
				.catch(() => {
					// Keep the control available for an explicit retry, never fall back
					// to the old endpoint's browser-only ownership tracking.
					for (const button of controls.values()) {
						if (batch.includes(button.dataset.walineLikeId || "")) {
							button.disabled = false;
							button.title = "点击重新加载点赞状态";
							const count = button.querySelector("span");
							if (count) count.textContent = "—";
						}
					}
				});
		}
	};
	const schedule = () => {
		if (!disposed && frame === undefined) frame = requestAnimationFrame(sync);
	};
	const click = (event: MouseEvent) => {
		const target =
			event.target instanceof Element
				? event.target.closest<HTMLButtonElement>(".wl-like")
				: null;
		if (!target || !root.contains(target)) return;
		event.preventDefault();
		event.stopImmediatePropagation();
		const id = target.dataset.walineLikeId;
		if (!id || busy.has(id)) return;
		busy.add(id);
		update(target, statuses.get(id));
		target.nextElementSibling?.matches("[data-waline-like-error]") &&
			target.nextElementSibling.remove();
		void (async () => {
			try {
				await readStatuses([id]);
				const current = statuses.get(id);
				if (!current) throw new Error("这条评论暂时无法点赞。");
				const response = await fetch(`${endpoint}/comment/${id}`, {
					method: "PUT",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ like: !current.liked }),
					signal: controller.signal,
				});
				const body = await response.json();
				if (
					(!response.ok && response.status !== 409) ||
					!body.data ||
					typeof body.data.liked !== "boolean"
				)
					throw new Error(body.errmsg || "点赞失败，请稍后重试。");
				statuses.set(id, body.data as LikeStatus);
			} catch (error) {
				if (!disposed)
					showError(
						target,
						error instanceof Error ? error.message : "点赞失败，请稍后重试。",
					);
			} finally {
				busy.delete(id);
				if (!disposed) render();
			}
		})();
	};
	root.addEventListener("click", click, {
		capture: true,
		signal: controller.signal,
	});
	const observer = new MutationObserver((mutations) => {
		if (
			mutations.some((mutation) =>
				[...mutation.addedNodes, ...mutation.removedNodes].some(
					(node) =>
						node instanceof Element &&
						(node.matches(".wl-card-item, .wl-like") ||
							node.querySelector(".wl-card-item, .wl-like")),
				),
			)
		)
			schedule();
	});
	observer.observe(root, { childList: true, subtree: true });
	schedule();
	return () => {
		disposed = true;
		controller.abort();
		observer.disconnect();
		if (frame !== undefined) cancelAnimationFrame(frame);
		for (const [original, button] of controls) {
			original.hidden = false;
			button.remove();
		}
		root.querySelectorAll("[data-waline-like-error]").forEach((note) => {
			note.remove();
		});
	};
}
