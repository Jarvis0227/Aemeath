<script lang="ts">
	import { fade } from "svelte/transition";
	import { chatStartupFadeDuration } from "@/utils/chat-startup";

	let { paragraphs, onopen, pending = false }: { paragraphs: string[]; onopen?: () => void; pending?: boolean } = $props();
	const headingId = $props.id();
</script>

<section class="announcement-card" class:preview={Boolean(onopen)} class:loading={pending} aria-labelledby={headingId} aria-busy={pending}>
	<header>
		<!-- MingCute announcement-fill, Apache-2.0, from the installed icon set. -->
		<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M15.992 3.013C17.326 2.236 19 3.197 19 4.741V8a3 3 0 1 1 0 6v3c0 1.648-1.881 2.589-3.2 1.6l-2.06-1.546A8.66 8.66 0 0 0 10 15.446v2.844a2.71 2.71 0 0 1-5.316.744l-1.57-5.496a4.7 4.7 0 0 1 3.326-7.73l3.018-.168a9.34 9.34 0 0 0 4.19-1.259zM5.634 15.078l.973 3.407A.71.71 0 0 0 8 18.29v-3.01l-1.56-.087a5 5 0 0 1-.806-.115M20 11a1 1 0 0 0-1-1v2a1 1 0 0 0 1-1" /></svg>
		<h4 id={headingId}>群公告</h4>
		{#if onopen}
			<button type="button" aria-haspopup="dialog" aria-label="查看完整群公告" onclick={onopen} disabled={pending}>查看公告</button>
		{:else}
			<span class="announcement-sparkle" aria-hidden="true">✧</span>
		{/if}
	</header>
	<div class="announcement-layers">
		<div class="announcement-content tea-startup-content" class:tea-startup-hidden={pending} inert={pending}>
			{#each paragraphs as paragraph}<p>{paragraph}</p>{/each}
		</div>
		{#if pending}
			<div class="announcement-placeholder" aria-hidden="true" out:fade={{ duration: chatStartupFadeDuration() }}>
				<span></span><span></span><span></span>
			</div>
		{/if}
	</div>
</section>

<style>
	.announcement-card { position: relative; flex-shrink: 0; overflow: hidden; padding: 14px 16px 15px; border: 1px solid #e4d9edb3; border-radius: 16px; background: radial-gradient(ellipse at 100% 0, #ffeaf28c, transparent 70%), linear-gradient(145deg, #fcf9ffeb, #f5f2fbd9); color: #62647e; font-family: var(--font-active-sans); box-shadow: 0 2px 8px #9682ad0a; }
	header { display: flex; align-items: center; gap: 7px; margin-bottom: 9px; }
	header svg { display: block; flex-shrink: 0; color: #b09bc9; }
	h4 { margin: 0; color: #596080; font-size: 14px; line-height: 1.5; font-weight: 700; letter-spacing: .06em; text-shadow: 0 1px 0 #fff; }
	.announcement-sparkle { margin-left: auto; color: #ceafce; font-size: 22px; line-height: 1; }
	.announcement-content { display: grid; gap: 8px; }
	.announcement-layers { position: relative; }
	.loading .announcement-layers { min-height: 54px; }
	.announcement-placeholder { position: absolute; inset: 0; display: grid; align-content: start; gap: 10px; padding-block: 6px 0; }
	.announcement-placeholder span { height: 8px; border-radius: 999px; background: color-mix(in srgb, currentColor 13%, var(--card-bg, #fff)); }
	.announcement-placeholder span:nth-child(2) { width: 87%; }
	.announcement-placeholder span:nth-child(3) { width: 57%; }
	p { margin: 0; font-size: 12px; line-height: 1.8; overflow-wrap: anywhere; white-space: pre-line; }
	.preview { display: flex; flex-direction: column; padding: 10px 12px; }
	.preview header { flex-shrink: 0; margin-bottom: 4px; }
	.preview h4 { flex: 1; font-size: 13px; }
	.preview button { padding: 4px; font-size: 11px; border-radius: 4px; color: inherit; }
	.preview button:hover { text-decoration: underline; }
	:global(.dark) .announcement-card { border-color: #c8b4e330; background: linear-gradient(145deg, #302e45ed, #362e43e8); color: #c0b9d2; box-shadow: 0 4px 16px #0002; }
	:global(.dark) h4 { color: #e0d8f0; text-shadow: none; }
	:global(.dark) header svg { color: #c6b3df; }
	:global(.dark) .announcement-sparkle { color: #b39bbf; }
</style>
