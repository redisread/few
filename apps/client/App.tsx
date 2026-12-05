import type { StatsQuery } from "@palette/api/stats";
import { effect, mount, Scroll, signal, Text, UrlScheme, View } from "nsh";
import { Account } from "./src/account.tsx";
import { ApiError, createClient } from "./src/api.ts";
import {
  currentPage,
  type Navigation,
  type NavigationAvailability,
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
import { Action, Field, headerRole } from "./src/ui.tsx";
import { Wardrobe } from "./src/wardrobe.tsx";
import { returnToPreviousWebPage } from "./src/web-navigation.js";

const api = createClient(send);
type State = "loading" | "signed-out" | "signed-in" | "locked" | "unavailable";
const unconfirmedLogoutMessage = "退出尚未确认，衣橱已隐藏。请重新退出后再切换账号";

function SignedIn(props: { owner: string; onLogout: () => void; onAccountChange: () => void }) {
  const page = signal(currentPage());
  const availability = signal<NavigationAvailability>("available");
  const createReturn = signal<{ filter: StatsQuery; canGoBack: boolean } | null>(null);
  const statsFilter = signal<StatsQuery>({});
  const ownerApi = createClient(send, props.owner);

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
        <Outfits api={ownerApi} onAccountChange={props.onAccountChange} navigation={navigation} />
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
  const email = signal("");
  const password = signal("");
  const working = signal(false);
  const error = signal("");
  const logoutPending = signal(false);
  const operation = new AbortController();
  let restorePending = false;

  async function restore() {
    if (!connectionAvailable()) {
      state.set("unavailable");
      return;
    }
    working.set(true);
    error.set("");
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
      if (!(cause instanceof ApiError) || cause.status >= 500) announceAccountChange();
      throw cause;
    }
    announceAccountChange();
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
      error.set(cause instanceof ApiError ? cause.message : "登录结果未知，请检查会话");
      if (!(cause instanceof ApiError) || cause.status >= 500) state.set("locked");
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
    password.set("");
    error.set("");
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
    void restore();
    return () => {
      stop();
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
        <Scroll class="flex-1 bg-[#F6F5EE]">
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
                  ? "请从独立的 NSH 本地地址打开衣橱。此版本不能和旧网页共用登录域。"
                  : "当前原生运行环境缺少安全连接，请从已配置的宿主启动。"}
              </Text>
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
