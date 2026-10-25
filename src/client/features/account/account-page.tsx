import { profileSchema } from "@shared/profile";
import type { WardrobeStats } from "@shared/stats";
import { useState } from "react";
import { Link, useLoaderData, useNavigate, useRevalidator } from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/http";
export const loader = () =>
  authenticated(async () => {
    const [profile, stats] = await Promise.all([
      api<{ user: { name: string; email: string }; isDemo: boolean }>("/me"),
      api<WardrobeStats>("/stats"),
    ]);
    return { ...profile, stats };
  });
export function Component() {
  const { user, stats, isDemo } = useLoaderData<typeof loader>();
  const revalidator = useRevalidator();
  const navigate = useNavigate();
  const [name, setName] = useState(user.name);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  async function logout() {
    setPending(true);
    setError("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error("退出失败，请稍后重试");
      navigate("/login", { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "退出失败");
    } finally {
      setPending(false);
    }
  }
  return (
    <div>
      <Link className="text-link" to="/">
        返回衣橱
      </Link>
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR OWN SPACE</p>
          <h1>账户设置</h1>
          <p className="mt-2 text-muted-foreground">
            {isDemo ? "公开演示账号，资料已锁定；业务数据由所有访客共享。" : "你的衣橱仅自己可见。"}
          </p>
        </div>
      </div>
      <section className="rounded-2xl border bg-card p-6 space-y-5" aria-label="基本资料">
        <h2 className="text-xl font-semibold">基本资料</h2>
        <form
          className="profile-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setError("");
            setMessage("");
            const parsed = profileSchema.safeParse({ name });
            if (!parsed.success) {
              setError(parsed.error.issues[0]?.message ?? "请检查显示名称");
              return;
            }
            setPending(true);
            try {
              await api("/auth/update-user", { method: "POST", body: JSON.stringify(parsed.data) });
              setName(parsed.data.name);
              await revalidator.revalidate();
              setMessage("资料已保存");
            } catch (cause) {
              setError(cause instanceof Error ? cause.message : "保存失败，请重试");
            } finally {
              setPending(false);
            }
          }}
        >
          <label htmlFor="profile-name" className="block space-y-2">
            显示名称
            <Input
              id="profile-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={100}
              required
              disabled={pending || isDemo}
            />
          </label>
          <Button disabled={pending || isDemo} type="submit">
            保存资料
          </Button>
        </form>
        <div>
          <p className="text-sm text-muted-foreground">邮箱地址 · 已验证</p>
          <p className="break-all mt-1">{user.email}</p>
        </div>

        {message && <p role="status">{message}</p>}
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
      </section>
      <section className="rounded-2xl border bg-card p-6 my-6 space-y-4">
        <h2 className="text-xl font-semibold">数据一览</h2>
        <div className="metric-grid">
          {[
            ["当前衣物", stats.current.count],
            ["穿搭", stats.outfits.total],
            ["已清理", stats.totalClearances],
            ["回收站", stats.trash.items + stats.trash.outfits],
          ].map(([label, count]) => (
            <div className="metric-card" key={label}>
              <h3>{label}</h3>
              <p>{count}</p>
            </div>
          ))}
        </div>
        <p className="text-muted-foreground">查看和恢复已删除的衣物与穿搭，内容不会自动清除。</p>
        <Button variant="outline" asChild>
          <Link to="/trash">打开回收站</Link>
        </Button>
      </section>
      <section className="danger-panel">
        <h2>退出登录</h2>
        <p>退出当前账户，衣橱数据会安全保存在云端。</p>
        <Button variant="destructive" disabled={pending} onClick={() => void logout()}>
          退出当前账户
        </Button>
      </section>
    </div>
  );
}
