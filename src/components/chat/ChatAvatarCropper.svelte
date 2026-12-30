<script lang="ts">
	import { onMount } from "svelte";
	let { file, onsave, oncancel }: { file: File; onsave: (blob: Blob) => void; oncancel: () => void } = $props();
	let dialog: HTMLDialogElement; let canvas: HTMLCanvasElement;
	let bitmap: ImageBitmap | undefined;
	let ready = $state(false); let error = $state(""); let saving = $state(false);
	let zoom = $state(1); let horizontal = $state(0); let vertical = $state(0);
	let pointer: { id: number; x: number; y: number } | undefined;
	let alive = true;
	function draw() {
		if (!bitmap || !canvas) return;
		const context = canvas.getContext("2d"); if (!context) return;
		const scale = Math.max(280 / bitmap.width, 280 / bitmap.height) * zoom;
		const width = bitmap.width * scale, height = bitmap.height * scale;
		context.clearRect(0, 0, 280, 280);
		context.drawImage(bitmap, (280 - width) / 2 + Math.max(0, width - 280) / 2 * horizontal / 100, (280 - height) / 2 + Math.max(0, height - 280) / 2 * vertical / 100, width, height);
	}
	function move(event: PointerEvent) {
		if (!pointer || pointer.id !== event.pointerId || !bitmap) return;
		const scale = Math.max(280 / bitmap.width, 280 / bitmap.height) * zoom;
		const ratio = 280 / canvas.getBoundingClientRect().width;
		const x = (bitmap.width * scale - 280) / 2, y = (bitmap.height * scale - 280) / 2;
		if (x > 0) horizontal = Math.max(-100, Math.min(100, horizontal + (event.clientX - pointer.x) * ratio / x * 100));
		if (y > 0) vertical = Math.max(-100, Math.min(100, vertical + (event.clientY - pointer.y) * ratio / y * 100));
		pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }; draw();
	}
	async function save() {
		saving = true; error = "";
		try {
			const output = document.createElement("canvas"); output.width = output.height = 256;
			const context = output.getContext("2d"); if (!context) throw new Error("当前浏览器无法处理图片");
			context.drawImage(canvas, 0, 0, 256, 256);
			for (const quality of [0.78, 0.62, 0.45]) {
				const blob = await new Promise<Blob | null>((resolve) => output.toBlob(resolve, "image/webp", quality));
				if (!blob || blob.type !== "image/webp") throw new Error("当前浏览器不支持 WebP");
				if (blob.size <= 128 * 1024) { onsave(blob); return; }
			}
			throw new Error("头像压缩后仍过大，请换一张图片");
		} catch (cause) { error = (cause as Error).message; saving = false; }
	}
	onMount(() => {
		dialog.showModal();
		void (async () => {
			try {
				if (!file.type.startsWith("image/") || file.type === "image/svg+xml" || file.size > 10 * 1024 * 1024) throw new Error("请选择 10 MB 以内的图片");
				const value = await createImageBitmap(file);
				if (!alive) { value.close(); return; }
				if (value.width * value.height > 25000000) { value.close(); throw new Error("请选择 2500 万像素以内的图片"); }
				bitmap = value; ready = true; draw();
			} catch (cause) { if (alive) error = (cause as Error).message; }
		})();
		return () => { alive = false; bitmap?.close(); dialog.close(); };
	});
</script>
<dialog bind:this={dialog} class="cropper" aria-labelledby="chat-avatar-crop-title" oncancel={(event) => { event.preventDefault(); if (!saving) oncancel(); }}>
	<h3 id="chat-avatar-crop-title">调整头像</h3><p>拖动图片或调整滑块，选好喜欢的区域。</p>
	<div class="crop-stage"><canvas bind:this={canvas} width="280" height="280" aria-label="头像裁剪预览" onpointerdown={(event) => { if (ready && !saving) { canvas.setPointerCapture(event.pointerId); pointer = { id: event.pointerId, x: event.clientX, y: event.clientY }; } }} onpointermove={move} onpointerup={() => pointer = undefined} onpointercancel={() => pointer = undefined}></canvas></div>
	<fieldset disabled={!ready || saving}><label>缩放<input type="range" min="1" max="4" step="0.01" bind:value={zoom} oninput={(event) => { zoom = Number(event.currentTarget.value); draw(); }} /></label><label>水平位置<input type="range" min="-100" max="100" step="1" bind:value={horizontal} oninput={(event) => { horizontal = Number(event.currentTarget.value); draw(); }} /></label><label>垂直位置<input type="range" min="-100" max="100" step="1" bind:value={vertical} oninput={(event) => { vertical = Number(event.currentTarget.value); draw(); }} /></label></fieldset>
	{#if error}<p class="error" role="alert">{error}</p>{/if}
	<div class="actions"><button type="button" disabled={saving} onclick={oncancel}>取消</button><button type="button" class="primary" disabled={!ready || saving} onclick={() => void save()}>{saving ? "正在处理…" : "使用这张头像"}</button></div>
</dialog>
<style>
	.cropper { width: min(380px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); padding: 24px; margin: auto; border: 2px solid #ffffffe6; border-radius: 24px; background: var(--card-bg); color: var(--deep-text, #465570); box-shadow: 0 24px 80px #283b5a38; overflow-y: auto; }
	.cropper::backdrop { background: #27334e80; backdrop-filter: blur(5px); }h3 { margin: 0; font-size: 19px; }p { font-size: 11px; line-height: 1.8; color: var(--content-meta, #808397); margin: 6px 0 16px; }
	.crop-stage { position: relative; width: min(280px, 100%); aspect-ratio: 1; margin-inline: auto; overflow: hidden; border-radius: 16px; background: #eaf0f7; }.crop-stage::after { content: ""; position: absolute; inset: 0; border: 2px solid #ffffffd9; border-radius: 50%; box-shadow: 0 0 0 120px #24314940; pointer-events: none; }
	canvas { display: block; width: 100%; height: auto; cursor: grab; touch-action: none; }canvas:active { cursor: grabbing; }fieldset { min-width: 0; padding: 0; border: 0; margin: 16px 0; }label { display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 12px; margin-bottom: 10px; }input { width: 65%; accent-color: var(--primary); }
	.actions { display: flex; justify-content: flex-end; gap: 8px; }button { cursor: pointer; min-height: 40px; padding: 9px 14px; border-radius: 999px; font-size: 12px; color: inherit; background: #b5c5e21c; }.primary { background: #dcecff; color: #456e9d; }button:disabled { opacity: .5; cursor: not-allowed; }.error { color: #bc536d; }button:focus-visible, input:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	:global(.dark) .cropper { border-color: #c6d5ef35; }:global(.dark) .primary { background: #3b547a; color: #d2e5ff; }
</style>
