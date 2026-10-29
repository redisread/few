# Palette 衣谱

个人胶囊衣橱：管理衣物、组合穿搭、记录清理历史、批量恢复与查看统计。

一个仓库、一个 Cloudflare Worker，同时托管 React SPA 与 Hono API；D1 保存业务数据，私有 R2 保存图片。登录采用 Better Auth 邮箱密码，验证邮箱后才能访问业务功能。

## 本地开发

使用 `.node-version` 中的 Node、`.corepack-version` 中的 Corepack，以及 `package.json#packageManager` 中固定版本与哈希的 pnpm。当前 Node 分发自带所需 Corepack；不执行 `corepack enable`，不替换全局 pnpm。首次调用可能下载并缓存 pnpm。

```sh
node scripts/check-toolchain.mjs
corepack pnpm install --frozen-lockfile
node -e 'require("node:fs").writeFileSync(".dev.vars", "BETTER_AUTH_SECRET=" + require("node:crypto").randomBytes(32).toString("hex") + "\n", {flag: "wx", mode: 0o600})'
corepack pnpm db:migrate:local
corepack pnpm dev
```

本地地址 http://localhost:5173。D1/R2 使用本地模拟；本地邮件不证明真实投递。浏览器测试为隔离测试账户写入本地邮箱验证夹具，不提供生产绕过接口。

```sh
corepack pnpm check
corepack pnpm exec playwright install chromium
corepack pnpm test:e2e
corepack pnpm audit --audit-level=high
```

## 目录

- `apps/web/app/`：路由、应用布局与会话入口。
- `apps/web/src/features/`：按认证、衣橱、穿搭、图片、清理、回收站、统计、账户组织界面与交互。
- `apps/web/src/components/`：跨功能组件和 shadcn/ui 基础组件。
- `packages/api/`：Zod 输入/响应契约与分类字典；纯业务判定位于 Web domain。
- `apps/web/app/api/`：HTTP 校验、会话与服务调用。
- `apps/web/src/server/services/`：业务操作、快照读取、图片上传与回收。
- `packages/db/`：Drizzle 表定义、连接与 SQL 编译；版本守卫留在 Web 产品代码。
- `apps/web/drizzle/`：有序迁移；`tests/`：Worker 集成测试与 Playwright 用例。

## 共享能力与运行环境

已实施 auth、db、api、email、storage、jobs、observability、config 八个工作区包。billing、ai、i18n 保留未启用说明，移动/桌面保留未来应用说明。包清单和归属见 [架构规则](docs/architecture.md)。

默认开发与测试均使用本地 D1/R2、真实本地认证及内存邮件收件箱，无需 Resend 密钥。收件箱仅进程内可供调试读取，不向浏览器开放或持久化；本地完整认证验证由集成测试覆盖。测试默认阻断 fetch 外网，生产 adapter 用拦截响应验证。生产环境显式 EMAIL_TRANSPORT=resend，缺配置失败。

根 Vite/Wrangler/测试配置与命令入口保留，便于继续使用现有 CI 和 Workers Builds；运行时代码与 SQL 历史归应用。corepack pnpm check 包含静态依赖检查、独立契约/Worker 包类型检查及原有质量检查。

## 文档与发布

[技术方案](技术方案.md)、[产品决策](产品决策.md)、[任务与验收](tasks/todo.md)、[验证记录](tasks/evidence.md)、[部署说明](docs/deployment.md)。

`corepack pnpm build` 显式选择 Cloudflare production 环境，`corepack pnpm dev` 使用本地默认环境。生产域名为 https://palette.jiahongw.com；当前实际发布和邮件验证状态以验证记录为准。
