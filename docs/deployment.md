# 部署与运维

## 目标资源

- 账户：`e3afbb613458022947cd9dc9f5bd6334`
- Worker：`palette`，域名：`palette.jiahongw.com`
- D1：`palette` / `f49b1de6-dd2f-49be-a31f-5bf05e37f59a`
- R2：`palette-images`，私有，应用鉴权后读取
- 发信地址：`noreply@palette.jiahongw.com`

配置源为 `wrangler.jsonc`；production 显式重复非继承的绑定与 secrets 声明。Vite 在构建时选择环境，不能用部署时切换环境来重定向旧产物。默认环境仅供本地模拟，线上仅部署 production 对应的同一个 Worker。

## 首次开通

1. 在 Resend 添加并验证 `palette.jiahongw.com`；按供应商生成的记录配置两条发送 CNAME 与 DKIM TXT，关闭点击追踪，保留验证码链接原样。
2. 创建仅限该子域 Sending access 的 `palette-production` 密钥，通过受保护文件/stdin上传为 Worker `RESEND_API_KEY` Secret。无需开通Cloudflare Email Sending，也不因邮件升级Workers Paid。
3. 通过受保护文件/stdin 设置 production 的 `BETTER_AUTH_SECRET`（随机独立生成，不复用本地值）；不放入 GitHub 测试环境。
4. 在 Worker 设置 → 构建连接 `redisread/palette`，生产分支选 `main`，关闭预览构建。复用 Cloudflare 已有 Workers Builds 凭据，不向 GitHub 保存部署令牌；确认凭据有本应用部署及 D1 迁移所需权限。
5. 执行迁移、构建、dry-run，检查绑定后部署。

```sh
corepack pnpm db:migrate:remote
corepack pnpm build
corepack pnpm check:deploy
corepack pnpm deploy:artifact
```

本机若继承了权限不足的 `CLOUDFLARE_API_TOKEN`，可在明确使用已登录 OAuth 的单次命令前加 `env -u CLOUDFLARE_API_TOKEN`。不要输出任一凭据。

## 自动部署

GitHub Actions（`.github/workflows/ci.yml`）仅负责 PR/main 的质量检查：冻结锁文件安装、类型/格式/Worker 测试/生产构建、依赖审计与桌面/手机 E2E。临时测试密钥每次随机生成，只用于本地模拟；GitHub 不持有生产部署凭据。

Cloudflare Workers Builds 负责 main 自动部署，配置如下：

- 根目录：`/`；生产分支：`main`；预览构建：关闭。
- 构建变量：`SKIP_DEPENDENCY_INSTALL=1`；Node 读取 `.node-version`，corepack pnpm 读取 `package.json#packageManager`，不要在控制台重复覆盖版本。
- 构建命令：`npm exec --yes --package="corepack@$(cat .corepack-version)" -- sh -c 'node scripts/check-toolchain.mjs && corepack pnpm install --frozen-lockfile && corepack pnpm check && corepack pnpm audit --audit-level=high'`。
- 部署命令：`npm exec --yes --package="corepack@$(cat .corepack-version)" -- sh -c 'node scripts/check-toolchain.mjs && corepack pnpm db:migrate:remote && corepack pnpm deploy:artifact'`。
- Resend 与认证密钥保存在 Worker 运行时 Secrets，不复制到构建环境。

Cloudflare 构建独立于 GitHub Actions，不会等待 main 的 Actions 结果。因此合并前必须核对当前 PR 提交的 `quality` 成功及独立审查通过，生产构建再执行自己的检查后迁移与部署。当前 GitHub 套餐对私有仓库拒绝分支保护（403，要求 Pro 或公开仓库）；保持私有并由代理执行合并门禁，平台尚不能强制阻断直接推送。首次连接先禁用构建，待应用代码合并再启用；验收以真实构建日志与线上健康/业务流程为准。

## 生产验收与回滚

健康端点只证明 Worker HTTP 可达，不证明认证、D1、R2、发信或定时任务正常。首次上线需用真实邮箱完成注册验证、密码重置、衣物图片上传/鉴权、穿搭、清理恢复与统计；检查结构化日志和5分钟GC触发。

