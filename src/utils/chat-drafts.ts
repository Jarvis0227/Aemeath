import type { ChatMessage, ChatUser } from "@/types/chat";

export type ChatDraftPart = ({ id: string; kind: "text"; text: string } | { id: string; kind: "sticker"; token: string } | {
	id: string; kind: "voice"; blob: Blob; durationMs: number; uploadedId?: string;
} | {
	id: string; kind: "file"; file: File;
} | {
	id: string; kind: "image"; file: File; blob?: Blob; uploadedId?: string;
	state: "compressing" | "ready" | "failed"; error?: string;
}) & { sendState?: "sending" | "failed"; sendError?: string; replyToId?: number | null; mentions?: string[] };

export type ChatDelivery = ChatDraftPart & {
	threadRootId: number | null;
	attempts: number;
	retryAt: number | null;
	createdAt?: number;
};

export type ChatTimelineMessage = ChatMessage & { delivery?: ChatDelivery & { preview?: string } };

export function chatMessageKey(message: ChatMessage): string {
	return message.clientId ? `client:${message.author.id}:${message.clientId}` : `message:${message.id}`;
}

export function pendingChatMessage(delivery: NonNullable<ChatTimelineMessage["delivery"]>, author: ChatUser): ChatTimelineMessage {
	const text = delivery.kind === "text" ? delivery.text.trim()
		: delivery.kind === "sticker" ? delivery.token
		: delivery.kind === "file" ? delivery.file.name
		: delivery.kind === "voice" ? "语音消息" : "图片";
	return {
		id: 0, clientId: delivery.id, author, text, replyTo: delivery.replyToId ?? null,
		createdAt: delivery.createdAt ?? 0, deleted: false, delivery,
	};
}

export interface ChatDraft {
	draft: string;
	queued: ChatDraftPart[];
	outbox?: ChatDelivery[];
	replyToId: number | null;
	updatedAt: number;
}

let database: Promise<IDBDatabase> | undefined;
function openDrafts(): Promise<IDBDatabase> {
	database ??= new Promise((resolve, reject) => {
		const request = indexedDB.open("tingyu-chat-drafts", 1);
		request.onupgradeneeded = () => request.result.createObjectStore("drafts");
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
		request.onblocked = () => reject(new Error("草稿存储暂时不可用"));
	});
	return database;
}

export async function loadChatDraft(key: string): Promise<ChatDraft | undefined> {
	const db = await openDrafts();
	return new Promise((resolve, reject) => {
		const request = db.transaction("drafts").objectStore("drafts").get(key);
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

export async function saveChatDraft(key: string, value: ChatDraft): Promise<void> {
	const db = await openDrafts();
	return new Promise((resolve, reject) => {
		const transaction = db.transaction("drafts", "readwrite");
		const store = transaction.objectStore("drafts");
		const write = (draft: ChatDraft) => {
			if (draft.draft || draft.queued.length || draft.outbox?.length) store.put(draft, key);
			else store.delete(key);
		};
		if (value.outbox === undefined) {
			const existing = store.get(key);
			existing.onsuccess = () => write({ ...value, outbox: existing.result?.outbox });
		} else write(value);
		transaction.oncomplete = () => resolve();
		transaction.onerror = () => reject(transaction.error);
		transaction.onabort = () => reject(transaction.error);
	});
}
