# Palette NSH 客户端

第一批覆盖已验证邮箱登录、衣橱列表和详情，以及从原生拍照或相册录入衣物。Web 从浏览器选图。Web 测试覆盖选图、中心方形裁剪、90° 旋转、部分上传重试、刷新恢复会话、私有图片和换账号。iOS 与 Android 的相机、会话和编辑通过各自宿主接入。同一套 TSX 页面和衣橱请求复用现有 `@palette/api` 契约。

## 本地后端

从独立工作树的仓库根目录运行下列命令。新建根目录 `.dev.vars`，其中 `APP_URL=http://localhost:5191`，`BETTER_AUTH_SECRET` 使用随机本地值。邮件使用 Wrangler 已配置的本地收件箱。

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm db:migrate:local
corepack pnpm dev --port 5191
```

旧 Web 在 `http://localhost:5191`，NSH Web 通过下方命令绑定 `http://palette-nsh.localhost:5192`。NSH 登录 Cookie 使用单独的名称和代理路径，旧 Web 即使用回环 IP 打开也不会收到 NSH 会话。NSH 会拒绝从其他地址启动，旧 Web 与 NSH 不支持同一主机名并行登录，仅修改端口也不支持。NSH 开发服务把同源 API 请求转给本地 Worker，限制为本切片所用的路由并拒绝跨站请求。iOS 模拟器连接本机 5191，Android 模拟器经 `10.0.2.2:5191` 转到本机。两个移动宿主只允许固定测试地址和所列 API 路径，拒绝跳转。浏览器沿用 HttpOnly Cookie，iOS 用设备专属 Keychain 项，Android 用 Keystore 密钥加密会话。NSH 的 Web 代理和原生桥接都不会在响应正文提供会话 token。私图从鉴权请求读取，无本地磁盘图片缓存。退出时销毁当前衣橱视图和临时图片 URL。

## Web 回归

使用官方 [NSH v0.8.1](https://github.com/longbridge/nsh/releases/tag/v0.8.1) CLI。先启动本地后端。浏览器回归使用 Playwright Chromium，首次运行需要安装浏览器。

```sh
corepack pnpm exec playwright install chromium
nsh check apps/client
nsh test apps/client
node --test apps/client/tests/client.unit.mjs
nsh package apps/client --target web --out /tmp/palette-nsh-web
node apps/client/tests/web-smoke.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

手动运行时，使用打包后的目录启动 NSH 本地服务，然后打开 `http://palette-nsh.localhost:5192`。自动回归自行启动和关闭该服务。Web 与移动端回归共用同一个本地 D1 时，请串行运行，两轮之间间隔 60 秒，避免触发既有会话请求限流。

```sh
node apps/client/scripts/serve-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

回归创建两名本地测试账号，使用程序生成的图片。第一张上传成功后，测试使第二张的上传槽失效并模拟断线。重试仅为缺失的第二张申请新槽，回归同时检查裁剪与旋转后的 JPEG 尺寸。保存后验证详情可后退、前进和刷新，两张私图均可重新打开。在另一个标签页退出后，即使复查会话时断网，原标签页也会清除旧图。换账号后，两张图的直接请求均返回 404。旧 Web 登录不同账号时，NSH 仍保存到自己当前的衣橱。旧 Web 退出时，NSH 保留正在编辑的草稿。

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

使用 API 35 模拟器时，从仓库根目录运行 `mkdir -p apps/client/native/ios/.local && node apps/client/tests/local-accounts.mjs` 生成两名本地测试账号和一张合成私图。以第一个账号登录并打开测试衣物，强制停止应用后重开，确认衣物私图仍能读取。退出后切到第二个账号，确认衣橱为空且旧图不再显示。

## 边界

这批保留原 Web 和 Expo 客户端。新增客户端只支持本地开发和验证，真机需要另行配置可访问的 HTTPS 测试后端。草稿与上传进度保留在当前页面内。如果最终保存结果未知，允许回衣橱检查，暂停重复提交。当前裁剪是居中方形，任意裁剪区域、完整衣物编辑、穿搭、清理恢复、统计、注册与账户管理属于后续切片。
