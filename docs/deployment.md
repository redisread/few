# 部署与运维

## 目标资源

- 账户：`e3afbb613458022947cd9dc9f5bd6334`
- Worker：`few`，域名：`few.jiahongw.com`
- D1：`few` / `fe1189c9-a557-4f0c-9537-b011c9706b1a`
- R2：`few-images`，私有，应用鉴权后读取
- 发信地址：`noreply@few.jiahongw.com`

`wrangler.jsonc` 是正式 Few 配置；production 显式重复非继承的绑定与 secrets 声明。Vite 在构建时选择环境，不能用部署时切换环境来重定向旧产物。默认环境仅供本地模拟，线上仅部署 Few production 配置。

## 首次开通

1. 在 Resend 添加并验证 `few.jiahongw.com`；按供应商生成的记录配置两条发送 CNAME 与 DKIM TXT，关闭点击追踪，保留验证码链接原样。
2. 在邮箱二次验证完成后，创建仅限该子域 Sending access 的 `few-production` 密钥，通过受保护文件/stdin上传为 Worker `RESEND_API_KEY` Secret。无需开通Cloudflare Email Sending，也不因邮件升级Workers Paid。
3. 通过受保护文件/stdin 设置 production 的 `BETTER_AUTH_SECRET`（随机独立生成，不复用本地值）；不放入 GitHub 测试环境。
4. 在 Worker 设置 → 构建连接 `redisread/few`，生产分支选 `main`，关闭预览构建。复用 Cloudflare 已有 Workers Builds 凭据，不向 GitHub 保存部署令牌；确认凭据有本应用部署及 D1 迁移所需权限。
5. 运行专用 build 入口完成构建和 dry-run，检查绑定后运行 deploy（先迁移再部署）。

```sh
node scripts/run-toolchain.mjs build
node scripts/run-toolchain.mjs deploy
```

本机若继承了权限不足的 `CLOUDFLARE_API_TOKEN`，可在明确使用已登录 OAuth 的单次命令前加 `env -u CLOUDFLARE_API_TOKEN`。不要输出任一凭据。

## 自动部署

GitHub Actions（`.github/workflows/ci.yml`）仅负责 PR/main 的质量检查：先由 `scope` 做 fail-closed 路径判定（纯 `*.md` PR 且非 `.github/` 跳过重型作业，`push`/代码/配置/无法判定 diff 时全量执行）；全量时并行运行 `checks`（冻结锁文件安装、工具链/图标/架构/移动契约、类型、格式、依赖审计、生产构建与 deploy dry-run）、独立 `vitest` 作业和 9 分片 `e2e`（桌面/手机 Playwright，带 pnpm store 与 `chromium-headless-shell` 缓存），最后由 `quality` 汇聚核验所有上游结果并保留唯一 check 名。临时测试密钥每次随机生成，只用于本地模拟；GitHub 不持有生产部署凭据。

Cloudflare Workers Builds 负责 main 自动部署，配置如下：

- 根目录：`/`；生产分支：`main`；预览构建：关闭。
- 构建变量：`SKIP_DEPENDENCY_INSTALL=1`；Node 读取 `.node-version`，node scripts/run-toolchain.mjs pnpm 读取 `package.json#packageManager`，不要在控制台重复覆盖版本。
- 构建命令：`node scripts/run-toolchain.mjs build`。
- 部署命令：`node scripts/run-toolchain.mjs deploy`。
- Resend 与认证密钥保存在 Worker 运行时 Secrets，不复制到构建环境。

Cloudflare 构建独立于 GitHub Actions，不会等待 main 的 Actions 结果。因此合并前必须核对当前 PR 提交的 `quality` 成功及独立审查通过，生产构建再执行自己的检查后迁移与部署。验收以真实构建日志与线上健康/业务流程为准。

## 生产验收与回滚

健康端点只证明 Worker HTTP 可达，不证明认证、D1、R2、发信或定时任务正常。首次上线需用真实邮箱完成注册验证、密码重置、衣物图片上传/鉴权、穿搭、清理恢复与统计；检查结构化日志和5分钟GC触发。

回滚前记录 `wrangler deployments list` 的版本。使用 `wrangler rollback <version-id> --env production` 回退 Worker；D1/R2 数据不会随之回滚。迁移采用先扩展后收缩；数据修复另行评估，不自动删除生产数据。

