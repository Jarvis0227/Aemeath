<script lang="ts">
	let { kind }: { kind: "emoji" | "image" } = $props();
	const id = $props.id();
</script>

<!-- MingCute emoji-fill / photo-album-fill, Apache-2.0, from the installed icon set. -->
<svg class:emoji={kind === "emoji"} width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
	<defs>
		<linearGradient id={id} x1="4" y1="3" x2="20" y2="22" gradientUnits="userSpaceOnUse">
			<stop stop-color="var(--glyph-light)" />
			<stop offset="1" stop-color="var(--glyph-deep)" />
		</linearGradient>
	</defs>
	{#if kind === "emoji"}
		<path fill={`url(#${id})`} fill-rule="evenodd" d="M12 2c5.523 0 10 4.477 10 10s-4.477 10-10 10S2 17.523 2 12S6.477 2 12 2m2.8 11.857A3.98 3.98 0 0 1 12 15a3.98 3.98 0 0 1-2.8-1.143a1 1 0 1 0-1.4 1.428A5.98 5.98 0 0 0 12 17a5.98 5.98 0 0 0 4.2-1.715a1 1 0 0 0-1.4-1.428M8.5 8a1.5 1.5 0 1 0 0 3a1.5 1.5 0 0 0 0-3m7 0a1.5 1.5 0 1 0 0 3a1.5 1.5 0 0 0 0-3" />
	{:else}
		<path fill="var(--glyph-light)" opacity=".65" d="M5 3a3 3 0 0 0-3 3v10a2 2 0 0 0 2 2V6a1 1 0 0 1 1-1h14a2 2 0 0 0-2-2z" />
		<path fill={`url(#${id})`} d="M5 8a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v11.333a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zm15 0H7v7.848L10.848 12a1.25 1.25 0 0 1 1.768 0l3.241 3.24l.884-.883a1.25 1.25 0 0 1 1.768 0L20 15.848zm-2 3a1.5 1.5 0 1 1-3 0a1.5 1.5 0 0 1 3 0" />
	{/if}
</svg>

<style>
	svg { --glyph-light: #9bc9dc; --glyph-deep: #6c8fbc; display: block; flex-shrink: 0; filter: drop-shadow(0 1px 0 #ffffffa6); }
	svg.emoji { --glyph-light: #efb7cb; --glyph-deep: #c980a2; }
	:global(.dark) svg { --glyph-light: #b4dbea; --glyph-deep: #8eacd4; filter: none; }
	:global(.dark) svg.emoji { --glyph-light: #f4cbdc; --glyph-deep: #dda0bd; }
</style>
