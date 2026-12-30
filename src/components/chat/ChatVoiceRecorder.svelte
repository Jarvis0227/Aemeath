<script lang="ts">
	import { onMount } from "svelte";
	import ChatVoice from "./ChatVoice.svelte";
	let { onclose, onrecorded }: { onclose: () => void; onrecorded: (blob: Blob, durationMs: number) => void } = $props();
	let dialog: HTMLDialogElement;
	let phase = $state<"idle" | "requesting" | "recording" | "ready">("idle");
	let elapsed = $state(0), error = $state(""), preview = $state("");
	let recorder: MediaRecorder | undefined, stream: MediaStream | undefined, timer: ReturnType<typeof setInterval> | undefined;
	let blob: Blob | undefined, startedAt = 0, disposed = false;
	const durationLabel = $derived(`${Math.floor(elapsed / 60000)}:${Math.floor(elapsed / 1000 % 60).toString().padStart(2, "0")}`);
	function release() { clearInterval(timer); stream?.getTracks().forEach((track) => track.stop()); stream = undefined; }
	function stop() { if (recorder?.state === "recording") recorder.stop(); clearInterval(timer); }
	async function start() {
		if (phase === "requesting" || phase === "recording") return;
		error = "";
		if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") { error = "当前浏览器无法录音，请使用支持录音的浏览器并通过 HTTPS 访问"; return; }
		if (preview) URL.revokeObjectURL(preview); preview = ""; blob = undefined; phase = "requesting";
		try {
			const acquired = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
			if (disposed) { acquired.getTracks().forEach((track) => track.stop()); return; }
			stream = acquired;
			const mimeType = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"].find((type) => MediaRecorder.isTypeSupported(type));
			if (!mimeType) throw new Error("当前浏览器不支持可发送的录音格式");
			recorder = new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 48000 });
			const chunks: Blob[] = []; let bytes = 0;
			recorder.ondataavailable = (event) => { if (event.data.size) { chunks.push(event.data); bytes += event.data.size; if (bytes > 1024 * 1024) { error = "语音过大，请录制较短的一段"; stop(); } } };
			recorder.onerror = () => { error = "录音中断，请重试"; stop(); release(); phase = "idle"; };
			recorder.onstop = () => {
				const length = Math.min(60000, Date.now() - startedAt); release();
				if (disposed) return;
				if (error || length < 300) { phase = "idle"; error ||= "语音太短，请再说一句"; return; }
				blob = new Blob(chunks, { type: mimeType }); elapsed = length; preview = URL.createObjectURL(blob); phase = "ready";
			};
			recorder.start(500); startedAt = Date.now(); elapsed = 0; phase = "recording";
			timer = setInterval(() => { elapsed = Date.now() - startedAt; if (elapsed >= 59500) stop(); }, 100);
		} catch (cause) { release(); phase = "idle"; error = cause instanceof DOMException && cause.name === "NotAllowedError" ? "麦克风权限未开启，请允许录音后重试" : (cause as Error).message || "无法使用麦克风"; }
	}
	function accept() { if (!blob || phase !== "ready") return; onrecorded(blob, elapsed); dialog.close(); }
	onMount(() => {
		dialog.showModal();
		const visibility = () => { if (document.visibilityState === "hidden" && phase === "recording") stop(); };
		document.addEventListener("visibilitychange", visibility);
		return () => { disposed = true; stop(); release(); if (preview) URL.revokeObjectURL(preview); document.removeEventListener("visibilitychange", visibility); dialog.close(); };
	});
</script>
<dialog bind:this={dialog} class="voice-recorder" aria-labelledby="voice-record-title" onclose={onclose}>
	<header><div><h2 id="voice-record-title">留一段声音</h2><p>最长 60 秒，录完可以先试听。</p></div><button type="button" class="close" aria-label="关闭录音" onclick={() => dialog.close()}>×</button></header>
	<div class="record-body"><div class="record-time" class:recording={phase === "recording"}>{durationLabel}</div>{#if phase === "ready"}<ChatVoice url={preview} durationMs={elapsed} />{:else}<p>{phase === "recording" ? "正在录音，点击结束后试听" : phase === "requesting" ? "正在等待麦克风权限…" : "点击开始后，浏览器会请求麦克风权限"}</p>{/if}</div>
	{#if error}<p class="record-error" role="alert">{error}</p>{/if}
	<footer>{#if phase === "recording"}<button type="button" class="primary" onclick={stop}>结束录音</button>{:else}<button type="button" disabled={phase === "requesting"} onclick={() => void start()}>{phase === "ready" ? "重新录制" : "开始录音"}</button>{/if}{#if phase === "ready"}<button type="button" class="primary" onclick={accept}>加入待发送</button>{/if}</footer>
</dialog>
<style>
	.voice-recorder { position: fixed; inset: 0; margin: auto; width: min(420px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); overflow-y: auto; padding: 22px; border: 1px solid var(--line-divider); border-radius: 22px; background: var(--card-bg); color: var(--deep-text); box-shadow: 0 20px 80px #293e5b33; }.voice-recorder::backdrop { background: #27334e66; backdrop-filter: blur(4px); }header { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; }h2 { font-size: 18px; font-weight: 700; }header p, .record-body p { margin-top: 7px; font-size: 12px; color: var(--content-meta); }.close { font-size: 24px; min-width: 32px; min-height: 32px; cursor: pointer; }
	.record-body { display: flex; flex-direction: column; align-items: center; gap: 15px; padding: 26px 0; }.record-time { font: 32px/1.4 var(--font-active-sans); color: var(--primary); }.recording { color: #c77086; }.recording::before { content: "●"; margin-right: 10px; font-size: 12px; vertical-align: middle; }.record-error { font-size: 12px; color: #bc536d; }footer { display: flex; justify-content: flex-end; gap: 10px; }footer button { min-height: 40px; padding: 8px 15px; border-radius: 12px; border: 1px solid var(--line-divider); font-size: 12px; cursor: pointer; }footer .primary { background: var(--primary); color: #fff; border-color: transparent; }button:disabled { opacity: .5; cursor: not-allowed; }button:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
</style>
