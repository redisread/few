# Palette NSH 客户端

客户端覆盖邮箱注册、验证与登录、衣橱列表和详情，以及从原生拍照或相册录入衣物。Web 从浏览器选图。Web 测试覆盖选图、中心方形裁剪、90° 旋转、部分上传重试、刷新恢复会话、私有图片和换账号。iOS 与 Android 的相机、会话和编辑通过各自宿主接入。同一套 TSX 页面复用现有 `@palette/api` 契约。

在主导航选择「穿搭」可浏览全部、收藏、有效、失效和草稿。详情按部位列出衣物，并显示组合预览、缺件说明、已清理衣物和上身效果图。选衣可叠加类型、季节多选与场景筛选。新建和编辑可以按部位选衣、增删一张效果图，组合不完整时可保存草稿。若其他端已修改同一套穿搭，当前输入会留在编辑页，返回详情可读到最新版本。

## 本地后端

从独立工作树的仓库根目录运行下列命令。新建根目录 `.dev.vars`，其中 `APP_URL=http://localhost:5191`，`BETTER_AUTH_SECRET` 使用随机本地值。邮件使用 Wrangler 已配置的本地收件箱。

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm db:migrate:local
corepack pnpm dev --port 5191
```

旧 Web 在 `http://localhost:5191`，NSH Web 通过下方命令绑定 `http://palette-nsh.localhost:5192`。NSH 登录 Cookie 使用单独的名称和代理路径，旧 Web 即使用回环 IP 打开也不会收到 NSH 会话。NSH 会拒绝从其他地址启动，旧 Web 与 NSH 不支持同一主机名并行登录，仅修改端口也不支持。NSH 开发服务把同源 API 请求转给本地 Worker，限制为本切片所用的路由并拒绝跨站请求。iOS 模拟器连接本机 5191，Android 模拟器经 `10.0.2.2:5191` 转到本机。两个移动宿主只允许固定测试地址和所列 API 路径，拒绝跳转。浏览器沿用 HttpOnly Cookie，iOS 用设备专属 Keychain 项，Android 用 Keystore 密钥加密会话。NSH 的 Web 代理和原生桥接都不会在响应正文提供会话 token。私图从鉴权请求读取，无本地磁盘图片缓存。退出时销毁当前衣橱或穿搭视图和临时图片 URL。穿搭读取与写入携带可选的 `X-Palette-Expected-Owner`，由 Worker 比对实际会话。账号不符时返回 401，资源归属始终取实际会话。旧 Web 和 Expo 仍可按原有接口请求。

## HTTPS Web 候选验收

从仓库根目录运行。候选仅监听 `https://127.0.0.1:5193`，提供 NSH 首页和同源 Worker API。每次启动新建临时 D1/R2 和内存测试邮箱。测试用合成邮箱，验证码邮件只进入本地收件箱。公开 Vite 构建仍使用 `apps/web`。

```sh
corepack pnpm install --frozen-lockfile
corepack pnpm exec playwright install chromium
candidate_dir="$(mktemp -d)"
export PALETTE_REGISTRATION_TEST_SECRET="$(openssl rand -hex 32)"
openssl req -x509 -newkey rsa:2048 -noenc -days 2 \
  -subj /CN=127.0.0.1 -addext subjectAltName=IP:127.0.0.1 \
  -keyout "$candidate_dir/key.pem" -out "$candidate_dir/cert.pem"
nsh package apps/client --target web --out "$candidate_dir/web"
node apps/client/tests/run-registration-worker.mjs --https-candidate \
  "$candidate_dir/web/Palette 衣谱" "$candidate_dir"
```

另开终端，沿用同一个目录和临时环境变量，运行：

```sh
NODE_EXTRA_CA_CERTS="$candidate_dir/cert.pem" \
  node --experimental-vm-modules apps/client/tests/https-candidate-assets.mjs \
  "$candidate_dir/web/Palette 衣谱"
NODE_EXTRA_CA_CERTS="$candidate_dir/cert.pem" \
  node apps/client/tests/https-candidate-web.mjs "$candidate_dir"
```

