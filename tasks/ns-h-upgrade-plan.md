# NSH 0.11.0 升级计划

## 归属与边界
- 归属：`apps/client` 的 NSH 配置、TSX 宿主、Web/native fixtures、README 与证据记录。
- 消费者：NSH Web、iOS、Android；`apps/web`、`apps/worker` 业务行为不改。
- 先于 #9 执行；不做生产部署、生产数据写入或 PR 合并。

## 步骤
1. 记录基线：`nsh --version`、当前 `nsh check/test/package`、客户端单测和现有嵌入包引用。
2. 升级配置与文档中 NSH 版本为 0.11.0，核对 host/capability 兼容变化。
3. 替换 iOS `NativeShell.xcframework` 与 Android `nsh.aar`（若仓库不携带嵌入包，记录外部包获取/验证限制，不提交二进制或秘密）。
4. 先运行配置检查、类型检查和客户端单测；再运行 Web 打包、Web fixtures 和 iOS simulator UI tests。
5. Android 在 SDK 可用时构建验证；当前环境不可用则明确记录，不改变既有构建配置。
6. 更新 `tasks/evidence.md`，创建独立 PR，按 AGENTS.md 做 Standards/Spec 双轴审查后交 Steve 复审。
