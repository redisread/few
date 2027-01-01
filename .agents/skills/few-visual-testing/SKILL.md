---
name: few-visual-testing
description: Few｜极简衣橱跨端视觉测试闭环指南。用于 apps/web（React SPA + PWA）和 apps/mobile（NSH v0.12.0 iOS/Android 宿主）的 UI、布局、样式、动效或组件改动：涵盖测试层判定、验收矩阵、真实浏览器/模拟器取证命令、纸墨视觉自检清单，以及 PR 描述中的前后对比截图规范。
---

# Few 跨端视觉测试闭环

本 Skill 适用于 `redisread/few` 所有涉及 **Web（`apps/web`）或移动端（`apps/mobile`）UI、样式、布局、动效、品牌图标或交互状态** 的改动。核心目标：**用真实渲染证据发现视觉回归，把验收矩阵和截图对照放进 PR 描述，同时不把临时 PNG 提交到 Git 仓库。**

## 硬红线（不可合并）

- 只要 PR 涉及 Web / Mobile UI、样式、布局、动效或交互状态，PR 描述必须包含至少一张可直接渲染的 Markdown 图片：`![...](https://...)`。新增页面也必须附关键状态的实际渲染图。
- **禁止**只写 `/tmp/...`、本机文件路径、截图文件名或“已截屏/已验收”文字；这些内容在 GitHub PR 中不可渲染，视为没有完成视觉闭环，审查阶段必须打回，禁止批准或合并。
- 缺少 Android SDK、Xcode 模拟器或真机等客观限制，必须在「尚未验证」中明确列出；但已经执行的 Web、iOS 或 Android 截图必须全部上传并以内联 `![...](https://...)` 形式提供，不能用本地路径替代。
- 截图不能提交进 Git 仓库。将本地截图上传到 GitHub PR 原生附件，取得 `https://github.com/user-attachments/assets/...` URL 后把 `![...](https://github.com/user-attachments/assets/...)` 原样粘贴到 PR 描述。

视觉系统与业务规则以 [docs/design.md](../../../docs/design.md) 为准，本地开发与运行入口见 [docs/development.md](../../../docs/development.md) 与 [apps/mobile/README.md](../../../apps/mobile/README.md)。

## 1. 改动范围与测试层判定

先判断改动落在哪一层，按「能用更真实宿主取证就不用纯断言替代」的原则选择最小必要验证集：

| 改动类型 | 必须执行的验证层 | 禁止仅靠什么宣称通过 |
| --- | --- | --- |
| 纯服务端 / 数据 / 契约（`apps/server`、`packages/*`） | `pnpm check` + 相关 Vitest；若影响前端展示或错误处理，补受影响页面截图 | 不涉及 UI 可在 PR 注明“无 UI 改动，无需视觉截图” |
| Web 结构 / 交互逻辑（`apps/web`） | `pnpm check` + `pnpm test:e2e`（或对应 spec）+ **真实浏览器 2x 截图**（390px 与 1280px） | 仅靠 Vitest / DOM 断言 / 构建通过 |
| Web 样式 / 纸墨 token / 动效 / PWA（`apps/web/src/styles/*`、`ui-motion`） | 以上全部 + **`prefers-reduced-motion: reduce` 对比截图** + 真实按钮 `hover`/`focus`/`disabled`/`pending` 状态 | 仅靠静态默认态截图 |
| NSH 通用逻辑 / API 适配（`apps/mobile/src/*`、`apps/mobile/tests/*`） | `node --test apps/mobile/tests/client.unit.mjs` + `nsh check apps/mobile` + `nsh test apps/mobile` | 仅靠 TypeScript 类型检查 |
| NSH 移动端 UI / 布局 / 导航 / 表单（`apps/mobile`） | 以上全部 + NSH Web 冒烟截图 + **真实 iOS / Android 模拟器截图** | 仅靠 `nsh package --target web` 浏览器截图 |
| **原生宿主敏感能力**：Liquid Glass、Safe Area、TabBar、软键盘遮挡、边缘返回、Reduce Motion / Transparency、相机/相册权限、深链 | **必须在真实 iOS 模拟器（必要时真机）或 Android API 35 模拟器取证** | 禁止用 Headless / Web 模拟视口替代原生宿主验收 |

## 2. 验收矩阵模板

每次 UI/样式 PR 在执行取证前，先按影响面填写最小验收矩阵，并把**实际结果**贴入 PR 描述：

