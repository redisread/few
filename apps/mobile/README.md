# 衣谱移动端 · 第一步

Expo + React Native + Expo Router，支持 iOS、Android。当前仅有本地示例衣橱和可返回的详情页；没有登录、真实衣物、相机或上传功能，不读取线上数据。下一步再接入账号。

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

阶段二才引入 Better Auth Expo/SecureStore 与数据查询；阶段四才引入相机、相册和图片处理。本阶段不引入 UI 大组件库、全局状态库或离线数据库。

参考：[Expo Router](https://docs.expo.dev/router/installation/)、[pnpm monorepo](https://docs.expo.dev/guides/monorepos/)、[开发版](https://docs.expo.dev/develop/development-builds/introduction/)。
