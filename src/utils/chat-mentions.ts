import type { ChatUser } from "@/types/chat";

type MentionPerson = Pick<ChatUser, "id" | "nick" | "source" | "matrixUserId">;

const mentionHost = String.raw`[a-z\d-]+(?:\.[a-z\d-]+)+(?::\d+)?`;
const qualifiedMentionHost = String.raw`（${mentionHost}(?: 聊天室)?）`;
const matrixAccount = String.raw`[a-z\d._=+/-]+:${mentionHost}`;
const simpleMention = String.raw`[\p{L}\p{M}\p{N}_]+(?:[.-][\p{L}\p{M}\p{N}_]+)*(?:（[^（）\n]{1,90}）)?`;
const qualifiedMention = String.raw`[^@\s（）()[\]，。！？；：,!?;:][^@\r\n（）()[\]，。！？；：,!?;:]{0,79}${qualifiedMentionHost}`;
const inlinePattern = String.raw`:[^:\s]{1,90}:|(?<![\w.%+@/-])@(?:${matrixAccount}|${qualifiedMention}|${simpleMention})`;
const inlineParts = new RegExp(`(${inlinePattern})`, "giu");
const qualifiedHostSuffix = new RegExp(`${qualifiedMentionHost}$`, "iu");
const accountHostSuffix = new RegExp(`^(@[a-z0-9._=+/-]+):${mentionHost}$`, "iu");

export function splitChatInlineText(text: string, labels: readonly string[] = []): string[] {
	const names = labels.filter(label => label.startsWith("@") && /\s/u.test(label)).sort((a, b) => b.length - a.length);
	if (!names.length) return text.split(inlineParts);
	const escaped = names.map(label => label.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&"));
	const confirmed = String.raw`(?<![\w.%+@/-])(?:${escaped.join("|")})(?![\p{L}\p{M}\p{N}_@（(]|:[a-z\d])`;
	return text.split(new RegExp(`(${confirmed}|${inlinePattern})`, inlineParts.flags));
}

/** Clean up bridge display aliases after the caller confirms a single mention target. */
export function collapseRepeatedChatMention(text: string): string {
	const parts = splitChatInlineText(text);
	for (let index = 1; index + 2 < parts.length; index += 2) {
		const mention = parts[index];
		if (!mention.startsWith("@") || !mention.endsWith("）")) continue;
		while (/^[ \t]*[·・][ \t]*$/u.test(parts[index + 1] ?? "")) {
			const next = parts[index + 2];
			if (next !== mention) break;
			parts.splice(index + 1, 2);
		}
	}
	const lastMention = parts.at(-2);
	const site = lastMention?.startsWith("@") ? /（([^（）\r\n]+)）$/u.exec(lastMention)?.[1] : undefined;
	const trailingSite = /^[ \t]*[·・][ \t]*(.+?)\s*$/u.exec(parts.at(-1) ?? "")?.[1];
	if (site && trailingSite === site) parts.pop();
	return parts.join("");
}

export function displayChatMention(token: string): string {
	const suffix = /（([^（）\n]+)）$/u.exec(token);
	const name = suffix ? token.slice(0, suffix.index) : token;
	if (suffix && hasMentionSite(name, suffix[1])) return name;
	return token.replace(accountHostSuffix, "$1").replace(qualifiedHostSuffix, "");
}

export function isChatMentionToken(token: string, mentionAll: boolean, labels: readonly string[]): boolean {
	if (token === "@全员" || token === "@room") return mentionAll;
	return token.startsWith("@") && labels.includes(token);
}

export function matrixMentionLinkUserId(href: string): string | undefined {
	const link = /^https:\/\/matrix\.to\/#\/([^/?#]+)(?:\?[^#]*)?$/iu.exec(href);
	if (!link) return;
	try {
		const userId = decodeURIComponent(link[1]);
		if (/^@[^\s:<>]+:[^\s<>/]+$/u.test(userId)) return userId;
	} catch {
		return;
	}
}

export function displayMatrixMentionLink(label: string): string | undefined {
	const mention = label.trim();
	if (!mention.startsWith("@") || mention.length > 160 || /[\r\n]/u.test(mention)) return;
	const display = displayChatMention(mention);
	if (display !== mention) return display;
	const qualified = /^(@.+?)\s+[·・]\s+([^·・]+)$/u.exec(mention);
	if (!qualified) return mention;
	const [, nick, site] = qualified;
	return nick.slice(1) === site ? nick : `${nick}（${site}）`;
}

export function qualifiedMentionName(person: MentionPerson): string {
	const site = mentionSite(person);
	return site && !hasMentionSite(person.nick, site) ? `${person.nick}（${site}）` : person.nick;
}

function mentionSite(person: MentionPerson): string | undefined {
	return person.source?.siteName.trim().replace(/ 聊天室$/u, "");
}

function hasMentionSite(name: string, site: string): boolean {
	return name.endsWith(` · ${site}`) || name.endsWith(` ・ ${site}`) || name.endsWith(`（${site}）`);
}

export function matchesMentionQuery(person: MentionPerson, query: string): boolean {
	const search = query.trim().replace(/^@/u, "").toLowerCase();
	return [person.nick, person.source?.siteName, person.matrixUserId?.slice(1)].some(value => value?.toLowerCase().includes(search));
}

export function activeMention(value: string, caret: number): { start: number; query: string } | null {
	const match = /@([^\s@]{0,255})$/u.exec(value.slice(0, caret));
	if (!match || (match.index > 0 && /[\w.%+@-]/u.test(value[match.index - 1]))) return null;
	return { start: match.index, query: match[1] };
}

export function containsMention(value: string, nick: string): boolean {
	let start = value.indexOf(`@${nick}`);
	while (start !== -1) {
		const before = value[start - 1];
		const after = value[start + nick.length + 1];
		if ((!before || !/[\w.%+@-]/u.test(before)) && (!after || !/[\p{L}\p{N}_@（]/u.test(after)) && !(after === ":" && /[a-z\d]/iu.test(value[start + nick.length + 2] || ""))) return true;
		start = value.indexOf(`@${nick}`, start + 1);
	}
	return false;
}

/** Explicit choices disambiguate duplicate nicknames; plain typing only resolves unique names. */
export function resolveMentionIds(value: string, people: MentionPerson[], chosen: MentionPerson[], selfId?: string): string[] {
	const byName = new Map<string, Map<string, MentionPerson>>();
	for (const person of [...people, ...chosen]) {
		if (person.id === selfId) continue;
		const site = mentionSite(person);
		for (const name of new Set([person.nick, site ? `${person.nick}（${site}）` : undefined, person.matrixUserId?.slice(1)])) {
			if (!name) continue;
			const sameName = byName.get(name) ?? new Map();
			sameName.set(person.id, person);
			byName.set(name, sameName);
		}
	}
	const ids = new Set<string>();
	for (const [nick, matches] of byName) {
		if (!containsMention(value, nick)) continue;
		const selected = chosen.find((person) => matches.has(person.id));
		if (selected) ids.add(selected.id);
		else if (matches.size === 1) ids.add(matches.keys().next().value!);
	}
	return [...ids].slice(0, 10);
}
