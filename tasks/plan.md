# 多端架构迁移实施计划

继续 refactor/platform-workspace 第一批，不重做已验证迁移。完整范围是现有能力归包、默认本地开发与测试、明确未启用能力、文档和单个 PR。Expo/Tauri 仅目录说明；billing/ai 无现有用例，不实现新产品功能。

## 依赖与决策

api 契约 → db 连接与表定义 → auth；storage → 图片用例；config → email 装配；jobs/observability → Worker 装配。产品模板、权限、revision、上传认领、清理恢复和演示任务留应用。

D1/R2 本地适配使用 workerd 的真实本地绑定，生产使用同契约远程绑定；保留真实事务/对象测试，不制造全成功数据库 fake。认证本地适配运行真实 Better Auth + 本地 D1；禁止绕过验证。无现有 i18n/billing/ai 需求的目录明确未启用，不用空壳转发伪造完成。

共享包类型与浏览器可达图分开检查。配置根入口可继续保留，以稳定已有 CI/Workers Builds 命令；Web 源码、SQL 历史归 apps/web。

## 风险

- 数据路径变化：根 .wrangler/state 保持一致，SQL 内容/顺序不变。
- 默认付费调用：默认本地、测试统一阻断 fetch；真实 adapter 测试必须拦截网络。
- 包泄漏：禁止包→应用、浏览器→服务端；运行边界检查与可恢复变异。
- 多包不等于多服务：仍单 Worker 与原 D1/R2，原 URL/权限保持。

任务和验收唯一清单：todo.md。历史迁移检查见 evidence.md。用户明确要求全部完成后创建 PR，阶段检查通过自动继续，不另加审批停点。
