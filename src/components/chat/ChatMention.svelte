<script lang="ts">
	let { label, href }: { label: string; href?: string } = $props();
</script>

<svelte:element this={href ? "a" : "span"} class="chat-mention" {href} target={href ? "_blank" : undefined} rel={href ? "nofollow noopener noreferrer" : undefined}>{label}</svelte:element>

<style>
	.chat-mention { padding: .08em .36em; border-radius: .4em; background: #dcedfb; color: #295d87; font-weight: 600; text-decoration: none; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
	a.chat-mention:hover, a.chat-mention:focus-visible { text-decoration: underline; }
	:global(.dark) .chat-mention { background: #2e4762; color: #c2e2ff; }
</style>
