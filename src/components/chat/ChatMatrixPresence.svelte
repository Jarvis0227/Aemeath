<script lang="ts">
	import { onMount } from "svelte";
	import type { ChatMatrixPresence } from "@/types/chat";
	let { apiBase, onrefresh }: { apiBase: string; onrefresh: (value: ChatMatrixPresence) => void } = $props();
	let snapshot: ChatMatrixPresence | null = null;
	let alive = false, refreshing = false;
	let request: AbortController | undefined;
	function markUnavailable(disabled = false) {
		if (!alive || !snapshot) return;
		const users = snapshot.users.filter(person => !person.source);
		snapshot = { ...snapshot, enabled: disabled ? false : snapshot.enabled, state: disabled ? "disabled" : "offline", matrixOnline: 0, bridgeOnline: 0, online: users.length, users, seats: snapshot.seats.filter(person => !person.source), members: disabled ? [] : snapshot.members.map(person => ({ ...person, presence: "unknown" })) };
		onrefresh(snapshot);
	}
	async function refresh() {
		if (refreshing) return;
		refreshing = true; const controller = new AbortController(); request = controller;
		const timeout = setTimeout(() => controller.abort(), 8000);
		try {
			const response = await fetch(`${apiBase}/federation/presence/`, { credentials: "same-origin", signal: controller.signal });
			if (response.status === 404) { markUnavailable(true); if (alive) snapshot = null; return; }
			if (!response.ok) throw new Error("Presence unavailable");
			const value: ChatMatrixPresence = await response.json();
			if (!alive) return;
			if (!Array.isArray(value.members) || !Array.isArray(value.users) || !Array.isArray(value.seats)) throw new Error("Invalid presence response");
			snapshot = value; onrefresh(value);
		} catch {
			markUnavailable();
		} finally { clearTimeout(timeout); refreshing = false; }
	}
	onMount(() => {
		alive = true; void refresh();
		const timer = setInterval(() => { if (document.visibilityState === "visible") void refresh(); }, 15000);
		const visible = () => { if (document.visibilityState === "visible") void refresh(); };
		document.addEventListener("visibilitychange", visible);
		return () => { alive = false; clearInterval(timer); request?.abort(); document.removeEventListener("visibilitychange", visible); };
	});
</script>
