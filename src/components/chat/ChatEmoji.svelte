<script lang="ts">
	import { onMount } from "svelte";
	import { emojiPreviewStyle, loadChatLottie, type ChatEmoji, type LottieAnimation } from "@/utils/chat-emojis";
	let { emoji, large = false }: { emoji: ChatEmoji; large?: boolean } = $props();
	const sticker = $derived(/^:(?:anbao|younuo)_/u.test(emoji.token));
	let container = $state<HTMLSpanElement>();
	onMount(() => {
		if (!emoji.lottie || !container) return;
		const element = container;
		let animation: LottieAnimation | undefined;
		let disposed = false;
		let loading = false;
		const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
		const observer = new IntersectionObserver(async (entries) => {
			if (!entries[0].isIntersecting) { animation?.pause(); return; }
			if (animation) { if (!reduced) animation.play(); return; }
			if (loading) return;
			loading = true;
			try {
				const runtime = await loadChatLottie();
				if (disposed) return;
				animation = runtime.loadAnimation({ container: element, renderer: "svg", loop: !reduced, autoplay: !reduced, path: `/lottie/${emoji.lottie}.json` });
				if (reduced) animation.goToAndStop(0, true);
			} catch { loading = false; }
		}, { rootMargin: "40px" });
		observer.observe(element);
		return () => { disposed = true; observer.disconnect(); animation?.destroy(); };
	});
</script>

{#if emoji.lottie}<span class="emoji" class:large bind:this={container} role="img" aria-label={emoji.label} title={emoji.label} style={emojiPreviewStyle(emoji.lottie)}></span>
{:else if emoji.url}<img class="emoji" class:large class:sticker src={emoji.url} alt={emoji.label} title={emoji.label} loading="lazy" decoding="async" referrerpolicy="no-referrer" />
{:else}{emoji.token}{/if}

<style>
	.emoji { display: inline-block; width: 38px; height: 38px; object-fit: contain; vertical-align: middle; margin: 0 2px; background-repeat: no-repeat; }
	.emoji.large { width: 100px; height: 100px; }
	.emoji.sticker { width: 64px; height: 64px; }
	.emoji.sticker.large { width: 144px; height: 144px; }
	.emoji :global(svg) { width: 100% !important; height: 100% !important; }
	.emoji:has(:global(svg)) { background-image: none !important; }
</style>
