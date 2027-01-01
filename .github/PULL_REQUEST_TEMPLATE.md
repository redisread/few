## 变更说明

<!-- 简述本 PR 解决的问题、改动范围与关键取舍 -->

## 验证命令

- [ ] `node scripts/run-toolchain.mjs pnpm check`
- [ ] `node scripts/run-toolchain.mjs pnpm test:e2e`（如涉及 Web 行为）
- [ ] `node --test apps/mobile/tests/client.unit.mjs` / `nsh check apps/mobile` / `nsh test apps/mobile`（如涉及 `apps/mobile`）
- [ ] 尚未验证项：（若无填“无”；若缺少模拟器/设备等，明确写明原因）

## 视觉测试截图（UI PR 硬门禁）

> 涉及 Web / Mobile UI、样式、布局或动效的 PR **必填**。PR 描述必须包含可直接渲染的 `![...](https://...)` 图片；只写 `/tmp/...` 本地路径、文件名或“已截图”文字均视为无效，审查阶段必须打回，禁止批准/合并。按 [`.agents/skills/few-visual-testing/SKILL.md`](../.agents/skills/few-visual-testing/SKILL.md) 执行视觉闭环；不要把临时 PNG 提交到 Git 仓库。
>
> 上传方式：人类在 PR 编辑框使用 **Attach files** 或拖拽 `/tmp/few-visual-shots/*.png`；Agent/CLI 创建 PR 走 Stamp，随后使用已登录 `gh >= 2.99.0` 的原生附件参数，例如 `gh pr edit <N> -R redisread/few --body-file <body.md> --attach '/tmp/few-visual-shots/before.png#Before' --attach '/tmp/few-visual-shots/after.png#After'`，或 `gh pr comment <N> -R redisread/few --attach ...`。GitHub CLI 会生成 `https://github.com/user-attachments/assets/...` URL；不要使用 `opencli browser`、Gist/第三方图床，也不要把 PNG 提交到代码仓。若缺少 Android SDK/Xcode/真机，必须在“尚未验证”说明原因；已经执行的截图仍必须上传并内联。纯后端 / 文档 PR 可注明“无 UI 改动，无需视觉截图”。

### 验收矩阵

| 优先级 | 端 / 设备 / 视口 | 页面 / 组件 | 覆盖状态 | 结果 |
| --- | --- | --- | --- | --- |
| P0 | | | | |

### 截图对照（Before / After）

> 基线：`main@<base>` ｜ 当前：`<head>` ｜ 数据：演示模式 / 本地合成数据

| 场景 | 视口 / 设备 | Before (`main`) | After (PR head) | 结论 |
| --- | --- | --- | --- | --- |
| | | | | |
