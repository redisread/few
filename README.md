# Few｜极简衣橱

Few 是一个面向个人的极简衣橱：记录衣物，组合穿搭，管理清理与回收历史，并查看衣橱统计。

> Few 的中文产品名为“极简衣橱”。运行时身份、协议、资源和客户端标识统一使用 Few；历史记录中的 Palette 文字仅用于说明迁移前状态。

## 当前架构

- **一个 Cloudflare Worker**：同一个 Worker 托管 Web 静态资源（React SPA）与 Hono API；D1 保存关系数据，私有 R2 保存图片。
- **浏览器 Web**：浏览器只访问产品公开的同源 HTTP URL（页面资源与 `/api/*`）。浏览器不会直接调用 Worker 内部 RPC。
- **Worker 内部边界**：Worker 入口把静态资源请求与 API 请求分发给同一 Worker 内的 Hono/API 装配层；如部署适配需要使用 binding/RPC，调用只发生在 Worker 内部，不能把内部对象或 RPC 暴露给浏览器。
- **认证**：Web 使用 Better Auth 的 HttpOnly Cookie；API 在服务端按请求会话校验用户和邮箱验证状态。
- **移动端**：iOS/Android 通过公开 API 契约访问同一个 Worker，不复制后端、不直连 D1/R2。NSH 是当前 iOS/Android 原生宿主；Expo 已从仓库清理，历史任务仍保留为迁移记录。
- **tRPC 评估**：移动端保留公开 HTTP API 契约作为稳定边界。tRPC 可以作为内部/共享客户端的候选协议，但只有在移动端能稳定使用、错误与版本兼容策略明确、并完成独立回归后才迁移；不能因为 Web 使用内部适配就要求移动端直连内部 RPC。

```text
Browser ── same-origin HTTP ──┐
                              │
Mobile (NSH iOS / Android) ── public API contract ── Few Cloudflare Worker
                                                          ├─ Static Assets / React SPA
                                                          ├─ Hono API / Better Auth
                                                          ├─ D1
                                                          └─ private R2
```

## 本地开发

项目使用 Corepack 选择已验证的 pnpm 版本；Node 版本遵循 `.node-version`。

```sh
node scripts/run-toolchain.mjs check
node scripts/run-toolchain.mjs pnpm install --frozen-lockfile
node -e 'require("node:fs").writeFileSync(".dev.vars", "BETTER_AUTH_SECRET=" + require("node:crypto").randomBytes(32).toString("hex") + "\n", {flag: "wx", mode: 0o600})'
node scripts/run-toolchain.mjs pnpm db:migrate:local
node scripts/run-toolchain.mjs pnpm dev
```

默认地址是 `http://localhost:5173`，本地使用隔离的 D1/R2 模拟和本地邮件收件箱，不需要生产凭据。

```sh
node scripts/run-toolchain.mjs pnpm check
node scripts/run-toolchain.mjs pnpm test:e2e
node scripts/run-toolchain.mjs pnpm audit --audit-level=high
```

## 目录

- `apps/web/`：Few Web 页面、Hono API 装配、服务端用例和数据库迁移。
- NSH iOS/Android 宿主由移动端代码线维护；Expo 应用已删除。
- `packages/api/`：共享 Zod 请求/响应契约与字典。
- `packages/db/`：数据库表定义、连接和 SQL 编译。
- `tasks/`：任务与验收记录；`docs/`：架构、部署和 ADR。

## 范围状态

- **已实现**：单 Worker Web/API、Better Auth 邮箱认证、D1/R2、衣物/穿搭/清理/回收站核心流程、本地隔离测试。
- **保留但未启用**：billing、AI、i18n 等能力仅作为未来包边界说明。
- **运行时迁移**：Few Worker、D1、R2、域名、协议、邮件和原生身份按 `tasks/few-runtime-identity-migration.md` 的阶段顺序迁移；资源创建与生产切换需独立验收。
- **未实现或迁移中**：Tauri 桌面端不属于当前交付；移动端 NSH 运行状态以代码线和实测证据为准；tRPC 仍需独立评估。

## 协作与发布

本仓库的 Agent 通过 [Stamp](https://stamp.build/gh/redisread/few) 编写、评审和合并变更。仓库改名为 `redisread/few` 后，以下协作卡片链接会直接生效：

[![Stamp](https://stamp.build/github/redisread/few/badge.svg)](https://stamp.build/gh/redisread/few)
[![Relay](https://stamp.build/github/redisread/few/cards/relay.svg?lang=zh-CN)](https://stamp.build/gh/redisread/few)
[![Hours](https://stamp.build/github/redisread/few/cards/hours.svg?lang=zh-CN&tz=Asia%2FShanghai)](https://stamp.build/gh/redisread/few)
[![Team](https://stamp.build/github/redisread/few/cards/team.svg?lang=zh-CN)](https://stamp.build/gh/redisread/few)


- [架构规则](docs/architecture.md)
- [技术方案](技术方案.md)
- [产品决策](产品决策.md)
- [任务与验收](tasks/todo.md)
- [验证记录](tasks/evidence.md)
- [部署说明](docs/deployment.md)
