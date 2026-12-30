<script lang="ts">
	import { onMount } from "svelte";
	import initialMembers from "@/data/chat/federation-members-defaults.json";

	type FederationMember = Record<"siteName" | "chatName" | "siteDescription" | "siteUrl" | "chatUrl" | "siteIconUrl" | "color", string>;
	let { apiBase }: { apiBase: string } = $props();
	let federation = $state<{ enabled: boolean; state?: string; publicMirror?: boolean; members?: FederationMember[] } | null>(null);
	let touchedSite = $state("");
	const previewMembers: FederationMember[] = initialMembers;
	const members = $derived(federation?.members ?? previewMembers);
	const localPreview = $derived(import.meta.env.DEV && previewMembers.length > 0 && !federation?.enabled);

	function memberColor(color: string) {
		return typeof CSS !== "undefined" && CSS.supports("color", color) ? color : "#f2cb71";
	}

	function positionCard(link: HTMLAnchorElement) {
		const card = link.nextElementSibling;
		const notice = link.closest(".federation-notice");
		if (!(card instanceof HTMLElement) || !notice) return;
		const bounds = notice.getBoundingClientRect();
		const min = Math.max(8, bounds.left + 8);
		const max = Math.min(document.documentElement.clientWidth - 8, bounds.right - 8);
		card.style.maxWidth = `${Math.max(0, max - min)}px`;
		const anchor = link.getBoundingClientRect().left;
		card.style.left = `${Math.max(min, Math.min(anchor, max - card.offsetWidth)) - anchor}px`;
	}

	function followMember(event: MouseEvent, site: string) {
		if (!(event instanceof PointerEvent) || event.pointerType !== "touch" || touchedSite === site) return;
		event.preventDefault();
		touchedSite = site;
		if (event.currentTarget instanceof HTMLAnchorElement) positionCard(event.currentTarget);
	}
	onMount(() => {
		const controller = new AbortController();
		async function refresh() {
			try {
				const response = await fetch(`${apiBase}/federation/`, { credentials: "same-origin", signal: controller.signal });
				if (response.ok) federation = await response.json();
			} catch { /* An optional federation notice never blocks local chat. */ }
		}
		void refresh();
		const timer = setInterval(() => void refresh(), 30000);
		return () => { clearInterval(timer); controller.abort(); };
	});
</script>

<svelte:window onclick={(event) => {
	if (!(event.target instanceof Element) || !event.target.closest(".federation-member")) touchedSite = "";
}} />

{#if federation?.enabled || localPreview}
	<div class="federation-notice" role="status">
		<span class="federation-copy">
			<span class="federation-label">茶室互联：</span>
			{#if members.length}
				本站已与
				{#each members as member, index (member.siteUrl)}
					{#if index > 0}{index === members.length - 1 ? " 与 " : "、"}{/if}
					<span class="federation-member" class:touched={touchedSite === member.siteUrl} style:--member-color={memberColor(member.color)}>
						<a href={member.chatUrl} target="_blank" rel="noopener noreferrer" aria-describedby={`federation-member-${index}`} onpointerenter={(event) => positionCard(event.currentTarget)} onfocus={(event) => positionCard(event.currentTarget)} onclick={(event) => followMember(event, member.siteUrl)}>{member.siteName}</a>
						<span class="member-card" id={`federation-member-${index}`} role="tooltip">
							<img src={member.siteIconUrl} alt="" width="44" height="44" loading="lazy" referrerpolicy="no-referrer" />
							<span class="member-copy"><strong>{member.chatName}</strong><span>{member.siteDescription}</span></span>
						</span>
					</span>
				{/each}
				的聊天室互通。
			{/if}
			消息和已读回执会同步到互联房间。
		</span>
		{#if localPreview}
			<span class="federation-pending">本地预览 · 互联未连接</span>
		{:else if federation?.state !== "connected" && !federation?.publicMirror}
			<span class="federation-pending">同步暂未连接，本站聊天可继续</span>
		{/if}
	</div>
{/if}

<style>
	.federation-notice { position: relative; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 7px 18px; font-size: 11px; line-height: 1.6; color: var(--tea-muted, #64738e); background: rgb(255 255 255 / 70%); border-bottom: 1px solid var(--tea-line); }
	:global(.dark) .federation-notice { background: rgb(0 0 0 / 36%); }
	.federation-copy { flex: 1; min-width: 0; }
	.federation-label { color: var(--tea-accent, #47758c); font-weight: 600; }
	.federation-member { position: relative; display: inline-block; }
	.federation-member > a {
		padding: .08em; border-radius: .18em; white-space: nowrap; font-weight: 700;
		color: color-mix(in srgb, var(--member-color) 58%, var(--text-color, #273044));
		background: color-mix(in srgb, var(--member-color) 13%, transparent);
		text-decoration: underline wavy var(--member-color); text-underline-offset: .22em;
	}
	.member-card {
		box-sizing: border-box; position: absolute; top: calc(100% + .4rem); left: 0; z-index: 40;
		display: flex; align-items: center; gap: .6rem; width: min(17rem, calc(100vw - 1rem)); padding: .75rem;
		border: 1px solid color-mix(in srgb, var(--member-color) 45%, var(--tea-line));
		border-radius: .8rem; background: var(--card-bg, white); color: var(--text-color, #273044);
		box-shadow: 0 .45rem 1.2rem color-mix(in srgb, var(--member-color) 14%, transparent);
		font-size: .78rem; line-height: 1.5; visibility: hidden; pointer-events: none;
	}
	.federation-member:has(> a:focus-visible) .member-card,
	.federation-member.touched .member-card { visibility: visible; }
	@media (hover: hover) {
		.federation-copy:has(.federation-member > a:hover) .federation-member:not(:has(> a:hover)) .member-card { visibility: hidden; }
		.federation-member > a:hover + .member-card { visibility: visible; }
	}
	.member-card img { flex: 0 0 44px; border-radius: 50%; object-fit: cover; }
	.member-copy { display: grid; gap: .15rem; min-width: 0; overflow-wrap: anywhere; }
	.member-copy strong { color: color-mix(in srgb, var(--member-color) 62%, currentColor); }
	.federation-pending { margin-left: auto; }
	@media (max-width: 767px) { .federation-notice { padding: 5px 12px; font-size: 10px; } .federation-pending { margin-left: 0; flex-basis: 100%; } }
</style>
