# Palette NSH 客户端

第一批覆盖已验证邮箱登录、衣橱列表和详情，以及从拍照或相册录入衣物。Web 测试覆盖选图、中心方形裁剪、90° 旋转、部分上传重试、刷新恢复会话、私有图片和换账号。iOS 与 Android 的相机、会话和编辑通过各自宿主接入。同一套 TSX 页面和衣橱请求复用现有 `@palette/api` 契约。

## 本地后端

从独立工作树的仓库根目录运行下列命令。新建根目录 `.dev.vars`，其中 `APP_URL=http://localhost:5191`，`BETTER_AUTH_SECRET` 使用随机本地值。邮件使用 Wrangler 已配置的本地收件箱。

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm db:migrate:local
corepack pnpm dev --port 5191
```

Web 调同源 API。iOS 模拟器连接本机 5191，Android 模拟器经 `10.0.2.2:5191` 转到本机。两个移动宿主只允许固定测试地址和所列 API 路径，拒绝跳转。浏览器沿用 HttpOnly Cookie，iOS 用设备专属 Keychain 项，Android 用 Keystore 密钥加密会话。原生桥接不向 TSX 返回 Cookie 或会话 token。私图从鉴权请求读取，无本地磁盘图片缓存。退出时销毁当前衣橱视图和临时图片 URL。

## Web 回归

使用官方 [NSH v0.8.1](https://github.com/longbridge/nsh/releases/tag/v0.8.1) CLI。先启动本地后端，浏览器测试使用仓库的 Playwright Chromium。

```sh
nsh check apps/client
nsh test apps/client
node --test apps/client/tests/client.unit.mjs
nsh package apps/client --target web --out /tmp/palette-nsh-web
node apps/client/tests/web-smoke.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

回归创建两名本地测试账号，使用程序生成的图片。第一张上传成功、第二张人为断线后，回归断言仅第二张被重发，并检查裁剪和旋转后实际上传 JPEG 的尺寸。保存后刷新恢复原账号及私图，退出后切换账号，确认原图直接读取返回 404。

## iOS 模拟器

安装 Xcode、Apple silicon iOS 模拟器和 XcodeGen。从 NSH 0.8.1 的 `nsh-embed-ios.zip` 解压 `NativeShell.xcframework`。

```sh
mkdir -p apps/client/native/ios/.local
ln -s /absolute/path/NativeShell.xcframework apps/client/native/ios/.local/NativeShell.xcframework
(cd apps/client && nsh build --out native/ios/.local/ClientBundle)
node apps/client/tests/local-accounts.mjs
cd apps/client/native/ios
xcodegen generate
xcodebuild -project PaletteNative.xcodeproj -scheme PaletteNative \
  -destination 'platform=iOS Simulator,name=iPhone 18 Pro' \
  -parallel-testing-enabled NO test
```

本地测试生成两名测试账号和一张合成私图，覆盖终止进程再启动、会话恢复、重新读取私图和换账号。模拟器的签名使用本仓库的模拟器专用标识，不需要开发者证书。相机取景与系统相册权限仍需真机验收。

## Android 本地构建

使用 JDK 17、Gradle 8.11.1、Android SDK 35。将 NSH 0.8.1 的 `nsh-embed-android.zip` 内的 `nsh.aar` 放到 `apps/client/native/android/app/libs/nsh.aar`，并设置 `ANDROID_HOME`。

```sh
cd apps/client
nsh build --out native/android/app/src/main/assets/nsh
cd native/android
gradle :app:assembleDebug
adb install app/build/outputs/apk/debug/app-debug.apk
```

## 边界

这批保留原 Web 和 Expo 客户端。新增客户端只支持本地开发和验证，真机需要另行配置可访问的 HTTPS 测试后端。草稿与上传进度保留在当前页面内。如果最终保存结果未知，允许回衣橱检查，暂停重复提交。当前裁剪是居中方形，任意裁剪区域、完整衣物编辑、穿搭、清理恢复、统计、注册与账户管理属于后续切片。
