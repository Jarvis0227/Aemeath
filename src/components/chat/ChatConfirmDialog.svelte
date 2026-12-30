<script lang="ts">
import { onMount } from "svelte";

let {
	title,
	description,
	confirmLabel,
	busy = false,
	error = "",
	onconfirm,
	oncancel,
}: {
	title: string;
	description: string;
	confirmLabel: string;
	busy?: boolean;
	error?: string;
	onconfirm: () => void;
	oncancel: () => void;
} = $props();
let dialog: HTMLDialogElement;
let cancelButton: HTMLButtonElement;
const illustrationURL = `${import.meta.env.BASE_URL}images/chat/confirm-kitten-v1.webp`;

function dismissBackdrop(event: MouseEvent) {
	if (busy || event.target !== dialog) return;
	const bounds = dialog.getBoundingClientRect();
	if (
		event.clientX < bounds.left ||
		event.clientX > bounds.right ||
		event.clientY < bounds.top ||
		event.clientY > bounds.bottom
	)
		oncancel();
}

onMount(() => {
	dialog.showModal();
	cancelButton.focus();
	return () => dialog.close();
});
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Native dialog backdrop clicks dismiss the confirmation.) -->
<dialog bind:this={dialog} class="chat-confirm" aria-labelledby="tea-confirm-title" aria-describedby="tea-confirm-description" aria-busy={busy} onclick={dismissBackdrop} oncancel={(event) => { event.preventDefault(); if (!busy) oncancel(); }}>
	<button type="button" class="close-button" aria-label="关闭确认弹窗" disabled={busy} onclick={oncancel}>
		<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg>
	</button>
	<img class="confirm-illustration" src={illustrationURL} width="120" height="120" alt="" aria-hidden="true" />
	<h3 id="tea-confirm-title">{title}</h3>
	<p id="tea-confirm-description">{description}</p>
	{#if error}<p class="confirm-error" role="alert">{error}</p>{/if}
	<div class="confirm-actions">
		<button bind:this={cancelButton} type="button" class="cancel-button" disabled={busy} onclick={oncancel}>取消</button>
		<button type="button" class="confirm-button" disabled={busy} onclick={onconfirm}>{busy ? "正在处理…" : confirmLabel}</button>
	</div>
</dialog>

<style>
	.chat-confirm { --confirm-text: var(--deep-text, #263044); --confirm-muted: var(--content-meta, #687386); --confirm-rose: #b75574; width: min(380px, calc(100vw - 32px)); max-height: calc(100dvh - 32px); margin: auto; padding: 30px 28px 26px; border: 1px solid color-mix(in srgb, var(--confirm-rose) 17%, var(--card-bg)); border-radius: 28px; background: linear-gradient(155deg, color-mix(in srgb, #f7dce6 22%, var(--card-bg)), var(--card-bg) 65%); color: var(--confirm-text); box-shadow: 0 24px 80px #20233c30; text-align: center; }
	:global(.dark) .chat-confirm { --confirm-text: #e7ebf1; }
	.chat-confirm::backdrop { background: #20263e55; backdrop-filter: blur(6px); }
	button { display: inline-flex; align-items: center; justify-content: center; font: inherit; cursor: pointer; transition: background .18s, box-shadow .18s; }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible { outline: 2px solid color-mix(in srgb, var(--primary) 55%, transparent); outline-offset: 3px; }
	.close-button { position: absolute; top: 12px; right: 12px; width: 32px; height: 32px; border: 0; border-radius: 50%; background: transparent; color: var(--confirm-muted); }
	.close-button:hover { background: color-mix(in srgb, var(--confirm-rose) 9%, transparent); }
	.confirm-illustration { display: block; width: 120px; height: 120px; margin: 0 auto 14px; object-fit: contain; }
	h3 { margin: 0 0 10px; font-size: 21px; font-weight: 650; line-height: 1.5; }
	p { margin: 0; color: var(--confirm-muted); font-size: 13px; line-height: 1.9; overflow-wrap: anywhere; }
	.confirm-error { margin-top: 12px; color: #c24e63; }
	.confirm-actions { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-top: 26px; }
	.confirm-actions button { min-height: 43px; padding: 10px 16px; border-radius: 999px; font-size: 13px; font-weight: 600; backdrop-filter: blur(12px) saturate(1.2); box-shadow: inset 0 1px 0 #ffffff80, 0 3px 10px #2b405b0a; }
	.cancel-button { border: 1px solid color-mix(in srgb, var(--confirm-muted) 14%, transparent); background: linear-gradient(135deg, color-mix(in srgb, var(--card-bg) 70%, transparent), color-mix(in srgb, var(--card-bg) 35%, transparent)); color: var(--confirm-muted); }
	.cancel-button:hover { background: color-mix(in srgb, var(--primary) 7%, transparent); }
	.confirm-button { border: 1px solid color-mix(in srgb, var(--primary) 32%, transparent); background: linear-gradient(135deg, color-mix(in srgb, var(--primary) 24%, transparent), color-mix(in srgb, var(--primary) 12%, transparent)); color: color-mix(in srgb, var(--primary) 60%, var(--confirm-text)); }
	.confirm-button:hover { background: linear-gradient(135deg, color-mix(in srgb, var(--primary) 32%, transparent), color-mix(in srgb, var(--primary) 20%, transparent)); }
	@media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
