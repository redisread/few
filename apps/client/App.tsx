import { effect, mount, Scroll, signal, Text, UrlScheme, View } from "nsh";
import { ApiError, createClient } from "./src/api.ts";
import { connectionAvailable, isWeb, send } from "./src/platform.ts";
import { Action, Field, headerRole } from "./src/ui.tsx";
import { Wardrobe } from "./src/wardrobe.tsx";

const api = createClient(send);
type State = "loading" | "signed-out" | "signed-in" | "locked" | "unavailable";

function App() {
  const state = signal<State>("loading");
  const email = signal("");
  const password = signal("");
  const working = signal(false);
  const error = signal("");
  const operation = new AbortController();

  async function restore() {
    if (!connectionAvailable()) {
      state.set("unavailable");
      return;
    }
    working.set(true);
    error.set("");
    try {
      state.set((await api.session(operation.signal)) ? "signed-in" : "signed-out");
    } catch (cause) {
      if (operation.signal.aborted) return;
      state.set("locked");
      error.set(cause instanceof ApiError ? cause.message : "无法确认当前会话，请检查网络后重试");
    } finally {
      working.set(false);
    }
  }

  async function login() {
    if (working()) return;
    if (!email().trim() || !password()) {
      error.set("请填写邮箱和密码");
      return;
    }
    working.set(true);
    error.set("");
    const secret = password();
    password.set("");
    try {
      await api.signIn(email(), secret, operation.signal);
    } catch (cause) {
      if (operation.signal.aborted) return;
      error.set(cause instanceof ApiError ? cause.message : "登录结果未知，请检查会话");
      if (!(cause instanceof ApiError) || cause.status >= 500) state.set("locked");
      working.set(false);
      return;
    }
    await restore();
  }

  async function logout() {
    if (working()) return;
    if (isWeb) UrlScheme.setUrl("#");
    state.set("locked");
    working.set(true);
    email.set("");
    password.set("");
    error.set("");
    try {
      await api.signOut(operation.signal);
      if (await api.session(operation.signal)) throw new Error("会话尚未关闭");
      state.set("signed-out");
    } catch {
      if (!operation.signal.aborted) error.set("退出尚未确认，衣橱已隐藏。请重新退出后再切换账号");
    } finally {
      working.set(false);
    }
  }

  effect(() => {
    void restore();
    return () => operation.abort();
  });

  return (
    <Scroll class="flex-1 bg-[#F6F5EE]">
      <View class="w-full max-w-2xl self-center gap-6 px-5 pb-10 pt-[env(safe-area-inset-top)]">
        <View class="gap-1 pt-6">
          <Text class="text-lg font-semibold text-[#234547]">Palette 衣谱</Text>
        </View>
        {state() === "signed-in" ? <Wardrobe api={api} onLogout={logout} /> : null}
        {state() === "loading" || (working() && state() === "locked") ? (
          <Text accessibilityLiveRegion="polite">正在确认会话…</Text>
        ) : null}
        {state() === "unavailable" ? (
          <Text role="alert">当前原生运行环境缺少安全连接，请从已配置的宿主启动。</Text>
        ) : null}
        {state() === "signed-out" ? (
          <View class="gap-4 rounded-2xl bg-[#FFFEF9] p-5">
            <Text role={headerRole} class="text-2xl font-semibold text-[#263032]">
              登录衣橱
            </Text>
            <Field
              label="邮箱地址"
              kind="email"
              value={email()}
              onChange={email.set}
              disabled={working()}
            />
            <Field
              label="密码"
              kind="password"
              value={password()}
              onChange={password.set}
              onSubmit={login}
              disabled={working()}
            />
            <Action
              label={working() ? "正在登录…" : "登录"}
              onPress={login}
              disabled={working()}
              primary
            />
          </View>
        ) : null}
        {state() === "locked" && !working() ? (
          <View class="gap-3">
            <Action
              label="检查会话"
              onPress={restore}
              disabled={error().startsWith("退出尚未确认")}
            />
            <Action label="重试退出" onPress={logout} />
          </View>
        ) : null}
        {error() ? (
          <Text role="alert" class="text-[#9A332D]">
            {error()}
          </Text>
        ) : null}
      </View>
    </Scroll>
  );
}

mount(App);
