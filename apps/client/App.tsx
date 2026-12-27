import type { StatsQuery } from "@palette/api/stats";
import { effect, Keyboard, mount, Scroll, signal, Text, UrlScheme, View } from "nsh";
import { z } from "zod";
import { Account } from "./src/account.tsx";
import { ApiError, createClient } from "./src/api.ts";
import {
  currentPage,
  type Navigation,
  type NavigationAvailability,
  observeAndroidBack,
  type Page,
  parseStatsLocation,
  setItemDraftLocation,
  setPageLocation,
  setStatsLocation,
  statsLocation,
} from "./src/navigation.ts";
import { Outfits } from "./src/outfits/index.tsx";
import {
  announceAccountChange,
  connectionAvailable,
  connectionOrigin,
  isWeb,
  observeAccount,
  send,
  withAccountLock,
} from "./src/platform.ts";
import { Screen } from "./src/screen.tsx";
import { Stats } from "./src/stats/index.tsx";
import { Action, Field, headerRole } from "./src/ui.tsx";
import { Wardrobe } from "./src/wardrobe.tsx";
import { returnToPreviousWebPage } from "./src/web-navigation.js";

const api = createClient(send);
type AuthMode = "login" | "signup" | "verify" | "forgot";
const authTitles = {
  login: "登录衣橱",
  signup: "注册衣谱",
  verify: "验证邮箱",
  forgot: "找回密码",
};
const emailActions = {
  signup: "注册并发送验证邮件",
  verify: "重新发送验证邮件",
  forgot: "发送密码重置邮件",
};
const emailAddress = z.email();
const registrationPassword = z.string().min(10).max(128);
const checkMail = "如果这个邮箱需要验证，请打开收件箱或垃圾邮件中的验证链接，然后返回衣谱登录。";
const resetMail =
  "如果这个邮箱已注册，请打开收件箱或垃圾邮件中的重置链接。设置新密码后，返回衣谱登录。";
type State = "loading" | "signed-out" | "signed-in" | "locked" | "unavailable";
const unconfirmedLogoutMessage = "退出尚未确认，衣橱已隐藏。请重新退出后再切换账号";

function SignedIn(props: { owner: string; onLogout: () => void; onAccountChange: () => void }) {
  const page = signal(currentPage());
  const availability = signal<NavigationAvailability>("available");
  const createReturn = signal<{ filter: StatsQuery; canGoBack: boolean } | null>(null);
  const statsFilter = signal<StatsQuery>({});
  const ownerApi = createClient(send, props.owner);
  const outfitCopyNeedsReview = signal(false);

  function show(next: Page) {
    availability.set("available");
    page.set(next);
  }
  const navigation: Navigation = {
    go(next) {
      if (next === page() || availability() !== "available") return;
      createReturn.set(null);
      statsFilter.set({});
      setPageLocation(next);
      show(next);
    },
    followAddress() {
      const next = currentPage();
      if (next === page()) return;
      createReturn.set(null);
      statsFilter.set({});
      show(next);
    },
    setAvailability(section, mode) {
      if (section === page()) availability.set(mode);
    },
  };

  function addFromStats(filter: StatsQuery) {
    createReturn.set({ filter, canGoBack: true });
    setItemDraftLocation();
    show("wardrobe");
  }
  function restoreCreationAddress() {
    const origin = createReturn();
    if (!origin) return;
    const address = statsLocation();
    const previous = address && parseStatsLocation(address);
    createReturn.set({
      ...origin,
      canGoBack:
        !!previous?.success &&
        previous.data.from === origin.filter.from &&
        previous.data.to === origin.filter.to,
    });
  }
  function finishCreation(restoreOrigin: boolean) {
    const origin = createReturn();
    if (!origin) return;
    createReturn.set(null);
    if (!restoreOrigin) return;
    if (isWeb && origin.canGoBack) returnToPreviousWebPage();
    else {
      statsFilter.set(origin.filter);
      setStatsLocation(origin.filter, "replace");
      show("stats");
    }
  }

  return (
    <Screen page={page()} navigation={navigation} availability={availability()}>
      {page() === "account" ? (
        <Account
          api={ownerApi}
          onLogout={props.onLogout}
          onAccountChange={props.onAccountChange}
          navigation={navigation}
        />
      ) : page() === "outfits" ? (
        <Outfits
          api={ownerApi}
          onAccountChange={props.onAccountChange}
          navigation={navigation}
          copyNeedsReview={outfitCopyNeedsReview}
        />
      ) : page() === "stats" ? (
        <Stats
          api={ownerApi}
          navigation={navigation}
          onAccountChange={props.onAccountChange}
          onAddItem={addFromStats}
          initialFilter={statsFilter()}
        />
      ) : (
        <Wardrobe
          api={api}
          lifecycleApi={ownerApi}
          owner={props.owner}
          navigation={navigation}
          onAccountChange={props.onAccountChange}
          fromStats={createReturn() !== null}
          onFinishCreation={finishCreation}
          onRestoreCreationAddress={restoreCreationAddress}
        />
      )}
    </Screen>
  );
}

