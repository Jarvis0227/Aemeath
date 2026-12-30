<script lang="ts">
	import { onMount } from "svelte";
	import type { ChatProfile } from "@/types/chat";
	import ChatProfileContent from "./ChatProfile.svelte";
	let { apiBase, personId, onclose, onupdated }: { apiBase: string; personId: string; onclose: () => void; onupdated: (person: ChatProfile) => void } = $props();
	let dialog: HTMLDialogElement;
	let busy = $state(false);
	const loadingDelayMs = 350;
	let loadingTimer: ReturnType<typeof setTimeout>;
	function reveal() {
		clearTimeout(loadingTimer);
		if (!dialog.open) dialog.showModal();
	}
	function backdrop(event: MouseEvent) {
		if (busy || event.target !== dialog) return;
		const bounds = dialog.getBoundingClientRect();
		if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
	}
	onMount(() => {
		loadingTimer = setTimeout(reveal, loadingDelayMs);
		return () => {
			clearTimeout(loadingTimer);
			dialog.close();
		};
	});
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions (Native dialog backdrop clicks dismiss the profile.) -->
<dialog bind:this={dialog} class="profile-dialog" aria-label="茶友资料" aria-busy={busy} onclose={onclose} onclick={backdrop} oncancel={(event) => { if (busy) event.preventDefault(); }}>
	<button class="close-button" type="button" aria-label="关闭茶友资料" disabled={busy} onclick={() => dialog.close()}><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="m6 6 12 12M6 18 18 6" /></svg></button>
	<div class="profile-scroll">
		{#key personId}<ChatProfileContent {apiBase} {personId} {onupdated} onready={reveal} onbusychange={(value) => busy = value} />{/key}
	</div>
</dialog>

<style>
	.profile-dialog { position: fixed; width: min(660px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); padding: 0; margin: auto; border: 2px solid #ffffffe6; border-radius: 24px; background: var(--card-bg); color: var(--deep-text, #465570); box-shadow: 0 24px 80px #283b5a38; overflow: hidden; }
	.profile-dialog[open] { display: flex; flex-direction: column; }
	.profile-dialog::backdrop { background: #27334e66; backdrop-filter: blur(5px); }
	.profile-scroll { min-height: 0; overflow: auto; overscroll-behavior: contain; scrollbar-width: thin; scrollbar-color: color-mix(in srgb, currentColor 35%, transparent) transparent; }
	.close-button { position: absolute; inset-block-start: 12px; inset-inline-end: 20px; z-index: 2; display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px; padding: 0; border: 1px solid #ffffffb3; border-radius: 50%; background: #ffffffad; color: #64738e; backdrop-filter: blur(10px); cursor: pointer; }
	.close-button:disabled { opacity: .5; cursor: not-allowed; }
	.close-button:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	:global(.dark) .profile-dialog { border-color: #c6d5ef35; }:global(.dark) .close-button { border-color: #c6d5ef35; background: #263550b3; color: #d9e3f8; }
	@media (max-width: 520px) { .profile-dialog { width: calc(100vw - 16px); max-height: calc(100dvh - 16px); border-radius: 20px; }.close-button { width: 40px; height: 40px; } }
</style>
