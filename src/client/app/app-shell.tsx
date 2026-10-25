import { LogOut, Settings, Shirt } from "lucide-react";
import { useState } from "react";
import { Link, NavLink, Outlet, useLoaderData, useNavigate } from "react-router";
import { Button } from "@/components/ui/button";
import { authClient, authError } from "@/lib/auth-client";
import type { appLoader } from "./loaders";
export function AppShell() {
  const { user } = useLoaderData<typeof appLoader>();
  const navigate = useNavigate();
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
      <header className="app-header">
        <Link to="/" className="brand">
          <Shirt aria-hidden="true" />
          <span>
            Palette 衣谱<small>YOUR PERSONAL WARDROBE</small>
          </span>
        </Link>
        <div className="flex items-center gap-3">
          <span className="hidden sm:block text-sm text-muted-foreground">{user.name}</span>
          <Button variant="ghost" size="icon" asChild>
            <Link to="/account" aria-label="账户设置">
              <Settings aria-hidden="true" />
            </Link>
          </Button>
          <Button aria-label="退出登录" variant="ghost" onClick={signOut} disabled={pending}>
            <LogOut aria-hidden="true" />
            <span className="hidden sm:inline">退出登录</span>
          </Button>
        </div>
      </header>
      {error && (
        <p className="feedback-error" role="alert">
          {error}
        </p>
      )}
      <nav className="app-navigation" aria-label="主要导航">
        <NavLink to="/" end>
          衣橱
        </NavLink>
        <NavLink to="/outfits">穿搭</NavLink>
        <NavLink to="/stats">统计</NavLink>
      </nav>
      <main className="app-main">
        <Outlet />
      </main>
    </div>
  );
}