function App() {
  const state = signal<State>("loading");
  const owner = signal<string | null>(null);
  const authMode = signal<AuthMode>("login");
  const callback = isWeb ? new URL(UrlScheme.url() ?? "http://localhost").searchParams : null;
  const authMessage = signal(
    callback?.get("verified") === "1" && !callback.has("error")
      ? "邮箱已验证，请登录。"
      : callback?.get("reset") === "1" && !callback.has("error")
        ? "密码已更新，请使用新密码登录。"
        : "",
  );
  const email = signal("");
  const password = signal("");
  const working = signal(false);
  const error = signal(
    callback?.get("verified") === "1" && callback.has("error")
      ? "验证链接无效或已过期，请重新发送验证邮件。"
      : "",
  );
  const logoutPending = signal(false);
  const connection = signal("连接地址读取中…");
  const operation = new AbortController();
  let restorePending = false;
  let firstRestore = true;

  async function restore() {
    if (!connectionAvailable()) {
      state.set("unavailable");
      return;
    }
    working.set(true);
    if (!firstRestore) error.set("");
    firstRestore = false;
    try {
      await withAccountLock(async () => {
        operation.signal.throwIfAborted();
        const session = await api.session(operation.signal);
        operation.signal.throwIfAborted();
        if (restorePending) return;
        if (logoutPending() && session) {
          state.set("locked");
          error.set(unconfirmedLogoutMessage);
          return;
        }
        logoutPending.set(false);
        owner.set(session?.id ?? null);
        state.set(session ? "signed-in" : "signed-out");
      });
    } catch (cause) {
      if (operation.signal.aborted) return;
      state.set("locked");
      error.set(
        logoutPending()
          ? unconfirmedLogoutMessage
          : cause instanceof ApiError
            ? cause.message
            : "无法确认当前会话，请检查网络后重试",
      );
    } finally {
      finishOperation();
    }
  }

  function finishOperation() {
    working.set(false);
    if (restorePending && !operation.signal.aborted) {
      restorePending = false;
      void restore();
    }
  }

  async function changeAccount(request: () => Promise<void>) {
    try {
      await request();
    } catch (cause) {
      if (
        !(cause instanceof ApiError) ||
        (cause.status >= 500 && cause.code !== "MAIL_DELIVERY_FAILED")
      ) {
        announceAccountChange();
      }
      throw cause;
    }
    announceAccountChange();
  }

  function emailActionLabel() {
    const mode = authMode();
    return mode === "login" ? "" : emailActions[mode];
  }

  function showAuth(mode: AuthMode) {
    Keyboard.dismiss();
    authMode.set(mode);
    password.set("");
    authMessage.set("");
    error.set("");
  }

  async function sendAuthEmail(mode: keyof typeof emailActions) {
    if (working() || state() !== "signed-out" || authMode() !== mode) return;
    authMessage.set("");
    error.set("");
    const address = emailAddress.safeParse(email().trim());
    if (!address.success) {
      error.set("请填写有效的邮箱地址");
      return;
    }
    const secret = password();
    if (mode === "signup" && !registrationPassword.safeParse(secret).success) {
      error.set("密码需要 10–128 个字符");
      return;
    }
    Keyboard.dismiss();
    working.set(true);
    try {
      await withAccountLock(async () => {
        operation.signal.throwIfAborted();
        if (restorePending) return;
        if (mode === "signup") await api.signUp(address.data, secret, operation.signal);
        else if (mode === "verify") await api.resendVerification(address.data, operation.signal);
        else await api.requestPasswordReset(address.data, operation.signal);
        if (operation.signal.aborted || restorePending) return;
        if (mode !== "forgot") showAuth("verify");
        email.set(address.data);
        authMessage.set(mode === "forgot" ? resetMail : checkMail);
      });
    } catch (cause) {
      if (operation.signal.aborted || restorePending) return;
      if (mode !== "forgot" && cause instanceof ApiError && cause.code === "MAIL_DELIVERY_FAILED") {
        showAuth("verify");
        error.set("验证邮件暂时未能发送，请稍后重新发送。");
      } else {
        error.set(
          cause instanceof ApiError && cause.status === 429
            ? "尝试次数太多，请稍后重试。"
            : mode === "forgot"
              ? "暂时无法申请重置，请稍后重试。"
              : "暂时无法完成，请稍后重试。已有账号可以直接登录。",
        );
      }
    } finally {
      finishOperation();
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
      await withAccountLock(async () => {
        operation.signal.throwIfAborted();
        await changeAccount(() => api.signIn(email(), secret, operation.signal));
      });
    } catch (cause) {
      if (operation.signal.aborted) return;
      if (
        cause instanceof ApiError &&
        (cause.code === "EMAIL_NOT_VERIFIED" || cause.code === "MAIL_DELIVERY_FAILED")
      ) {
        showAuth("verify");
        authMessage.set("请先验证邮箱，再返回衣谱登录。");
        if (cause.code === "MAIL_DELIVERY_FAILED") {
          error.set("验证邮件暂时未能发送，请稍后重新发送。");
        }
      } else {
        error.set(cause instanceof ApiError ? cause.message : "登录结果未知，请检查会话");
      }
      if (
        !(cause instanceof ApiError) ||
        (cause.status >= 500 && cause.code !== "MAIL_DELIVERY_FAILED")
      ) {
        state.set("locked");
      }
      finishOperation();
      return;
    }
    await restore();
  }

  async function logout() {
    if (working()) return;
    if (isWeb) UrlScheme.setUrl("#");
    state.set("locked");
    owner.set(null);
    logoutPending.set(true);
    working.set(true);
    email.set("");
    showAuth("login");
    try {
      await withAccountLock(async () => {
        operation.signal.throwIfAborted();
        await changeAccount(() => api.signOut(operation.signal));
        if (await api.session(operation.signal)) throw new Error("会话尚未关闭");
        logoutPending.set(false);
      });
      state.set("signed-out");
    } catch {
      if (!operation.signal.aborted) error.set(unconfirmedLogoutMessage);
    } finally {
      finishOperation();
    }
  }

  function accountChanged() {
    if (isWeb && currentPage() !== "wardrobe") UrlScheme.setUrl("#", { history: "replace" });
    owner.set(null);
    showAuth("login");
    state.set("loading");
    if (working()) restorePending = true;
    else void restore();
  }

  void connectionOrigin()
    .then((origin) => connection.set(origin ? `连接地址：${origin}` : "连接地址不可用"))
    .catch(() => connection.set("连接地址不可用"));

  effect(() => {
    const stop = connectionAvailable()
      ? observeAccount(accountChanged, () => {
          if (!working() && state() === "signed-in") void restore();
        })
      : () => {};
    const stopBack = observeAndroidBack(() => {
      if (state() !== "signed-out" || authMode() === "login") return false;
      if (!working()) showAuth("login");
      return true;
    });
    void restore();
    return () => {
      stop();
      stopBack();
      operation.abort();
    };
  });

  return (
    <View class="flex-1">
      {state() === "signed-in" && owner() ? (
        <Each of={[owner() ?? ""]}>
          {(id) => <SignedIn owner={id()} onLogout={logout} onAccountChange={accountChanged} />}
        </Each>
      ) : (
        <Scroll class="flex-1 bg-[#F6F5EE]" keyboardShouldPersistTaps="handled">
          <View class="w-full max-w-2xl self-center gap-6 px-5 pb-10 pt-[env(safe-area-inset-top)]">
            <View class="gap-1 pt-6">
              <Text class="text-lg font-semibold text-[#234547]">Palette 衣谱</Text>
            </View>
            {state() === "loading" || (working() && state() === "locked") ? (
              <Text accessibilityLiveRegion="polite">正在确认会话…</Text>
            ) : null}
            {state() === "unavailable" ? (
              <Text role="alert">
                {isWeb
                  ? "请从已配置的衣谱网址打开客户端。"
                  : "当前原生运行环境缺少安全连接，请从已配置的宿主启动。"}
              </Text>
            ) : null}
            {state() === "signed-out" ? (
              <View class="gap-4 rounded-2xl bg-[#FFFEF9] p-5">
                <Text role={headerRole} class="text-2xl font-semibold text-[#263032]">
                  {authTitles[authMode()]}
                </Text>
                <Text accessibilityLabel="当前连接地址" class="text-sm text-[#596463]">
                  {connection()}
                </Text>
                {authMode() === "verify" && !authMessage() ? (
                  <Text>打开验证邮件中的链接，完成后返回登录。</Text>
                ) : null}
                <Field
                  label="邮箱地址"
                  kind="email"
                  value={email()}
                  onChange={(value) => {
                    email.set(value);
                    if (authMode() === "forgot") {
                      authMessage.set("");
                      error.set("");
                    }
                  }}
                  onSubmit={authMode() === "forgot" ? () => sendAuthEmail("forgot") : undefined}
                  disabled={working() || authMode() === "verify"}
                />
                {authMode() === "login" || authMode() === "signup" ? (
                  <Field
                    label="密码"
                    kind="password"
                    newPassword={authMode() === "signup"}
                    value={password()}
                    onChange={password.set}
                    onSubmit={() => (authMode() === "signup" ? sendAuthEmail("signup") : login())}
                    disabled={working()}
                  />
                ) : null}
                {authMode() === "signup" ? <Text>使用 10–128 个字符的密码。</Text> : null}
                {authMessage() ? (
                  <Text accessibilityLiveRegion="polite">{authMessage()}</Text>
                ) : null}
                {authMode() === "login" ? (
                  <>
                    <Action
                      label={working() ? "正在登录…" : "登录"}
                      onPress={login}
                      disabled={working()}
                      primary
                    />
                    <Action
                      label="忘记密码？"
                      onPress={() => showAuth("forgot")}
                      disabled={working()}
                    />
                    <Action
                      label="注册账号"
                      onPress={() => showAuth("signup")}
                      disabled={working()}
                    />
                  </>
                ) : (
                  <>
                    <Action
                      label={working() ? "正在发送…" : emailActionLabel()}
                      onPress={() => {
                        const mode = authMode();
                        if (mode !== "login") return sendAuthEmail(mode);
                      }}
                      disabled={working()}
                      primary
                    />
                    <Action
                      label="返回登录"
                      onPress={() => showAuth("login")}
                      disabled={working()}
                    />
                  </>
                )}
              </View>
            ) : null}
            {state() === "locked" && !working() ? (
              <View class="gap-3">
                <Action label="检查会话" onPress={restore} disabled={logoutPending()} />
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
      )}
    </View>
  );
}

mount(App);
