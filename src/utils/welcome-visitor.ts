type CommentVisitor = {
	name: string;
	siteUrl: string;
	isSiteOwner: boolean;
};

// Keep the same full-site matching rules as the comment identity badges.
export function normalizeCommentSiteUrl(value: string): string {
	let input = value.trim();
	if (!input) return "";
	if (input.startsWith("//")) input = `https:${input}`;
	else if (!/^[a-z][a-z\d+.-]*:\/\//iu.test(input)) input = `https://${input}`;

	try {
		const parsed = new URL(input);
		if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
		const hostname = parsed.hostname
			.toLowerCase()
			.replace(/\.$/u, "")
			.replace(/^www\./u, "");
		if (!hostname) return "";
		const port = parsed.port ? `:${parsed.port}` : "";
		const pathname = parsed.pathname
			.replace(/\/{2,}/gu, "/")
			.replace(/\/+$/u, "")
			.toLowerCase();
		return `${hostname}${port}${pathname}`;
	} catch {
		return "";
	}
}

export function getSavedCommentVisitor(): CommentVisitor | null {
	const stores: Storage[] = [];
	for (const getStore of [() => sessionStorage, () => localStorage]) {
		try {
			stores.push(getStore());
		} catch {
			// The generic greeting remains available when browser storage is blocked.
		}
	}

	// A signed-in profile takes precedence over an older anonymous comment draft.
	for (const key of ["WALINE_USER", "WALINE_USER_META"]) {
		for (const store of stores) {
			try {
				const value: unknown = JSON.parse(store.getItem(key) || "null");
				if (!value || typeof value !== "object" || Array.isArray(value))
					continue;
				const profile = value as Record<string, unknown>;
				if (
					key === "WALINE_USER" &&
					(typeof profile.token !== "string" || !profile.token)
				) {
					continue;
				}
				const name =
					key === "WALINE_USER" ? profile.display_name : profile.nick;
				const siteUrl = key === "WALINE_USER" ? profile.url : profile.link;
				if (key === "WALINE_USER" && typeof name === "string" && name.trim()) {
					return {
						name: name.trim(),
						siteUrl: typeof siteUrl === "string" ? siteUrl.trim() : "",
						isSiteOwner: profile.type === "administrator",
					};
				}
				if (
					typeof name === "string" &&
					name.trim() &&
					typeof siteUrl === "string" &&
					siteUrl.trim()
				) {
					return {
						name: name.trim(),
						siteUrl: siteUrl.trim(),
						isSiteOwner: false,
					};
				}
			} catch {
				// Ignore incomplete or malformed cached profiles.
			}
		}
	}
	return null;
}
