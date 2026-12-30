<script lang="ts">
	import type { ChatMessage } from "@/types/chat";

	let { image, sender, onopen, onload, autoLoad = true }: {
		image: NonNullable<ChatMessage["image"]>;
		sender: string;
		onopen: () => void;
		onload?: () => void;
		autoLoad?: boolean;
	} = $props();
	let requested = $state(false);
	let loaded = $state(false);
	let failed = $state(false);
	let attempt = $state(0);
	const shouldLoad = $derived(autoLoad || requested || loaded);
	const scale = $derived(Math.min(1, 280 / image.width, 240 / image.height));
	const width = $derived(Math.max(1, Math.round(image.width * scale)));
	const height = $derived(Math.max(1, Math.round(image.height * scale)));
	const mediaName = $derived(image.sticker ? "贴纸" : "图片");
	$effect(() => {
		if (!failed || attempt !== 0) return;
		const timer = setTimeout(retry, 900);
		return () => clearTimeout(timer);
	});

	function retry() {
		failed = false;
		attempt += 1;
	}
</script>

<button type="button" class="chat-image" class:unloaded={!shouldLoad || failed} style={`width: ${width}px; aspect-ratio: ${width} / ${height};`} aria-label={failed ? `重试加载${mediaName}` : shouldLoad ? `查看${sender}发的${mediaName}` : `加载${sender}发的${mediaName}`} aria-busy={shouldLoad && !loaded && !failed} onclick={() => { if (failed) retry(); else if (shouldLoad) onopen(); else requested = true; }}>
	{#if shouldLoad}
		{#key attempt}<img src={image.url} {width} {height} alt={image.label || `${sender}发的${mediaName}`} title={image.label} loading="eager" decoding="async" class:ready={loaded && !failed} onerror={() => { loaded = false; failed = true; }} onload={() => { loaded = true; failed = false; onload?.(); }} />{/key}
	{/if}
	{#if !loaded || failed}
		<span class="placeholder" class:pending={shouldLoad && !failed} aria-hidden="true">
			{#if failed || !shouldLoad}
				<span class="media-chip">{failed ? "加载失败 · 重试" : `加载${mediaName}`}</span>
			{:else}
				<span class="media-chip loading-dots"><i></i><i></i><i></i></span>
			{/if}
		</span>
	{/if}
</button>

<style>
	.chat-image { position: relative; display: block; max-width: 100%; padding: 0; border: 0; border-radius: 10px; background: transparent; overflow: hidden; line-height: 0; cursor: zoom-in; }
	img { position: absolute; inset: 0; display: block; width: 100%; height: 100%; object-fit: contain; visibility: hidden; }
	img.ready { visibility: visible; }
	.chat-image:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	.chat-image.unloaded { cursor: pointer; }
	.placeholder {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		box-sizing: border-box;
		padding: 4px;
		border: 1px solid var(--tea-line);
		border-radius: inherit;
		background: linear-gradient(140deg, color-mix(in srgb, var(--card-bg) 20%, transparent), color-mix(in srgb, var(--tea-soft) 8%, transparent));
		backdrop-filter: blur(3px);
	}
	.placeholder.pending { animation: show-media-loader 150ms ease-out 200ms both; }
	.media-chip { display: inline-flex; align-items: center; justify-content: center; gap: 4px; max-width: 100%; box-sizing: border-box; padding: 5px 9px; border: 1px solid var(--tea-line); border-radius: 999px; background: color-mix(in srgb, var(--card-bg) 93%, transparent); color: var(--tea-muted); font-size: 11px; line-height: 1.25; white-space: nowrap; }
	.loading-dots { padding: 7px 9px; gap: 5px; }
	.loading-dots i { width: 4px; height: 4px; border-radius: 50%; background: var(--tea-accent); opacity: .6; animation: media-dot-hop 1.15s ease-in-out infinite; }
	.loading-dots i:nth-child(2) { animation-delay: 130ms; }
	.loading-dots i:nth-child(3) { animation-delay: 260ms; }
	@keyframes show-media-loader { from { opacity: 0; } to { opacity: 1; } }
	@keyframes media-dot-hop {
		0%, 55%, 100% { transform: translateY(0); opacity: .52; }
		25% { transform: translateY(-2px); opacity: .95; }
	}
	@media (prefers-reduced-motion: reduce) { .placeholder.pending, .loading-dots i { animation: none; } }
	@media (max-width: 600px) { .chat-image { max-width: min(220px, 100%); } }
</style>