回滚前记录 `wrangler deployments list` 的版本。使用 `wrangler rollback <version-id> --env production` 回退 Worker；D1/R2 数据不会随之回滚。迁移采用先扩展后收缩；数据修复另行评估，不自动删除生产数据。

参考：[Vite 环境](https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/)、[Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)、[Resend 域名验证](https://resend.com/docs/dashboard/domains/introduction)。

## D1 恢复操作

D1 Time Travel自动保留历史，无需额外启用；Free/付费计划的历史窗口分别为7/30天。生产数据库已通过以下只读命令取得恢复书签：

```sh
corepack pnpm exec wrangler d1 time-travel info DB --config wrangler.jsonc --env production --json
```

迁移前保存当前书签。需要恢复时先停止业务写入并确认目标时间、影响范围和当前书签，再执行 `corepack pnpm exec wrangler d1 time-travel restore DB --config wrangler.jsonc --env production --bookmark=<已确认的书签>`。该操作会覆盖D1当前数据，应另行确认，不能将Worker代码回滚当作数据恢复。R2文件不会随D1回滚；回滚后应核对图片引用与文件是否仍存在。本次未执行生产恢复。

参考：[D1 Time Travel与备份](https://developers.cloudflare.com/d1/reference/time-travel/)。

## 多包工作区构建

仍从仓库根执行 corepack pnpm 命令。Wrangler/Vite 配置根入口保持，Worker 源码为 apps/web/src/server/index.ts；服务端路由位于 apps/web/app/api。迁移历史为 apps/web/drizzle，生产 D1/R2 绑定标识不变。

安装使用 corepack pnpm install --frozen-lockfile，包含 apps/* 与 packages/*。默认环境 EMAIL_TRANSPORT=local；production 明确为 resend，仍须 RESEND_API_KEY。生产发布前检查构建产物的环境和 vars，生产邮件不得回退到本地。开发与测试持久化统一指向根 .wrangler/state。

部署必须显式读取 `dist/palette/wrangler.json`（`corepack pnpm deploy:artifact`）。Vite 根目录为 `apps/web`，插件的自动重定向文件也在该目录下，仓库根不能依赖它；本机旧的 `.wrangler/deploy/config.json` 可能掩盖此问题。`corepack pnpm check` 在生产构建后执行无上传的 deploy dry-run，验证实际 Worker 与静态资源装配。不要给已扁平化的产物配置追加 `--env`。

## Corepack 工具链

Corepack 版本以 `.corepack-version` 为准；Node 以 `.node-version` 为准；pnpm 版本和完整性哈希以 `package.json#packageManager` 为准。当前 Node 分发自带所需 Corepack，无需全局安装或 enable。开发、CI、构建和部署均显式运行 `corepack pnpm`，不依赖 PATH 中独立安装的 pnpm。版本不符时校验立即失败；先切换到项目要求的 Node 分发，不自动升级或覆盖全局工具。

GitHub Actions 先 setup-node，再运行安装前校验；移除 pnpm/action-setup 及其依赖全局 pnpm 的 setup-node 缓存。Cloudflare 保持 SKIP_DEPENDENCY_INSTALL=1，构建命令先校验工具链再冻结锁文件安装。Corepack 负责选择包管理器，不负责管理 Node 版本，也不替代依赖锁文件。

完整性哈希由 Corepack 0.35.0 在临时空项目对 pnpm@12.15.0 解析生成；版本未升级。参考 [Corepack 官方配置](https://github.com/nodejs/corepack#when-authoring-packages)。

Cloudflare 构建镜像实测覆盖了 Node 自带 Corepack，提供 0.36.0。仅该环境使用 npm exec 将 .corepack-version 指定的版本放入临时命令 PATH，构建与部署各自独立包装；npm 只引导 Corepack，项目依赖仍由 Corepack 选择的 pnpm 安装。不会写全局 shim，也不把 Corepack 加入业务依赖。GitHub 与本机已提供正确版本，继续直接调用。
