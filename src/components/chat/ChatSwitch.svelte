<script lang="ts">
let {
	checked = $bindable(false),
	label,
	disabled = false,
}: { checked: boolean; label: string; disabled?: boolean } = $props();
</script>

<button class="switch" type="button" role="switch" aria-label={label} aria-checked={checked} {disabled} onclick={() => checked = !checked}>
	<span class="track"><span class="thumb"></span></span>
</button>

<style>
	.switch { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 46px; width: 46px; height: 30px; padding: 0; border: 0; border-radius: 999px; color: inherit; background: transparent; cursor: pointer; }
	.track { position: relative; display: block; width: 38px; height: 22px; border: 1px solid #c9ced8; border-radius: 999px; background: #dfe3e9; box-shadow: inset 0 1px 2px #4c55641c; transition: background .18s ease, border-color .18s ease; }
	.thumb { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px #26364a35; transition: transform .18s ease; }
	.switch[aria-checked="true"] .track { border-color: #8aadd6; background: #8aadd6; }
	.switch[aria-checked="true"] .thumb { transform: translateX(16px); }
	.switch:focus-visible { outline: 2px solid color-mix(in srgb, var(--primary) 68%, transparent); outline-offset: 2px; }
	.switch:disabled { opacity: .5; cursor: not-allowed; }
	:global(.dark) .track { border-color: #77788b; background: #4a4b5c; }
	:global(.dark) .switch[aria-checked="true"] .track { border-color: #769bc9; background: #769bc9; }
	@media (prefers-reduced-motion: reduce) { .track, .thumb { transition: none; } }
</style>
