import "./friend-visibility";
import "./friend-recommendation-effects";
import { siteAvatarIcon } from "@/config/siteConfig";
import { url } from "@/utils/url-utils";

// The preview lives inside the friends panel, which also clips at its edges.
function positionFriendPreview(event) {
	const card = event.target;
	if (!(card instanceof Element) || !card.matches(".friend-card")) return;
	const preview = card.querySelector(":scope > .friend-site-preview");
	const panel = card.closest("#friends-page");
	if (!preview || !panel || !preview.offsetWidth) return;

	const place = () => {
		const bounds = card.getBoundingClientRect();
		const clip = panel.getBoundingClientRect();
		const navBottom = document.getElementById("top-row")?.getBoundingClientRect().bottom ?? 0;
		const gap = parseFloat(getComputedStyle(document.documentElement).fontSize) * 0.75 + 4;
		const above = bounds.top - Math.max(0, clip.top, navBottom) - gap;
		const below = Math.min(innerHeight, clip.bottom) - bounds.bottom - gap;
		const flip = above < card.clientWidth * 9 / 16 && below > above;
		preview.toggleAttribute("data-below", flip);
		preview.style.maxWidth = `${Math.max(0, flip ? below : above) * 16 / 9}px`;
	};

	place();
	const controller = new AbortController();
	const { signal } = controller;
	window.addEventListener("scroll", place, { passive: true, signal });
	window.addEventListener("resize", place, { signal });
	const end = event.type === "focusin" ? "focusout" : "pointerleave";
	card.addEventListener(end, () => controller.abort(), { once: true, signal });
	document.addEventListener("swup:visit:start", () => controller.abort(), { once: true, signal });
}

(() => {
	const avatarFallbackNamespace = "__rainztFriendAvatarFallback";
	if (window[avatarFallbackNamespace]) return;

	const useFallback = (image) => {
		if (!(image instanceof HTMLImageElement)) return;
		if (!image.matches("[data-friend-avatar]")) return;
		if (image.dataset.friendAvatarFallback === "true") return;

		image.dataset.friendAvatarFallback = "true";
		image.removeAttribute("srcset");
		image.src = url(siteAvatarIcon);
		image.alt = "友链头像加载失败，显示本站图标";
	};
	document.addEventListener("error", (event) => useFallback(event.target), true);

	// 延迟加载脚本或切页时，部分头像的 error 事件可能已经触发。
	const recoverFailedAvatars = () => {
		const avatars = document.querySelectorAll("img[data-friend-avatar][src]");
		for (const image of avatars) {
			if (image.complete && image.naturalWidth === 0) useFallback(image);
		}
	};
	recoverFailedAvatars();
	document.addEventListener("swup:page:view", recoverFailedAvatars);
	document.addEventListener("astro:page-load", recoverFailedAvatars);

	window[avatarFallbackNamespace] = true;
})();

