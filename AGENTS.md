# Few｜极简衣橱协作规则

## 产品与架构边界

Few 是个人极简衣橱。产品名称、代码、配置、协议、资源和客户端标识统一使用 **Few｜极简衣橱**。

- 一个 Cloudflare Worker 同时托管 Web 静态资源和 Hono API。
- 浏览器只调用公开同源 HTTP URL；不直接调用 Worker 内部 RPC。
- Worker 内部可通过装配层、binding/RPC 适配连接静态资源与 Hono API，但内部对象不暴露到浏览器。
- Web 使用 Better Auth HttpOnly Cookie；生产邮件由 Resend 发送；D1/R2 只由 Worker 服务端访问。
- 移动端 iOS/Android 通过公开 API 契约访问 Worker。NSH 是当前 iOS/Android 原生宿主。
- tRPC 仅是移动端可评估的候选协议。迁移必须有版本兼容、错误语义、认证方式和完整移动端回归证据；不得把内部 RPC 当作公开移动端接口。
- 事实以源码、`package.json` 和 `wrangler.jsonc` 为准；产品规则与视觉原则见 [docs/design.md](docs/design.md)，架构与数据约束见 [docs/architecture.md](docs/architecture.md)，开发与验证入口见 [docs/development.md](docs/development.md)。
- 凡涉及 Web（`apps/web`）或移动端（`apps/mobile`）UI、样式、布局或动效的改动，提交 PR 前须按 [.agents/skills/few-visual-testing/SKILL.md](.agents/skills/few-visual-testing/SKILL.md) 执行视觉测试闭环，并在 PR 描述中附验收矩阵与可直接渲染的 `![...](https://github.com/user-attachments/assets/...)` 测试截图（不往 Git 仓库提交临时 PNG）。只写 `/tmp/...` 本地路径或“已截图”文字无效，禁止批准/合并；PR 创建走 Stamp，Agent 使用 `gh >= 2.99.0` 的 `gh pr edit/comment --attach` 原生 CLI 上传到 GitHub 附件，禁止浏览器自动化或第三方图床。