若需要另一个终端共享临时设置，可在启动前用 `umask 077` 把临时值写入候选目录内文件，在两个终端读取后导出。资源回归读取实际打包的运行文件，逐一核对 HTTPS 响应的类型、原字节和 JavaScript 的本地导入，避免把回退页误认成模块。Chromium 使用本次证书的公钥指纹及临时浏览器资料目录。重新运行整套回归前请停止并重启候选 Worker，避免前一轮触发既有登录限流。停止 Worker 时自动释放临时数据，证书目录由启动者清理。

候选沿用 `/manifest.webmanifest` 的 `id=/`、`start_url=/`、`scope=/` 和图标。使用安装后启动测试可在命令末尾加 `--install`，用桌面 Chromium 开发者协议安装，在临时浏览器配置中选择独立窗口，确认启动地址和登录后卸载。验收使用同一临时浏览器配置中新装的候选。已安装的生产主屏幕图标升级、Safari 及手机真机安装尚未验收。

验收覆盖 `/`、`/items/:id`、`/outfits/:id` 和 `/?q=…`。无查询参数的衣物和穿搭详情书签会转到 NSH 内相同记录。含筛选参数的首页、尚未映射的旧路径和重置令牌页仍由同一候选域的旧 Web 处理。验证成功后的登录页与重置成功后的登录页回到 NSH。候选测试入口只为标记为 NSH 的成功会话读写裁减认证响应，沿用 Worker 校验、Secure HttpOnly Cookie 和账号归属检查。现有本地 HTTP NSH 代理仍按自己的 Cookie 作用域工作。

## 邮箱注册、验证和找回密码

从登录页选择「注册账号」，填写邮箱与 10–128 个字符的密码。打开验证邮件中的链接后，回到 NSH 登录。未验证的账号尝试登录会进入验证页，可重新发送邮件。链接继续由 Better Auth 验证并打开现有 Web 的登录页。

从登录页选择「忘记密码？」，输入注册邮箱并申请重置。打开邮件中的链接，在现有网页设置新密码，再回到衣谱登录。

本地回归使用测试专用 Worker、内存收件箱与隔离 D1/R2。停止已有 5191 后端，在两个终端中设置同一个临时的 `PALETTE_REGISTRATION_TEST_SECRET`，值由 `openssl rand -hex 32` 生成。先在第一个终端运行：

```sh
node apps/client/tests/run-registration-worker.mjs
```

第二个终端使用 NSH Web 包运行：

```sh
node apps/client/tests/registration-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
node apps/client/tests/password-reset-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

请为两项回归分别启动隔离后端。重置测试使用合成衣物和内存收件箱，检查无效与已用链接、旧密码失效，以及用新密码重新打开原衣物和私图。

原生使用同一测试后端，串行运行以免触发共享认证限流。iOS 先运行 `node apps/client/tests/registration-native.mjs seed apps/client/native/ios/.local/Accounts.json`，再运行 `testRegistersAndVerifiesEmail`。Android 用同一 seed 命令在临时目录保存一份独立的 Accounts.json，再运行 `python3 apps/client/tests/registration-android.py /path/to/adb emulator-5554 /path/to/Accounts.json`。测试在重发后打开本地邮件中的真实链接，等验证完成才继续登录。

## Web 回归

使用官方 [NSH v0.11.0](https://github.com/longbridge/nsh/releases/tag/v0.11.0) CLI。先启动本地后端。浏览器回归使用 Playwright Chromium，首次运行需要安装浏览器。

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

衣橱搜索与筛选回归也使用同一份 Web 包。测试使用本地合成衣物，核对搜索、独立场景筛选、季节多选、组合分页、列表版本变化、详情返回、请求失败重试及换号。

```sh
node apps/client/tests/wardrobe-search-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

穿搭回归复用同一份 Web 包。上一轮结束至少 60 秒后运行。

