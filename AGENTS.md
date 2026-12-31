# Few｜极简衣橱协作规则

## 产品与架构边界

Few 是个人极简衣橱。统一品牌为 **Few｜极简衣橱**；`palette` 仅是仓库、包和 Cloudflare 资源的历史兼容名，未获批准不得在代码/配置线擅自改名。

- 一个 Cloudflare Worker 同时托管 Web 静态资源和 Hono API。
- 浏览器只调用公开同源 HTTP URL；不直接调用 Worker 内部 RPC。
- Worker 内部可通过装配层、binding/RPC 适配连接静态资源与 Hono API，但内部对象不暴露到浏览器。
- Web 使用 Better Auth HttpOnly Cookie；D1/R2 只由 Worker 服务端访问。
- 移动端 iOS/Android 通过公开 API 契约访问 Worker。当前仓库保留 Expo 应用；NSH 宿主迁移由代码线单独推进，未合并前不得写成已完成。
- tRPC 仅是移动端可评估的候选协议。迁移必须有版本兼容、错误语义、认证方式和完整移动端回归证据；不得把内部 RPC 当作公开移动端接口。

## 文档线工作范围

本任务只修改 README、AGENTS、架构、技术方案、产品决策和必要的任务/验收文档。不得修改：

- `apps/` 源码、移动端实现或测试行为；
- `package.json`、lockfile、Wrangler 配置、NSH 版本文件；
- Cloudflare/D1/R2 资源名与部署凭据；
- 代码线负责的品牌替换、配置升级和 toolchain 变更。

涉及事实时先核对源码和 `wrangler.jsonc`；涉及产品取舍时以产品决策为准；不能把目标架构、历史方案或待迁移工作混写为当前实现。

## 开始任务

先读：

1. `tasks/todo.md` 与 `tasks/evidence.md`；
2. `GLOSSARY.md`；
3. `docs/architecture.md`；
4. `技术方案.md`、`产品决策.md` 和相关 ADR。

完成时记录实际执行的命令、结果和未验证事项。不要复制可从源码直接推出的细节；文档应说明边界、决策和状态。

## 验证与发布

文档变更也必须走独立 PR 和审查。提交前至少检查：

```sh
node scripts/run-toolchain.mjs pnpm check
```

若只改 Markdown 而完整检查受环境或并行代码线影响，必须明确记录原因，不能声称全套验证通过。PR 走 Stamp，等待独立审查、CI 和产品负责人合并；不自行合并、部署或发布。
