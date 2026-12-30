<script lang="ts">
	import { onMount } from "svelte";
	import ChatAnnouncementCard from "./ChatAnnouncementCard.svelte";

	let { content, onacknowledge, reviewOnly = false }: { content: string; onacknowledge: () => void; reviewOnly?: boolean } = $props();
	const titleId = $props.id();
	const illustrationURL = `${import.meta.env.BASE_URL}images/chat/announcement-letter-v1.webp`;
	const paragraphs = $derived(content.split(/\n\s*\n/u).map((part) => part.trim()).filter(Boolean));
	let dialog: HTMLDialogElement;
	let seconds = $state(3);
	let readyAt = 0;

	function acknowledge() {
		if (!reviewOnly && (seconds > 0 || performance.now() < readyAt)) return;
		onacknowledge();
	}

	onMount(() => {
		dialog.showModal();
		dialog.focus();
		if (reviewOnly) return () => dialog.close();
		readyAt = performance.now() + 3000;
		const timer = setInterval(() => {
			seconds = Math.max(0, Math.ceil((readyAt - performance.now()) / 1000));
			if (seconds === 0) clearInterval(timer);
		}, 100);
		return () => { clearInterval(timer); dialog.close(); };
	});
</script>

<dialog bind:this={dialog} class="announcement-dialog" aria-labelledby={titleId} tabindex="-1" oncancel={(event) => { event.preventDefault(); if (reviewOnly) acknowledge(); }}>
	<header><img class="welcome-mark" src={illustrationURL} width="72" height="72" alt="" aria-hidden="true" decoding="async" /><h3 id={titleId}>{reviewOnly ? "群公告" : "落座前，先读一封小笺"}</h3>{#if !reviewOnly}<p>欢迎来到听雨茶室</p>{/if}</header>
	<div class="notice-content" tabindex="0" role="region" aria-label="群公告内容"><ChatAnnouncementCard {paragraphs} /></div>
	<footer>
		{#if reviewOnly}<button type="button" onclick={acknowledge}>关闭</button>
		{:else}<p>{seconds > 0 ? "请花 3 秒读一读，再开始聊天吧。" : "谢谢你的阅读，很高兴在这里遇见你。"}</p><button type="button" disabled={seconds > 0} onclick={acknowledge}>{seconds > 0 ? `请阅读 ${seconds}s` : "我已知晓"}</button>{/if}
	</footer>
</dialog>

<style>
	.announcement-dialog { --notice-ink: #465570; --notice-muted: #7a7d91; box-sizing: border-box; width: min(440px, calc(100vw - 32px)); max-width: none; max-height: calc(100dvh - 32px); margin: auto; padding: 24px; overflow-y: auto; border: 1px solid #eddfedc9; border-radius: 28px; outline: none; background: linear-gradient(150deg, #fff7fb, var(--card-bg) 65%); color: var(--notice-ink); box-shadow: 0 24px 80px #283b5a38; }
	.announcement-dialog::backdrop { background: #27334e66; backdrop-filter: blur(6px); }
	header { text-align: center; margin-bottom: 20px; }
	.welcome-mark { display: block; width: 72px; height: 72px; margin: 0 auto 10px; object-fit: contain; filter: drop-shadow(0 3px 5px #b3a3c41a); }
	h3 { margin: 0; font-size: 19px; font-weight: 650; line-height: 1.6; }
	header p, footer p { margin: 5px 0 0; font-size: 12px; line-height: 1.8; color: var(--notice-muted); }
	.notice-content { max-height: min(42dvh, 340px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; border-radius: 16px; }
	footer { margin-top: 18px; text-align: center; }
	footer p { font-size: 11px; margin-bottom: 12px; }
	button { display: block; width: 100%; min-height: 44px; padding: 11px 18px; border: 1px solid #b8c7e480; border-radius: 999px; background: linear-gradient(135deg, #dee9fbc4, #eee4f3a3); color: #5575a4; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; box-shadow: inset 0 1px 0 #ffffffc9, 0 3px 12px #8298bc10; transition: background .18s, box-shadow .18s, transform .18s; }
	button:enabled:hover { background: linear-gradient(135deg, #d0e1fad9, #e8daf1cc); box-shadow: inset 0 1px 0 #fff, 0 5px 16px #8298bc24; }
	button:enabled:active { transform: scale(.98); }
	button:disabled { opacity: .55; cursor: not-allowed; }
	button:focus-visible, .notice-content:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	:global(.dark) .announcement-dialog { --notice-ink: #dedcec; --notice-muted: #aaa8ba; border-color: #c6b4dd40; background: linear-gradient(150deg, #302d42, var(--card-bg) 65%); }
	:global(.dark) .welcome-mark { filter: drop-shadow(0 3px 6px #15152b33); }
	:global(.dark) button { background: linear-gradient(135deg, #5878a34d, #b29bca24); border-color: #c6b4dd40; color: #c3d6f0; box-shadow: inset 0 1px 0 #ffffff15; }
	:global(.dark) button:enabled:hover { background: #7b8fbb40; }
	@media (max-width: 520px) { .announcement-dialog { padding: 20px; border-radius: 24px; } h3 { font-size: 18px; } }
	@media (prefers-reduced-motion: reduce) { button { transition: none; } }
</style>
