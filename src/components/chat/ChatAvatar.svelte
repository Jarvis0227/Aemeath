<script lang="ts">
	import { DEFAULT_COMMENT_AVATAR } from "@/utils/comment-avatars";
	import type { ChatUser } from "@/types/chat";
	import { chatIdentityTone, openChatProfile } from "@/utils/chat-profile";
	let { person, small = false, shaking = false, round = false, linked = false, plain = false, inactive = false, eager = false }: { person: ChatUser; small?: boolean; shaking?: boolean; round?: boolean; linked?: boolean; plain?: boolean; inactive?: boolean; eager?: boolean } = $props();
	let failed = $state(false);
	let loaded = $state(false);
	const tone = $derived(plain ? "default" : chatIdentityTone(person));
	$effect(() => { person.avatar; failed = false; loaded = false; });
</script>
{#snippet avatar()}
<img class="chat-avatar" class:small class:shaking class:awaiting-avatar={!loaded} class:round={round || tone !== "default"} class:recommended={tone === "recommended"} class:owner={tone === "owner"} data-chat-user-id={person.id} data-chat-identity={tone} src={failed ? DEFAULT_COMMENT_AVATAR : person.avatar || DEFAULT_COMMENT_AVATAR} alt={`${person.nick}的头像`} title="右键可以 @ 或拍一拍" width={small ? 36 : 44} height={small ? 36 : 44} loading={eager ? "eager" : "lazy"} decoding="async" onload={() => loaded = true} onerror={() => { loaded = false; failed = true; }} />
{/snippet}
{#if linked}<button class="avatar-profile-link" type="button" inert={inactive} aria-haspopup="dialog" onclick={() => openChatProfile(person.id)} aria-label={`查看 ${person.nick} 的资料`}>{@render avatar()}</button>{:else}{@render avatar()}{/if}
<style>
	.avatar-profile-link { display: inline-flex; flex-shrink: 0; align-self: flex-start; border: 0; padding: 0; border-radius: 13px; background: transparent; cursor: pointer; }
	.avatar-profile-link:focus-visible { outline: 2px solid var(--primary); outline-offset: 3px; }
	.chat-avatar { box-sizing: border-box; width: 44px; height: 44px; flex-shrink: 0; border-radius: 13px; object-fit: cover; background: var(--chat-avatar-surface, var(--tea-soft)); }
	.chat-avatar.small { width: 36px; height: 36px; border-radius: 10px; }
	.chat-avatar.round { border-radius: 50%; border: 1px solid color-mix(in srgb, #e7bdc9 48%, var(--card-bg)); padding: 2px; background: var(--chat-avatar-surface, color-mix(in srgb, var(--card-bg) 85%, transparent)); box-shadow: 0 2px 5px #b4859814; }
	.chat-avatar.round.recommended { border: 2px solid #e9b43e; border-radius: 50%; padding: 2px; background: var(--chat-avatar-surface, #fff8df); box-shadow: inset 0 0 0 1px #f4bb2e26; }
	.chat-avatar.round.owner { border: 2px solid #62c6e8; border-radius: 50%; padding: 2px; background: var(--chat-avatar-surface, #edfbff); box-shadow: inset 0 0 0 1px #1dbde81f; }
	:global(.dark) .chat-avatar.round.recommended { border-color: #ddb35d; background: var(--chat-avatar-surface, #4c412b); box-shadow: inset 0 0 0 1px #e9bd4826; }
	:global(.dark) .chat-avatar.round.owner { border-color: #79c8e9; background: var(--chat-avatar-surface, #293f56); box-shadow: inset 0 0 0 1px #74cdec24; }
	.awaiting-avatar { background-image: url("/assets/comment-default-pig.webp"); background-position: center; background-repeat: no-repeat; background-size: contain; }
	.shaking { animation: avatar-poke .6s ease-in-out; }
	@keyframes avatar-poke { 0%,100% { transform: rotate(0); } 20%,60% { transform: rotate(-10deg); } 40%,80% { transform: rotate(10deg); } }
	@media (prefers-reduced-motion: reduce) { .shaking { animation: none; } }
</style>
