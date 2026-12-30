<script lang="ts">
import ChatSelect from "./ChatSelect.svelte";

let {
	value = $bindable("09:00"),
	label,
	disabled = false,
}: { value: string; label: string; disabled?: boolean } = $props();
const hours = Array.from({ length: 24 }, (_, hour) => {
	const value = String(hour).padStart(2, "0");
	return { value, label: `${value} 时` };
});
const minutes = Array.from({ length: 60 }, (_, minute) => {
	const value = String(minute).padStart(2, "0");
	return { value, label: `${value} 分` };
});
const hour = $derived(value.slice(0, 2));
const minute = $derived(value.slice(3, 5));
function setHour(next: string) {
	value = `${next}:${minute}`;
}
function setMinute(next: string) {
	value = `${hour}:${next}`;
}
</script>

<div class="time-input" role="group" aria-label={label}>
	<ChatSelect value={hour} options={hours} label={`${label} 小时`} compact {disabled} onValueChange={setHour} />
	<span aria-hidden="true">:</span>
	<ChatSelect value={minute} options={minutes} label={`${label} 分钟`} compact {disabled} onValueChange={setMinute} />
</div>

<style>
	.time-input { display: inline-flex; align-items: center; gap: 4px; }
	.time-input > span { color: var(--profile-muted, #808397); font-size: 12px; }
</style>
