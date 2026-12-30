<script lang="ts">
	let { unread = false }: { unread?: boolean } = $props();
</script>

<svg
	class="tea-cup"
	viewBox="0 0 32 32"
	width="32"
	height="32"
	fill="none"
	stroke="currentColor"
	stroke-width="1.7"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	<path d="M24 14c9-2 7 8-2 8" />
	<path d="M3 12h21c0 9-3.5 13-10.5 13S3 21 3 12Z" fill="#fffdf8" />
	<ellipse cx="13.5" cy="12" rx="10.5" ry="2.5" fill="#ffcc78" />
	<path d="M2 25.5q12 5 24 0" />
	<path d="M13 22q-4 0-4-4 4 0 4 4m1 0q0-5 5-5 0 5-5 5" fill="#4ca589" stroke="none" />
	{#if unread}
		<path d="M21 1h5a5 5 0 0 1 0 10h-3l-5 3v-4a5 5 0 0 1 3-9Z" fill="#e65f84" stroke="#fff" stroke-width="1.2" />
		<path d="M20.5 6h.01M23.5 6h.01M26.5 6h.01" stroke="#fff" stroke-width="1.8" />
	{:else}
		<path class="tea-steam" d="M10 7c2-2-2-3 0-5m7 5c2-2-2-3 0-5" />
	{/if}
</svg>
