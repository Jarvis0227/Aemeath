<script lang="ts">
	import type { ChatMessage } from "@/types/chat";
	import { chatFileSize } from "@/utils/chat-files";
	import Icon from "@/components/common/Icon.svelte";
	import ChatVideo from "./ChatVideo.svelte";
	let { file }: { file: NonNullable<ChatMessage["file"]> } = $props();
</script>

{#if file.videoType}
	<ChatVideo {file} />
{:else}
<a class="file" href={file.url} download={file.name} aria-label={`下载 ${file.name}`}>
	<span class="file-icon"><Icon icon="mingcute:file-line" /></span>
	<span class="file-details"><strong>{file.name}</strong>{#if file.size !== null}<small>{chatFileSize(file.size)}</small>{/if}</span>
	<span class="download"><Icon icon="mingcute:download-2-line" /></span>
</a>
{/if}

<style>
	.file { display: flex; align-items: center; gap: 10px; box-sizing: border-box; width: min(100%, 360px); min-width: min(200px, 100%); border: 1px solid var(--tea-line); border-radius: 12px; padding: 9px; color: var(--tea-text); text-decoration: none; }
	.file:hover { border-color: var(--tea-accent); background: var(--tea-soft); }
	.file:focus-visible { outline: 2px solid var(--tea-accent); outline-offset: 2px; }
	.file-icon { display: grid; place-items: center; flex: 0 0 34px; height: 34px; border-radius: 8px; color: var(--tea-accent); background: var(--tea-soft); font-size: 20px; }
	.file-details { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.file-details strong, small { display: block; line-height: 1.4; }
	small, .download { color: var(--tea-muted); }
	.download { flex: none; padding-inline: 4px; font-size: 17px; }
</style>
