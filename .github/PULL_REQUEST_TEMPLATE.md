## 变更说明

<!-- 简述本 PR 解决的问题、改动范围与关键取舍 -->

## 验证命令

- [ ] `node scripts/run-toolchain.mjs pnpm check`
- [ ] `node scripts/run-toolchain.mjs pnpm test:e2e`（如涉及 Web 行为）
- [ ] `node --test apps/mobile/tests/client.unit.mjs` / `nsh check apps/mobile` / `nsh test apps/mobile`（如涉及 `apps/mobile`）
- [ ] 尚未验证项：（若无填“无”；若缺少模拟器/设备等，明确写明原因）

## 视觉测试截图

> 涉及 Web / Mobile UI、样式、布局或动效的 PR **必填**。按 [`.agents/skills/few-visual-testing/SKILL.md`](../.agents/skills/few-visual-testing/SKILL.md) 执行视觉闭环；**不要把临时 PNG 提交到 Git 仓库**（通过上传图片 / 图床 / 附件链接贴在下表）。纯后端 / 文档 PR 可注明“无 UI 改动，无需视觉截图”。

### 验收矩阵

| 优先级 | 端 / 设备 / 视口 | 页面 / 组件 | 覆盖状态 | 结果 |
| --- | --- | --- | --- | --- |
| P0 | | | | |

### 截图对照（Before / After）

> 基线：`main@<base>` ｜ 当前：`<head>` ｜ 数据：演示模式 / 本地合成数据

| 场景 | 视口 / 设备 | Before (`main`) | After (PR head) | 结论 |
| --- | --- | --- | --- | --- |
| | | | | |
