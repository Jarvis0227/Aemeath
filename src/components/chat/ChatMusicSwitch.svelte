<script lang="ts">
	let { checked, label, disabled = false, onchange }: {
		checked: boolean; label: string; disabled?: boolean; onchange: (checked: boolean) => void;
	} = $props();
</script>

<button type="button" role="switch" aria-label={label} aria-checked={checked} {disabled} onclick={() => onchange(!checked)}><span class="rail" class:checked aria-hidden="true"><span class="thumb"></span></span></button>

<style>
	button { display: grid; flex-shrink: 0; place-items: center; appearance: none; width: 48px; min-height: 36px; margin: 0; padding: 4px; border: 0; border-radius: 999px; background: transparent; cursor: pointer; }
	button:disabled { cursor: default; opacity: .45; }
	button:focus-visible { outline: 2px solid var(--accent, #588ed0); outline-offset: 2px; }
	.rail { display: flex; align-items: center; box-sizing: border-box; width: 40px; height: 23px; padding: 3px; border: 1px solid #819bb945; border-radius: 999px; background: #819bb92e; transition: background .18s, border-color .18s; }
	.rail.checked { border-color: transparent; background: var(--music-action-bg, #588ed0); }
	.thumb { display: block; width: 15px; height: 15px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px #25375130; transition: transform .18s; }
	.checked .thumb { transform: translateX(16px); }
	:global(.dark) .rail { border-color: #aac0df45; background: #aac0df30; }
	:global(.dark) .rail.checked { border-color: #9fc5fa55; background: var(--music-action-bg, #365f94); }
	@media (prefers-reduced-motion: reduce) { .rail, .thumb { transition: none; } }
</style>