```sh
node apps/client/tests/outfits-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
node apps/client/tests/outfit-recent-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

最近衣物回归为每个部位创建 13 件衣物，核对最近 12 件的顺序、单选部位替换和重开后的成员 ID、上装叠穿，以及读取失败和换号。换号部分会等本地认证限流窗口结束，再模拟迟到响应。

穿搭回归验证分页与收藏筛选、选衣组合筛选、浏览器历史与重开详情、保存缺件草稿和效果图、修复失效组合，以及版本冲突时保留表单并保护服务端新版本。连续浏览无额外会话查询，换号后旧请求会被拒绝。

已有上身效果图可在编辑穿搭时通过「调整图片」裁剪和旋转。应用调整只更新草稿，保存穿搭时才上传新图。同一份 Web 包可验证取消、放弃、重新调整、保存重开和私图读回。

```sh
node apps/client/tests/outfit-crop-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

穿搭列表和详情都可收藏、取消收藏和复制。收藏更新后会重新读取当前筛选。副本保留成员顺序和效果图，以新编号打开，需单独收藏。若复制结果未确认，客户端返回「全部」穿搭读取列表。核对是否已出现副本后，选择「已核对副本」恢复复制操作。切换应用内栏目时保留核对提示。重载页面或重启应用后，请先在「全部」穿搭核对副本。

以下回归使用合成账号验证收藏变化、并发版本冲突、复制后新旧详情和私图、重复点击、回执丢失与换号。请用独立本地后端，或等上一轮认证测试结束至少 60 秒再运行。

```sh
node apps/client/tests/outfit-actions-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

穿搭列表和详情都可将单套穿搭移入回收站。确认前读取当前版本。若版本已更新，重新读取后再确认。若未收到结果，可重新读取穿搭，或在「我的」里打开回收站核对并恢复。成员衣物留在衣橱。

```sh
node apps/client/tests/outfit-trash-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

## 衣物清理与回收站

从衣物详情可记录清理日期、去向和原因，也可将衣物移入回收站。确认前会列出受影响的穿搭。衣橱里的清理历史可恢复在用或继续移入回收站。从「我的」打开回收站，可用系统返回或「返回我的」关闭。回收站支持单项与整批恢复，缺少依赖时会列出需要先恢复的衣物。版本冲突时必须重新读取影响或恢复计划。

同一份 Web 包可运行以下回归。使用独立的本地 D1/R2，或等上一轮认证测试结束至少 60 秒后再运行。

```sh
node apps/client/tests/lifecycle-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

## 我的

从主导航进入「我的」可查看登录邮箱、个人资料和数据一览，也可打开回收站或退出登录。显示名称保存后与旧 Web 和 Expo 共用，演示资料只读。浏览器回归验证失败重试、读回、换号和历史导航。

```sh
node apps/client/tests/account-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

## 编辑衣物

从衣物详情打开「编辑衣物」，可以更新名称、部位、颜色名称和颜色代码、品牌、入手日期、价格、备注、季节与场景。原图可保留、移除、旋转或居中裁成方形，也可以重新安排主图。修改过的照片会保存为新图，不覆盖原图。修改衣物类型时，先确认受影响的穿搭与需要保留的单品。

保存后回到同一详情读回字段和照片。版本冲突时保留输入，刷新后可在编辑页核对另一端的字段和图片。同一字段或图片被两端改成不同值时，明确选择要保留的版本再继续编辑。另一端已经清理或移入回收站时，可返回详情确认当前状态。类型确认中的取舍在可重试的图片错误后保留。

录入或编辑衣物时，可在「场景」选择「新增场景」，输入名称后「创建并选用」。新场景立即存入当前账号并勾选；与衣物的关联在保存衣物后生效。放弃衣物草稿时，已创建的场景仍可在其他表单选用。

在「清理历史」打开当前已清理的衣物，可用同一个编辑器修改并返回原历史详情。保存衣物会保留清理日期和状态。另一端恢复、重新清理或移入回收站后，页面会保留当前输入、停止保存，并提示返回核对。

