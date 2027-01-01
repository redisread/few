# Few｜极简衣橱开发指引

本文覆盖本地开发环境、常用命令、NSH 客户端开发入口与提交前的验证要求。部署与生产运维见 [部署说明](deployment.md)，架构与数据边界见 [架构规则](architecture.md)。

## 1. 环境与工具链

- Node 版本遵循 `.node-version`（`package.json#engines` 声明兼容区间 `>=24.19.0 <25`）；CI 与 Cloudflare 构建固定使用 `.node-version` 基线。
- 包管理器使用 pnpm，版本与校验值以 `package.json#packageManager` 为准，提交 `pnpm-lock.yaml`，不混用 npm/yarn；不追随 `latest`。
- 统一入口为 `node scripts/run-toolchain.mjs check|build|deploy|pnpm <参数…>`：工具链不在已验证 Corepack 名单内时，引导程序会临时取得 `.corepack-version` 指定的备用版本并重新校验。已有兼容环境内也可以直接使用 `corepack pnpm`。已验证版本名单由 `scripts/toolchain.mjs` 维护。

```sh
node scripts/run-toolchain.mjs check
node scripts/run-toolchain.mjs pnpm install --frozen-lockfile
```

## 2. 本地启动

```sh
node -e 'require("node:fs").writeFileSync(".dev.vars", "BETTER_AUTH_SECRET=" + require("node:crypto").randomBytes(32).toString("hex") + "\n", {flag: "wx", mode: 0o600})'
node scripts/run-toolchain.mjs pnpm db:migrate:local
node scripts/run-toolchain.mjs pnpm dev
```

- 默认地址为 `http://localhost:5173`。
- 本地使用隔离的 D1/R2 模拟和本地内存邮件收件箱，不需要生产凭据；不要提交 `.dev.vars`。
- Vite 根目录为 `apps/web`；`/api/*` 由 Worker 入口 `apps/server/src/index.ts` 在同一 Worker 内处理。开发状态持久化到根目录 `.wrangler/state`。

## 3. 常用命令

| 命令 | 说明 |
| --- | --- |
| `node scripts/run-toolchain.mjs pnpm dev` | 启动本地 Vite + Worker 开发服务 |
| `node scripts/run-toolchain.mjs pnpm check` | 完整质量检查：工具链、Web 图标、架构边界、类型检查、Biome lint、Vitest、生产构建与 `wrangler deploy --dry-run` |
| `node scripts/run-toolchain.mjs pnpm typecheck` | 根项目、Worker、`@few/api` 与共享包 TypeScript 检查 |
| `node scripts/run-toolchain.mjs pnpm lint` / `pnpm format` | Biome 检查 / 格式化 |
| `node scripts/run-toolchain.mjs pnpm test` | Vitest：Worker/API 集成测试 |
| `node scripts/run-toolchain.mjs pnpm test:e2e` | Playwright 浏览器回归（`tests/e2e`，桌面与手机视口，串行运行） |
| `node scripts/run-toolchain.mjs pnpm audit --audit-level=high` | 依赖高危漏洞审计 |
| `node scripts/run-toolchain.mjs pnpm db:generate` | 由 Drizzle schema 生成新的 SQL 迁移 |
| `node scripts/run-toolchain.mjs pnpm db:migrate:local` | 应用迁移到本地 D1 |
| `node scripts/run-toolchain.mjs pnpm cf-typegen` | 由 `wrangler.jsonc` 重新生成 `worker-configuration.d.ts` |
| `node scripts/run-toolchain.mjs pnpm icons:generate` / `check:icons` | 生成/校验品牌图标（`design/brand/hanger.svg` → Web 图标） |

浏览器回归首次运行前需安装 Chromium：`node scripts/run-toolchain.mjs pnpm exec playwright install --only-shell chromium`（若本机缺系统依赖可加 `--with-deps`）。`tests/e2e` 通过 `playwright.config.ts` 启动本地服务并串行执行，避免多个进程争用本地 D1；若已有最新 `dist/` 构建产物，可传 `FEW_E2E_SKIP_BUILD=1` 跳过重复构建。CI 通过 9 分片矩阵并发运行（每片独立 runner 与本地 D1）。

## 4. 目录与代码约定

- `apps/web/`：Few Web 页面、组件、样式与 PWA 静态资源。
- `apps/server/`：Cloudflare Worker 入口、Hono API、认证装配、服务端用例、公开演示模式与定时任务。
- `apps/mobile/`：NSH iOS/Android 客户端与回归测试；开发入口见 [apps/mobile/README.md](../apps/mobile/README.md)。
- `packages/`：共享契约、领域规则、数据库（含 `packages/db/migrations/`）、认证、邮件、存储、任务与可观测性等包。
- `docs/`：架构、产品与设计、开发、部署和 PWA 文档。
- `design/`：品牌源、演示图片与视觉原型；`scripts/`：工具链与校验脚本。

