<script lang="ts">
	import type { ChatShareCard } from "@/types/chat";

	let { share, category, date, image, canReveal, onreveal, onimageerror }: {
		share: ChatShareCard;
		category?: string;
		date?: string;
		image: string;
		canReveal: boolean;
		onreveal: () => void;
		onimageerror: (source: string) => void;
	} = $props();

	const domain = $derived(new URL(share.url).hostname);
</script>

<article class="article-share-card">
	<a class="article-link" href={share.url} target="_blank" rel="noopener noreferrer">
		<span class="cover">
			{#if image}
				<img class="cover-image" src={image} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer"
					onerror={(event) => onimageerror(event.currentTarget.getAttribute("src") || "")} />
			{:else}
				<span class="cover-art" aria-hidden="true"><span class="cover-glow"></span><span class="cover-symbol">✦</span><span class="cover-lines"></span></span>
			{/if}
			<span class="cover-effects" aria-hidden="true">
				<span class="cover-star cover-star--one">✦</span>
				<span class="cover-star cover-star--two">✧</span>
				<span class="cover-star cover-star--three">✦</span>
			</span>
			<span class="cover-overlay">
				<span class="cover-topline">
					<span class="category">{category || "博客文章"}</span>
					{#if date}<time datetime={date}>{date}</time>{/if}
				</span>
				<span class="cover-caption"><span class="caption-dot"></span>文章 · 点击阅读</span>
			</span>
		</span>
		<span class="article-content">
			<span class="article-title-row">
				<strong>{share.title}</strong>
			</span>
			{#if share.description}<span class="article-description">{share.description}</span>{/if}
		</span>
	</a>
	<footer class="article-footer">
		<span class="share-label">
			文章分享
		</span>
		<span class="footer-meta">
			<span class="domain" title={share.url}>{share.friendCircle?.name || domain}</span>
		</span>
	</footer>
	{#if canReveal}<button type="button" class="load-cover" onclick={onreveal}>加载封面</button>{/if}
</article>

<style>
	.article-share-card {
		position: relative;
		isolation: isolate;
		width: min(23rem, 72vw);
		max-width: 100%;
		overflow: hidden;
		border: 1px solid color-mix(in srgb, var(--primary) 16%, var(--tea-line));
		border-radius: 15px;
		background: var(--card-bg);
		color: var(--tea-text);
		box-shadow: 0 4px 14px color-mix(in srgb, var(--primary) 8%, transparent);
		transition: border-color 180ms ease, box-shadow 180ms ease, transform 180ms ease;
		-webkit-tap-highlight-color: transparent;
	}
	.article-share-card:is(:hover, :focus-within) {
		transform: translateY(-2px);
		border-style: dashed;
		border-color: color-mix(in srgb, var(--primary) 58%, var(--tea-line));
		box-shadow: 0 9px 24px color-mix(in srgb, var(--primary) 18%, transparent), 0 0 16px color-mix(in srgb, var(--primary) 10%, transparent);
	}
	.article-share-card:active { transform: scale(.99); }
	.article-link { display: grid; color: inherit; text-decoration: none; }
	.article-link:focus-visible { outline: 2px solid var(--primary); outline-offset: -3px; border-radius: inherit; }
	.cover { position: relative; display: block; overflow: hidden; aspect-ratio: 2.05 / 1; background: linear-gradient(135deg, color-mix(in srgb, var(--primary) 23%, var(--tea-soft)), var(--tea-soft)); }
	.cover-image { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform 700ms cubic-bezier(.2,.7,.2,1), filter 450ms ease; }
	.article-share-card:is(:hover, :focus-within) .cover-image { transform: scale(1.035); }
	.article-share-card:is(:hover, :focus-within) .cover-image { filter: saturate(1.08) brightness(1.03); }
	.cover-effects { position: absolute; z-index: 1; inset: 0; overflow: hidden; pointer-events: none; }
	.cover-effects::before { position: absolute; inset: -40% auto -40% -45%; width: 28%; content: ""; background: linear-gradient(90deg, transparent, #fff4, #fff9, #fff3, transparent); filter: blur(5px); transform: translateX(-130%) skewX(-22deg); animation: article-cover-sweep 7.5s ease-in-out infinite; }
	.cover-effects::after { position: absolute; inset: 0; content: ""; opacity: .22; background: radial-gradient(ellipse at 84% 23%, color-mix(in srgb, var(--primary) 38%, transparent), transparent 32%); transition: opacity 300ms ease; }
	.article-share-card:is(:hover, :focus-within) .cover-effects::after { opacity: .42; }
	.cover-star { position: absolute; z-index: 1; color: #fff9d8; font-size: 16px; line-height: 1; text-shadow: 0 0 9px #ffe48c, 0 0 18px #fff8; opacity: .78; animation: article-star-float 3.8s ease-in-out infinite; }
	.cover-star--one { top: 20%; right: 21%; font-size: 19px; }
	.cover-star--two { top: 43%; right: 9%; animation-delay: -1.1s; }
	.cover-star--three { right: 34%; bottom: 15%; font-size: 12px; animation-delay: -2.4s; }
	.cover-overlay { position: absolute; z-index: 2; inset: 0; display: flex; flex-direction: column; justify-content: space-between; padding: 11px 12px; color: white; background: linear-gradient(180deg, #11182770 0%, transparent 35%, transparent 52%, #111827a6 100%); pointer-events: none; }
	.cover-topline { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
	.category, .cover-topline time { overflow: hidden; border: 1px solid #ffffff62; border-radius: 999px; background: #17203350; backdrop-filter: blur(8px); color: #fff; font-size: 10px; line-height: 1.3; text-overflow: ellipsis; white-space: nowrap; box-shadow: 0 2px 9px #1720332e, inset 0 1px #ffffff20; }
	.category { max-width: 68%; padding: 3px 9px; font-weight: 700; }
	.cover-topline time { padding: 3px 8px; font-variant-numeric: tabular-nums; }
	.cover-caption { display: inline-flex; align-items: center; gap: 6px; align-self: flex-start; padding: 4px 8px; border: 1px solid #ffffff34; border-radius: 999px; background: #17203332; backdrop-filter: blur(7px); font-size: 10px; font-weight: 650; letter-spacing: .03em; text-shadow: 0 1px 4px #0008; transition: background 220ms ease, border-color 220ms ease; }
	.article-share-card:is(:hover, :focus-within) .cover-caption { border-color: #ffffff70; background: #17203362; }
	.caption-dot { width: 6px; height: 6px; border-radius: 50%; background: #fff; box-shadow: 0 0 9px #fff; animation: article-dot-pulse 2.4s ease-in-out infinite; }
	.cover-art { position: absolute; inset: 0; display: grid; place-items: center; overflow: hidden; background: linear-gradient(130deg, color-mix(in srgb, var(--primary) 32%, #8cacc7), color-mix(in srgb, var(--primary) 6%, #f0dbc3) 60%, color-mix(in srgb, var(--primary) 25%, #d8b5bc)); }
	.cover-glow { position: absolute; width: 56%; aspect-ratio: 1; border: 1px solid #ffffff5c; border-radius: 50%; box-shadow: 0 0 0 19px #ffffff12, 0 0 0 40px #ffffff0d; }
	.cover-symbol { position: relative; color: #fff9; font-size: clamp(44px, 8vw, 76px); text-shadow: 0 6px 24px #17203338; }
	.cover-lines { position: absolute; right: -8%; bottom: -75%; width: 66%; aspect-ratio: 1; border: 1px solid #ffffff36; border-radius: 45%; transform: rotate(-28deg); box-shadow: 0 0 0 15px #ffffff12, 0 0 0 30px #ffffff0d; }
	.article-content { display: grid; gap: 6px; padding: 11px 13px 12px; }
	.article-title-row { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
	.article-title-row strong { display: -webkit-box; min-width: 0; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: 14px; font-weight: 760; line-height: 1.45; letter-spacing: .01em; transition: color 220ms ease; }
	.article-share-card:is(:hover, :focus-within) .article-title-row strong { color: var(--tea-accent); }
	.article-description { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 3; color: var(--tea-muted); font-size: 11.5px; line-height: 1.62; }
	.article-footer { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 34px; padding: 5px 12px; border-top: 1px solid var(--tea-line); background: color-mix(in srgb, var(--tea-soft) 45%, var(--card-bg)); }
	.share-label { display: inline-flex; flex: none; align-items: center; gap: 5px; padding: 3px 7px; border: 1px dashed color-mix(in srgb, var(--primary) 23%, transparent); border-radius: 7px; background: color-mix(in srgb, var(--primary) 13%, var(--card-bg)); color: var(--tea-accent); font-size: 10px; font-weight: 700; transition: background 220ms ease, border-color 220ms ease, box-shadow 220ms ease; }
	.article-share-card:is(:hover, :focus-within) .share-label { border-color: color-mix(in srgb, var(--primary) 45%, transparent); background: color-mix(in srgb, var(--primary) 19%, var(--card-bg)); box-shadow: 0 0 10px color-mix(in srgb, var(--primary) 12%, transparent); }
	.footer-meta { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; color: var(--tea-muted); font-size: 10px; font-variant-numeric: tabular-nums; }
	.footer-meta time { flex: none; }
	.domain { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.load-cover { display: block; margin: 0 auto 7px; padding: 4px 10px; border: 1px solid var(--tea-line); border-radius: 999px; color: var(--tea-muted); font-size: 10px; }
	.load-cover:hover { border-color: var(--primary); color: var(--tea-accent); }
	@keyframes article-cover-sweep { 0%, 30% { transform: translateX(-130%) skewX(-22deg); opacity: 0; } 42% { opacity: .85; } 66%, 100% { transform: translateX(560%) skewX(-22deg); opacity: 0; } }
	@keyframes article-star-float { 0%, 100% { transform: translate3d(0, 2px, 0) scale(.86) rotate(-8deg); opacity: .46; } 50% { transform: translate3d(0, -4px, 0) scale(1.12) rotate(8deg); opacity: 1; } }
	@keyframes article-dot-pulse { 0%, 100% { box-shadow: 0 0 5px #fff9; opacity: .74; } 50% { box-shadow: 0 0 11px #fff; opacity: 1; } }
	@media (max-width: 420px) {
		.article-share-card { width: min(23rem, 76vw); }
		.article-description { -webkit-line-clamp: 2; }
	}
	@media (prefers-reduced-motion: reduce) {
		.article-share-card, .cover-image, .cover-effects::after, .cover-caption, .article-title-row strong, .share-label { transition: none; }
		.cover-effects::before, .cover-star, .caption-dot { animation: none; }
		.article-share-card:is(:hover, :focus-within), .article-share-card:is(:hover, :focus-within) .cover-image { transform: none; }
	}
</style>
