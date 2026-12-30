import { DECEMBER_READ_KEY } from "@/constants/constants";

// The annual issue uses full document navigation so its dialog owns the viewport.
// Finish on the same white as the first frame, even on a slow connection.
let departure: HTMLDivElement | undefined;

function resetDeparture(): void {
	departure?.remove();
	departure = undefined;
}

window.addEventListener("pagehide", resetDeparture);

document.addEventListener(
	"click",
	(event) => {
		if (
			event.defaultPrevented ||
			event.button !== 0 ||
			event.ctrlKey ||
			event.metaKey ||
			event.altKey ||
			event.shiftKey ||
			!(event.target instanceof Element)
		)
			return;
		const link = event.target.closest<HTMLAnchorElement>("a[href]");
		if (
			!link ||
			link.origin !== location.origin ||
			!/^\/posts\/monthly-2026-12\/?$/.test(link.pathname) ||
			link.hash ||
			link.hasAttribute("download") ||
			(link.target && link.target !== "_self") ||
			matchMedia("(prefers-reduced-motion: reduce)").matches ||
			!Element.prototype.animate
		)
			return;

		const card = link.closest(".post-card-wrapper,.pure-post-preview");
		const cover = card?.querySelector<HTMLImageElement>(
			".post-card-image img[data-cover-img], .pure-post-preview__cover img, img.pure-post-preview__cover",
		);
		// The homepage announcement uses a tiny book thumbnail. Start there, but
		// fly through the full card artwork so the skyline stays clear.
		const origin =
			cover ?? link.querySelector<HTMLImageElement>(".issue-book img");
		if (!origin) return;
		// Returning readers go straight to the essay, without the cover transition.
		try {
			if (localStorage.getItem(DECEMBER_READ_KEY) === "1") return;
		} catch {
			// Storage is optional.
		}
		const full = document.querySelector<HTMLImageElement>(
			".is-annual-review .post-card-image img[data-cover-img]",
		);
		const source = full?.naturalWidth ? full : origin;
		const box = origin.getBoundingClientRect();
		if (
			!source.naturalWidth ||
			!box.width ||
			!box.height ||
			box.bottom < 0 ||
			box.top > innerHeight
		)
			return;
		event.preventDefault();
		event.stopImmediatePropagation();
		if (departure) return;

		const curtain = document.createElement("div");
		departure = curtain;
		curtain.setAttribute("aria-hidden", "true");
		curtain.dataset.decemberEntry = "";
		curtain.style.cssText =
			"position:fixed;inset:0;overflow:hidden;z-index:2147483647;isolation:isolate;touch-action:none";
		const paper = document.createElement("div");
		paper.style.cssText = "position:absolute;inset:0;background:white";
		const sky = new Image();
		sky.src = source.currentSrc || source.src;
		const width = cover ? box.width : box.height * 2;
		sky.style.cssText = `position:absolute;inset:0 auto auto 0;object-fit:cover;transform-origin:0 0;width:${width}px;height:${box.height}px;mask-image:linear-gradient(black 65%,transparent)`;
		curtain.append(paper, sky);
		document.body.append(curtain);

		const open = () => {
			if (departure !== curtain) return;
			location.assign(link.href);
			// Recover if the user cancels navigation.
			window.setTimeout(() => {
				if (departure === curtain) resetDeparture();
			}, 8000);
		};
		const zoom = Math.max(innerWidth / width, innerHeight / box.height);
		const x = (innerWidth - width * zoom) * 0.55;
		const y = (innerHeight - box.height * zoom) * 0.5;
		try {
			paper.animate([{ opacity: 0 }, { opacity: 1 }], {
				duration: 540,
				easing: "ease-in-out",
				fill: "both",
			});
			sky.animate(
				[
					{
						transform: `translate(${box.x + (box.width - width) / 2}px,${box.y}px) scale(1)`,
						borderRadius: "16px",
						easing: "cubic-bezier(.4,0,.18,1)",
					},
					{
						transform: `translate(${x}px,${y}px) scale(${zoom})`,
						borderRadius: "0",
						offset: 0.78,
					},
					{
						transform: `translate(${x - innerWidth * 0.06}px,${y - innerHeight * 0.05}px) scale(${zoom * 1.1})`,
						borderRadius: "0",
					},
				],
				{ duration: 880, fill: "both" },
			);
			const white = sky.animate(
				[{ opacity: 1 }, { opacity: 1, offset: 0.38 }, { opacity: 0 }],
				{ duration: 880, easing: "ease-in-out", fill: "both" },
			);
			white.finished.then(open, open);
		} catch {
			open();
		}
	},
	true,
);
