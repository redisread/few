import { Link, Outlet, useLoaderData, useNavigation } from "react-router";
import type { appLoader } from "../src/navigation/loaders";
import { PrimaryNavigation } from "../src/navigation/primary-navigation";
export function AppShell() {
  const { user, isDemo } = useLoaderData<typeof appLoader>();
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
            Palette 衣谱<small>YOUR PERSONAL WARDROBE</small>
          </span>
        </Link>
        <PrimaryNavigation />
        <div className="header-actions">
          <Link to="/account" aria-label="账户设置" className="account-entry">
            <span className="account-avatar" aria-hidden="true">
              {Array.from(user.name.trim())[0]?.toUpperCase() || "客"}
            </span>
            <span className="account-entry-name">{user.name}</span>
          </Link>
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
