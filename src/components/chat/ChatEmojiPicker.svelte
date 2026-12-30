<script lang="ts">
	import { onMount } from "svelte";
	import { setupEmojiHoverPreview } from "@/utils/emoji-hover-preview";
	import type { ChatEmojiGroup } from "@/utils/chat-emojis";
	import { emojiPreviewStyle } from "@/utils/chat-emojis";
	import ChatEmojiView from "./ChatEmoji.svelte";
	let { groups, onselect, onclose }: { groups: ChatEmojiGroup[]; onselect: (token: string) => void; onclose: () => void } = $props();
	let panel: HTMLDivElement;
	let active = $state(0);
	let search = $state("");
	let hoveredToken = $state<string | null>(null);
	let focusedToken = $state<string | null>(null);
	const previewToken = $derived(hoveredToken ?? focusedToken);
	const items = $derived((groups[active]?.items || []).filter((item) => `${item.label} ${item.token}`.toLowerCase().includes(search.toLowerCase())));
	const isKaomoji = $derived(groups[active]?.name === "颜文字");
	const isSticker = $derived(groups[active]?.sticker === true);
	function clearPreview() { hoveredToken = null; focusedToken = null; }
	onMount(() => setupEmojiHoverPreview(panel, {
		selector: "button[data-emoji-preview]",
		resolve: (button) => ({ src: button.dataset.emojiPreview || "", label: button.getAttribute("aria-label") || "表情预览" }),
	}));

	function closeOutside(event: PointerEvent) {
		const path = event.composedPath();
		if (path.includes(panel) || path.some((node) => node instanceof Element && node.hasAttribute("data-chat-emoji-toggle"))) return;
		onclose();
	}
</script>

<svelte:document onpointerdown={closeOutside} onkeydown={(event) => { if (event.key === "Escape") onclose(); }} />

<div class="waline-chat-picker" bind:this={panel} aria-label="Waline 表情包">
	<div class="picker-tabs" role="tablist" aria-label="表情分类">{#each groups as group, index}<button type="button" role="tab" aria-selected={active === index} onclick={() => { active = index; search = ""; clearPreview(); }}>{group.name}</button>{/each}</div>
	<input aria-label="搜索表情" placeholder="找一个合适的表情…" bind:value={search} oninput={clearPreview} />
	<div class="picker-items" class:kaomoji-items={isKaomoji} class:sticker-items={isSticker} role="tabpanel" aria-label={groups[active]?.name || "表情"}>
		{#each items as item (item.token)}
			<button type="button" data-emoji-preview={item.url} title={item.label} aria-label={item.label} onpointerenter={() => hoveredToken = item.lottie ? item.token : null} onpointerleave={() => hoveredToken = null} onpointerdown={() => hoveredToken = item.lottie ? item.token : null} onpointercancel={() => hoveredToken = null} onfocus={() => focusedToken = item.lottie ? item.token : null} onblur={() => focusedToken = null} onclick={() => onselect(item.token)}>
				{#if item.lottie}<span class="sprite" style={emojiPreviewStyle(item.lottie)} aria-hidden="true">{#if previewToken === item.token}<ChatEmojiView emoji={item} />{/if}</span>{:else if item.url}<img src={item.previewUrl || item.url} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />{:else}<span class="kaomoji">{item.token}</span>{/if}
				{#if isSticker}<span class="sticker-label">{item.label}</span>{/if}
			</button>
		{/each}
	</div>
</div>

<style>
	.waline-chat-picker { position: absolute; z-index: 8; left: 0; bottom: 44px; width: min(500px, calc(100vw - 64px)); padding: 12px; border: 1px solid var(--tea-line); border-radius: 14px; background: var(--card-bg); box-shadow: 0 10px 35px #0002; }
	.picker-tabs { display: flex; gap: 4px; overflow-x: auto; padding-bottom: 10px; }
	.picker-tabs button { color: var(--tea-muted); border-radius: 7px; font-size: 12px; padding: 6px 9px; flex-shrink: 0; }
	.picker-tabs button[aria-selected="true"] { color: var(--tea-accent); background: var(--tea-soft); }
	input { display: block; width: 100%; padding: 8px 10px; margin-bottom: 10px; border-radius: 7px; background: var(--tea-soft); color: var(--tea-text); font-size: 12px; }
	.picker-items { display: grid; grid-template-columns: repeat(auto-fill, minmax(46px, 1fr)); gap: 3px; max-height: 230px; overflow-y: auto; overscroll-behavior: contain; }
	.picker-items button { display: grid; place-items: center; min-width: 0; min-height: 46px; padding: 4px; border-radius: 7px; cursor: pointer; }
	.picker-items button:hover { background: var(--tea-soft); }
	img, .sprite { display: block; width: 38px; height: 38px; object-fit: contain; background-repeat: no-repeat; }
	.sprite :global(.emoji) { display: block; margin: 0; }
	.sprite:has(:global(svg)) { background-image: none !important; }
	.kaomoji-items { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 6px; }
	.kaomoji-items button { flex: 1 0 auto; min-height: 38px; padding: 8px 10px; }
	.kaomoji { font-size: 13px; line-height: 1.5; white-space: nowrap; overflow-wrap: normal; word-break: keep-all; }
	.sticker-items { grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; max-height: min(340px, calc(100dvh - 280px)); }
	.sticker-items button { min-height: 0; padding: 4px 2px 6px; gap: 5px; border-radius: 12px; }
	.sticker-items img { width: min(76px, 100%); height: auto; aspect-ratio: 1; }
	.sticker-label { color: var(--tea-muted); font-size: 11px; font-weight: 500; line-height: 1.4; }
</style>
