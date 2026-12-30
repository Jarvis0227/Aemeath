<script lang="ts">
	import type { ChatSeat } from "@/types/chat";
	import { chatPresenceLabel } from "@/utils/chat-presence";
	import { chatSourceLabel } from "@/utils/chat-source";
	import ChatAvatar from "./ChatAvatar.svelte";
	import ChatName from "./ChatName.svelte";

	let { person }: { person: ChatSeat } = $props();
	const origin = $derived.by(() => {
		const source = person.source;
		if (!source) return "本站";
		if (source.siteUrl) return source.siteName;
		const site = chatSourceLabel(source.siteName)?.replace(/ 聊天室$/u, "");
		const server = chatSourceLabel(source.server)?.replace(/ 聊天室$/u, "");
		return site || server || source.server;
	});
</script>

<div class="roster-member">
	<ChatAvatar {person} small round linked plain />
	<div class="member-identity">
		<strong title={person.nick}><ChatName {person} plain /></strong>
		<span class="member-site" title={origin}>来自 {origin}</span>
	</div>
	<span class="member-status" class:online={person.online && !person.isBridge} class:away={person.presence === "unavailable" && !person.isBridge}>{chatPresenceLabel(person)}</span>
</div>

<style>
	.roster-member { display: flex; flex: 1; align-items: center; gap: 8px; min-width: 0; }
	.roster-member :global(.chat-avatar.small) { width: 32px; height: 32px; }
	.member-identity { display: flex; flex: 1; flex-direction: column; align-self: flex-start; gap: 2px; min-width: 0; }
	.member-identity strong { font-size: 13px; font-weight: 600; line-height: 1.2; }
	.member-site { overflow: hidden; color: var(--roster-muted); font-size: 10px; line-height: 1.4; text-overflow: ellipsis; white-space: nowrap; }
	.member-status {
		flex-shrink: 0;
		padding: 1px 7px;
		border-radius: 999px;
		background: #e6e9f2;
		color: #515f7a;
		font-size: 10px;
		font-weight: 600;
		line-height: 1.4;
		white-space: nowrap;
	}
	.member-status.online { background: #d4edce; color: #266440; }
	.member-status.away { background: #fbe7b8; color: #7a541d; }
	:global(.dark) .member-status { background: #3b435b; color: #d0d8eb; }
	:global(.dark) .member-status.online { background: #244b39; color: #afdfb6; }
	:global(.dark) .member-status.away { background: #59462a; color: #f5d397; }
</style>
