<script lang="ts">
	import { onMount } from "svelte";
	import Icon from "@/components/common/Icon.svelte";
	import FriendRecommendationStar from "@/components/friends/FriendRecommendationStar.svelte";
	import type { ChatShareOption } from "@/types/chat";
	import "@/styles/friend-card-appearance.css";
	import "@/styles/friend-latency.css";
	import "@/styles/friend-recommendation-effects.css";
	import "@/styles/friend-recommendation-watermark.css";

	let { friend, details, image, canReveal, onreveal, onimageerror }: {
		friend: ChatShareOption;
		details: NonNullable<ChatShareOption["friendDetails"]>;
		image: string;
		canReveal: boolean;
		onreveal: () => void;
		onimageerror: (source: string) => void;
	} = $props();
	const animateRecommendation = $derived(Boolean(friend.recommendation));

	$effect(() => {
		if (animateRecommendation) void import("@/scripts/friend-recommendation-effects").catch(error => {
			console.error("[Friends] Failed to initialize recommendation effects.", error);
		});
	});
	onMount(() => {
		document.dispatchEvent(new Event("rainzt:friend-metrics-mount"));
	});
</script>

<div class="chat-friend-share">
	<a class="friend-card chat-friend-card" class:friend-card--recommended={Boolean(friend.recommendation)}
		class:friend-card--own={details.ownSite}
		href={friend.url} target="_blank" rel="noopener noreferrer" style={details.avatarColor}
		data-umami-event={details.ownSite ? undefined : "friend-link-click"}
		data-umami-event-site={details.ownSite ? undefined : friend.url}>
		<span class="friend-surface" class:friend-recommendation-watermark={Boolean(friend.recommendation)} aria-hidden="true">
			{#if image}<img class="avatar-backdrop" src={image} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />{/if}
			{#if animateRecommendation}
				<recommended-card-sweep class="friend-recommended-sweep"></recommended-card-sweep>
				<recommended-star-flow class="friend-recommended-flow"><canvas class="friend-recommended-canvas"></canvas></recommended-star-flow>
			{/if}
		</span>
		{#if image}
			<img class="friend-card-avatar" src={image} alt="" width="48" height="48" loading="lazy" decoding="async" referrerpolicy="no-referrer"
				onerror={(event) => onimageerror(event.currentTarget.getAttribute("src") || "")} />
		{/if}
		<span class="friend-content" class:without-avatar={!image}>
			<span class="friend-heading">
				<strong data-sweep-text={animateRecommendation ? friend.title : undefined}>{friend.title}</strong>
				<span class="friend-latency friend-latency--{details.latency.state}" title={details.latency.label} aria-label={details.latency.label}>
					<span class="friend-latency-dot" aria-hidden="true"></span>
					{#if details.latency.value.endsWith("ms")}
						<span>{details.latency.value.slice(0, -2)}</span><span class="metric-unit" aria-hidden="true">ms</span>
					{:else}<span>{details.latency.value}</span>{/if}
				</span>
			</span>
			{#if friend.description}<span class="friend-card-description" title={friend.description}>{friend.description}</span>{/if}
			{#if friend.tags?.length}
				<span class="friend-tags">{#each friend.tags.slice(0, details.ownSite ? 4 : 3) as tag}<span class="friend-card-tag">{tag}</span>{/each}</span>
			{/if}
		</span>
		<span class="friend-footer">
			<span class="friend-identity">
				{#if friend.recommendation || details.ownSite}
					<span class="friend-badge">
						{#if friend.recommendation}<FriendRecommendationStar />{/if}
						<span data-recommendation-badge data-sweep-text={animateRecommendation ? friend.recommendation : undefined}>{friend.recommendation || "本站主理人"}</span>
					</span>
				{/if}
				{#if details.rss}
					<time class="friend-rss-updated" datetime={details.rss.datetime} title={details.rss.label} aria-label={details.rss.label}>最近更新于 {details.rss.date}</time>
				{:else}<span class="friend-rss-updated" title={`${friend.title}，RSS 暂无有效更新日期`}>RSS 暂无</span>{/if}
			</span>
			<span class="friend-click-count" data-friend-clicks-for={details.ownSite ? undefined : friend.url}
				title={details.ownSite ? "本站总访问次数" : "从本站点击次数"}>
				<Icon icon="material-symbols:ads-click-rounded" size="xs" />
				<span data-friend-clicks-value={details.ownSite ? undefined : true} data-friend-site-pageviews={details.ownSite ? true : undefined} aria-live="polite">…</span><span class="metric-unit" aria-hidden="true">次</span>
			</span>
		</span>
	</a>
	{#if canReveal}<button type="button" class="load-avatar" onclick={onreveal}>加载头像</button>{/if}
</div>

<style>
	.chat-friend-share { width: min(22rem, 82vw); max-width: 100%; }
	.chat-friend-card { position: relative; display: grid; grid-template-columns: 48px minmax(0, 1fr); gap: 8px 10px; align-items: center; padding: 10px 12px; background-color: color-mix(in srgb, var(--card-bg) 70%, transparent); -webkit-backdrop-filter: blur(14px) saturate(1.12); backdrop-filter: blur(14px) saturate(1.12); color: var(--tea-text); text-decoration: none; -webkit-tap-highlight-color: transparent; }
	.chat-friend-card.friend-card--own { background-color: color-mix(in srgb, color-mix(in srgb, var(--primary) 14%, var(--card-bg)) 72%, transparent); }
	.chat-friend-card.friend-card--recommended { background-color: color-mix(in srgb, #fff1b8 58%, transparent); }
	.chat-friend-card.friend-card--recommended:is(:hover, :focus-visible) { background-color: color-mix(in srgb, #ffeda4 68%, transparent); }
	:global(.dark) .chat-friend-card { background-color: color-mix(in srgb, var(--card-bg) 72%, transparent); }
	:global(.dark) .chat-friend-card.friend-card--own { background-color: color-mix(in srgb, color-mix(in srgb, var(--primary) 20%, var(--card-bg)) 74%, transparent); }
	:global(.dark) .chat-friend-card.friend-card--recommended { background-color: color-mix(in srgb, #7a5714 62%, transparent); }
	:global(.dark) .chat-friend-card.friend-card--recommended:is(:hover, :focus-visible) { background-color: color-mix(in srgb, #8a6218 70%, transparent); }
	.chat-friend-card:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
	.chat-friend-card:active { border-style: dashed; border-color: var(--friend-card-hover-border-color); }
	.friend-surface { position: absolute; inset: 0; border-radius: inherit; overflow: hidden; pointer-events: none; }
	.avatar-backdrop { position: absolute; inset: 0 auto 0 0; width: 192px; max-width: 70%; height: 100%; object-fit: cover; opacity: 0.13; mask-image: linear-gradient(to right, black 20%, transparent 100%); }
	:global(.dark) .avatar-backdrop { opacity: 0.17; }
	.friend-card-avatar { position: relative; z-index: 3; width: 48px; height: 48px; border-width: 1px; border-style: solid; border-radius: 50%; object-fit: cover; }
	.chat-friend-card:is(:hover, :focus-visible, :active) .friend-card-avatar { scale: 1.05; }
	.friend-content { position: relative; z-index: 3; display: grid; min-width: 0; gap: 2px; }
	.without-avatar { grid-column: 1 / -1; }
	.friend-heading { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }
	.friend-heading strong, .friend-card-description { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
	.friend-heading strong { font-size: 13px; line-height: 1.4; }
	.friend-card--recommended strong { color: #c9870d; font-weight: 850; }
	.friend-card--recommended:is(:hover, :focus-visible, :active) strong { color: #b87406; text-shadow: 0 1px 0 #fffad7, 0 0 0.34rem #fbbf2ec7; }
	:global(.dark) .friend-card--recommended strong { color: #f6cf67; }
	.friend-card-description { font-size: 11.5px; line-height: 1.4; }
	.friend-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
	.friend-card-tag { padding: 1px 6px; border-radius: 5px; font-size: 10px; color: hsl(var(--friend-avatar-hue, 0) var(--friend-avatar-saturation, 0%) 32%); }
	:global(.dark) .friend-card-tag { color: hsl(var(--friend-avatar-hue, 0) var(--friend-avatar-saturation, 0%) 83%); }
	.friend-footer { position: relative; z-index: 3; grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 0 8px; }
	.friend-identity { display: flex; align-items: center; flex-wrap: wrap; gap: 0 8px; min-width: 0; }
	.friend-badge { display: inline-flex; align-items: center; gap: 3px; min-height: 20px; padding: 2px 6px; border-radius: 6px; background: color-mix(in srgb, #fff0b3 62%, transparent); color: #9b650b; font-size: 10px; font-weight: 700; white-space: nowrap; }
	.friend-card--own .friend-badge { background: color-mix(in srgb, var(--primary) 18%, var(--card-bg)); color: var(--tea-accent); }
	:global(.dark) .friend-card--recommended .friend-badge { background: #55451b; color: #f4cd6b; }
	.friend-click-count { display: inline-flex; flex: none; align-items: center; gap: 3px; margin-inline-start: auto; color: var(--primary); font-size: 10px; font-variant-numeric: tabular-nums; white-space: nowrap; }
	.metric-unit { font-size: 9.6px; font-weight: 700; }
	.friend-card--recommended .friend-click-count :global(svg) { color: #d69712; }
	:global(.dark) .friend-card--recommended .friend-click-count :global(svg) { color: #f1be4c; }
	.friend-rss-updated { color: var(--content-meta); font-size: 10px; line-height: 20px; white-space: nowrap; font-variant-numeric: tabular-nums; }
	.load-avatar { padding: 4px 10px; color: var(--tea-muted); font-size: 11px; }
	@media (prefers-reduced-motion: reduce) { .chat-friend-card, .friend-card-avatar { transition: none; } }
</style>
