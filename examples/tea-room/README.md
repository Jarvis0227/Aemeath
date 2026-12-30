# 茶室本机示例

该服务只监听 `127.0.0.1:8788`。打开两个独立的浏览器会话，就可以在 Aemeath 的 `/chat/` 页面测试发送、引用回复、在线状态和已读回执。聊天记录只保存在内存里。请勿用于公网部署。

## 启动

在仓库根目录执行以下命令。测试用的 `socket.io-client` 来自博客根目录。

```sh
pnpm install --frozen-lockfile
pnpm --dir examples/tea-room install --frozen-lockfile
pnpm --dir examples/tea-room test
pnpm --dir examples/tea-room start
```

把 [chatConfig.ts](../../src/config/chatConfig.ts) 的 `enabled` 改成 `true`，在另一个终端运行 `pnpm dev --host 127.0.0.1`。打开 Astro 输出的地址，进入「听雨茶室」。第一位访客使用普通窗口，第二位使用隐私窗口，邮箱可填 `visitor@example.com`。测试结束后停掉两个进程并将 `enabled` 改回 `false`。

示例不含跨站转发、账号管理、媒体上传和点歌服务。部署自己的站内服务或申请跨站互联，请查阅[听雨茶室接入指南](../../docs/tea-room.md)。

[服务端示例](server.mjs) · [集成测试](server.test.mjs) · [前端调用](../../src/components/chat/ChatRoom.svelte)
