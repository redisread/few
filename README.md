# Palette 衣谱

个人胶囊衣橱：管理衣物、组合穿搭、记录清理历史、批量恢复与查看统计。

一个仓库、一个 Cloudflare Worker，同时托管 React SPA 与 Hono API；D1 保存业务数据，私有 R2 保存图片。登录采用 Better Auth 邮箱密码，验证邮箱后才能访问业务功能。

## 本地开发

使用 `.node-version` 中的 Node 和 `package.json` 中的 pnpm 版本。

```sh
pnpm install --frozen-lockfile
node -e 'require("node:fs").writeFileSync(".dev.vars", "BETTER_AUTH_SECRET=" + require("node:crypto").randomBytes(32).toString("hex") + "\n", {flag: "wx", mode: 0o600})'
pnpm db:migrate:local
pnpm dev
```

本地地址 http://localhost:5173。D1/R2 使用本地模拟；本地邮件不证明真实投递。浏览器测试为隔离测试账户写入本地邮箱验证夹具，不提供生产绕过接口。

```sh
pnpm check
pnpm exec playwright install chromium
pnpm test:e2e
pnpm audit --audit-level=high
```

## 目录

- `src/client/app/`：路由、应用布局与会话入口。
- `src/client/features/`：按认证、衣橱、穿搭、图片、清理、回收站、统计、账户组织界面与交互。
- `src/client/components/`：跨功能组件和 shadcn/ui 基础组件。
- `src/shared/`：Zod 输入契约、分类字典和纯业务规则。
- `src/server/routes/`：HTTP 校验、会话与服务调用。
- `src/server/services/`：业务操作、快照读取、图片上传与回收。
- `src/server/db/`：Drizzle 表定义、版本守卫提交器。
- `drizzle/`：有序迁移；`tests/`：Worker 集成测试与 Playwright 用例。

## 文档与发布

[技术方案](技术方案.md)、[产品决策](产品决策.md)、[任务与验收](tasks/todo.md)、[验证记录](tasks/evidence.md)、[部署说明](docs/deployment.md)。

`pnpm build` 显式选择 Cloudflare production 环境，`pnpm dev` 使用本地默认环境。生产域名为 https://palette.jiahongw.com；当前实际发布和邮件验证状态以验证记录为准。
