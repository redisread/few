# 安装到主屏幕与独立窗口

Web 的安装声明位于 apps/web/public/manifest.webmanifest，HTML 位于 apps/web/index.html。id、start_url、scope 均为 `/`，从衣橱入口启动，由原有认证保护决定进入登录页或衣橱。不锁定屏幕方向，不禁止缩放。

## 图标

继续以 apps/web/public/icon.svg 为品牌源。Apple 使用根目录 apple-touch-icon.png（180×180）；manifest 的 any 图标为192/512px，maskable图标512px，均为不透明PNG。

PNG由现有SVG栅格化生成：普通图标缩放至目标尺寸并铺米白色背景；maskable使用512px绿色背景，将原始SVG等比放在 x/y=118、宽高276px 的区域，完整标志落在中心半径40%的安全圆内。当前制品使用锁文件已有的sharp 0.35.5生成，没有新增应用依赖。调整品牌源后应同步重新生成并运行PWA浏览器测试。

## 使用与更新

- iPhone/iPad Safari：分享 → 添加到主屏幕，确认预览图标和名称，再添加。浏览器版本可能将分享入口放入更多菜单。
- Android/桌面支持的浏览器：使用浏览器菜单中的安装应用或添加到主屏幕入口；不在应用内强制弹安装提示。
- 已安装的旧图标由操作系统和浏览器管理，站点无法保证即时替换。若更新后仍是旧图标，可在确认没有未保存内容后移除旧主屏幕入口，再从网站添加；不要清除浏览器网站数据。
- 原生Expo应用和PWA是不同安装方式，此次修改不要求重装原生App。

## 联网与边界

本次不注册Service Worker，不做离线编辑、排队提交、推送或后台同步。已打开页面在浏览器报告断网时显示提示，恢复网络后不自动刷新或提交，保留当前表单。navigator.onLine只表示浏览器的连接判断，在线不保证服务器可达；API错误仍由页面展示。完全离线首次启动由浏览器处理，不能宣称提供离线启动页。

viewport-fit=cover与四侧safe-area一起适配。只有输入焦点、未缩放且可见视口明显收缩时，弹窗按VisualViewport调整位置和最大高度，手机底部导航暂时隐藏；保留原有正文滚动和明确关闭/返回入口。

## 验证

运行 `node scripts/run-toolchain.mjs pnpm test:e2e tests/e2e/pwa.spec.ts`。覆盖manifest/MIME、PNG签名与尺寸、断网恢复输入、模拟可见视口、深链接关闭。模拟视口测试不能替代真实iPhone键盘/安装验证；交付时分别记录实际设备和未验收项。

参考：[Web app manifest](https://web.dev/learn/pwa/web-app-manifest)、[Apple主屏幕图标](https://developer.apple.com/library/archive/documentation/AppleApplications/Reference/SafariWebContent/ConfiguringWebApplications/ConfiguringWebApplications.html)、[WebKit安全区](https://webkit.org/blog/7929/designing-websites-for-iphone-x/)、[VisualViewport](https://developer.mozilla.org/en-US/docs/Web/API/VisualViewport)。
