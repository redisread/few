# Few｜极简衣橱架构规则

状态：文档收口稿（2026-12-31）。当前实现以源码、`package.json` 和 `wrangler.jsonc` 为准；目标架构、迁移中的 NSH 宿主和未启用能力均明确标注，不把计划写成事实。

## 1. 运行边界

Few 使用一个 Cloudflare Worker：同一个 Worker 托管 React SPA 静态资源与 Hono API，并绑定 D1、私有 R2、定时任务和认证配置。`wrangler.jsonc` 的 `main` 指向 Web Worker 入口，静态资源由 Workers Static Assets 提供，`/api/*` 由 Worker-first 规则交给 Hono。

```text
Browser
  └─ same-origin HTTP: HTML/assets + /api/*
                         │
                         ▼
                 Few Cloudflare Worker
                 ├─ Static Assets / React SPA
                 ├─ Hono API / Better Auth
                 ├─ D1
                 ├─ private R2
                 └─ scheduled handler
```

浏览器不会直接调用 Worker 内部 RPC、binding 对象或 D1/R2。Worker 内部如果需要把 Web 请求交给 API 装配层，应使用同一 Worker 内可执行的 adapter/binding/RPC 适配；该适配是部署实现细节，不是浏览器协议，也不能暴露为公开接口。

## 2. 客户端边界

| 客户端 | 当前/目标状态 | 访问方式 | 禁止事项 |
| --- | --- | --- | --- |
| Web/PWA | 当前实现 | 同源 HTTP 到同一 Worker；Cookie 会话由 Better Auth 管理 | 不直连 D1/R2，不调用内部 RPC |
| iOS/Android | 当前仓库保留 Expo；NSH 宿主迁移由代码线推进 | 通过公开 API 契约访问 Worker | 不复制后端，不直连 D1/R2，不假定内部 binding 可用 |
| Desktop/Tauri | 未实现/冻结 | 暂无当前运行时 | 不把未来 Tauri 目录写成已实现产品 |

移动端的公开 API 契约是独立稳定边界。tRPC 可以作为候选的共享业务协议，但需先完成：客户端运行时可用性、认证/刷新、错误码、版本兼容、离线/上传边界和 iOS/Android 回归。未完成前不得把 tRPC 或内部 RPC 作为移动端既定协议。

## 3. 代码归属

```text
apps/
  web/       当前 Web、Worker/Hono 装配、服务端用例、D1 migrations
  mobile/    当前 Expo iOS/Android 应用；NSH 迁移状态以代码线验证为准
packages/
  api/       共享 Zod 请求/响应契约与字典
  db/        表定义、连接和 SQL 编译
  auth/      认证相关共享能力（如启用）
  ...        未启用能力的边界说明，不代表已有实现
docs/        架构、部署、ADR 与验证说明
tasks/       任务和验收记录
```

- Web 页面和 Web 产品逻辑归 `apps/web`。
- Hono 路由、认证上下文、服务端用例和迁移执行归 Web Worker 的服务端装配。
- 表定义和可跨客户端消费的请求/响应契约可放 `packages/`；不把衣橱业务判定塞入通用包。
- Mobile 通过契约消费服务，不携带服务器秘密，不复制数据库逻辑。

## 4. 数据与提供商

D1 保存关系数据，R2 保存私有图片。所有权限、`user_id` 隔离、revision 校验和事务边界由 Worker 服务端重新验证。浏览器和移动端不能凭客户端状态或共享 schema 获得服务端权限。

Better Auth 负责邮箱密码、会话、验证邮箱和重置密码；Resend 是生产邮件提供商，本地邮件使用隔离 fake/in-memory adapter。billing、AI、i18n 等能力保留为未启用边界；不能在 README 或架构图中声称这些能力已经接通。

## 5. 历史兼容与状态词

- **当前实现**：源码与配置已经验证存在并由默认命令覆盖。
- **保留/兼容**：历史资源名、包名或仓库名仍需兼容，但不代表对外品牌继续使用旧名。
- **冻结**：方向保留，当前不实现或不继续扩大范围。
- **迁移中**：已有代码线和验证任务，合并前不得当作完成。
- **未实现**：只有设计/目录/说明，没有可运行交付。

文档引用旧名称时必须说明它是历史兼容名；品牌、资源名、包名、NSH 版本和应用源码的变更由独立代码线处理，不在文档线偷偷改动。

## 6. 验收

架构文档变更的最低检查：

- 文档中的 Worker 数量、静态资源/API 关系与 `wrangler.jsonc` 一致；
- Web 浏览器协议没有被写成内部 RPC；
- Mobile 协议、NSH/Expo 状态和 tRPC 选型没有被写成未验证事实；
- README、AGENTS、技术方案、产品决策和 ADR 没有互相冲突的品牌/部署描述；
- 运行 `node scripts/run-toolchain.mjs pnpm check`，若受其他代码线或本机环境影响，记录实际阻塞。
