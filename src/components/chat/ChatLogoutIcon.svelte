<script lang="ts">
	let { size = 22 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
	<path class="door-fill" d="M5 5.5A2.5 2.5 0 0 1 7.5 3h7A2.5 2.5 0 0 1 17 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 5 18.5z" />
	<path class="door-line" d="M13 20.5H7.5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2H13" />
	<path class="exit-arrow" d="M10 12h9.5m-3.2-3.2 3.2 3.2-3.2 3.2" />
</svg>

<style>
	svg { display: block; flex: none; overflow: visible; }
	.door-fill { fill: #afc9e0; opacity: .28; }
	.door-line { stroke: #8daac9; stroke-width: 1.6; stroke-linecap: round; }
	.exit-arrow { stroke: #6385b4; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
	:global(.dark) .door-fill { fill: #aac8ee; opacity: .2; }
	:global(.dark) .door-line { stroke: #aac5e6; }
	:global(.dark) .exit-arrow { stroke: #d6e7ff; }
</style>
