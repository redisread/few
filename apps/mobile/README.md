# 衣谱移动端

Expo + React Native + Expo Router，支持 iOS、Android。已接入应用内注册、邮箱密码登录、验证邮件重发、找回密码和 SecureStore 会话。登录后可管理同一账号的衣物、图片、穿搭、清理历史、回收站及统计。相机/相册与图片处理使用系统原生能力。

## 在 Mac 上运行

以下命令都在仓库根目录运行，使用项目的 Corepack/pnpm 入口，不修改全局 pnpm。

```sh
node scripts/run-toolchain.mjs pnpm install --frozen-lockfile
node scripts/run-toolchain.mjs pnpm mobile:ios
```

首次运行需要 Xcode 完成初始化、安装 iOS Simulator runtime 和 CocoaPods。`mobile:ios` 生成被 Git 忽略的 `ios/` 原生工程、编译并安装开发版，然后启动 Metro。Metro 是给手机提供 JavaScript 的本地开发服务器；编辑页面后通常直接刷新，无需重新编译。

已有开发版时只需：

```sh
node scripts/run-toolchain.mjs pnpm mobile:start
```

在终端按 `i` 打开 iOS 模拟器。Xcode 27 的模拟器窗口名称是 Device Hub，可从 Xcode → Open Developer Tool → Device Hub 打开。关闭服务器用 Ctrl+C。加入新的原生依赖或修改原生配置后，再运行 `mobile:ios` 重新生成配置并编译。启动脚本先执行 prebuild，确保已有原生目录也同步权限说明；仅运行 expo run:ios 不保证配置更新。原生目录是生成物，不在其中手工维护产品代码。

Android 需要 Android Studio、Android SDK、JDK 及模拟器，再运行 `node scripts/run-toolchain.mjs pnpm mobile:android`。

iPhone 真机需要先构建并安装开发版（连接设备、启用开发者模式、配置 Apple 签名），与 Mac 处于互通网络，再连接 Metro。第一步优先模拟器；不能仅扫码 Expo Go 就当作本项目开发版安装完成。签名和真机连接在你体验时逐项完成，不需要先购买 EAS 构建服务。

## 你现在需要认识的四个位置

- `app/`：页面入口与导航布局。文件路由将 `items/[id].tsx` 对应到某一件衣物。
- `src/features/wardrobe/`：真实衣橱列表、详情、鉴权读取及分页状态。
- `src/components/ui/`：不访问 API 的小型原生组件。
- `src/theme/`：衣谱的颜色与边框。Web 的 CSS/shadcn 不能直接用于原生，保持视觉一致但使用原生控件。

服务器仍在 Web；接入 API 时复用 `packages/api` 契约，不能直接导入 `packages/auth/server`、D1 或 Worker 代码。完整归属规则见 [architecture](../../docs/architecture.md)。

## 验证与依赖

```sh
node scripts/run-toolchain.mjs pnpm check:mobile
node scripts/run-toolchain.mjs pnpm check:architecture
```

前者检查原生 TypeScript 并分别生成 iOS/Android JavaScript bundle；这不能替代真实原生编译、模拟器或真机测试。CI 同样执行此检查。Expo SDK 兼容版本独立于 Web 的 React/TypeScript，不升级 Web 来迁就原生。

依赖新增时先用 `node scripts/run-toolchain.mjs pnpm --filter @palette/mobile exec expo install --check` 检查兼容性；按 SDK 推荐版本通过根工具入口的 `pnpm --filter @palette/mobile add --save-exact …` 安装，避免 Expo 子进程命中其他全局 pnpm。pnpm 保留独立依赖布局，未添加手工 Metro 路径补丁。

使用 Better Auth Expo、SecureStore、Expo Network、ImagePicker、ImageManipulator 和 FileSystem。本阶段不引入 UI 大组件库、全局状态库或离线数据库。

