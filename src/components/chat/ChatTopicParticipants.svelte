<script lang="ts">
	import type { ChatUser } from "@/types/chat";
	import { openChatProfile } from "@/utils/chat-profile";
	import { DEFAULT_COMMENT_AVATAR } from "@/utils/comment-avatars";

	let { people, showCount = true }: { people: ChatUser[]; showCount?: boolean } = $props();
	const id = $props.id();
	const visibleLimit = 3;
	const remaining = $derived(people.slice(visibleLimit));
	let trigger: HTMLButtonElement;
	let panel: HTMLElement;

	function positionPanel(event: ToggleEvent) {
		if (event.newState !== "open") return;
		const rect = trigger.getBoundingClientRect();
		const width = Math.min(240, innerWidth - 16);
		const above = rect.top - 14;
		const below = innerHeight - rect.bottom - 14;
		const openAbove = below < 220 && above > below;
		panel.style.left = `${Math.max(8, Math.min(rect.right - width, innerWidth - width - 8))}px`;
		panel.style.top = openAbove ? "auto" : `${rect.bottom + 6}px`;
		panel.style.bottom = openAbove ? `${innerHeight - rect.top + 6}px` : "auto";
		panel.style.maxHeight = `${Math.min(280, openAbove ? above : below)}px`;
	}

	function fallback(event: Event) {
		const image = event.currentTarget as HTMLImageElement;
		if (image.getAttribute("src") !== DEFAULT_COMMENT_AVATAR) image.src = DEFAULT_COMMENT_AVATAR;
	}

	function showProfile(personId: string) {
		if (panel?.matches(":popover-open")) panel.hidePopover();
		openChatProfile(personId);
	}
</script>

{#snippet avatar(person: ChatUser, size: number)}
	<img src={person.avatar || DEFAULT_COMMENT_AVATAR} alt="" width={size} height={size} loading="lazy" onerror={fallback} />
{/snippet}

<span class="participants">
	{#if showCount}<span class="count">{people.length} 人</span>{/if}
	<span class="avatar-links">
		{#each people.slice(0, visibleLimit) as person (person.id)}
			<button class="avatar-link" type="button" aria-haspopup="dialog" aria-label={`查看 ${person.nick} 的资料`} title={person.nick} onclick={() => showProfile(person.id)}>
				{@render avatar(person, 22)}
			</button>
		{/each}
		{#if remaining.length}
			<button class="more" type="button" bind:this={trigger} popovertarget={id} aria-haspopup="dialog" aria-label={`展开其余 ${remaining.length} 位参与茶友`} title="展开其余参与茶友">+{remaining.length}</button>
		{/if}
	</span>
</span>

{#if remaining.length}
	<section class="participant-list" {id} popover="auto" role="dialog" aria-label="其余参与茶友" bind:this={panel} onbeforetoggle={positionPanel}>
		<header><strong>其余参与茶友</strong><span>{remaining.length} 人</span></header>
		<ul>
			{#each remaining as person (person.id)}
				<li><button type="button" aria-haspopup="dialog" aria-label={`查看 ${person.nick} 的资料`} onclick={() => showProfile(person.id)}>
					{@render avatar(person, 24)}
					<span class="participant-name">{person.nick}</span>
					<span class="arrow" aria-hidden="true">›</span>
				</button></li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.participants, .avatar-links { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 3px; max-width: 100%; vertical-align: middle; }
	.participants { column-gap: 8px; }
	.count { color: var(--tea-muted); font-size: .86em; white-space: nowrap; }
	.avatar-link, .more { display: inline-grid; place-items: center; min-width: 26px; min-height: 26px; border: 0; border-radius: 999px; cursor: pointer; }
	.avatar-link:hover, .more:hover { background: color-mix(in srgb, var(--tea-accent) 16%, var(--card-bg)); }
	.more { padding: 0 5px; background: var(--tea-soft); color: var(--tea-accent); font-size: 11px; line-height: 1; }
	img { flex: none; border-radius: 50%; object-fit: cover; background: var(--tea-soft); }
	.participant-list { position: fixed; inset: auto; width: min(240px, calc(100vw - 16px)); box-sizing: border-box; margin: 0; padding: 0; overflow-y: auto; overscroll-behavior: contain; border: 1px solid var(--tea-line); border-radius: 13px; background: var(--card-bg, white); color: var(--tea-text); box-shadow: 0 8px 24px #0003; }
	header { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--tea-line); font-size: 12px; }
	header span, .arrow { color: var(--tea-muted); }
	ul { margin: 0; padding: 4px; list-style: none; }
	li button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border-radius: 8px; color: inherit; font-size: 12px; text-align: start; }
	li button:hover, li button:focus-visible { background: var(--tea-soft); }
	.participant-name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
	.arrow { font-size: 18px; }
	@media (pointer: coarse) { .avatar-link, .more { min-width: 30px; min-height: 36px; } li button { min-height: 44px; } }
</style>
