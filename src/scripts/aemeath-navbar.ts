export {};

function loadButtonScript() {
	function setMobileMenuOpen(open: boolean) {
		const menuPanel = document.getElementById("nav-menu-panel");
		const menuButton = document.getElementById("nav-menu-switch");
		if (!menuPanel) return;

		if (!open) {
			menuPanel
				.querySelectorAll<HTMLElement>(".mobile-nav-group")
				.forEach((group) => {
					const expanded = group.classList.contains("mobile-nav-group-active");
					group.dataset.open = String(expanded);
					group
						.querySelector<HTMLButtonElement>(".mobile-group-title")
						?.setAttribute("aria-expanded", String(expanded));
					const panel = group.querySelector<HTMLElement>(".mobile-group-panel");
					panel?.toggleAttribute("inert", !expanded);
					if (expanded) panel?.removeAttribute("aria-hidden");
					else panel?.setAttribute("aria-hidden", "true");
				});
		}

		menuPanel.classList.toggle("float-panel-closed", !open);
		menuPanel.classList.toggle("active", open);
		menuPanel.setAttribute("aria-hidden", String(!open));
		document
			.getElementById("top-row")
			?.classList.toggle("mobile-nav-open", open);
		menuButton?.classList.toggle("active", open);
		menuButton?.setAttribute("aria-expanded", String(open));
		document.body.style.overflow = open ? "hidden" : "";
	}

	(
		window as Window & { __fireflySetMobileMenuOpen?: (open: boolean) => void }
	).__fireflySetMobileMenuOpen = setMobileMenuOpen;

	const settingBtn = document.getElementById("display-settings-switch");
	if (settingBtn) {
		settingBtn.onclick = () => {
			const settingPanel = document.getElementById("display-setting");
			if (settingPanel) {
				settingPanel.classList.toggle("float-panel-closed");
			}
		};
	}

	const menuBtn = document.getElementById("nav-menu-switch");
	if (menuBtn) {
		menuBtn.onclick = () => {
			const menuPanel = document.getElementById("nav-menu-panel");
			if (menuPanel) {
				setMobileMenuOpen(!menuPanel.classList.contains("active"));
			}
		};
	}

	const musicBtn = document.getElementById("music-player-switch");
	if (musicBtn) {
		musicBtn.onclick = () => {
			const musicPanel = document.getElementById("music-nav-panel");
			if (musicPanel) {
				musicPanel.classList.toggle("float-panel-closed");
			}
		};
	}

	// 背景视频播放器控制按钮
	const bgPlayerBtn = document.getElementById("bg-player-toggle");
	if (bgPlayerBtn) {
		bgPlayerBtn.onclick = () => {
			window.dispatchEvent(new CustomEvent("bg-player-toggle"));
		};
		const syncBgPlayerBtn = () => {
			const playing = document.documentElement.hasAttribute(
				"data-bg-video-playing",
			);
			const label = playing
				? bgPlayerBtn.dataset.i18nPause
				: bgPlayerBtn.dataset.i18nPlay;
			if (label) {
				bgPlayerBtn.title = label;
				bgPlayerBtn.setAttribute("aria-label", label);
			}
		};
		syncBgPlayerBtn();
		window.addEventListener("bg-player-state-change", syncBgPlayerBtn);
		// 切换壁纸模式时隐藏/显示播放按钮
		window.addEventListener("wallpaperModeChange", (e) => {
			var ce = e as CustomEvent;
			var mode = ce.detail && ce.detail.mode;
			bgPlayerBtn!.style.display = mode === "none" ? "none" : "";
		});
		if (window.swup && window.swup.hooks) {
			window.swup.hooks.on("content:replace", syncBgPlayerBtn);
		} else {
			document.addEventListener("swup:enable", () => {
				window.swup.hooks.on("content:replace", syncBgPlayerBtn);
			});
		}
	}

	const themeSwitchBtn = document.getElementById("scheme-switch");
	if (themeSwitchBtn) {
		themeSwitchBtn.onclick = () => {
			const themePanel = document.getElementById("theme-mode-panel");
			if (themePanel) {
				themePanel.classList.toggle("float-panel-closed");
			}
		};
	}

	document.addEventListener("click", (event) => {
		const panels = [
			"display-setting",
			"nav-menu-panel",
			"music-nav-panel",
			"theme-mode-panel",
		];
		const buttons = [
			"display-settings-switch",
			"nav-menu-switch",
			"music-player-switch",
			"scheme-switch",
		];

		panels.forEach((id, index) => {
			const panel = document.getElementById(id);
			const button = document.getElementById(buttons[index]);
			if (panel && button && !panel.classList.contains("float-panel-closed")) {
				if (
					event.target instanceof Node &&
					!panel.contains(event.target) &&
					!button.contains(event.target)
				) {
					if (id === "nav-menu-panel") {
						setMobileMenuOpen(false);
					} else {
						panel.classList.add("float-panel-closed");
					}
				}
			}
		});
	});
}