参考：[Expo Router](https://docs.expo.dev/router/installation/)、[pnpm monorepo](https://docs.expo.dev/guides/monorepos/)、[开发版](https://docs.expo.dev/develop/development-builds/introduction/)。

## 登录与运行环境

开发版默认连接 `http://localhost:5173`，请先在根目录另开终端运行 `node scripts/run-toolchain.mjs pnpm db:migrate:local` 和 `node scripts/run-toolchain.mjs pnpm dev`。本地数据库与生产分开，本地不能使用生产账号直接登录。测试使用本地测试账号；邮箱验证不能通过移动端绕过。

体验现有 Web 账号时，将 `apps/mobile/.env.local` 中的 `EXPO_PUBLIC_API_URL` 设置为 `https://palette.jiahongw.com`，重新启动 Metro，再输入自己的已验证账号。该变量仅含公开站点地址，绝不能放密码或 API 密钥。 切换环境后使用 `node scripts/run-toolchain.mjs pnpm mobile:start --clear` 清理 Metro 缓存，并在开发版登录页核对「当前连接」后再进行写入验收；环境变量声明不等于设备已加载的新地址。发布版必须显式配置 HTTPS 地址，未配置则失败，不默默连接生产。

Android 模拟器连接本机服务需配置 `http://10.0.2.2:5173`；iPhone 真机需 Mac 的局域网地址，并让 Vite 监听该地址。此时验证/重置密码页面的 APP_URL 也须匹配服务地址，避免可信来源检查失败。生产地址无需这些本地网络设置。

登录密码只保留在输入框内存，成功后清空；插件将会话 Cookie 写入系统 SecureStore。每个服务地址使用独立存储键，切换本地/生产不会串会话。重启必须联网确认会话，失败展示重试而非假装退出；退出使用官方插件先清除本机凭据，再请求服务端撤销，失败会提示撤销未确认。

注册与找回密码申请在应用内完成。验证邮件与重置链接仍打开可信 Web 页面，完成后返回应用登录；本阶段不配置 Universal Links。不新增社交登录或验证码登录。业务写入显式发送同一服务地址的 Origin 与 SecureStore Cookie，服务端现有来源防护保持不变。

参考：[Better Auth Expo](https://better-auth.com/docs/integrations/expo)、[SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)。

## 衣橱读取

列表每页 30 件，提交搜索后请求新列表，支持下拉刷新与加载更多。翻页期间 Web 修改了衣橱时提示刷新，避免混合不同版本。详情展示完整字段与图片，加载失败可重试。账号切换卸载旧页面并取消请求；图片携带会话 Cookie，URL 按账号区分缓存，服务端仍以会话校验图片归属。

读取结果通过 `packages/api` 的 Zod 契约校验；写入契约继续严格拒绝未知字段。原生列表使用 FlatList，状态放在页面生命周期内，暂不新增 Query 或全局状态依赖。

## 完整使用流程

1. 注册并验证邮箱，或使用已有 Web 账号；也可进入公开演示（数据共享，每天北京时间04:00恢复，不能修改账号资料）。
2. 衣橱 → 添加衣物：填写名称、类型、季节/场景、颜色、品牌、价格、购买日期和备注。相册选图或拍照，可裁剪、旋转、设主图与移除；保存后才上传，最多5张。
3. 详情 → 编辑/管理：编辑字段、复制、清理或删除。清理保留原因、去向和日期；关联穿搭失效。删除先列出关联穿搭，再明确选择是否一并移入回收站。
4. 穿搭 → 创建：按部位搜索和选择衣物，跨页选择保留；支持草稿、一张效果图、收藏、编辑、复制与删除。部位上限由共享服务端验证。
5. 个人中心 → 回收站：按单项或删除批次预览恢复计划；依赖其他批次的穿搭保留在回收站并说明原因。清理历史可以恢复在用衣物。
6. 统计展示真实在用数量、已知价格覆盖率、类型/季节/场景和清理去向；日期范围只过滤清理统计。个人中心可改显示名称和退出。

编辑返回时会提醒放弃未保存内容；处理和保存期间阻止返回。系统强制终止应用不会保留未保存草稿。网络失败保留当前表单，写入不自动重试；出现版本冲突时先检查另一设备的修改，再明确重新载入，不能直接覆盖。已经上传成功的图片会保留资产编号，后续重试不会再次上传这些图片。未认领上传由服务端回收任务处理。

## 开发验证

`tests/mobile-workflow.test.ts` 在本地 Worker/D1/R2 中验证真实写入、媒体、类型冲突、清理删除恢复、统计和账号资料；`scripts/mobile-*.test.mjs` 覆盖传输、分页、媒体限制与部分上传失败。不使用生产账号做写入回归。

每次新增原生模块都需重新运行 `mobile:ios` / `mobile:android`。`expo export` 只证明两平台 JavaScript 可打包，不代表 Android 原生构建或真机相机已验收；本次实际结果查看根目录 `tasks/evidence.md`。

参考：[ImagePicker](https://docs.expo.dev/versions/latest/sdk/imagepicker/)、[ImageManipulator](https://docs.expo.dev/versions/latest/sdk/imagemanipulator/)。返回保护使用当前 Expo Router 自带的 `usePreventRemove`，不另装一套导航库。

迁移到 NSH 期间，CI 不再为旧 Expo 客户端自动导出 bundle 或构建 APK。若需验证旧客户端，在仓库根目录手动运行 `node scripts/run-toolchain.mjs pnpm check:mobile`；它仍包含 Expo 类型检查和双平台导出。

用 `node scripts/run-toolchain.mjs pnpm check:icons` 可手动核验 Web 和 Expo 图标。
