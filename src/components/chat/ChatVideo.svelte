<script lang="ts">
	import { onMount } from "svelte";
	import Icon from "@/components/common/Icon.svelte";
	import { chatFileSize } from "@/utils/chat-files";
	import type { ChatMessage } from "@/types/chat";
	let { file }: { file: NonNullable<ChatMessage["file"]> } = $props();
	let video: HTMLVideoElement;
	let card: HTMLDivElement;
	let reservedHeight = $state<number>();
	let fullscreen = $state(false);
	let overlay = $state(false);
	let coverFailed = $state(false);
	const ratio = $derived(file.videoWidth && file.videoHeight ? file.videoWidth / file.videoHeight : 16 / 9);
	const cardWidth = $derived(Math.min(302, Math.max(200, Math.round(360 * ratio))));
	$effect(() => { file.videoPoster; coverFailed = false; });
	onMount(() => {
		const sync = () => { fullscreen = document.fullscreenElement === card; if (!fullscreen) reservedHeight = undefined; };
		document.addEventListener("fullscreenchange", sync);
		return () => document.removeEventListener("fullscreenchange", sync);
	});
	function closeOverlay() {
		card.hidePopover?.();
		card.removeAttribute("popover");
		overlay = false;
		reservedHeight = undefined;
	}
	async function toggleFullscreen() {
		if (overlay) { closeOverlay(); return; }
		if (fullscreen) { await document.exitFullscreen().catch(() => {}); return; }
		reservedHeight = card.getBoundingClientRect().height;
		try {
			if (card.requestFullscreen) { await card.requestFullscreen(); return; }
		} catch { /* Embedded browsers may disallow the Fullscreen API. */ }
		try {
			if (card.showPopover) { card.setAttribute("popover", "manual"); card.showPopover(); }
		} catch { card.removeAttribute("popover"); }
		overlay = true;
	}
	let playing = $state(false);
	let started = $state(false);
	let current = $state(0);
	let duration = $state(0);
	let muted = $state(false);
	let failed = $state(false);
	const time = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
	async function toggle() {
		if (playing) { video.pause(); return; }
		try { failed = false; await video.play(); }
		catch { failed = true; }
	}
	function refresh() {
		current = video.currentTime;
		duration = Number.isFinite(video.duration) ? video.duration : 0;
	}
</script>

