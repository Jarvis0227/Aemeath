<script lang="ts">
	import { onMount } from "svelte";
	let { url, durationMs, waveform = [] }: { url: string; durationMs: number; waveform?: number[] } = $props();
	let audio: HTMLAudioElement;
	let playing = $state(false), current = $state(0), speed = $state(1), error = $state("");
	const seconds = $derived(Math.max(.3, durationMs / 1000));
	const bars = $derived(waveform.length ? waveform : Array.from({ length: 32 }, (_, index) => 12 + (index * 17 % 54)));
	const time = (value: number) => `${Math.floor(value / 60)}:${Math.floor(value % 60).toString().padStart(2, "0")}`;
	function started() { for (const player of document.querySelectorAll("audio")) if (player !== audio) player.pause(); playing = true; error = ""; }
	async function toggle() { if (playing) audio.pause(); else try { await audio.play(); } catch { error = "暂时无法播放，点击重试"; } }
	function seek(value: number) { audio.currentTime = Math.min(value, Number.isFinite(audio.duration) ? audio.duration : seconds); current = audio.currentTime; }
	function rate() { speed = speed === 1 ? 1.5 : speed === 1.5 ? 2 : 1; audio.playbackRate = speed; }
	onMount(() => () => audio?.pause());
</script>
<div class="voice-message">
	<audio bind:this={audio} src={url} preload="none" onplay={started} onpause={() => playing = false} onended={() => playing = false} ontimeupdate={() => current = audio.currentTime} onerror={() => { playing = false; error = "语音暂时无法加载，点击重试"; }}></audio>
	<button type="button" class="voice-play" aria-label={playing ? "暂停语音" : "播放语音"} onclick={toggle}><svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">{#if playing}<path fill="currentColor" d="M7 5h3v14H7zm7 0h3v14h-3z" />{:else}<path fill="currentColor" d="m8 4 13 8-13 8z" />{/if}</svg></button>
	<div class="voice-track"><div class="wave" aria-hidden="true">{#each bars as height, index}<i class:played={index / bars.length <= current / seconds} style:height={`${Math.max(10, Math.min(100, height))}%`}></i>{/each}</div><input aria-label="语音播放进度" type="range" min="0" max={seconds} step="0.1" value={Math.min(current, seconds)} oninput={(event) => seek(Number(event.currentTarget.value))} /><div class="voice-time"><span>{time(playing || current > 0 ? current : seconds)}</span><span>语音</span></div></div>
	<button class="voice-speed" type="button" aria-label={`播放速度 ${speed} 倍，点击切换`} onclick={rate}>{speed}×</button>
</div>
{#if error}<p class="voice-error" role="status">{error}</p>{/if}
<style>
	.voice-message { display: flex; align-items: center; gap: 10px; width: 236px; max-width: 100%; min-height: 54px; color: var(--tea-accent, #6389ae); }audio { display: none; }.voice-play { display: grid; place-items: center; width: 34px; height: 34px; flex-shrink: 0; border-radius: 50%; background: color-mix(in srgb, var(--primary) 12%, transparent); cursor: pointer; }
	.voice-track { position: relative; flex: 1; min-width: 0; padding-top: 3px; }.wave { display: flex; align-items: center; gap: 2px; height: 24px; }.wave i { flex: 1; min-width: 1px; max-width: 4px; border-radius: 3px; background: currentColor; opacity: .35; }.wave i.played { opacity: .95; }input { position: absolute; top: 0; left: 0; width: 100%; height: 30px; opacity: 0; cursor: pointer; }input:focus-visible + .voice-time { outline: 2px solid var(--primary); outline-offset: 3px; }
	.voice-time { display: flex; justify-content: space-between; font-size: 10px; color: var(--tea-muted, #7d8ba0); }.voice-speed { flex-shrink: 0; min-width: 32px; min-height: 34px; cursor: pointer; font: 10px/1.5 var(--font-active-sans); }button:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }.voice-error { margin-top: 4px; color: #bc536d; font-size: 11px; }
</style>
