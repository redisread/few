import { ChartNoAxesCombined, Layers, LogOut, Settings, Shirt } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, useLoaderData, useNavigate, useNavigation } from "react-router";
import { Button } from "@/components/ui/button";
import { authClient, authError } from "@/lib/auth-client";
import type { appLoader } from "./loaders";
export function AppShell() {
  const { user } = useLoaderData<typeof appLoader>();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  async function signOut() {
    setPending(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) setError(authError(result.error));
      else navigate("/login", { replace: true });
    } catch {
      setError("退出失败，请检查网络后重试。");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <header className="app-header">
        <Link to="/" className="brand">
          <img className="brand-icon" src="/icon.svg" alt="" width="40" height="40" />
          <span>
            Palette 衣谱<small>YOUR PERSONAL WARDROBE</small>
          </span>
        </Link>
        <nav className="app-navigation" aria-label="主要导航">
          <NavLink to="/" end>
            <Shirt aria-hidden="true" />
            衣橱
          </NavLink>
          <NavLink to="/outfits">
            <Layers aria-hidden="true" />
            穿搭
          </NavLink>
          <NavLink to="/stats">
            <ChartNoAxesCombined aria-hidden="true" />
            统计
          </NavLink>
        </nav>
        <div className="header-actions">
          <span className="hidden lg:block text-sm text-muted-foreground">{user.name}</span>
          <Button variant="ghost" size="icon" asChild>
            <Link to="/account" aria-label="账户设置">
              <Settings aria-hidden="true" />
            </Link>
          </Button>
          <Button aria-label="退出登录" variant="ghost" onClick={signOut} disabled={pending}>
            <LogOut aria-hidden="true" />
            <span className="hidden lg:inline">退出登录</span>
          </Button>
        </div>
      </header>
      {error && (
        <p className="feedback-error" role="alert">
          {error}
        </p>
      )}
      <div className="navigation-feedback" aria-live="polite" aria-atomic="true">
        {navigation.state !== "idle" && <span>正在加载…</span>}
      </div>
      <main
        id="main-content"
        tabIndex={-1}
        className="app-main"
        aria-busy={navigation.state !== "idle"}
      >
        <Outlet />
      </main>
    </div>
  );
}
