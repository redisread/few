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
4. GitHub 的 production Environment 仅配置有最小所需权限的 `CLOUDFLARE_API_TOKEN`。需要目标账户 Workers Scripts/D1/R2 权限及目标域名 Workers Routes/DNS 权限；按实际 API 请求核对。不把个人 Wrangler OAuth 作为 CI 凭据。
5. 执行迁移、构建、dry-run，检查绑定后部署。

```sh
pnpm db:migrate:remote
pnpm build
pnpm exec wrangler deploy --dry-run
pnpm exec wrangler deploy
```

本机若继承了权限不足的 `CLOUDFLARE_API_TOKEN`，可在明确使用已登录 OAuth 的单次命令前加 `env -u CLOUDFLARE_API_TOKEN`。不要输出任一凭据。

## 自动部署

`.github/workflows/ci.yml` 在 PR 和 main 上执行冻结锁文件安装、类型/格式/Worker 测试/生产构建、依赖审计与桌面/手机 E2E。临时测试密钥每次随机生成，只用于本地模拟。生产凭据只进入部署步骤。

main 的质量任务通过后，部署任务先应用向后兼容迁移，再上传同一提交代码，并检查 `/api/health`。部署按分支串行且不取消正在进行的 main 部署。合并前必须核对 `quality` 成功。当前 GitHub 套餐对该私有仓库拒绝分支保护（403，要求 Pro 或公开仓库）；保持私有，通过代理核对执行门禁，平台尚不能强制阻断。

## 生产验收与回滚

健康端点只证明 Worker HTTP 可达，不证明认证、D1、R2、发信或定时任务正常。首次上线需用真实邮箱完成注册验证、密码重置、衣物图片上传/鉴权、穿搭、清理恢复与统计；检查结构化日志和5分钟GC触发。

回滚前记录 `wrangler deployments list` 的版本。使用 `wrangler rollback <version-id> --env production` 回退 Worker；D1/R2 数据不会随之回滚。迁移采用先扩展后收缩；数据修复另行评估，不自动删除生产数据。

参考：[Vite 环境](https://developers.cloudflare.com/workers/vite-plugin/reference/cloudflare-environments/)、[GitHub Actions 部署](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)、[Resend 域名验证](https://resend.com/docs/dashboard/domains/introduction)。