```text
apps/web/        React SPA：app（路由与外壳）、src/features（wardrobe、outfits、stats、trash、account、auth、media、pwa）、
                 src/components/ui（基础 UI）、src/navigation、src/styles
apps/server/     src/index.ts（Hono + scheduled）、routes/、services/、db/commit.ts、demo/、middleware/、auth*.ts
apps/mobile/     NSH iOS/Android 客户端（TSX 页面 + native/ios、native/android + tests/）
packages/        api、domain、db（含 migrations/）、auth、email、config、storage、jobs、observability
scripts/         工具链、架构边界测试、图标生成、演示图上传
tests/           Vitest 集成测试与 Playwright 回归
design/          品牌源、演示图片与视觉原型
docs/            项目文档
```

- 前端按功能组织，通用 UI 不访问业务 API；跨功能只导入明确公开的组件或接口。依赖方向与浏览器/Worker/移动端边界见 [architecture.md](architecture.md)。
- TypeScript 使用 strict；外部输入由 Zod 校验；不用 `any` 或双重断言掩盖绑定契约问题。`Env` 通过 Wrangler 生成。
- 数据库迁移必须可复现，不依赖生产手工改表；多对象写入使用 revision 守卫和 D1 batch，事务失败必须零部分提交。表定义与迁移位于 `packages/db/src/schema` 与 `packages/db/migrations`。
- 价格用整数分；清理/购入日期保持日历日期；操作时间使用 UTC 毫秒；共享业务规则保持纯函数并由服务端再次校验。

## 5. 数据库迁移

修改 `packages/db/src/schema` 后运行 `db:generate`，审查生成的 SQL 与索引，再应用本地迁移并运行测试：

```sh
node scripts/run-toolchain.mjs pnpm db:generate
node scripts/run-toolchain.mjs pnpm db:migrate:local
node scripts/run-toolchain.mjs pnpm test
```

生产迁移由部署入口执行（`deploy` 先远程迁移再发布），回滚与 D1 Time Travel 见 [部署说明](deployment.md)。

## 6. 演示数据与品牌资源

- 演示衣橱原稿位于 `apps/server/src/demo/fixture.ts`，24 张样例图及其清单在 `design/demo-images/` 与 `apps/server/src/demo/images.json`。`node scripts/upload-demo-images.mjs --check` 校验素材完整性，`--local` 上传本地 R2，`--remote` 上传生产 `few-images`（目标由 `wrangler.jsonc` 的 production 配置限定）。详见 [design/demo-images/README.md](../design/demo-images/README.md)。
- 更换品牌图形时修改 `design/brand/hanger.svg` 后运行 `pnpm icons:generate`，并提交生成的 Web 图标。

## 7. NSH 客户端开发

iOS/Android 客户端位于 `apps/mobile`，使用 NSH 宿主与同一套 `@few/api` 契约。完整入口见 [apps/mobile/README.md](../apps/mobile/README.md)，常用命令：

```sh
corepack pnpm install --frozen-lockfile
node --test apps/mobile/tests/client.unit.mjs
nsh check apps/mobile
nsh test apps/mobile
nsh package apps/mobile --target web --out /tmp/few-nsh-web
node apps/mobile/tests/web-smoke.mjs "/tmp/few-nsh-web/Few 极简衣橱"
```

- 客户端本地后端使用 `apps/mobile/README.md` 中的独立端口与 `.dev.vars` 配置；NSH Web 与原生回归共用的本地 D1 请串行运行，轮次之间间隔 60 秒，避免触发认证限流。
- 原生 iOS 模拟器使用 Xcode、XcodeGen 与 NSH 0.12.0 的 `nsh-embed-ios.zip`；Android 使用 JDK 17、Gradle 8.11.1、Android SDK 35 与 `nsh-embed-android.zip` 中的 `nsh.aar`。

## 8. 验证与提交

- 提交前至少运行 `node scripts/run-toolchain.mjs pnpm check`；涉及用户可见行为时补充 `pnpm test:e2e` 或 `node --test apps/mobile/tests/client.unit.mjs`。若完整检查受环境或并行工作影响，明确记录实际阻塞，不能声称全套通过。
- 测试覆盖权限、并发、失败回滚和用户可观察行为，不只是复述实现断言；浏览器测试覆盖实际 API 的完整流程。新增关键规则时做一次可恢复的条件变异实验，确认测试能抓到错误。
- 按可验证切片提交，提交说明描述具体行为；PR 同时列出验证证据与尚未验证事项。
- 凡涉及 Web（`apps/web`）或移动端（`apps/mobile`）UI、样式、布局或动效的改动，提交 PR 前须按 [.agents/skills/few-visual-testing/SKILL.md](../.agents/skills/few-visual-testing/SKILL.md) 执行视觉测试闭环，并按 `.github/PULL_REQUEST_TEMPLATE.md` 在 PR 描述中附验收矩阵与可直接渲染的 `![...](https://github.com/user-attachments/assets/...)` 前后对比测试截图（禁止提交临时验证 PNG 到仓库）。只写 `/tmp/...` 本地路径或“已截图”文字无效；人类使用 PR 编辑框 Attach files，Agent 使用已登录 `gh >= 2.99.0` 的 `gh pr edit/comment --attach` 上传到 GitHub 原生附件，禁止使用 opencli browser 或第三方图床。
- 构建产物、测试账户秘密、令牌、数据库和私人图片不提交。
- 本仓库通过 [Stamp](https://stamp.build/gh/redisread/few) 创建、评审和合并 PR；等待独立审查与 CI 通过后再合并。
