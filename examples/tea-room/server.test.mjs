import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
// 使用博客根目录已安装的前端客户端，示例运行时不需要它。
import { io } from "socket.io-client";
import { createTeaRoom } from "./server.mjs";

async function fixture(t) {
	const room = createTeaRoom();
	const server = room.listen(0);
	await once(server, "listening");
	const origin = "http://127.0.0.1:" + server.address().port;
	const sockets = [];
	t.after(async () => {
		for (const socket of sockets) socket.disconnect();
		await room.close();
	});

	function request(path, { body, cookie, from = origin } = {}) {
		return fetch(origin + "/chat-api/" + path, {
			method: body ? "POST" : "GET",
			headers: { Origin: from, Cookie: cookie ?? "", "Content-Type": "application/json" },
			body: JSON.stringify(body),
		});
	}

	async function enter(nick) {
		const response = await request("guest/", { body: { nick, email: "guest@example.com", website: "" } });
		assert.equal(response.status, 200);
		const cookie = response.headers.get("set-cookie");
		assert.match(cookie, /HttpOnly; SameSite=Strict/);
		const { user } = await response.json();
		assert.deepEqual(Object.keys(user).sort(), ["id", "kind", "nick"]);
		return { user, cookie: cookie.split(";")[0] };
	}

	function client(cookie, transport = "websocket", from = origin) {
		const socket = io(origin, {
			path: "/chat-api/socket.io", transports: [transport], reconnection: false, forceNew: true,
			extraHeaders: { Cookie: cookie, Origin: from },
		});
		sockets.push(socket);
		return socket;
	}
	return { request, enter, client };
}

const ask = (socket, event, value = {}) => socket.timeout(2000).emitWithAck("chat:" + event, value);

test("两位访客通过 WebSocket 与轮询同步在线状态、消息、已读位置", { timeout: 10000 }, async t => {
	const { request, enter, client } = await fixture(t);
	assert.deepEqual((await (await request("messages/")).json()).messages, []);
	assert.equal((await (await request("session")).json()).user, null);
	assert.equal((await (await request("settings/")).json()).settings.guestCanSpeak, true);

	const a = await enter("红茶");
	const b = await enter("绿茶");
	const writer = client(a.cookie);
	await once(writer, "connect");
	const presence = once(writer, "chat:presence");
	const reader = client(b.cookie, "polling");
	await once(reader, "connect");
	assert.equal((await presence)[0].length, 2);
	assert.equal((await ask(writer, "sync")).user.id, a.user.id);

	const event = once(reader, "chat:message");
	const payload = { clientId: crypto.randomUUID(), text: " 在吗？ ", mentions: [], threadRootId: null, replyTo: null };
	const sent = await ask(writer, "send", payload);
	assert.equal(sent.ok, true);
	assert.equal(sent.message.text, "在吗？");
	assert.deepEqual((await event)[0], sent.message);
	assert.deepEqual(await ask(writer, "send", payload), sent);
	const busy = await ask(writer, "send", { ...payload, clientId: "retry" });
	assert.equal(busy.status, 429);
	assert.ok(busy.retryAfterMs > 0);
	const sync = await ask(reader, "sync");
	assert.deepEqual(sync.messages, [sent.message]);
	assert.equal(sync.reading.unreadCount, 1);
	assert.equal((await (await request("members/")).json()).onlineCount, 2);
	assert.equal((await (await request("profile/?id=" + a.user.id)).json()).profile.messageCount, 1);
	assert.equal((await (await request("federation/presence/")).json()).enabled, false);
	assert.equal((await ask(reader, "read", { id: sent.message.id })).reading.unreadCount, 0);
	assert.equal((await (await request("reading/", b)).json()).reading.lastReadId, sent.message.id);
	const receipts = await (await request("messages/receipts/?ids=1", a)).json();
	assert.equal(receipts.receipts[1].readers[0].id, b.user.id);

	const departed = once(writer, "chat:presence");
	reader.disconnect();
	assert.deepEqual((await departed)[0], [a.user]);
	const loggedOut = once(writer, "disconnect");
	await request("logout/", { ...a, body: {} });
	await loggedOut;
	assert.equal((await (await request("session", a)).json()).user, null);
});

test("拒绝跨源请求、无会话连接、非法文本和未实现的功能", { timeout: 10000 }, async t => {
	const { request, enter, client } = await fixture(t);
	const from = "http://localhost:4321";
	assert.equal((await request("guest/", { body: { nick: "访客" }, from })).status, 403);
	assert.equal((await request("guest/", { body: { nick: "    " } })).status, 400);
	assert.equal((await request("reading")).status, 401);
	assert.equal((await request("waline/", { body: {} })).status, 501);
	await once(client(""), "connect_error");
	const { cookie } = await enter("山茶");
	await once(client(cookie, "websocket", from), "connect_error");
	const socket = client(cookie);
	await once(socket, "connect");
	assert.equal((await ask(socket, "send", { clientId: "id", text: "a".repeat(1001) })).ok, false);
	assert.equal((await ask(socket, "send", { clientId: "id", text: " " })).status, 400);
	assert.equal((await ask(socket, "send", { clientId: "id", sticker: "id" })).status, 501);
	assert.equal((await ask(socket, "read", { id: 12345 })).ok, false);
	assert.equal((await ask(socket, "pin")).status, 501);
});
