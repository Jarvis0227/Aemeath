<script lang="ts">
	import { tick } from "svelte";

	let { state, detail = "", onclose }: {
		state: "reviewing" | "rejected";
		detail?: string;
		onclose: () => void;
	} = $props();
	let returnButton: HTMLButtonElement | undefined;
	$effect(() => {
		if (state === "rejected") void tick().then(() => returnButton?.focus({ preventScroll: true }));
	});
</script>

<div class="chat-review-overlay" class:rejected={state === "rejected"} role="status" aria-live={state === "rejected" ? "assertive" : "polite"} aria-atomic="true">
	<div class="review-content">
		<span class="review-mark" aria-hidden="true">{state === "rejected" ? "!" : ""}</span>
		<span class="review-eyebrow">小爱安全审核</span>
		<strong class="review-title">{state === "reviewing" ? "AI 审核中" : "这条消息暂时无法发送"}</strong>
		<p>{state === "reviewing" ? "正在检查昵称与消息内容，请稍候。" : detail}</p>
		{#if state === "rejected"}<button bind:this={returnButton} type="button" onclick={onclose}>返回修改</button>{/if}
	</div>
</div>

<style>
	.chat-review-overlay { position: absolute; z-index: 10; inset: 0; display: grid; place-items: safe center; padding: 20px; border: 1px solid color-mix(in srgb, var(--line-divider) 72%, transparent); border-radius: inherit; background: color-mix(in srgb, var(--card-bg) 72%, transparent); backdrop-filter: blur(12px) saturate(1.16); -webkit-backdrop-filter: blur(12px) saturate(1.16); color: var(--tea-text); overflow-y: auto; overscroll-behavior: contain; animation: review-appear .18s ease; }
	.review-content { display: grid; justify-items: center; width: min(100%, 420px); min-width: 0; text-align: center; overflow-wrap: anywhere; }
	.review-mark { display: grid; place-items: center; width: 40px; height: 40px; margin-bottom: 10px; border: 2px solid color-mix(in srgb, var(--primary) 30%, transparent); border-top-color: var(--primary); border-radius: 50%; animation: review-spin .9s linear infinite; }
	.review-eyebrow { color: var(--tea-muted); font-size: 11px; font-weight: 700; letter-spacing: .08em; }
	.review-title { margin-top: 4px; color: var(--primary); font-size: 19px; font-weight: 700; line-height: 1.5; }
	p { margin: 8px 0 0; color: var(--tea-muted); font-size: 12px; line-height: 1.8; }
	.rejected .review-mark { width: 32px; height: 32px; border-color: #c64b5d55; background: #c64b5d12; color: #b83a4e; font-size: 20px; font-weight: 700; animation: none; }
	.rejected .review-title { color: #b83a4e; font-size: 17px; }
	button { min-height: 36px; margin-top: 12px; padding: 7px 16px; border: 1px solid #c64b5d45; border-radius: 999px; background: color-mix(in srgb, var(--card-bg) 82%, transparent); color: #a33346; font: inherit; font-size: 12px; font-weight: 600; cursor: pointer; }
	button:hover { background: color-mix(in srgb, #c64b5d 9%, var(--card-bg)); }
	button:focus-visible { outline: 2px solid #c64b5d80; outline-offset: 3px; }
	:global(.dark) .rejected .review-mark, :global(.dark) .rejected .review-title, :global(.dark) button { color: #ffadb8; }
	@keyframes review-spin { to { transform: rotate(360deg); } }
	@keyframes review-appear { from { opacity: 0; } to { opacity: 1; } }
	@media (prefers-reduced-motion: reduce) { .chat-review-overlay, .review-mark { animation: none; } }
	@media (max-width: 480px) { .chat-review-overlay { padding: 16px; } .review-mark { width: 32px; height: 32px; margin-bottom: 8px; } .review-title { font-size: 18px; } }
</style>
