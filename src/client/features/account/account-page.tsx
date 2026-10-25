import { profileSchema } from "@shared/profile";
import { useState } from "react";
import { Link, useLoaderData, useNavigate, useRevalidator } from "react-router";
import { authenticated } from "@/app/loaders";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { api } from "@/lib/http";
export const loader = () =>
  authenticated(() => api<{ user: { name: string; email: string } }>("/me"));
export function Component() {
  const { user } = useLoaderData<typeof loader>();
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
    <div className="max-w-2xl">
      <div className="page-heading">
        <div>
          <p className="eyebrow">YOUR OWN SPACE</p>
          <h1>账户设置</h1>
          <p className="mt-2 text-muted-foreground">你的衣橱仅自己可见。</p>
        </div>
      </div>
      <section className="rounded-2xl border bg-card p-6 space-y-5" aria-label="基本资料">
        <h2 className="text-xl font-semibold">基本资料</h2>
        <div>
          <p className="text-sm text-muted-foreground">邮箱地址 · 已验证</p>
          <p className="break-all mt-1">{user.email}</p>
        </div>
        <form
          className="space-y-4"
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
              disabled={pending}
            />
          </label>
          <Button disabled={pending} type="submit">
            保存资料
          </Button>
        </form>
        {message && <p role="status">{message}</p>}
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
      </section>
      <section className="rounded-2xl border bg-card p-6 my-6 space-y-4">
        <h2 className="text-xl font-semibold">回收站</h2>
        <p className="text-muted-foreground">查看和恢复已删除的衣物与穿搭，内容不会自动清除。</p>
        <Button variant="outline" asChild>
          <Link to="/trash">打开回收站</Link>
        </Button>
      </section>
      <Button variant="outline" disabled={pending} onClick={() => void logout()}>
        退出当前账户
      </Button>
    </div>
  );
}
