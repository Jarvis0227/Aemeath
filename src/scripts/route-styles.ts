// Keep one destination's missing CSS inert while the current page is visible.
// Waiting inside page:load keeps the visit cancellable and lets the homepage
// scroll run in parallel. Swup starts queuing clicks once content:replace begins.
type RoutePage = { html: string };
type StyleVisit = { done: boolean; to: { document?: Document; html?: string } };

function prepareRouteStyles(head: HTMLHeadElement) {
	const selector = 'link[rel="stylesheet"][href]';
	const current = new Map(
		Array.from(
			document.head.querySelectorAll<HTMLLinkElement>(selector),
			(link) => [link.outerHTML, link],
		),
	);
	const links: HTMLLinkElement[] = [];
	const sources = Array.from(head.querySelectorAll<HTMLLinkElement>(selector));
	let anchor: HTMLLinkElement | null = null;
	let finish!: () => void;
	let remaining = 0;
	let timer = 0;
	const ready = new Promise<void>((resolve) => {
		finish = resolve;
	});
	const settle = () => {
		window.clearTimeout(timer);
		finish();
	};
	const loaded = () => {
		if (--remaining === 0) settle();
	};

	// Insert backwards to preserve the cascade relative to shared styles.
	for (const source of sources.reverse()) {
		const existing = current.get(source.outerHTML);
		if (existing) {
			anchor = existing;
			continue;
		}
		if (source.hasAttribute("media") || source.disabled) continue;
		const link = document.importNode(source, true);
		link.media = "not all";
		link.onload = link.onerror = loaded;
		remaining++;
		document.head.insertBefore(link, anchor);
		links.push(link);
		anchor = link;
	}
	if (remaining) timer = window.setTimeout(settle, 3000);
	else settle();

	return {
		ready,
		release(activate: boolean) {
			settle();
			for (const link of links) {
				link.onload = link.onerror = null;
				if (activate) link.removeAttribute("media");
				else link.remove();
			}
		},
	};
}

export function installRouteStyles(): void {
	const swup = window.swup;
	// Writing the same lang on <html> makes Blink restyle the whole document.
	// Let the plugin update it normally when the language or direction changes.
	const headOptions = swup.findPlugin?.("SwupHeadPlugin")?.options;
	const attributes = headOptions?.attributes;
	const restoreAttributes = () => {
		if (attributes) headOptions.attributes = attributes;
	};
	let pending: ReturnType<typeof prepareRouteStyles> | undefined;
	let pageHTML: string | undefined;
	let expiry = 0;
	const release = (activate = false) => {
		window.clearTimeout(expiry);
		pending?.release(activate);
		pending = undefined;
		pageHTML = undefined;
	};

	function prepare(page: RoutePage) {
		if (pending && page.html === pageHTML) return pending;
		release();
		// Swup will parse the full page once, after page:load. Do not create a
		// second body with all its images, islands and inline data on hover.
		const end = page.html.indexOf("</head>");
		if (end < 0) return;
		const head = new DOMParser().parseFromString(
			page.html.slice(0, end + 7),
			"text/html",
		).head;
		pageHTML = page.html;
		pending = prepareRouteStyles(head);
		return pending;
	}

	const warm = (page?: RoutePage) => {
		if (!page || swup.navigating || document.hidden) return;
		const connection = (
			navigator as Navigator & {
				connection?: { saveData?: boolean; effectiveType?: string };
			}
		).connection;
		if (connection?.saveData || connection?.effectiveType?.includes("2g"))
			return;
		prepare(page);
		window.clearTimeout(expiry);
		expiry = window.setTimeout(release, 15000);
	};
	// The preload plugin populates the cache on pointer intent. A later
	// hover over an already cached page won't emit cache:set again.
	swup.hooks.on("cache:set", (_: unknown, { page }: { page: RoutePage }) =>
		warm(page),
	);
	const warmCached = (event: Event) => {
		const link =
			event.target instanceof Element &&
			event.target.closest<HTMLAnchorElement>("a[href]");
		if (
			!link ||
			link.origin !== location.origin ||
			link.target ||
			link.hasAttribute("download") ||
			link.closest("[data-no-swup]") ||
			link.pathname === location.pathname
		)
			return;
		if (
			event instanceof MouseEvent &&
			event.relatedTarget instanceof Node &&
			link.contains(event.relatedTarget)
		)
			return;
		warm(swup.cache.get(link.href));
	};
	document.addEventListener("pointerover", warmCached, { passive: true });
	document.addEventListener("focusin", warmCached);

	swup.hooks.on(
		"page:load",
		(visit: StyleVisit, { page }: { page?: RoutePage }) => {
			if (visit.done || !page || swup.visit !== visit) return;
			window.clearTimeout(expiry);
			return prepare(page)?.ready;
		},
	);
	swup.hooks.on("visit:abort", () => release());
	swup.hooks.on("visit:fail", () => release());
	swup.hooks.on("disable", () => {
		release();
		document.removeEventListener("pointerover", warmCached);
		document.removeEventListener("focusin", warmCached);
	});

	// Activate just before the head plugin compares the links by outerHTML.
	// It would otherwise remove outgoing CSS and then wait for the new CSS.
	swup.hooks.before(
		"content:replace",
		async (visit: StyleVisit) => {
			const next = visit.to.document;
			if (!next) return release();
			if (!pending || pageHTML !== visit.to.html) {
				release();
				pending = prepareRouteStyles(next.head);
				await pending.ready;
			}
			release(!visit.done);
			if (
				attributes?.every(
					(key: string | RegExp) =>
						typeof key === "string" &&
						next.documentElement.getAttribute(key) ===
							document.documentElement.getAttribute(key),
				)
			)
				headOptions.attributes = [];
		},
		{ priority: -100 },
	);
	swup.hooks.before("content:replace", restoreAttributes, { priority: 100 });
	swup.hooks.on("visit:fail", restoreAttributes);
	swup.hooks.on("disable", restoreAttributes);
}
