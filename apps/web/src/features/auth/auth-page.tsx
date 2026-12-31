import { ArrowLeft, ArrowRight, CheckCircle2, LoaderCircle, Mail } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { type FormEvent, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { Label } from "../../components/ui/label";
import { authClient, authError } from "../../lib/auth-client";
import { api } from "../../lib/http";
import { announceSessionChange } from "../../lib/session-cache";
import { copy, type Mode } from "./auth-copy";
import { AuthLayout } from "./auth-layout";
import { WardrobeStage } from "./wardrobe-stage";

export function AuthPage({ mode }: { mode: Mode }) {
  const [params] = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [password, setPassword] = useState("");
  const [pendingAction, setPendingAction] = useState<"submit" | "demo" | null>(null);
  const [transitionLabel, setTransitionLabel] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const navigate = useNavigate();
  const text = copy[mode];
  const token = params.get("token");
  const invalidReset = mode === "reset" && (!token || params.has("error"));
  const hasPassword = mode === "login" || mode === "signup" || mode === "reset";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPendingAction("submit");
    setError("");
    setMessage("");
    try {
      if (mode === "signup") {
        const response = await authClient.signUp.email({
          email,
          password,
          name: "Few 用户",
          callbackURL: `${location.origin}/login?verified=1`,
        });
        if (response.error) {
          setError(authError(response.error));
          return;
        }
        navigate(`/verify-email?email=${encodeURIComponent(email)}`);
      } else if (mode === "login") {
        const response = await authClient.signIn.email({ email, password });
        if (response.error) {
          setError(authError(response.error));
          return;
        }
        setTransitionLabel("正在进入衣橱…");
        navigate("/", { replace: true });
      } else if (mode === "verify") {
        const response = await authClient.sendVerificationEmail({
          email,
          callbackURL: `${location.origin}/login?verified=1`,
        });
        if (response.error) {
          setError(authError(response.error));
          return;
        }
        setMessage("如果这个邮箱需要验证，邮件已发送。请查看收件箱或垃圾邮件。");
      } else if (mode === "forgot") {
        const response = await authClient.requestPasswordReset({
          email,
          redirectTo: `${location.origin}/reset-password`,
        });
        if (response.error) {
          setError(authError(response.error));
          return;
        }
        setMessage("如果这个邮箱已注册，你将收到密码重置邮件。");
      } else if (token) {
        const response = await authClient.resetPassword({ token, newPassword: password });
        if (response.error) {
          setError(authError(response.error));
          return;
        }
        if (import.meta.env.MODE === "nsh-candidate") {
          announceSessionChange();
          window.location.replace("/login?reset=1");
        } else navigate("/login?reset=1", { replace: true });
      }
    } catch {
      setError("网络连接暂时中断，已保留你的输入，请重试。");
    } finally {
      setPendingAction(null);
    }
  }
  return (
    <>
      <AnimatePresence>
        {transitionLabel ? (
          <m.div
            className="auth-transition-stage"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
          >
            <WardrobeStage label={transitionLabel} />
          </m.div>
        ) : null}
      </AnimatePresence>
      <AuthLayout>
        <div className="auth-panel-icon">
          <Mail size={26} aria-hidden="true" />
        </div>
        <h2>{text.title}</h2>
        <p className="text-muted-foreground mb-7">{text.description}</p>
        {params.has("verified") &&
          (params.has("error") ? (
            <p className="feedback-error" role="alert">
              验证链接无效或已过期，请重新发送验证邮件。
            </p>
          ) : (
            <p className="feedback-success" role="status">
              邮箱已验证，请登录。
            </p>
          ))}
        {params.has("reset") && (
          <p className="feedback-success" role="status">
            密码已更新，请使用新密码登录。
          </p>
        )}
        {invalidReset ? (
          <div role="alert">
            <p className="feedback-error">重置链接无效或已过期。</p>
            <Link to="/forgot-password" className="text-link">
              重新申请重置链接
            </Link>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-5">
            {mode !== "reset" && (
              <div className="space-y-2">
                <Label htmlFor="email">邮箱地址</Label>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  maxLength={254}
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </div>
            )}
            {hasPassword && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="password">密码</Label>
                  {mode === "login" && (
                    <Link className="text-link text-sm" to="/forgot-password">
                      忘记密码？
                    </Link>
                  )}
                </div>
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete={mode === "login" ? "current-password" : "new-password"}
                  minLength={mode === "login" ? 1 : 10}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={mode === "login" ? "输入你的密码" : "至少 10 个字符"}
                />
              </div>
            )}
            {error && (
              <m.p
                className="feedback-error auth-error-shake"
                role="alert"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: [0, -4, 4, 0] }}
                transition={{ duration: 0.32 }}
              >
                {error}
              </m.p>
            )}
            {message && (
              <p className="feedback-success" role="status">
                <CheckCircle2 size={18} aria-hidden="true" />
                {message}
              </p>
            )}
            <Button
              type="submit"
              className="w-full few-button"
              data-pending={pendingAction === "submit"}
              disabled={pendingAction !== null}
            >
              {pendingAction === "submit" ? (
                <LoaderCircle className="animate-spin" aria-hidden="true" />
              ) : (
                <ArrowRight aria-hidden="true" />
              )}
              {pendingAction === "submit" ? "请稍候…" : text.button}
            </Button>
          </form>
        )}
        {mode === "login" && (
          <div className="mt-5 space-y-2">
            <Button
              type="button"
              variant="outline"
              className="w-full few-control"
              data-pending={pendingAction === "demo"}
              disabled={pendingAction !== null}
              onClick={async () => {
                setPendingAction("demo");
                setError("");
                try {
                  await api("/auth/sign-in/demo", { method: "POST", body: "{}" });
                  announceSessionChange();
                  setTransitionLabel("正在打开演示衣橱…");
                  navigate("/", { replace: true });
                } catch (cause) {
                  setError(cause instanceof Error ? cause.message : "演示暂时不可用，请重试");
                } finally {
                  setPendingAction(null);
                }
              }}
            >
              {pendingAction === "demo" ? (
                <>
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                  正在打开演示…
                </>
              ) : (
                "进入演示"
              )}
            </Button>
            <p className="text-sm text-muted-foreground">
              无需注册 · 公开共享数据 · 每天北京时间 04:00 重置
            </p>
          </div>
        )}
        <div className="auth-switch">
          {mode === "login" ? (
            <>
              <span>还没有衣橱？</span>{" "}
              <Link to="/signup" className="text-link">
                免费创建
              </Link>
              <Link
                to={`/verify-email?email=${encodeURIComponent(email)}`}
                className="mt-3 block text-sm text-muted-foreground underline"
              >
                重新发送验证邮件
              </Link>
            </>
          ) : mode === "signup" ? (
            <>
              <span>已经有账号？</span>{" "}
              <Link to="/login" className="text-link">
                直接登录
              </Link>
            </>
          ) : (
            <Link to="/login" className="text-link inline-flex items-center gap-2">
              <ArrowLeft size={16} />
              返回登录
            </Link>
          )}
        </div>
        <p className="auth-privacy">
          个人账号的衣物与搭配仅你可见，
          <br />
          不必一次整理完，从第一件开始就好。
        </p>
      </AuthLayout>
    </>
  );
}
