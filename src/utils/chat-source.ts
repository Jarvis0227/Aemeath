/** Display the name supplied by the connected room without site-specific aliases. */
export function chatSourceLabel(siteName: string | undefined): string | undefined {
	return siteName?.trim() || undefined;
}
