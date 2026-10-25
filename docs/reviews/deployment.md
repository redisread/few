# 发布配置独立审查

受审范围：`32a1a64...7970d5a`，固定 HEAD `7970d5a2dbbc395230f0fb071b8868790a9e977a`。依据 AGENTS.md、CODING_STANDARDS.md、技术方案第 2.3／10 节及部署说明，检查发布配置与依赖覆盖；不重复审查业务实现。

结论：未发现本次变更中具体、可复现的阻塞问题。可以继续配置生产环境并执行首次发布验证；这不是线上验收结论。

- **秘密边界**：工作流只在 main 的非 PR 事件且 quality 成功后进入 production；Cloudflare token 仅注入迁移／部署步骤。PR 测试使用随机本地认证密钥，未引用生产认证密钥；安装、构建步骤不接收部署 token。Actions 固定 SHA，默认 GitHub 权限只有 contents:read。
- **环境选择**：构建脚本在 Vite 构建时设置 `CLOUDFLARE_ENV=production`。核对实际生成的 `.wrangler/deploy/config.json` 与 `dist/palette/wrangler.json`：目标为 production，域名、APP_URL、D1、R2、邮件绑定、必需 secret 和五分钟 cron 均保留，workers.dev 与预览 URL 关闭。部署使用生成配置；远程迁移显式指定原配置和 production，避免产物重定向影响迁移路径。
- **部署顺序**：quality 与部署构建成功后才迁移，迁移失败终止部署；main 工作流串行且不取消进行中的发布。现有 SQL 没有删除或收缩表结构。文档明确向后兼容迁移、代码回滚不回滚数据，以及健康检查的能力边界。
- **依赖覆盖**：Zod、Undici 为定向补丁覆盖。esbuild 从 0.18 升至 0.25，属于工具兼容性升级，不能只凭审计通过证明兼容；本次实际执行 `pnpm exec drizzle-kit check` 成功，结合已有构建／测试证据，未发现受影响工具调用故障。

本次独立执行：`pnpm audit --audit-level=high`，零已知漏洞；`pnpm exec drizzle-kit check`，通过。已阅读已有 50 项测试、构建和 dry-run 证据，未自行重跑全套测试，也未调用部署命令。

待上线验收：Workers Paid 开通、生产 secret／Environment 配置、真实 Actions 成功、D1 迁移与发布结果、邮件投递、私有 R2 及定时回收。这些是尚未取得证据的上线任务，不计作代码缺陷。

## 浏览器测试启动方式复核

受审提交 `efaea9c`：未发现新的阻塞问题。Playwright 改为本地迁移、直接 `vite build`、`vite preview`，并禁止复用既有服务器；没有更改测试断言、增加重试或绕过账户保存请求。账户用例仍验证 503 后输入保留、再次保存成功与刷新持久化。

核对当前生成产物的 APP_URL 为 localhost；D1/R2 未开启 remote，迁移与邮箱夹具仍显式使用 `--local`。检查已安装 Cloudflare 插件实现，preview 通过 Miniflare 执行编译后的 Worker，并使用本地持久化目录，因此不是只有静态页面的替代测试。移除开发服务器依赖预构建／HMR 引起的页面刷新，符合本次回归的验证目的。

E2E 会覆盖本地 dist 为测试环境产物；现有部署 job 使用独立 checkout 并重新执行 `pnpm build` 选择 production，不复用 quality 的 E2E 产物，因此没有测试产物误发布路径。已阅读 evidence 中 16/16 通过记录，本次仅做配置与代码复核，未独立重跑；真实 CI 仍待取得证据。

## 工作流 YAML 漏检与修复复核

此前审查遗漏 `.github/workflows/ci.yml:25` 的 YAML 语法错误：单行 `run` 中 JavaScript 对象的 `mode: 0o600` 包含冒号与空格，shell 单引号不能保护 YAML 普通标量，导致工作流无法解析。此前“无阻塞问题”结论在该点不充分。

复核 `3f898fb`：将命令改为 `run: |` 块标量，命令内容与密钥处理行为不变。独立用 Ruby `YAML.parse` 分别解析 Git 中固定版本：`24980ba` 在 line 25 column 161 复现 `mapping values are not allowed in this context`；`3f898fb` 解析成功。该修复关闭语法阻塞；语法解析不等于 Actions 执行通过，真实 CI 重跑结果仍待确认。