| 优先级 | 端 / 设备 / 视口 | 页面 / 组件 | 覆盖状态 | 结果 |
| --- | --- | --- | --- | --- |
| P0 | Web 桌面 `1280×800@2x` | 受影响核心页 | `idle` / `loading` / `error` / 主操作 | 待填 |
| P0 | Web 移动 `390×844@2x` | 受影响核心页 | `idle` / `pressed` / `disabled` / `empty` | 待填 |
| P1 | Web `390×844` (`reduced-motion`) | 动效 / 加载 / 弹窗 | 静态反馈、无闪烁、可交互 | 待填 |
| P0 | iOS 模拟器（当前 Xcode 基线） | 受影响移动端页 | Safe Area / TabBar / 键盘 / 状态切换 | 待填 |
| P1 | iOS 小屏（`375×667` 等效） | 表单 / 弹窗 / 登录 | 无溢出、按钮可达 | 待填 |
| P1 | Android API 35 模拟器 | 受影响移动端页 | 返回键 / 安全区 / 状态切换 | 待填 |
| P2 | 对比度 / 长文案 / 无图占位 | 边界态 | 截断可读、占位图不塌陷 | 待填 |

分级说明：
- **P0**：阻断发布。核心主流程、遮挡/溢出、对比度不可读、按钮状态错位、原生产物白屏或崩溃。
- **P1**：影响体验。次要视口排版挤压、动效未降级、非主路径空态/错误态缺失、软键盘轻微遮挡。
- **P2**：打磨项。微间距、圆角光学对齐、非阻断文案润色。

## 3. Few 真实命令模板

### 3.1 基础质量门与契约测试

```sh
# 完整仓库门禁（工具链、Web 图标、架构边界、typecheck、lint、Vitest、build、deploy dry-run）
node scripts/run-toolchain.mjs pnpm check

# Web Playwright 全量或定向回归（有最新 dist/ 时可加 FEW_E2E_SKIP_BUILD=1）
node scripts/run-toolchain.mjs pnpm test:e2e
node scripts/run-toolchain.mjs pnpm test:e2e tests/e2e/ui-motion.spec.ts

# NSH 移动端契约与构建检查
node --test apps/mobile/tests/client.unit.mjs
nsh check apps/mobile
nsh test apps/mobile
```

### 3.2 Web 真实浏览器 2x 截图（写入 `/tmp`，不入库）

在 Playwright 回归或临时脚本中使用 `deviceScaleFactor: 2` 采集 390px 与 1280px 截图；如需对比 `prefers-reduced-motion`，显式传 `reducedMotion: "reduce"`：

```sh
mkdir -p /tmp/few-visual-shots
node --input-type=module -e '
import { chromium } from "@playwright/test";
const baseURL = process.env.FEW_URL || "http://127.0.0.1:5173";
const browser = await chromium.launch();
try {
  for (const [name, viewport, reducedMotion] of [
    ["desktop-1280", { width: 1280, height: 800 }, "no-preference"],
    ["mobile-390", { width: 390, height: 844 }, "no-preference"],
    ["mobile-390-reduced", { width: 390, height: 844 }, "reduce"],
  ]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 2, reducedMotion });
    const page = await context.newPage();
    await page.goto(baseURL, { waitUntil: "networkidle" });
    await page.screenshot({ path: `/tmp/few-visual-shots/${name}.png`, fullPage: true });
    await context.close();
  }
} finally {
  await browser.close();
}
'
```

> 说明：先启动本地服务（如 `node scripts/run-toolchain.mjs pnpm dev` 或复用 `vite preview`）。不要在截图里暴露真实账号邮箱、密码或生产私人图片；优先使用演示模式或本地合成测试数据。

### 3.3 NSH 移动端 Web 冒烟与真实模拟器截图

```sh
# 1) NSH Web 打包冒烟（仅校验组件与布局，不替代原生宿主）
nsh package apps/mobile --target web --out /tmp/few-nsh-web
node apps/mobile/tests/web-smoke.mjs "/tmp/few-nsh-web/Few 极简衣橱"

# 2) iOS 模拟器截图（先启动目标模拟器并安装/打开 Few App）
mkdir -p /tmp/few-visual-shots
xcrun simctl io booted screenshot /tmp/few-visual-shots/ios-screen.png

# 3) Android API 35 模拟器截图
adb exec-out screencap -p > /tmp/few-visual-shots/android-screen.png
```

如本地缺少 Xcode 模拟器或 Android SDK 35，必须在 PR 的「尚未验证」中写明原因和具体未覆盖项，**不能**把未跑的模拟器标为通过。

## 4. 纸墨视觉自检清单

对照 [docs/design.md](../../../docs/design.md) §5 逐张肉眼检查采集到的截图（禁止只看命令 exit code 0）：

