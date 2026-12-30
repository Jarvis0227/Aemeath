<script lang="ts">
	import { onMount } from "svelte";
	import { siteThemeConfig } from "@/config/siteThemeConfig";
	import type { SiteTheme } from "@/types/siteThemeConfig";
	import { chooseSiteTheme } from "@/utils/site-theme";

	let theme = $state<SiteTheme>(siteThemeConfig.defaultTheme);
	onMount(() => {
		theme = document.documentElement.dataset.siteTheme === "pure" ? "pure" : "aemeath";
	});
</script>

<div class="theme-options" role="group" aria-label="站点主题">
	<button type="button" class:chosen={theme === "aemeath"} aria-pressed={theme === "aemeath"} onclick={() => chooseSiteTheme("aemeath")}>
		<span class="theme-preview aemeath-preview" aria-hidden="true"><i></i><i></i><i></i></span>
		<strong>Aemeath</strong><small>壁纸 · 卡片 · 侧栏</small>
	</button>
	<button type="button" class:chosen={theme === "pure"} aria-pressed={theme === "pure"} onclick={() => chooseSiteTheme("pure")}>
		<span class="theme-preview pure-preview" aria-hidden="true"><i></i><i></i><i></i></span>
		<strong>Pure</strong><small>简洁导航 · 专注阅读</small>
	</button>
</div>

<style>
	.theme-options { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; }
	button { display: flex; flex-direction: column; align-items: stretch; gap: .25rem; border: 1px solid var(--glass-control-border); border-radius: .75rem; padding: .65rem; text-align: left; color: var(--primary); cursor: pointer; background: transparent; }
	button.chosen { border-color: var(--primary); }
	button:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
	button:hover { background: var(--btn-plain-bg-hover); }
	strong { font-size: .8rem; }
	small { font-size: .6rem; line-height: 1.6; }
	.theme-preview { position: relative; display: block; height: 40px; margin-bottom: .25rem; background: var(--btn-regular-bg); border-radius: 6px; overflow: hidden; }
	i { position: absolute; background: var(--card-bg); border: 1px solid var(--glass-control-border); border-radius: 3px; }
	.aemeath-preview i:nth-child(1) { inset: 5px 6px auto; height: 6px; }
	.aemeath-preview i:nth-child(2) { inset: 15px auto 5px 6px; width: 22%; }
	.aemeath-preview i:nth-child(3) { inset: 15px 6px 5px 33%; }
	.pure-preview i:nth-child(1) { inset: 6px 16px auto; height: 4px; }
	.pure-preview i:nth-child(2) { inset: 16px 20px auto; height: 3px; }
	.pure-preview i:nth-child(3) { inset: 24px 20px auto; height: 3px; }
</style>
