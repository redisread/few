import { profileSchema } from "@palette/api/profile";
import type { WardrobeStats } from "@palette/api/stats";
import { ArrowLeft, Inbox, LogOut } from "lucide-react";
import { useState } from "react";
import { Link, useLoaderData, useNavigate, useRevalidator } from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { authClient } from "../../lib/auth-client";
import { ApiError, api } from "../../lib/http";
import { authenticated } from "../../navigation/loaders";
export const loader = () =>
  authenticated(async () => {
    const [profile, stats] = await Promise.all([
      api<{ user: { name: string; email: string }; isDemo: boolean }>("/me"),
      api<WardrobeStats>("/stats").catch((cause: unknown) => {
        if (cause instanceof ApiError && (cause.status === 401 || cause.status === 403))
          throw cause;
        return null;
      }),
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
  const [logoutError, setLogoutError] = useState("");
  const [message, setMessage] = useState("");
  async function logout() {
    setPending(true);
    setLogoutError("");
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error("退出失败，请稍后重试");
      navigate("/login", { replace: true });
    } catch (cause) {
      setLogoutError(cause instanceof Error ? cause.message : "退出失败");
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="account-page">
      <div className="page-heading">
        <div>
          <h1>
            <Button variant="outline" size="icon" className="account-back" asChild>
              <Link to="/" aria-label="返回衣橱">
                <ArrowLeft aria-hidden="true" />
              </Link>
            </Button>
            账户设置
          </h1>
          <p className="account-subtitle">基本资料与数据管理</p>
        </div>
      </div>
      <section className="account-panel" aria-labelledby="profile-heading">
        <div className="account-panel-heading">
          <h2 id="profile-heading">基本资料</h2>
          <p>
            {isDemo
              ? "公开演示账号，资料已锁定；业务数据由所有访客共享。"
              : "名称会显示在顶栏与欢迎语中"}
          </p>
        </div>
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
          <label htmlFor="profile-name" className="sr-only">
            显示名称
          </label>
          <Input
            id="profile-name"
            placeholder="你的名称"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={100}
            required
            disabled={pending || isDemo}
          />
          <Button size="sm" disabled={pending || isDemo} type="submit">
            {pending ? "处理中…" : "保存名称"}
          </Button>
        </form>
        <p className="account-email">登录邮箱：{user.email}</p>

        {message && <p role="status">{message}</p>}
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
      </section>
      <section className="account-panel" aria-labelledby="account-stats-heading">
        <div className="account-panel-heading">
          <h2 id="account-stats-heading">数据一览</h2>
          <p>回收站内容不计入在用衣物、穿搭和已清理统计</p>
        </div>
        {stats ? (
          <dl className="account-stats">
            {[
              { label: "在用衣物", count: stats.current.count, unit: "件" },
              { label: "穿搭", count: stats.outfits.total, unit: "套" },
              { label: "已清理（可恢复）", count: stats.totalClearances, unit: "件" },
              { label: "回收站", count: stats.trash.items + stats.trash.outfits, unit: "项" },
            ].map(({ label, count, unit }) => (
              <div className="account-stat" key={label}>
                <dt>{label}</dt>
                <dd>
                  {count}
                  <span className="account-stat-unit">{unit}</span>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <div>
            <p role="alert" className="feedback-error">
              统计暂时无法加载，账户操作仍可使用。
            </p>
            <Button
              variant="outline"
              disabled={revalidator.state !== "idle"}
              onClick={() => void revalidator.revalidate()}
            >
              重试统计
            </Button>
          </div>
        )}
        <Button className="account-trash" variant="outline" asChild>
          <Link to="/trash">
            <Inbox aria-hidden="true" />
            打开回收站
          </Link>
        </Button>
      </section>
      <section className="account-panel account-danger" aria-labelledby="logout-heading">
        <div className="account-panel-heading">
          <h2 id="logout-heading">退出登录</h2>
          <p>退出当前账户，衣橱数据会安全保存在云端。</p>
        </div>
        <Button variant="destructive" disabled={pending} onClick={() => void logout()}>
          <LogOut aria-hidden="true" />
          退出登录
        </Button>
        {logoutError && (
          <p role="alert" className="feedback-error">
            {logoutError}
          </p>
        )}
      </section>
    </div>
  );
}