参考：[Vite 环境](https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/)、[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)、[Resend 域名验证](https://resend.com/docs/dashboard/domains/introduction)。

## D1 恢复操作

D1 Time Travel自动保留历史，无需额外启用；Free/付费计划的历史窗口分别为7/30天。可通过以下只读命令取得恢复书签：

```sh
node scripts/run-toolchain.mjs pnpm exec wrangler d1 time-travel info DB --config wrangler.jsonc --env production --json
```

迁移前保存当前书签。需要恢复时先停止业务写入并确认目标时间、影响范围和当前书签，再执行 `node scripts/run-toolchain.mjs pnpm exec wrangler d1 time-travel restore DB --config wrangler.jsonc --env production --bookmark=<已确认的书签>`。该操作会覆盖D1当前数据，应另行确认，不能将Worker代码回滚当作数据恢复。R2 文件不会随 D1 回滚；回滚后应核对图片引用与文件是否仍存在。恢复操作需在确认目标时间与影响范围后单独执行。

参考：[D1 Time Travel与备份](https://developers.cloudflare.com/d1/reference/time-travel/)。

## 多包工作区构建

仍从仓库根执行 node scripts/run-toolchain.mjs pnpm 命令。Wrangler/Vite 配置根入口保持，Worker 入口为 `apps/server/src/index.ts`，HTTP 路由位于 `apps/server/src/routes/`。D1 迁移位于 `packages/db/migrations`；正式配置绑定 Few Worker、D1、R2、域名和邮件。

安装使用 node scripts/run-toolchain.mjs pnpm install --frozen-lockfile，包含 apps/* 与 packages/*。默认环境 EMAIL_TRANSPORT=local；Few production 明确为 resend，仍须 RESEND_API_KEY。生产发布前检查构建产物的环境和 vars，生产邮件不得回退到本地。开发与测试持久化统一指向根 .wrangler/state。

正式 Few deploy 入口读取 `dist/few/wrangler.json`。Vite 根目录为 `apps/web`，插件的自动重定向文件也在该目录下，仓库根不能依赖它；本机旧的 `.wrangler/deploy/config.json` 可能掩盖此问题。`node scripts/run-toolchain.mjs pnpm check` 在生产构建后执行无上传的 deploy dry-run，验证实际 Worker 与静态资源装配。不要给已扁平化的产物配置追加 `--env`。

## Corepack 工具链

本地 Node 使用 `package.json#engines.node` 声明的兼容区间；GitHub CI（`CI=true` 或 `1`）、Cloudflare build/deploy 强制 `.node-version` 基线。引导程序在下载工具或执行命令前校验 Node，目前只接受仓库使用的 `>=x.y.z <major` 语法。升级 Node 版本策略时需同步验证此入口。

统一入口为 `node scripts/run-toolchain.mjs check|build|deploy|pnpm <参数…>`。已验证 Corepack 名单由 `scripts/toolchain.mjs` 维护；环境版本在名单内时直接使用，否则通过 npm exec 临时取得 `.corepack-version` 备用版后重新校验。引导只允许一次，失败明确退出；不执行 enable，不修改全局工具，也不追随 latest。显式的 `corepack pnpm` 仍可在已有兼容工具环境内使用；需要引导时必须经统一入口，临时 PATH 不会延续到下次终端命令。生产发布使用专用 build/deploy；通用 pnpm 透传只执行本地兼容区间检查（CI 环境除外），不能替代生产入口。

GitHub setup-node 后和 Cloudflare 构建/部署各阶段都独立调用入口。build 固定执行冻结安装、check、high 级审计；deploy 固定执行工具链检查、远程迁移、显式产物部署，任何一步失败即停止。CI 另外运行 `node --test scripts/toolchain-download.test.mjs`，为名单中每个版本验证首次下载、离线缓存和错误哈希拒绝；新增兼容版本必须先通过该测试与项目构建。

pnpm 版本和 SHA-512 以 `package.json#packageManager` 为准；锁文件及业务依赖未变化。Corepack 不管理 Node，也不能替代锁文件。备用 Corepack 的 npm 引导固定版本，但不宣称其内容由项目 pnpm 锁文件锁定。参考 [Corepack 官方配置](https://github.com/nodejs/corepack#when-authoring-packages)。

Workers Builds 的构建/部署命令使用上述统一入口短命令，`.corepack-version` 保留为工具链引导的备用版本。回滚到不含 `scripts/run-toolchain.mjs` 的旧提交之前，必须先恢复旧平台命令，不要让平台调用旧提交不存在的文件。
