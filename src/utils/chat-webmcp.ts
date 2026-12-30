type ChatWebMcpTool = {
	name: string;
	description: string;
	inputSchema: Record<string, unknown>;
	annotations: { readOnlyHint: boolean };
	execute: (input: Record<string, unknown>) => Promise<unknown>;
};

type ChatModelContext = {
	registerTool: (tool: ChatWebMcpTool) => Promise<void> | void;
};

declare global {
	interface Document {
		modelContext?: ChatModelContext;
	}
}

let registration: Promise<boolean> | undefined;

async function readJson(apiBase: string, path: string) {
	const response = await fetch(`${apiBase}${path}`, {
		credentials: "same-origin",
	});
	const result = await response.json();
	if (!response.ok) throw new Error(result.error || "茶室暂时无法读取");
	return result;
}

function integer(input: unknown, fallback: number, min: number, max: number) {
	const value = Number(input);
	return Number.isInteger(value)
		? Math.min(max, Math.max(min, value))
		: fallback;
}

export function registerChatWebMcp(apiBase: string): Promise<boolean> {
	if (registration) return registration;
	const context =
		typeof document === "undefined" ? undefined : document.modelContext;
	if (!context || typeof context.registerTool !== "function")
		return Promise.resolve(false);
	const tools: ChatWebMcpTool[] = [
		{
			name: "firefly_chat.read_recent",
			description:
				"读取听雨茶室最近的公开消息和当前置顶消息。只读，不改变已读状态。",
			inputSchema: {
				type: "object",
				properties: {
					limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
				},
				additionalProperties: false,
			},
			annotations: { readOnlyHint: true },
			async execute(input) {
				const limit = integer(input.limit, 20, 1, 50);
				const result = await readJson(apiBase, "/messages/");
				return {
					messages: result.messages.slice(-limit),
					pinnedMessage: result.pinnedMessage ?? null,
				};
			},
		},
		{
			name: "firefly_chat.search",
			description:
				"搜索听雨茶室公开聊天记录，可按关键词、昵称和北京时间日期筛选。",
			inputSchema: {
				type: "object",
				properties: {
					q: { type: "string", maxLength: 80 },
					nick: { type: "string", maxLength: 40 },
					from: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
					to: { type: "string", pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
				},
				additionalProperties: false,
			},
			annotations: { readOnlyHint: true },
			async execute(input) {
				const params = new URLSearchParams();
				for (const key of ["q", "nick", "from", "to"]) {
					const value = typeof input[key] === "string" ? input[key].trim() : "";
					if (value) params.set(key, value);
				}
				return readJson(apiBase, `/messages/search/?${params}`);
			},
		},
		{
			name: "firefly_chat.read_pinned",
			description: "读取听雨茶室当前置顶消息。",
			inputSchema: {
				type: "object",
				properties: {},
				additionalProperties: false,
			},
			annotations: { readOnlyHint: true },
			async execute() {
				const result = await readJson(apiBase, "/messages/");
				return { pinnedMessage: result.pinnedMessage ?? null };
			},
		},
	];
	registration = (async () => {
		try {
			for (const tool of tools) await context.registerTool(tool);
			return true;
		} catch {
			return false;
		}
	})();
	return registration;
}