loadButtonScript();

function normalizeNavPath(path: string) {
	var pathname = (path || "/").split(/[?#]/)[0] || "/";
	try {
		if (/^https?:\/\//.test(pathname)) {
			pathname = new URL(pathname).pathname;
		}
	} catch (_) {}
	if (!pathname.startsWith("/")) pathname = "/" + pathname;
	var basePath = (import.meta.env.BASE_URL || "/").replace(/\/$/, "");
	if (basePath && basePath !== "/" && pathname.startsWith(basePath)) {
		pathname = pathname.slice(basePath.length) || "/";
	}
	return pathname.length > 1 ? pathname.replace(/\/+$/g, "") : "/";
}

function navPathMatches(currentPath: string, candidatePath: string) {
	if (!candidatePath) return false;
	if (candidatePath === "/") return currentPath === "/";
	return (
		currentPath === candidatePath || currentPath.startsWith(candidatePath + "/")
	);
}

function setCompactNavbarExpanded(
	navbar: HTMLElement,
	expand: boolean,
	revealSubmenu = false,
) {
	if (!navbar.classList.contains("scrolled")) return;
	const navLinks = navbar.querySelector<HTMLElement>(".nav-links");
	if (!navLinks || !navLinks.querySelector(".nav-compact-active .nav-link"))
		return;

	navLinks.classList.toggle("is-hover-expanded", expand);
	navLinks.classList.toggle("is-active-submenu-open", expand && revealSubmenu);
	if (!expand) {
		setCompactNavbarSubmenu(navLinks, null);
		moveNavHighlight(navLinks, null);
	}
}

// The menu survives Swup navigation. Only its active weight changes on a visit.
type MenuMetrics = {
	width: number;
	compactPadding: number;
	items: {
		node: HTMLElement;
		width: number;
		activeWidth: number;
		linkWidth: number;
		offset: number;
	}[];
};

function measureNavbar(navbar: HTMLElement, navLinks: HTMLElement): MenuMetrics {
	const wasScrolled = navbar.classList.contains("scrolled");
	const hadStickyShadow = navbar.classList.contains("navbar-sticky-shadow");
	const previousStyle = navLinks.getAttribute("style");
	const navItems = Array.from(
		navLinks.querySelectorAll<HTMLElement>(".dropdown-container"),
	);
	const previousItemStyles = navItems.map((item) => item.getAttribute("style"));

	// Measure the complete menu offscreen so it also works at breakpoints where
	// the full desktop menu is hidden in favor of the existing mobile drawer.
	navbar.classList.remove("scrolled", "navbar-sticky-shadow");
	navLinks.style.setProperty("position", "fixed", "important");
	navLinks.style.setProperty("top", "0", "important");
	navLinks.style.setProperty("left", "-10000px", "important");
	navLinks.style.setProperty("display", "flex", "important");
	navLinks.style.setProperty("width", "max-content", "important");
	navLinks.style.setProperty("max-width", "none", "important");
	navLinks.style.setProperty("transform", "none", "important");
	navLinks.style.setProperty("visibility", "hidden", "important");
	navLinks.style.setProperty("pointer-events", "none", "important");
	navLinks.style.setProperty("transition", "none", "important");

	navItems.forEach((item) => {
		item.style.setProperty("position", "relative", "important");
		item.style.setProperty("top", "auto", "important");
		item.style.setProperty("left", "auto", "important");
		item.style.setProperty("display", "flex", "important");
		item.style.setProperty("opacity", "1", "important");
		item.style.setProperty("visibility", "visible", "important");
		item.style.setProperty("pointer-events", "auto", "important");
		item.style.setProperty("transform", "none", "important");
		item.style.setProperty("transition", "none", "important");
	});

	// Measure both weights in two batches. This also covers fonts whose bold
	// glyphs have different advances without laying out the menu on each click.
	const anchors = navItems.map((item) => item.querySelector<HTMLElement>(".nav-link"));
	const originals = anchors.map((a) => a?.className);
	for (const link of anchors) link?.classList.remove("nav-link-active", "active");
	const rect = navLinks.getBoundingClientRect();
	const normal = navItems.map((item) => item.getBoundingClientRect());
	const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
	for (const link of anchors) link?.classList.add("nav-link-active", "active");
	const items = navItems.map((node, index) => ({
		node,
		width: normal[index].width,
		activeWidth: node.getBoundingClientRect().width,
		linkWidth: anchors[index]?.getBoundingClientRect().width || rem * 4,
		offset: normal[index].left + normal[index].width / 2 - rect.left - rect.width / 2,
	}));
	anchors.forEach((a, i) => {
		if (a) a.className = originals[i] ?? "";
	});

	if (previousStyle === null) navLinks.removeAttribute("style");
	else navLinks.setAttribute("style", previousStyle);
	navItems.forEach((item, index) => {
		const previousItemStyle = previousItemStyles[index];
		if (previousItemStyle === null) item.removeAttribute("style");
		else if (previousItemStyle !== undefined)
			item.setAttribute("style", previousItemStyle);
	});
	if (wasScrolled) navbar.classList.add("scrolled");
	if (hadStickyShadow) navbar.classList.add("navbar-sticky-shadow");

	return { width: rect.width, compactPadding: rem * 0.48 + 2, items };
}

const menuMetrics = new WeakMap<HTMLElement, MenuMetrics>();
function updateNavbarMenuSizing(remeasure = false) {
	const navbar = document.getElementById("navbar");
	const navLinks = navbar?.querySelector<HTMLElement>(".nav-links");
	if (!navbar || !navLinks) return;

	let metrics = menuMetrics.get(navLinks);
	if (remeasure || !metrics) {
		metrics = measureNavbar(navbar, navLinks);
		menuMetrics.set(navLinks, metrics);
	}
	const { width, compactPadding, items } = metrics;
	const activeItem = navLinks.querySelector(".nav-link-active, .active")?.closest(".dropdown-container");
	const active = items.findIndex((item) => item.node === activeItem);
	const current = items[active] ?? items[0];
	if (!current) return;
	const delta = active < 0 ? 0 : current.activeWidth - current.width;
	navLinks.style.setProperty("--nav-links-expanded-width", `${Math.ceil(width + delta)}px`);
	navLinks.style.setProperty("--nav-links-compact-width", `${Math.ceil(current.linkWidth + compactPadding)}px`);
	items.forEach((item, i) => {
		const selected = item === current;
		item.node.classList.toggle("nav-compact-active", selected);
		item.node.style.setProperty("--nav-item-width", `${selected ? item.width + delta : item.width}px`);
		// Re-centering a wider active item shifts either side by half the difference.
		const shift = Math.sign(i - active) * delta / 2;
		item.node.style.setProperty("--nav-item-expanded-offset", `${item.offset + shift}px`);
	});
	navLinks.classList.add("is-layout-ready");
	moveNavHighlight(
		navLinks,
		navLinks.querySelector(".dropdown-container:hover"),
	);
}

// Reuse the fold layout's measured offsets. Moving between links needs no layout reads.
function moveNavHighlight(links: HTMLElement, target: EventTarget | null) {
	const item =
		(target instanceof Element &&
			target.closest<HTMLElement>(".dropdown-container")) ||
		links.querySelector<HTMLElement>(
			".dropdown-container:has(:focus-visible)",
		) ||
		links.querySelector<HTMLElement>(".nav-compact-active");
	if (!item) return;
	links.style.setProperty(
		"--highlight-x",
		item.style.getPropertyValue("--nav-item-expanded-offset"),
	);
	links.style.setProperty(
		"--highlight-width",
		item.style.getPropertyValue("--nav-item-width"),
	);
}

function syncNavbarActiveState(pathname = window.location.pathname) {
	var currentPath = normalizeNavPath(pathname);

	document.querySelectorAll("[data-nav-item]").forEach((item) => {
		var paths = (item.getAttribute("data-active-paths") || "")
			.split("|")
			.filter(Boolean);
		var active = paths.some((path) => navPathMatches(currentPath, path));
		var link = item.querySelector(".navbar-link");
		if (!link) return;
		link.classList.toggle("nav-link-active", active);
		link.classList.toggle("active", active);
		if (active) {
			link.setAttribute("aria-current", "page");
		} else {
			link.removeAttribute("aria-current");
		}

		item
			.querySelectorAll<HTMLElement>(".dropdown-item[data-nav-active-paths]")
			.forEach((child) => {
				var childPaths = (child.getAttribute("data-nav-active-paths") || "")
					.split("|")
					.filter(Boolean);
				var childActive = childPaths.some((path) =>
					navPathMatches(currentPath, path),
				);
				child.classList.toggle("current-theme-btn", childActive);
				child.classList.toggle("dropdown-item-active", childActive);
				if (childActive) {
					child.setAttribute("aria-current", "page");
				} else {
					child.removeAttribute("aria-current");
				}
			});
	});

	document
		.querySelectorAll<HTMLElement>("[data-mobile-nav-item]")
		.forEach((item) => {
			var paths = (item.getAttribute("data-active-paths") || "")
				.split("|")
				.filter(Boolean);
			var active = paths.some((path) => navPathMatches(currentPath, path));
			if (item.classList.contains("mobile-link")) {
				item.classList.toggle("mobile-nav-active", active);
				if (active) {
					item.setAttribute("aria-current", "page");
				} else {
					item.removeAttribute("aria-current");
				}
			}
			if (item.classList.contains("mobile-nav-group")) {
				item.classList.toggle("mobile-nav-group-active", active);
				item.dataset.open = String(active);
				item
					.querySelector<HTMLButtonElement>(".mobile-group-title")
					?.setAttribute("aria-expanded", String(active));
				const panel = item.querySelector<HTMLElement>(".mobile-group-panel");
				panel?.toggleAttribute("inert", !active);
				if (active) panel?.removeAttribute("aria-hidden");
				else panel?.setAttribute("aria-hidden", "true");
			}
		});

	updateNavbarMenuSizing();
}

syncNavbarActiveState();
const syncNavbarActiveStateFromLocation = () => syncNavbarActiveState();
// @swup/astro already dispatches astro:page-load after replacing the DOM.
// Listen here once to avoid measuring again at content:replace and page:view.
document.addEventListener("astro:page-load", syncNavbarActiveStateFromLocation);
document.addEventListener(
	"swup:contentReplaced",
	syncNavbarActiveStateFromLocation,
);

const navbarForHover = document.getElementById("navbar");
const navLinksForHover =
	navbarForHover?.querySelector<HTMLElement>(".nav-links");
let compactNavbarHoldTimer: number | undefined;
let compactNavbarPointerActive = false;
function setCompactNavbarSubmenu(
	navLinks: HTMLElement,
	item: HTMLElement | null,
) {
	const dropdown =
		item?.matches(".dropdown-container") &&
		navLinks.contains(item) &&
		item.querySelector(".dropdown-menu")
			? item
			: null;
	const openDropdown = navLinks.querySelector<HTMLElement>(
		":scope > .dropdown-container.nav-submenu-open",
	);
	if (openDropdown === dropdown) return;

	openDropdown?.classList.remove("nav-submenu-open");
	dropdown?.classList.add("nav-submenu-open");
}
function clearCompactNavbarHold() {
	if (compactNavbarHoldTimer !== undefined) {
		window.clearTimeout(compactNavbarHoldTimer);
		compactNavbarHoldTimer = undefined;
	}
}

function keepCompactNavbarExpanded(navbar: HTMLElement, revealSubmenu = false) {
	if (!navbar.classList.contains("scrolled")) return;

	setCompactNavbarExpanded(
		navbar,
		true,
		revealSubmenu || compactNavbarPointerActive,
	);
	clearCompactNavbarHold();
}

function collapseCompactNavbarWhenPointerLeaves(navbar: HTMLElement) {
	const navLinks = navbar.querySelector<HTMLElement>(".nav-links");
	if (
		!navbar.classList.contains("scrolled") ||
		!navLinks?.classList.contains("is-hover-expanded")
	)
		return;
	if (navLinks.matches(":hover, :has(:focus-visible)")) return;

	setCompactNavbarSubmenu(navLinks, null);
	navLinks.classList.remove("is-active-submenu-open");
	clearCompactNavbarHold();
	compactNavbarHoldTimer = window.setTimeout(() => {
		compactNavbarHoldTimer = undefined;
		if (!navLinks.matches(":hover, :has(:focus-visible)")) {
			setCompactNavbarExpanded(navbar, false);
		}
	}, 260);
}

if (navbarForHover && navLinksForHover) {
	// Moving links must not pick up a stationary pointer on the way past.
	// Listen to the actual transition so rapid reversals need no timers.
	const trackFold = (event: TransitionEvent) => {
		if (event.target !== navLinksForHover || event.propertyName !== "--nav-fold")
			return;
		navLinksForHover.classList.toggle(
			"is-module-folding",
			event.type === "transitionrun",
		);
	};
	navLinksForHover.addEventListener("transitionrun", trackFold);
	navLinksForHover.addEventListener("transitionend", trackFold);
	navLinksForHover.addEventListener("transitioncancel", trackFold);
	navLinksForHover.addEventListener("pointerover", (event) => {
		if (!(event.target instanceof Element)) return;
		const item = event.target.closest<HTMLElement>(".dropdown-container");
		if (item) moveNavHighlight(navLinksForHover, item);
		if (navLinksForHover.classList.contains("is-hover-expanded"))
			setCompactNavbarSubmenu(navLinksForHover, item);
	});
	navLinksForHover.addEventListener("pointerenter", () => {
		keepCompactNavbarExpanded(navbarForHover, false);
	});
	navLinksForHover.addEventListener("pointerleave", () => {
		compactNavbarPointerActive = false;
		moveNavHighlight(navLinksForHover, null);
		setCompactNavbarSubmenu(navLinksForHover, null);
		collapseCompactNavbarWhenPointerLeaves(navbarForHover);
	});
	navLinksForHover.addEventListener("pointermove", (event) => {
		const target = event.target;
		if (!(target instanceof Element)) return;

		if (!compactNavbarPointerActive) {
			compactNavbarPointerActive = true;
			keepCompactNavbarExpanded(navbarForHover, true);
		}
		if (!navbarForHover.classList.contains("scrolled")) return;
		setCompactNavbarSubmenu(
			navLinksForHover,
			target.closest<HTMLElement>(".dropdown-container"),
		);
	});
	navLinksForHover.addEventListener("focusin", (event) => {
		moveNavHighlight(navLinksForHover, event.target);
		keepCompactNavbarExpanded(navbarForHover, true);
		const target = event.target;
		if (target instanceof Element) {
			setCompactNavbarSubmenu(
				navLinksForHover,
				target.closest<HTMLElement>(".dropdown-container"),
			);
		}
	});
	navLinksForHover.addEventListener("focusout", (event) => {
		if (!navLinksForHover.contains(event.relatedTarget as Node | null))
			moveNavHighlight(
				navLinksForHover,
				navLinksForHover.querySelector(".dropdown-container:hover"),
			);
		requestAnimationFrame(() => {
			if (!compactNavbarPointerActive) {
				const focused = document.activeElement;
				setCompactNavbarSubmenu(
					navLinksForHover,
					focused instanceof Element
						? focused.closest<HTMLElement>(".dropdown-container")
						: null,
				);
			}
			collapseCompactNavbarWhenPointerLeaves(navbarForHover);
		});
	});
}

document.addEventListener("click", (event) => {
	var target = event.target;
	if (!(target instanceof Element)) return;
	var link = target.closest("a[href]");
	if (!link) return;
	var href = link.getAttribute("href") || "";
	if (!href || href.startsWith("#") || /^https?:\/\//.test(href)) return;
	// The URL changes before Swup swaps the page. Keep the active item
	// in sync with the visible content via astro:page-load above.
	if (window.swup?.hooks) return;
	window.setTimeout(syncNavbarActiveState, 80);
	window.setTimeout(syncNavbarActiveState, 240);
});
window.addEventListener("popstate", () => {
	if (!window.swup?.hooks) syncNavbarActiveState();
});
window.addEventListener("hashchange", syncNavbarActiveStateFromLocation);

let navbarMenuResizeFrame = 0;
function queueMenuMeasurement() {
	if (navbarMenuResizeFrame) return;
	navbarMenuResizeFrame = requestAnimationFrame(() => {
		navbarMenuResizeFrame = 0;
		updateNavbarMenuSizing(true);
	});
}
window.addEventListener("resize", queueMenuMeasurement, { passive: true });
const fontObserver = new MutationObserver((changes) => {
	// Swup can write the current language again when swapping the head.
	const changed = changes.some(
		({ attributeName, oldValue, target }) =>
			attributeName && (target as Element).getAttribute(attributeName) !== oldValue,
	);
	if (!changed) return;
	queueMenuMeasurement();
	void document.fonts.ready.then(queueMenuMeasurement);
});
fontObserver.observe(document.documentElement, {
	attributes: true,
	attributeOldValue: true,
	attributeFilter: ["data-font-mode", "lang"],
});
void document.fonts.ready.then(queueMenuMeasurement);

// 收缩取决于导航偏好，和壁纸透明度无关。页面切换时保留同一个导航节点。
let navbarScrollFrame = 0;
function initSemifullScrollDetection(event?: Event) {
	const navbar = document.getElementById("navbar");
	if (!navbar) return;

	if (window.semifullScrollHandler) {
		window.removeEventListener("scroll", window.semifullScrollHandler);
		window.semifullScrollHandler = undefined;
	}
	cancelAnimationFrame(navbarScrollFrame);
	navbarScrollFrame = 0;

	const navLinks = navbar.querySelector<HTMLElement>(".nav-links");
	const resetHover = () => {
		clearCompactNavbarHold();
		compactNavbarPointerActive = false;
		if (!navLinks) return;
		setCompactNavbarSubmenu(navLinks, null);
		navLinks.classList.remove("is-hover-expanded", "is-active-submenu-open");
		moveNavHighlight(navLinks, null);
	};

	resetHover();
	const auto = document.documentElement.dataset.navbarBehavior === "auto";
	let lastScrollTop = Math.max(0, window.scrollY);
	// A manual selection should show the compact state even at the top.
	const preview = event?.type === "navbarBehaviorChange";
	navbar.classList.toggle("scrolled", auto && (preview || lastScrollTop > 50));
	if (!auto) return;
	const updateNavbarState = () => {
		navbarScrollFrame = 0;
		const scrollTop = Math.max(0, window.scrollY);
		const delta = scrollTop - lastScrollTop;
		const transitioning = document.documentElement.classList.contains("is-page-transitioning");
		const collapsed = navbar.classList.contains("scrolled");
		// Accumulate small trackpad movements without reacting to subpixel jitter.
		if (!transitioning && (delta === 0 || (scrollTop > 0 && Math.abs(delta) < 4)))
			return;
		lastScrollTop = scrollTop;

		const collapse = !transitioning && delta > 0 && (scrollTop > 50 || collapsed);
		if (collapse === collapsed) {
			if (collapse && navLinks?.classList.contains("is-hover-expanded") &&
				!navLinks.matches(":hover, :has(:focus-visible)")) {
				clearCompactNavbarHold();
				setCompactNavbarExpanded(navbar, false);
			}
			return;
		}
		if (collapse && navLinks?.matches(":hover, :has(:focus-visible)")) return;
		resetHover();
		navbar.classList.toggle("scrolled", collapse);
	};
	const requestTick = () => {
		if (!navbarScrollFrame) navbarScrollFrame = requestAnimationFrame(updateNavbarState);
	};
	window.semifullScrollHandler = requestTick;
	window.addEventListener("scroll", requestTick, { passive: true });
}

// 将函数暴露到全局对象，供页面切换时调用
window.initSemifullScrollDetection = initSemifullScrollDetection;
window.addEventListener("navbarBehaviorChange", initSemifullScrollDetection);

// 页面加载完成后初始化滚动检测
if (document.readyState === "loading") {
	document.addEventListener("DOMContentLoaded", initSemifullScrollDetection);
} else {
	initSemifullScrollDetection();
}
