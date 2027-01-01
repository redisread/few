import { Link, Outlet, useLoaderData, useNavigation } from "react-router";
import type { appLoader } from "../src/navigation/loaders";
import { PrimaryNavigation } from "../src/navigation/primary-navigation";
import { SleepyThemeToggle } from "../src/theme/theme";
export function AppShell() {
  const { isDemo } = useLoaderData<typeof appLoader>();
  const navigation = useNavigation();
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <header className="app-header">
        <Link to="/" className="brand">
          <img className="brand-icon" src="/icon.svg?v=2" alt="" width="40" height="40" />
          <span>
            Few 极简衣橱<small>YOUR PERSONAL WARDROBE</small>
          </span>
        </Link>
        <div className="app-header-actions">
          <SleepyThemeToggle />
          <PrimaryNavigation />
        </div>
      </header>
      <div className="navigation-feedback" aria-live="polite" aria-atomic="true">
        {navigation.state !== "idle" && <span>正在加载…</span>}
      </div>
      <main
        id="main-content"
        tabIndex={-1}
        className="app-main"
        aria-busy={navigation.state !== "idle"}
      >
        {isDemo && (
          <aside className="demo-notice" aria-label="演示说明">
            公开演示 · 所有访客共用数据，请勿上传私人图片或填写个人信息。每天北京时间 04:00
            恢复示例数据，修改不会长期保存。
          </aside>
        )}
        <Outlet />
      </main>
    </div>
  );
}
