import type { StatsQuery } from "@few/api/stats";
import {
  effect,
  Image,
  Keyboard,
  mount,
  Scroll,
  setTheme,
  signal,
  Text,
  UrlScheme,
  View,
} from "nsh";
import { z } from "zod";
import { Account } from "./src/account.tsx";
import { ApiError, createClient } from "./src/api.ts";
import { clearImageCache } from "./src/image-cache.ts";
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
  isWeb,
  observeAccount,
  send,
  withAccountLock,
} from "./src/platform.ts";
import { Screen } from "./src/screen.tsx";
import { Stats } from "./src/stats/index.tsx";
import { Action, Brand, displayFont, Feedback, Field, headerRole, TextAction } from "./src/ui.tsx";
import { Wardrobe } from "./src/wardrobe.tsx";
import { returnToPreviousWebPage } from "./src/web-navigation.js";

const loadingHangerIcon = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 62" fill="none"><path d="M40 9c0-6 9-6 9 0 0 5-6 6-9 9L8 38c-4 3-2 11 4 11h56c6 0 8-8 4-11L40 18" stroke="#0c6d5d" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
)}`;
const api = createClient(send);

setTheme({
  cssVars: {
    light: {
      primary: "#128a76",
      "primary-foreground": "#ffffff",
      background: "#faf9f4",
      foreground: "#1a1d1f",
      border: "#e4e8e4",
      ring: "#128a76",
    },
    dark: {
      primary: "#128a76",
      "primary-foreground": "#ffffff",
      background: "#faf9f4",
      foreground: "#1a1d1f",
      border: "#e4e8e4",
      ring: "#128a76",
    },
  },
});

type AuthMode = "login" | "signup" | "verify" | "forgot";
const authTitles = {
  login: "登录衣橱",
  signup: "注册 Few",
  verify: "验证邮箱",
  forgot: "找回密码",
};
const emailActions = {
  signup: "发送验证邮件",
  verify: "重发验证邮件",
  forgot: "发送重置链接",
};
const emailAddress = z.email();
const registrationPassword = z.string().min(10).max(128);
const checkMail = "如果这个邮箱需要验证，邮件已发送。请查看收件箱或垃圾邮件。";
const resetMail = "如果这个邮箱已注册，你将收到密码重置邮件。";
type State = "loading" | "signed-out" | "signed-in" | "locked" | "unavailable";
const unconfirmedLogoutMessage = "退出尚未完成，请重试";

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
      ? "验证链接无效或已过期，请重发验证邮件。"
      : "",
  );
  const logoutPending = signal(false);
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
            : "读取会话失败，请重试",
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
        error.set("验证邮件发送失败，请重试");
      } else {
        error.set(
          cause instanceof ApiError && cause.status === 429
            ? "尝试次数过多，请重试"
            : mode === "forgot"
              ? "申请失败，请重试"
              : "操作失败，请重试",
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
        authMessage.set("请先验证邮箱，再返回 Few 登录。");
        if (cause.code === "MAIL_DELIVERY_FAILED") {
          error.set("验证邮件发送失败，请重试");
        }
      } else {
        error.set(cause instanceof ApiError ? cause.message : "登录结果未确认，请重试");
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
    clearImageCache();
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
    clearImageCache();
    if (isWeb && currentPage() !== "wardrobe") UrlScheme.setUrl("#", { history: "replace" });
    owner.set(null);
    showAuth("login");
    state.set("loading");
    if (working()) restorePending = true;
    else void restore();
  }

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
        <Scroll
          class="flex-1 bg-[#faf9f4]"
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentInset={{ bottom: 24 }}
        >
          <View class="w-full max-w-3xl self-center gap-7 px-5 pb-10 pt-[env(safe-area-inset-top)]">
            <View class="min-h-[60px] justify-center border-b border-[#e4e8e4] py-2.5">
              <Brand />
            </View>
            {state() === "loading" || (working() && state() === "locked") ? (
              <View
                role="status"
                accessibilityLiveRegion="polite"
                class="items-center gap-4 rounded-[24px] border border-[#e4e8e4] bg-[#fffdf8] px-6 py-10"
                style={{
                  borderCurve: "continuous",
                  boxShadow: "0 8px 28px rgba(26, 29, 31, 0.06), 0 2px 6px rgba(26, 29, 31, 0.04)",
                }}
              >
                <View
                  class="h-16 w-16 items-center justify-center rounded-[18px] border border-[#b8dbd2] bg-[#ddf2ec]"
                  style={{ borderCurve: "continuous" }}
                >
                  <Image accessibilityLabel="Few 衣架" src={loadingHangerIcon} class="h-10 w-10" />
                </View>
                <View class="items-center gap-1">
                  <Text class="text-lg font-extrabold text-[#1a1d1f]">Few 极简衣橱</Text>
                  <Text class="text-sm text-[#656d73]">正在整理你的衣橱…</Text>
                </View>
                <View class="h-1 w-40 overflow-hidden rounded-full bg-[#e5f0e9]">
                  <View class="h-full w-1/2 rounded-full bg-[#0c6d5d]" />
                </View>
              </View>
            ) : null}
            {state() === "unavailable" ? (
              <Feedback variant="error">当前版本无法连接，请检查网络或从官方入口打开</Feedback>
            ) : null}
            {state() === "signed-out" ? (
              <>
                <View class="gap-3">
                  <View class="flex-row items-center gap-2">
                    <View class="h-2 w-2 rounded-full bg-[#128a76]" />
                    <Text class="text-[11px] font-extrabold tracking-[0.13em] text-[#0c6d5d]">
                      YOUR WARDROBE, REIMAGINED
                    </Text>
                  </View>
                  <View class="gap-0.5">
                    <Text
                      role={headerRole}
                      class="text-[31px] font-extrabold leading-tight tracking-[-0.05em] text-[#1a1d1f]"
                      style={{ fontFamily: displayFont }}
                    >
                      衣物是你的色彩，
                    </Text>
                    <View class="flex-row flex-wrap items-baseline">
                      <Text
                        class="text-[31px] font-extrabold leading-tight tracking-[-0.05em] text-[#1a1d1f]"
                        style={{
                          fontFamily:
                            'ui-rounded, "SF Pro Rounded", "Yuanti SC", "YouYuan", "PingFang SC", sans-serif',
                        }}
                      >
                        穿搭是你的
                      </Text>
                      <Text
                        class="text-[31px] font-extrabold leading-tight tracking-[-0.05em] text-[#0c6d5d]"
                        style={{
                          fontFamily:
                            'ui-rounded, "SF Pro Rounded", "Yuanti SC", "YouYuan", "PingFang SC", sans-serif',
                        }}
                      >
                        作品。
                      </Text>
                    </View>
                  </View>
                  <Text class="text-base leading-relaxed text-[#454d52]">
                    看清拥有的每一件，发现它们在一起的新可能。
                  </Text>
                </View>
                <View
                  class="gap-5 rounded-[24px] border border-[#e4e8e4] bg-white p-6"
                  style={{
                    borderCurve: "continuous",
                    boxShadow:
                      "0 8px 28px rgba(26, 29, 31, 0.06), 0 2px 6px rgba(26, 29, 31, 0.04)",
                  }}
                >
                  <View
                    class="h-[52px] w-[52px] items-center justify-center rounded-[16px] bg-[#ddf2ec]"
                    style={{ borderCurve: "continuous" }}
                  >
                    <Text
                      class="text-2xl font-extrabold text-[#0c6d5d]"
                      style={{
                        fontFamily:
                          'ui-rounded, "SF Pro Rounded", "Yuanti SC", "YouYuan", "PingFang SC", sans-serif',
                      }}
                    >
                      衣
                    </Text>
                  </View>
                  <View class="gap-1">
                    <Text
                      role={headerRole}
                      class="text-[26px] font-extrabold tracking-[-0.03em] text-[#1a1d1f]"
                      style={{ fontFamily: displayFont }}
                    >
                      {authTitles[authMode()]}
                    </Text>
                    <Text class="text-sm leading-relaxed text-[#454d52]">
                      {authMode() === "login"
                        ? "你的衣物与灵感，都在这里。"
                        : authMode() === "signup"
                          ? "从认识已有的衣物开始。"
                          : authMode() === "verify"
                            ? "打开验证邮件中的链接，即可开启衣橱。"
                            : "输入注册邮箱，我们会发送重置链接。"}
                    </Text>
                  </View>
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
                      trailing={
                        authMode() === "login"
                          ? {
                              label: "忘记密码？",
                              onPress: () => showAuth("forgot"),
                              disabled: working(),
                            }
                          : undefined
                      }
                    />
                  ) : null}
                  {authMode() === "signup" ? (
                    <Text class="text-sm text-[#454d52]">密码 10–128 个字符。</Text>
                  ) : null}
                  {error() ? <Feedback variant="error">{error()}</Feedback> : null}
                  {authMessage() ? <Feedback variant="success">{authMessage()}</Feedback> : null}
                  {authMode() === "login" ? (
                    <>
                      <Action
                        label={working() ? "请稍候…" : "登录"}
                        onPress={login}
                        disabled={working()}
                        primary
                        full
                        pill
                      />
                      <View class="items-center gap-1 pt-1">
                        <Text class="text-sm text-[#454d52]">还没有衣橱？</Text>
                        <TextAction
                          label="注册账号"
                          onPress={() => showAuth("signup")}
                          disabled={working()}
                        />
                        <TextAction
                          label="重发验证邮件"
                          onPress={() => showAuth("verify")}
                          disabled={working()}
                        />
                      </View>
                    </>
                  ) : (
                    <>
                      <Action
                        label={working() ? "请稍候…" : emailActionLabel()}
                        onPress={() => {
                          const mode = authMode();
                          if (mode !== "login") return sendAuthEmail(mode);
                        }}
                        disabled={working()}
                        primary
                        full
                        pill
                      />
                      <View class="items-center pt-1">
                        <TextAction
                          label="返回登录"
                          onPress={() => showAuth("login")}
                          disabled={working()}
                        />
                      </View>
                    </>
                  )}
                </View>
                <Text class="text-center text-sm text-[#454d52]">
                  属于你的私人衣橱 · 为每一天留一点搭配灵感
                </Text>
              </>
            ) : null}
            {state() === "locked" && !working() ? (
              <View
                class="gap-3 rounded-[20px] border border-[#e4e8e4] bg-white p-5"
                style={{
                  borderCurve: "continuous",
                  boxShadow: "0 4px 18px rgba(26, 29, 31, 0.06), 0 1px 3px rgba(26, 29, 31, 0.04)",
                }}
              >
                <Text
                  role={headerRole}
                  class="text-xl font-extrabold text-[#1a1d1f]"
                  style={{ fontFamily: displayFont }}
                >
                  会话已锁定
                </Text>
                <Text class="text-[#454d52]">请重新确认会话后继续。</Text>
                <Action label="检查会话" onPress={restore} disabled={logoutPending()} full pill />
                <Action label="重试退出" variant="danger" onPress={logout} full pill />
              </View>
            ) : null}
            {state() !== "signed-out" && error() ? (
              <Feedback variant="error">{error()}</Feedback>
            ) : null}
          </View>
        </Scroll>
      )}
    </View>
  );
}

mount(App);