```sh
node apps/client/tests/item-edit-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
node apps/client/tests/inline-scenes-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
node apps/client/tests/cleared-item-edit-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

## 裁剪衣物照片

录入或编辑衣物时，从照片旁的「裁剪图片」进入调整。可选原比例、1:1、3:4 或 4:3，可旋转 90°、放大 1 至 3 倍，并在旋转后的画面上调整水平及垂直位置。应用时使用预览的 JPEG，随衣物保存才会上传。取消裁剪保留当前草稿照片，放弃衣物编辑保留已保存的私图和顺序。

```sh
node apps/client/tests/photo-crop-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

浏览器回归使用有颜色分区和偏心标记的合成图，在 320px 下核对预览、鉴权读回的尺寸和标记、取消与换账号。iOS 可用 `node apps/client/tests/local-accounts.mjs --crop` 生成夹具，再运行 `testCropsPrivatePhotoAndReopensDetail`。两种模拟器完成裁剪后，可用下列命令鉴权读回合成私图。

```sh
node apps/client/tests/photo-crop-native-readback.mjs apps/client/native/ios/.local/Accounts.json
```

## 主导航与统计

登录后默认进入衣橱。四个入口是衣橱、穿搭、统计和我的，宽屏 Web 在顶部，窄屏与原生应用在底部。编辑和恢复时沿用当前页面的返回保护。Web 统计使用 `#stats`，应用日期筛选后可复制地址，浏览器返回和前进会恢复该地址的筛选条件。

统计包括在用衣物的分类、类型、季节、场景、价格填写覆盖率，及穿搭状态和清理回顾。清理日期支持全部、近 30 天、近 90 天和 `YYYY-MM-DD` 自选范围。日期只影响清理回顾。浏览器回归使用独立合成账号和本地 Worker，并覆盖桌面、窄屏、换号和恢复历史筛选。

```sh
node apps/client/tests/stats-web.mjs "/tmp/palette-nsh-web/Palette 衣谱"
```

## iOS 模拟器

安装 Xcode、Apple silicon iOS 模拟器和 XcodeGen。从 NSH 0.11.0 的 `nsh-embed-ios.zip` 解压 `NativeShell.xcframework`。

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

本地测试生成两名测试账号和一张合成私图，覆盖终止进程再启动、会话恢复、重新读取私图、换账号、新建穿搭草稿与编辑保存、清理与恢复，以及资料修改、回收站返回和在用衣物改名后读回私图。清理历史编辑使用独立夹具，运行 `node apps/client/tests/local-accounts.mjs --history` 后单独执行 `testEditsClearedItemAndReopensHistoryDetail`。模拟器的签名使用本仓库的模拟器专用标识，不需要开发者证书。相机取景与系统相册权限仍需真机验收。

## Android 本地构建

使用 JDK 17、Gradle 8.11.1、Android SDK 35。将 NSH 0.11.0 的 `nsh-embed-android.zip` 内的 `nsh.aar` 放到 `apps/client/native/android/app/libs/nsh.aar`，并设置 `ANDROID_HOME`。

```sh
cd apps/client
nsh build --out native/android/app/src/main/assets/nsh
cd native/android
gradle :app:assembleDebug
adb install app/build/outputs/apk/debug/app-debug.apk
```

使用 API 35 模拟器时，从仓库根目录运行 `mkdir -p apps/client/native/ios/.local && node apps/client/tests/local-accounts.mjs` 生成两名本地测试账号和一张合成私图。以第一个账号登录并打开测试衣物，强制停止应用后重开，确认衣物私图仍能读取。退出后切到第二个账号，确认衣橱为空且旧图不再显示。

## 边界

这批保留原 Web 和 Expo 客户端。新增客户端只支持本地开发和验证，真机需要另行配置可访问的 HTTPS 测试后端。未提交的表单与上传进度保留在当前编辑页。已保存的穿搭草稿可从穿搭列表重开。Web 可重开穿搭详情地址。编辑时请用页面内的「返回」离开表单。如果最终保存结果未知，允许回衣橱检查，暂停重复提交。
