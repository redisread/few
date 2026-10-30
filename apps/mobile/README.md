# 衣谱移动端 · 第二步

Expo + React Native + Expo Router，支持 iOS、Android。已接入邮箱密码登录、SecureStore 会话与退出。登录后仍是本地示例衣橱；真实衣物读取、相机和上传在后续步骤完成。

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

在终端按 `i` 打开 iOS 模拟器。Xcode 27 的模拟器窗口名称是 Device Hub，可从 Xcode → Open Developer Tool → Device Hub 打开。关闭服务器用 Ctrl+C。加入新的原生依赖或修改原生配置后，再运行 `mobile:ios` 重新编译。

Android 需要 Android Studio、Android SDK、JDK 及模拟器，再运行 `node scripts/run-toolchain.mjs pnpm mobile:android`。

iPhone 真机需要先构建并安装开发版（连接设备、启用开发者模式、配置 Apple 签名），与 Mac 处于互通网络，再连接 Metro。第一步优先模拟器；不能仅扫码 Expo Go 就当作本项目开发版安装完成。签名和真机连接在你体验时逐项完成，不需要先购买 EAS 构建服务。

## 你现在需要认识的四个位置

- `app/`：页面入口与导航布局。文件路由将 `items/[id].tsx` 对应到某一件衣物。
- `src/features/wardrobe/`：首页、示例详情和本地示例数据。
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

本阶段使用 Better Auth Expo、SecureStore、Expo Network；阶段四再引入相机、相册和图片处理。本阶段不引入 UI 大组件库、全局状态库或离线数据库。

参考：[Expo Router](https://docs.expo.dev/router/installation/)、[pnpm monorepo](https://docs.expo.dev/guides/monorepos/)、[开发版](https://docs.expo.dev/develop/development-builds/introduction/)。

## 登录与运行环境

开发版默认连接 `http://localhost:5173`，请先在根目录另开终端运行 `node scripts/run-toolchain.mjs pnpm db:migrate:local` 和 `node scripts/run-toolchain.mjs pnpm dev`。本地数据库与生产分开，本地不能使用生产账号直接登录。测试使用本地测试账号；邮箱验证不能通过移动端绕过。

体验现有 Web 账号时，将 `apps/mobile/.env.local` 中的 `EXPO_PUBLIC_API_URL` 设置为 `https://palette.jiahongw.com`，重新启动 Metro，再输入自己的已验证账号。该变量仅含公开站点地址，绝不能放密码或 API 密钥。发布版必须显式配置 HTTPS 地址，未配置则失败，不默默连接生产。

Android 模拟器连接本机服务需配置 `http://10.0.2.2:5173`；iPhone 真机需 Mac 的局域网地址，并让 Vite 监听该地址。此时 Web 注册/找回密码页面的 APP_URL 也须匹配服务地址，避免可信来源检查失败。生产地址无需这些本地网络设置。

登录密码只保留在输入框内存，成功后清空；插件将会话 Cookie 写入系统 SecureStore。每个服务地址使用独立存储键，切换本地/生产不会串会话。重启必须联网确认会话，失败展示重试而非假装退出；退出使用官方插件先清除本机凭据，再请求服务端撤销，失败会提示撤销未确认。

注册、验证邮件及找回密码暂由网页完成，返回应用再次登录。不新增社交登录或验证码登录。原生业务写入仍未接入，服务端现有业务 Origin 防护保持不变。

参考：[Better Auth Expo](https://better-auth.com/docs/integrations/expo)、[SecureStore](https://docs.expo.dev/versions/latest/sdk/securestore/)。
