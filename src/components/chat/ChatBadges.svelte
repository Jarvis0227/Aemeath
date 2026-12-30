<script lang="ts">
	import type { ChatUser } from "@/types/chat";
	import { chatIdentityTone, chatPrimaryLabel } from "@/utils/chat-profile";
	import { chatSourceLabel } from "@/utils/chat-source";
	let { person, compact = false }: { person: ChatUser; compact?: boolean } = $props();
	const primary = $derived(chatPrimaryLabel(person));
	const tone = $derived(chatIdentityTone(person));
	const source = $derived(person.source?.siteUrl ? person.source.siteName : chatSourceLabel(person.source?.siteName));
</script>
{#if person.source && source}<span class="badge origin" title={`${person.source.userId} · Matrix 联邦`}>来自 {source}</span>{/if}
<span class="chat-badges" class:compact><span class="badge" class:owner={tone === "owner"} class:friend={tone === "recommended"}>{#if tone === "recommended"}<svg width="10" height="10" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" aria-hidden="true"><path d="m8 1.5 2 4.1 4.5.7-3.3 3.2.8 4.5-4-2.1-4 2.1.8-4.5-3.3-3.2 4.5-.7L8 1.5Z" /></svg>{/if}{primary}</span>{#each person.extraLabels ?? [] as label}<span class="badge extra">{label}</span>{/each}</span>
<style>
	.chat-badges { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 4px; max-width: 100%; vertical-align: middle; }
	.badge { display: inline-block; padding: 1px 5px; border-radius: 5px; background: #8c9bb010; color: #7a8190; font-size: 10px; font-weight: 400; line-height: 1.6; white-space: nowrap; }
	.badge.owner, .badge.friend { display: inline-flex; align-items: center; gap: 3px; border: 1px solid; border-radius: 999px; font-weight: 600; box-shadow: inset 0 1px 0 #ffffffb3; }
	.badge.owner { border-color: #73c9e780; background: linear-gradient(112deg, #eefaff, #d9f4ffcc); color: #08749e; }
	.badge.friend { border-color: #eabe5899; background: linear-gradient(112deg, #fff9df, #fff0b8d9); color: #956100; }
	.badge > svg { flex-shrink: 0; }
	.badge.extra { background: #dfa3c419; color: #ab7096; }
	.badge.origin { max-width: 15em; overflow-wrap: anywhere; white-space: normal; color: #47758c; background: #8bc1d51a; }
	.compact { gap: 3px; }
	.compact .badge { padding: 0 3px; font-size: 10px; line-height: 1.5; }
	:global(.dark) .badge { color: #b1b1c2; background: #d4def014; }
	:global(.dark) .badge.owner { color: #8bd8f2; background: #67bce41f; border-color: #69b8dc59; box-shadow: inset 0 1px 0 #d8f5ff12; }
	:global(.dark) .badge.friend { color: #f1c76d; background: #e9bd481c; border-color: #d3a94266; box-shadow: inset 0 1px 0 #ffe8ac12; }
	:global(.dark) .badge.extra { color: #e0acd1; }
	:global(.dark) .badge.origin { color: #a5d2e4; }
</style>