<svelte:window onkeydown={(event) => { if (overlay && event.key === "Escape") closeOverlay(); }} />
<div class="clip-slot" style:--clip-width={`${cardWidth}px`} style:--video-ratio={ratio} style:min-height={reservedHeight ? `${reservedHeight}px` : undefined}>
<div class="clip" class:expanded={overlay} bind:this={card}>
	<div class="frame" class:started>
		<video bind:this={video} src={`${file.url}?play=1`} playsinline preload="none" aria-label={file.name}
			onplay={() => { playing = true; }} onplaying={() => { started = true; }} onpause={() => { playing = false; }} onended={() => { playing = false; }}
			ontimeupdate={refresh} ondurationchange={refresh} onvolumechange={() => { muted = video.muted; }} onerror={() => { failed = true; }}>
			<track kind="captions" />
		</video>
		{#if !started}<div class="preview">
			{#if file.videoPoster && !coverFailed}<img class="poster" src={file.videoPoster} alt="" loading="lazy" decoding="async" onerror={() => { coverFailed = true; }} />{/if}
			<span class="film"><Icon icon="mingcute:film-line" /></span>
			<button class="start" type="button" aria-label="播放视频" onclick={toggle}><Icon icon="mingcute:play-fill" /></button>
		</div>{/if}
	</div>
	<div class="controls">
		<button type="button" aria-label={playing ? "暂停视频" : "播放视频片段"} onclick={toggle}><Icon icon={playing ? "mingcute:pause-fill" : "mingcute:play-fill"} /></button>
		<div class="seek" style:--progress={`${duration ? (current / duration) * 100 : 0}%`}><input type="range" min="0" max={duration || 1} step=".1" value={current} disabled={!duration} aria-label="视频播放进度" oninput={(event) => { video.currentTime = Number(event.currentTarget.value); refresh(); }} /></div>
		<small>{time(current)}{duration ? ` / ${time(duration)}` : ""}</small>
		<button type="button" aria-label={muted ? "打开视频声音" : "视频静音"} onclick={() => { video.muted = !video.muted; }}><Icon icon={muted ? "mingcute:volume-mute-line" : "mingcute:volume-line"} /></button>
		<button type="button" aria-label={fullscreen || overlay ? "退出全屏" : "全屏播放"} title={fullscreen || overlay ? "退出全屏" : "全屏播放"} onclick={toggleFullscreen}>
			<span class="fullscreen-icon" class:exit={fullscreen || overlay} aria-hidden="true"><i></i><i></i><i></i><i></i></span>
		</button>
	</div>
	<a class="file-info" href={file.url} download={file.name} aria-label={`下载 ${file.name}`}><strong>{file.name}</strong>{#if file.size !== null}<small>{chatFileSize(file.size)}</small>{/if}<Icon icon="mingcute:download-2-line" /></a>
	{#if failed}<p class="error" role="status">这段视频暂时无法播放，可以下载查看。</p>{/if}
</div>
</div>

<style>
	.clip-slot { width: var(--clip-width); max-width: 100%; }
	.clip { box-sizing: border-box; width: 100%; overflow: hidden; border: 1px solid var(--tea-line); border-radius: 15px; background: var(--card-bg); color: var(--tea-accent); }
	.frame { position: relative; width: min(100%, calc(360px * var(--video-ratio))); margin-inline: auto; aspect-ratio: var(--video-ratio); background: var(--tea-soft); }
	video { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; background: #172132; }
	.frame:not(.started) video { visibility: hidden; }
	.preview { position: absolute; inset: 0; display: grid; place-items: center; background: radial-gradient(ellipse at 72% 0%, color-mix(in srgb, #dab4d1 42%, var(--card-bg)), transparent 66%), linear-gradient(130deg, var(--tea-soft), color-mix(in srgb, var(--primary) 19%, var(--card-bg))); }
	.poster { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: contain; }
	.start { position: relative; }
	.film { position: absolute; top: 9px; left: 10px; display: grid; place-items: center; width: 28px; height: 28px; border: 1px solid var(--tea-line); border-radius: 9px; background: var(--card-bg); font-size: 15px; }
	.start, .controls button { display: grid; place-items: center; border-radius: 50%; background: var(--tea-soft); }
	.start { width: 52px; height: 52px; background: var(--card-bg); border: 1px solid var(--tea-line); box-shadow: 0 5px 14px #42668d27; font-size: 22px; }
	.controls { display: flex; align-items: center; gap: 7px; padding: 6px 9px; }
	.controls button { width: 27px; height: 27px; flex: none; }
	.seek { flex: 1; min-width: 0; height: 6px; border-radius: 999px; background: linear-gradient(to right, var(--primary) var(--progress), var(--tea-soft) var(--progress)); }
	.seek input { display: block; width: 100%; height: 12px; margin: -3px 0 0; opacity: 0; cursor: pointer; }
	.seek:focus-within { outline: 2px solid var(--primary); outline-offset: 3px; }
	.file-info { display: flex; align-items: center; gap: 7px; padding: 7px 9px; border-top: 1px solid var(--tea-line); font-size: 11px; }
	.file-info strong { flex: 1; color: var(--tea-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	small { flex: none; color: var(--tea-muted); font-size: 10px; }
	button:hover, .file-info:hover { background: var(--tea-soft); }
	button:focus-visible, a:focus-visible { outline: 2px solid var(--primary); outline-offset: -2px; }
	.error { padding: 6px 9px; font-size: 11px; }
	.fullscreen-icon { display: grid; width: 13px; height: 13px; grid-template: repeat(2, 4px) / repeat(2, 4px); place-content: space-between; }
	.fullscreen-icon i { border: solid currentColor; border-width: 1.5px 0 0 1.5px; }
	.fullscreen-icon i:nth-child(2) { transform: rotate(90deg); }
	.fullscreen-icon i:nth-child(3) { transform: rotate(-90deg); }
	.fullscreen-icon i:nth-child(4) { transform: rotate(180deg); }
	.fullscreen-icon.exit { rotate: 180deg; scale: .8; gap: 0; place-content: center; }
	.clip:fullscreen, .clip.expanded { display: flex; flex-direction: column; width: 100%; height: 100%; max-width: none; max-height: none; padding: 0; border: 0; border-radius: 0; background: var(--card-bg, #182433); }
	.clip.expanded { position: fixed; z-index: 160; inset: 0; width: 100dvw; height: 100dvh; margin: 0; }
	.clip:is(:fullscreen, .expanded) .frame { flex: 1 1 0; min-height: 0; width: 100%; aspect-ratio: auto; }
	.clip:is(:fullscreen, .expanded) .controls { padding: 8px max(12px, env(safe-area-inset-right)); }
	.clip:is(:fullscreen, .expanded) .file-info { padding-bottom: max(7px, env(safe-area-inset-bottom)); }
</style>
