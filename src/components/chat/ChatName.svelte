<script lang="ts">
	import type { ChatUser } from "@/types/chat";
	import { chatIdentityTone, openChatProfile } from "@/utils/chat-profile";
	let { person, interactive = true, plain = false }: { person: ChatUser; interactive?: boolean; plain?: boolean } = $props();
	const tone = $derived(plain ? "default" : chatIdentityTone(person));
</script>

<span class="chat-name" class:recommended={tone === "recommended"} class:owner={tone === "owner"} data-chat-identity={tone}>
	{#if interactive}<button class="name-content" type="button" aria-haspopup="dialog" aria-label={`查看 ${person.nick} 的资料`} title="查看茶友资料" onclick={() => openChatProfile(person.id)}>{person.nick}</button>{:else}<span class="name-content">{person.nick}</span>{/if}
</span>

<style>
	.chat-name { display: inline-flex; max-width: 100%; min-width: 0; vertical-align: middle; color: inherit; line-height: inherit; }
	.name-content { position: relative; z-index: 1; display: block; max-width: 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: inherit; font: inherit; line-height: inherit; }
	button.name-content { border: 0; border-radius: inherit; padding: 0; background: transparent; text-align: inherit; cursor: pointer; }
	button.name-content:focus-visible { outline: 2px solid currentColor; outline-offset: 3px; border-radius: 4px; }
	.chat-name.recommended, .chat-name.owner { position: relative; isolation: isolate; padding: 2px 9px; border: 1px solid var(--name-border); border-radius: 999px; overflow: hidden; font-weight: 650; letter-spacing: .04em; background: linear-gradient(135deg, var(--name-surface), var(--name-tint)); box-shadow: 0 2px 7px var(--name-shadow); transition: border-color .22s, box-shadow .22s; }
	.chat-name.recommended { --name-border: #c9ad733d; --name-surface: #fffef9db; --name-tint: #f5ead44d; --name-shadow: #a68a4c12; --name-ink: linear-gradient(115deg, #6d5127, #977039 42%, #735324 70%, #8a642b); color: #805e2d; }
	.chat-name.owner { --name-border: #85aacc3d; --name-surface: #fbfeffdb; --name-tint: #dcebf44d; --name-shadow: #6086a512; --name-ink: linear-gradient(115deg, #345c79, #477d9c 42%, #355e7e 70%, #49718e); color: #426b88; }
	.chat-name.recommended::after, .chat-name.owner::after { content: ""; position: absolute; inset: 0; z-index: 0; pointer-events: none; background: linear-gradient(110deg, transparent 25%, #ffffffb3 48%, transparent 72%); transform: translateX(-125%); transition: transform .65s cubic-bezier(.2,.65,.3,1); }
	@supports (background-clip: text) { .chat-name.recommended .name-content, .chat-name.owner .name-content { background: var(--name-ink); background-clip: text; -webkit-text-fill-color: transparent; } }
	@media (hover: hover) and (pointer: fine) { .chat-name.recommended:has(button):hover, .chat-name.owner:has(button):hover { border-color: color-mix(in srgb, currentColor 26%, transparent); box-shadow: 0 3px 10px var(--name-shadow); } .chat-name.recommended:has(button):hover::after, .chat-name.owner:has(button):hover::after { transform: translateX(125%); } }
	.chat-name.recommended:has(button.name-content:active), .chat-name.owner:has(button.name-content:active) { box-shadow: inset 0 1px 4px var(--name-shadow); }
	.chat-name.recommended:has(button:focus-visible), .chat-name.owner:has(button:focus-visible) { outline: 2px solid currentColor; outline-offset: 3px; }
	.chat-name.recommended button:focus-visible, .chat-name.owner button:focus-visible { outline: none; }
	:global(.dark) .chat-name.recommended { --name-border: #c7a46847; --name-surface: #54472c38; --name-tint: #b8965621; --name-shadow: #0000001f; --name-ink: linear-gradient(115deg, #ead6ad, #f8e9c7 42%, #d8b87e 70%, #efdab1); color: #e5c995; }
	:global(.dark) .chat-name.owner { --name-border: #8db4d147; --name-surface: #344d6538; --name-tint: #7caaca21; --name-shadow: #0000001f; --name-ink: linear-gradient(115deg, #bdd8e9, #e5f4ff 42%, #a0c8df 70%, #c8e2f2); color: #c2ddeb; }
	:global(.dark) .chat-name.recommended::after, :global(.dark) .chat-name.owner::after { opacity: .2; }
	@media (prefers-reduced-motion: reduce) { .chat-name.recommended, .chat-name.owner { transition: none; } .chat-name.recommended::after, .chat-name.owner::after { display: none; } }
</style>
