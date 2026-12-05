# 安装到主屏幕与独立窗口

Web 的安装声明位于 apps/web/public/manifest.webmanifest，HTML 位于 apps/web/index.html。id、start_url、scope 均为 `/`，从衣橱入口启动，由原有认证保护决定进入登录页或衣橱。不锁定屏幕方向，不禁止缩放。

## 图标

品牌源为 `design/brand/hanger.svg`：绿色 `#128A76`、米白衣架 `#FAF9F4`。生成入口 `node scripts/run-toolchain.mjs pnpm icons:generate`，使用锁定的开发依赖 sharp，不调用在线服务。

- Web 页签和页面品牌：`icon.svg` 带圆角，另提供包含16/32/48px帧的 `favicon.ico`。
- Apple 主屏幕180px、PWA普通192/512px、Expo图标1024px：绿色满版，不透明、不预绘圆角，没有外白边或深色框，由系统裁切。
- PWA maskable：512px，符号缩至90%，全部位于中心半径40%的安全圆内。
- Android adaptiveIcon：1024px透明前景（符号缩至72%）＋配置中的绿色背景，前景完整落在中心半径33/108的安全圆内。背景和前景分层交给系统处理。

生成的公开图标和原生素材纳入版本管理。默认质量检查通过 `check:icons:web` 校验 Web 图标的像素、裁切安全区与生成物。手动运行 `node scripts/run-toolchain.mjs pnpm check:icons` 可同时核验 Web 和 Expo 图标。更换品牌时同步重新生成；Web声明使用版本查询参数减少旧图缓存，但不能强制操作系统更新已安装图标。页面背景仍保留米白，安装图标底色与页面主题色各司其职。

## 使用与更新

- iPhone/iPad Safari：分享 → 添加到主屏幕，确认预览图标和名称，再添加。浏览器版本可能将分享入口放入更多菜单。
- Android/桌面支持的浏览器：使用浏览器菜单中的安装应用或添加到主屏幕入口；不在应用内强制弹安装提示。
- 已安装的旧图标由操作系统和浏览器管理，站点无法保证即时替换。若更新后仍是旧图标，可在确认没有未保存内容后移除旧主屏幕入口，再从网站添加；不要清除浏览器网站数据。
- 原生Expo应用和PWA是不同安装方式。原生图标需重新构建并安装新版本，JS更新或刷新不能替换系统图标。

## 联网与边界

本次不注册Service Worker，不做离线编辑、排队提交、推送或后台同步。已打开页面在浏览器报告断网时显示提示，恢复网络后不自动刷新或提交，保留当前表单。navigator.onLine只表示浏览器的连接判断，在线不保证服务器可达；API错误仍由页面展示。完全离线首次启动由浏览器处理，不能宣称提供离线启动页。

viewport-fit=cover与四侧safe-area一起适配。只有输入焦点、未缩放且可见视口明显收缩时，弹窗按VisualViewport调整位置和最大高度，手机底部导航暂时隐藏；保留原有正文滚动和明确关闭/返回入口。

## 验证

运行 `node scripts/run-toolchain.mjs pnpm test:e2e tests/e2e/pwa.spec.ts`。覆盖manifest/MIME、PNG签名与尺寸、断网恢复输入、模拟可见视口、深链接关闭。模拟视口测试不能替代真实iPhone键盘/安装验证；交付时分别记录实际设备和未验收项。

参考：[Web app manifest](https://web.dev/learn/pwa/web-app-manifest)、[Apple主屏幕图标](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/ConfiguringWebApplications/ConfiguringWebApplications.html)、[WebKit安全区](https://webkit.org/blog/7929/designing-websites-for-iphone-x/)、[VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport)。

设计参考：[Evil Martians favicon指南](https://evilmartians.com/chronicles/how-to-favicon-in-2021-six-files-that-fit-most-needs)、[logo-design-skill](https://github.com/kaankiziltug/logo-design-skill)、[Expo adaptiveIcon配置](https://docs.expo.dev/versions/latest/config/app/#adaptiveicon)。
