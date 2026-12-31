# Few｜极简衣橱

Few 是一个面向个人的极简衣橱：记录衣物，组合穿搭，管理清理与回收历史，并查看衣橱统计。

> Few 的中文产品名为“极简衣橱”。仓库历史、Cloudflare 资源名和包名中的 `palette` 暂时保留兼容性；这不代表对外产品仍使用 Palette 品牌。

## 当前架构

- **一个 Cloudflare Worker**：同一个 Worker 托管 Web 静态资源（React SPA）与 Hono API；D1 保存关系数据，私有 R2 保存图片。
- **浏览器 Web**：浏览器只访问产品公开的同源 HTTP URL（页面资源与 `/api/*`）。浏览器不会直接调用 Worker 内部 RPC。
- **Worker 内部边界**：Worker 入口把静态资源请求与 API 请求分发给同一 Worker 内的 Hono/API 装配层；如部署适配需要使用 binding/RPC，调用只发生在 Worker 内部，不能把内部对象或 RPC 暴露给浏览器。
- **认证**：Web 使用 Better Auth 的 HttpOnly Cookie；API 在服务端按请求会话校验用户和邮箱验证状态。
- **移动端**：iOS/Android 通过公开 API 契约访问同一个 Worker，不复制后端、不直连 D1/R2。当前仓库仍有 Expo 应用；NSH 原生宿主是 Few 的目标迁移方向，由代码线单独推进，本文不把未合并迁移写成已完成事实。
- **tRPC 评估**：移动端保留公开 HTTP API 契约作为稳定边界。tRPC 可以作为内部/共享客户端的候选协议，但只有在移动端能稳定使用、错误与版本兼容策略明确、并完成独立回归后才迁移；不能因为 Web 使用内部适配就要求移动端直连内部 RPC。

```text
Browser ── same-origin HTTP ──┐
                              │
Mobile (Expo → NSH migration) ── public API contract ── Few Cloudflare Worker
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
- `apps/mobile/`：当前 Expo iOS/Android 应用；NSH 宿主迁移状态以代码线任务和验证记录为准。
- `packages/api/`：共享 Zod 请求/响应契约与字典。
- `packages/db/`：数据库表定义、连接和 SQL 编译。
- `tasks/`：任务与验收记录；`docs/`：架构、部署和 ADR。

## 范围状态

- **已实现**：单 Worker Web/API、Better Auth 邮箱认证、D1/R2、衣物/穿搭/清理/回收站核心流程、本地隔离测试。
- **保留但未启用**：billing、AI、i18n 等能力仅作为未来包边界说明。
- **冻结/兼容**：仓库名、npm 包名、Cloudflare Worker/D1/R2 资源名中的 `palette` 暂不改动，避免破坏部署和依赖。
- **未实现或迁移中**：Tauri 桌面端不属于当前交付；移动端 NSH 宿主迁移、tRPC 移动端选型需以独立代码线和实测证据为准。

## 文档入口

- [架构规则](docs/architecture.md)
- [技术方案](技术方案.md)
- [产品决策](产品决策.md)
- [任务与验收](tasks/todo.md)
- [验证记录](tasks/evidence.md)
- [部署说明](docs/deployment.md)
