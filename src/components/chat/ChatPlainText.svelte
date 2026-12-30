<script lang="ts">
	import { onMount } from "svelte";
	import type { ChatEmoji } from "@/utils/chat-emojis";
	import { displayChatMention, isChatMentionToken, splitChatInlineText } from "@/utils/chat-mentions";
	import { setupEmojiMessagePreview } from "@/utils/emoji-message-preview";
	import ChatEmojiView from "./ChatEmoji.svelte";
	import ChatMention from "./ChatMention.svelte";
	let { text, emojis, interactive = true, mentionAll = false, mentionLabels = [] }: { text: string; emojis: Map<string, ChatEmoji>; interactive?: boolean; mentionAll?: boolean; mentionLabels?: readonly string[] } = $props();
	const parts = $derived(splitChatInlineText(text, mentionLabels));
	let root: HTMLSpanElement;
	onMount(() => setupEmojiMessagePreview(root, {
		selector: "button[data-chat-emoji-token]",
		resolve: (element) => { const emoji = emojis.get(element.dataset.chatEmojiToken || ""); return emoji ? { label: emoji.label, src: emoji.url, lottie: emoji.lottie } : null; },
	}));
</script>
<span bind:this={root}>{#each parts as part, index}
	{#if emojis.has(part)}
		{#if interactive}<button type="button" class="emoji-message-trigger" data-chat-emoji-token={part} aria-label={`${emojis.get(part)!.label}，单击或按 Enter 放大查看`} aria-haspopup="dialog" title="单击放大查看"><ChatEmojiView emoji={emojis.get(part)!} large={text.trim() === part} /></button>
		{:else}<ChatEmojiView emoji={emojis.get(part)!} />{/if}
	{:else if interactive && index % 2 === 1 && isChatMentionToken(part, mentionAll, mentionLabels)}
		<ChatMention label={displayChatMention(part)} />
	{:else}{part}{/if}
{/each}</span>