- **色彩与纸墨一致性**：暖纸底 `#FAF9F4`、墨色正文/描边 `#1A1D1F`（2px 描边 + 偏移硬阴影）、青绿主色 `#128A76`、浅强调 `#DDF2EC` / `#0C6D5D`、弱化文字 `#454D52`、危险色 `#B4402F`。无意外灰底、纯黑发虚或风格割裂。
- **按钮与控件状态**：`idle` / `hover` / `pressed` / `disabled` / `selected` / `pending` 清晰可辨；**特别排查 `disabled` 与 `selected` 态是否出现灰黑异常、白字发虚或低对比度**；主操作点击「进入演示」等次按钮时，主按钮不能误显 loading。
- **Liquid Glass 与材质可读性（iOS 原生）**：半透明导航栏、底部 TabBar、浮层或弹层叠加在照片/浅纸底色上时，文字与图标仍保持清晰对比度，不发灰、不透出杂乱背景边缘。
- **无遮挡、无截断、无横向溢出**：320px / 375px / 390px 窄屏无横向滚动条；标题、胶囊标签、价格、日期不被省略截断；吸底保存栏、底部 TabBar 与软键盘不遮挡表单字段和错误提示；四侧 Safe Area 适配正确。
- **图片与空态/错误态**：衣物/穿搭卡片比例整齐，无图时品类占位图正常；空态使用虚线墨边卡片并给出清晰行动入口；错误/成功提示保留用户输入且同时用文字 + 图标/颜色表达（不仅靠颜色）。
- **动效与 `prefers-reduced-motion`**：过渡流畅、仅动画化 `transform`/`opacity` 等合成友好属性；开启减少动态效果后非必要位移动画关闭，加载进度条与状态文案依然清晰可见。

## 5. PR 描述测试截图规范

后续所有涉及 UI、样式、布局或动效的 PR，必须按以下格式在 **PR 描述**中补充测试截图与验收结果：

### 5.1 必须标注的元信息

每组截图需写清：
- **改动前后**：`Before`（基线 commit / main）与 `After`（当前 PR head SHA）；纯新增界面可标注 `New` + 关键交互状态（如 `idle` / `loading` / `error`）。
- **环境**：端（Web / iOS 模拟器 / Android API 35）、设备或视口（如 `1280×800@2x`、`390×844@2x`、iPhone 机型、`reduced-motion`）。
- **数据来源**：演示数据 / 本地合成测试数据（禁止真实私人图片与账号凭据）。

### 5.2 推荐的 PR 描述对照表

```markdown
## 视觉测试截图

> 环境与数据：基于 `main@<base>` vs `<head>`，使用演示模式 / 本地合成数据。

| 场景 | 视口 / 设备 | Before (`main`) | After (PR head) | 结论 |
| --- | --- | --- | --- | --- |
| 登录页 | Web `1280×800@2x` | ![](https://...) | ![](https://...) | 通过 |
| 登录页 | Web `390×844@2x` | ![](https://...) | ![](https://...) | 通过 |
| 衣橱列表 | iOS 模拟器 | ![](https://...) | ![](https://...) | 通过 |
| 弹窗 / 加载态 | Web `390×844` (`reduced-motion`) | N/A (新增) | ![](https://...) | 通过 |
```

### 5.3 图片附件存放与硬红线

- **严禁把临时测试截图 PNG 提交到 Git 仓库**（不要放进 `docs/`、`design/`、`tests/` 或任意已跟踪目录），避免污染代码历史与增大克隆体积。
- **PR 描述必须包含可直接渲染的 `![...](https://...)` 图片**。仅写 `/tmp/...` 本地路径、文件名、终端日志或“已截图”文字在 GitHub PR 中不可渲染，视为视觉闭环未完成；审查必须打回，禁止批准/合并。
- 上传方式必须使用 GitHub 原生 PR 附件，不使用 Gist 或其他第三方图床：
  - 人类/网页端：在 PR 编辑框点击 **Attach files** 或直接拖拽 `/tmp/few-visual-shots/*.png`；
  - Agent/CLI：PR 创建仍走 Stamp；创建后使用已登录 `gh >= 2.99.0` 的原生附件参数，例如 `gh pr edit <N> -R redisread/few --body-file <body.md> --attach '/tmp/few-visual-shots/before.png#Before' --attach '/tmp/few-visual-shots/after.png#After'`，或 `gh pr comment <N> -R redisread/few --attach ...`。GitHub CLI 会把本地图片上传为 `https://github.com/user-attachments/assets/...` 并改写正文/评论中的图片引用；使用前确认 `gh --version`，不要用浏览器自动化上传。
- PR 描述中的图片必须是 `![...](https://github.com/user-attachments/assets/...)`，仅写 `/tmp/...`、文件名或“已截图”均无效。
- 若某环境确有客观限制（如缺 Android SDK/Xcode），必须在 PR「尚未验证」显式列出原因；已执行的 Web/iOS/Android 截图仍必须全部上传并内联渲染，不能用本地路径替代。
- 验收完毕后清理 `/tmp/few-visual-shots/`。