if (!customElements.get("friend-filter")) {
	class FriendFilter extends HTMLElement {
		selectedTag = "all";
		tagsList = null;
		tagsViewport = null;
		tagsToggle = null;
		resizeObserver = null;
		setupFrame = 0;

		constructor() {
			super();
		}

		connectedCallback() {
			this.addEventListener("click", this.handleClick);
			const panel = this.closest("#friends-page");
			panel?.addEventListener("pointerenter", positionFriendPreview, true);
			panel?.addEventListener("focusin", positionFriendPreview);

			if (document.readyState === "loading") {
				document.addEventListener(
					"DOMContentLoaded",
					this.setupInteractiveElements,
					{
						once: true,
					},
				);
			} else {
				this.setupFrame = requestAnimationFrame(() => {
					this.setupFrame = 0;
					this.setupInteractiveElements();
				});
			}
		}

		setupInteractiveElements = () => {
			const input = this.querySelector("[data-search]");
			if (input) {
				input.addEventListener("input", this.handleInput);
			}

			this.tagsList = this.querySelector("[data-tags-list]");
			this.tagsViewport = this.querySelector("[data-tags-viewport]");
			this.tagsToggle = this.querySelector("[data-tags-toggle]");
			if (this.tagsList && this.tagsViewport && this.tagsToggle) {
				this.resizeObserver =
					typeof ResizeObserver !== "undefined"
						? new ResizeObserver(this.updateTagsToggle)
						: null;
				this.resizeObserver?.observe(this.tagsList);
				window.addEventListener("resize", this.updateTagsToggle, {
					passive: true,
				});
				requestAnimationFrame(this.updateTagsToggle);
			}
		};

		disconnectedCallback() {
			this.removeEventListener("click", this.handleClick);
			const panel = this.closest("#friends-page");
			panel?.removeEventListener("pointerenter", positionFriendPreview, true);
			panel?.removeEventListener("focusin", positionFriendPreview);
			document.removeEventListener(
				"DOMContentLoaded",
				this.setupInteractiveElements,
			);
			cancelAnimationFrame(this.setupFrame);
			this.querySelector("[data-search]")?.removeEventListener(
				"input",
				this.handleInput,
			);
			this.resizeObserver?.disconnect();
			window.removeEventListener("resize", this.updateTagsToggle);
		}

		handleInput = () => this.applyFilters();

		updateTagsToggle = () => {
			if (!this.tagsList || !this.tagsToggle) return;

			const collapsedHeight =
				this.tagsList.firstElementChild?.getBoundingClientRect().height ?? 0;
			const hasOverflow = this.tagsList.scrollHeight > collapsedHeight + 1;
			const isExpanded = this.tagsViewport.classList.contains("is-expanded");

			if (!hasOverflow && isExpanded) {
				this.tagsViewport.classList.remove("is-expanded");
			}

			const expanded = this.tagsViewport.classList.contains("is-expanded");
			this.tagsToggle.classList.toggle("hidden", !hasOverflow && !expanded);
			this.tagsToggle.dataset.expanded = String(expanded);
			this.tagsToggle.setAttribute("aria-expanded", String(expanded));
			const label = this.tagsToggle.querySelector("[data-tags-toggle-label]");
			if (label) label.textContent = expanded ? "收起标签" : "展开标签";
		};

		toggleTags = () => {
			if (!this.tagsViewport || !this.tagsToggle) return;
			this.tagsViewport.classList.toggle("is-expanded");
			this.updateTagsToggle();
		};

		handleClick(e) {
			const target = e.target instanceof Element ? e.target : null;
			const button = target?.closest("button");
			if (!button) return;

			if (button.hasAttribute("data-tags-toggle")) {
				this.toggleTags();
				return;
			}

			if (!button.dataset.tag) return;

			this.selectedTag = button.dataset.tag;
			const filters = this.querySelectorAll("button[data-tag]");

			filters.forEach((f) => {
				const isSelected = f === button;
				f.classList.toggle("is-active", isSelected);
				f.setAttribute("aria-pressed", String(isSelected));
			});

			this.applyFilters();
		}

		applyFilters() {
			const container = this.closest(".card-base");
			if (!container) return;

			const input = this.querySelector("[data-search]");
			const query = (input?.value || "").toLowerCase().trim();
			const cards = container.querySelectorAll(".friend-list-card");

			let hasVisible = false;

			cards.forEach((card) => {
				const cardEl = card;
				const tags = (cardEl.dataset.tags || "").split(",");
				const name = (
					cardEl.querySelector(".font-bold")?.textContent || ""
				).toLowerCase();
				const desc = (
					cardEl.querySelector(".line-clamp-1")?.textContent || ""
				).toLowerCase();

				const tagMatch =
					this.selectedTag === "all" ||
					(this.selectedTag && tags.includes(this.selectedTag));
				const searchMatch =
					!query ||
					name.includes(query) ||
					desc.includes(query) ||
					tags.some((t) => t.toLowerCase().includes(query));

				if (tagMatch && searchMatch) {
					cardEl.style.display = "";
					cardEl.classList.add("animate-fade-in-up");
					hasVisible = true;
				} else {
					cardEl.style.display = "none";
					cardEl.classList.remove("animate-fade-in-up");
				}
			});

			const emptyEl = container.querySelector(".friends-empty");
			if (emptyEl) {
				emptyEl.classList.toggle("hidden", hasVisible);
				emptyEl.classList.toggle("flex", !hasVisible);
			}
		}
	}
	customElements.define("friend-filter", FriendFilter);
}
