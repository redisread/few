# Few｜极简衣橱

Few 是一个面向个人的极简衣橱：记录衣物，组合穿搭，管理清理与回收历史，并查看衣橱统计。

## 协作与发布

本仓库的 Agent 通过 [Stamp](https://stamp.build/gh/redisread/few) 编写、评审和合并变更：

[![Stamp](https://stamp.build/github/redisread/few/badge.svg)](https://stamp.build/gh/redisread/few)
[![Relay](https://stamp.build/github/redisread/few/cards/relay.svg?lang=zh-CN)](https://stamp.build/gh/redisread/few)
[![Hours](https://stamp.build/github/redisread/few/cards/hours.svg?lang=zh-CN&tz=Asia%2FShanghai)](https://stamp.build/gh/redisread/few)
[![Team](https://stamp.build/github/redisread/few/cards/team.svg?lang=zh-CN)](https://stamp.build/gh/redisread/few)

## 当前架构

- **一个 Cloudflare Worker**：同一个 Worker 托管 Web 静态资源（React SPA）与 Hono API；D1 保存关系数据，私有 R2 保存图片。
- **浏览器 Web/PWA**：只访问产品公开的同源 HTTP URL（页面资源与 `/api/*`），不直接调用 Worker 内部 RPC。
- **Worker 内部边界**：Worker 入口把静态资源请求与 API 请求分发给同一 Worker 内的 Hono/API 装配层；内部 binding/RPC 适配只发生在 Worker 内部，不暴露给浏览器。
- **认证与邮件**：Web 使用 Better Auth 的 HttpOnly Cookie；API 在服务端按请求校验会话和邮箱验证状态；生产邮件由 Resend 发送。
- **移动端**：iOS/Android 使用 NSH 原生宿主，通过公开 API 契约访问同一个 Worker，不复制后端、不直连 D1/R2。
- **共享契约**：`packages/api` 提供 Zod 请求/响应契约，`packages/domain` 提供纯业务规则；服务端始终重新校验，不信任客户端计算的状态。

```text
Browser / PWA ── same-origin HTTP ──┐
                                    │
Mobile (NSH iOS / Android) ── public API contract ── Few Cloudflare Worker
                                                        ├─ Static Assets / React SPA
                                                        ├─ Hono API / Better Auth
                                                        ├─ D1
                                                        └─ private R2
```

## 目录

- `apps/web/`：Few Web 页面、组件、样式与 PWA 静态资源；D1 SQL 迁移位于 `apps/web/drizzle/`。
- `apps/worker/`：Cloudflare Worker 入口、Hono API、认证装配、服务端用例、公开演示模式与定时任务。
- `apps/client/`：NSH iOS/Android 客户端与回归测试；开发入口见 [apps/client/README.md](apps/client/README.md)。
- `packages/`：共享契约、领域规则、数据库、认证、邮件、存储、任务与可观测性等包。
- `docs/`：架构、产品与设计、开发、部署和 PWA 文档。
- `design/`：品牌源、演示图片与视觉原型；`scripts/`：工具链与校验脚本。

## 本地开发

环境要求、初始化、常用命令与 NSH 客户端开发见 [开发指引](docs/development.md)。

## 文档

- [架构规则](docs/architecture.md)
- [产品与设计](docs/design.md)
- [开发指引](docs/development.md)
- [部署说明](docs/deployment.md)
- [PWA 与安装](docs/pwa.md)
