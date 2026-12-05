import { profileSchema } from "@palette/api/profile";
import { effect, signal, Text, View } from "nsh";
import { accountLocation, observeWebAddress, setAccountLocation } from "./account-route.ts";
import { ApiError, type Client } from "./api.ts";
import { LifecycleDialog } from "./lifecycle/dialog.tsx";
import { lifecycleRequest } from "./lifecycle/request.ts";
import { Trash } from "./lifecycle/trash.tsx";
import { type Navigation, observeAndroidBack } from "./navigation.ts";
import { isAccountError } from "./owner.ts";
import { isWeb } from "./platform.ts";
import { Action, Field, headerRole } from "./ui.tsx";

type Profile = Awaited<ReturnType<Client["profile"]>>;
type Stats = Awaited<ReturnType<Client["stats"]>>;

export function Account(props: {
  api: Client;
  onAccountChange: () => void;
  onLogout: () => void;
  navigation: Navigation;
}) {
  const profile = signal<Profile | null>(null);
  const stats = signal<Stats | null>(null);
  const name = signal("");
  const feedback = signal("");
  const saveError = signal("");
  const saving = signal(false);
  const trash = signal(accountLocation() === "trash");
  const restoring = signal(false);
  const profileRequest = lifecycleRequest(props);
  const statsRequest = lifecycleRequest(props);
  const lifetime = new AbortController();
  let refreshStats = false;

  function loadProfile() {
    return profileRequest.run(
      (abort) => props.api.profile(abort),
      (value) => {
        profile.set(value);
        name.set(value.user.name);
      },
      "无法读取账号资料，请重试",
    );
  }
  async function loadStats() {
    if (statsRequest.busy()) {
      refreshStats = true;
      return;
    }
    do {
      refreshStats = false;
      await statsRequest.run((abort) => props.api.stats(abort), stats.set, "暂时无法读取数据一览");
    } while (refreshStats && !lifetime.signal.aborted);
  }
  profileRequest.start(loadProfile);
  statsRequest.start(loadStats);

  async function save() {
    const current = profile();
    if (!current || current.isDemo || saving()) return;
    feedback.set("");
    saveError.set("");
    const input = profileSchema.safeParse({ name: name() });
    if (!input.success) {
      saveError.set(input.error.issues[0]?.message ?? "请检查显示名称");
      return;
    }
    saving.set(true);
    try {
      await props.api.updateProfile(input.data.name, lifetime.signal);
      lifetime.signal.throwIfAborted();
      profile.set({ ...current, user: { ...current.user, name: input.data.name } });
      name.set(input.data.name);
      feedback.set("资料已保存");
    } catch (cause) {
      if (lifetime.signal.aborted) return;
      if (isAccountError(cause)) props.onAccountChange();
      else saveError.set(cause instanceof ApiError ? cause.message : "保存结果未确认，请重试");
    } finally {
      if (!lifetime.signal.aborted) saving.set(false);
    }
  }

  function openTrash() {
    setAccountLocation(true);
    trash.set(true);
  }
  function leaveTrash() {
    if (restoring()) return;
    setAccountLocation(false, "replace");
    trash.set(false);
    void loadStats();
  }
  effect(() => {
    const off = observeWebAddress(() => {
      const next = accountLocation();
      if (saving() || restoring()) {
        if (next !== (trash() ? "trash" : "account")) setAccountLocation(trash());
        return;
      }
      if (next === null) props.navigation.followAddress();
      else {
        if (trash() && next === "account") void loadStats();
        trash.set(next === "trash");
      }
    });
    const stopBack = observeAndroidBack(() => saving() || trash());
    return () => {
      off();
      stopBack();
      lifetime.abort();
    };
  });

  effect(() => {
    props.navigation.setAvailability("account", saving() || trash() ? "disabled" : "available");
  });

  return (
    <>
      {!isWeb || !trash() ? (
        <View class="gap-5">
          <Text role={headerRole} class="text-2xl font-semibold text-[#263032]">
            我的
          </Text>
          <View class="gap-3 rounded-2xl bg-[#FFFEF9] p-4">
            <Text role={headerRole} class="text-xl font-semibold">
              账号资料
            </Text>
            {profileRequest.busy() ? (
              <Text accessibilityLiveRegion="polite">正在读取账号资料…</Text>
            ) : null}
            {profileRequest.error() ? (
              <View class="gap-2">
                <Text role="alert">{profileRequest.error()}</Text>
                <Action label="重试账号资料" onPress={loadProfile} />
              </View>
            ) : null}
            <Each of={Array.of(profile()).filter((value) => value !== null)}>
              {(value) => (
                <View class="gap-3">
                  <Text>登录邮箱：{value().user.email}</Text>
                  {value().isDemo ? (
                    <View class="gap-1">
                      <Text>显示名称：{value().user.name}</Text>
                      <Text>公开演示账号的资料已锁定，衣橱数据由所有访客共享。</Text>
                    </View>
                  ) : (
                    <View class="gap-2">
                      <Field
                        label="显示名称"
                        value={name()}
                        limit={100}
                        disabled={saving()}
                        onChange={(value) => {
                          name.set(value);
                          feedback.set("");
                          saveError.set("");
                        }}
                        onSubmit={save}
                      />
                      <Action
                        label={saving() ? "保存中…" : "保存名称"}
                        onPress={save}
                        disabled={saving()}
                        primary
                      />
                      {feedback() ? (
                        <Text accessibilityLiveRegion="polite">{feedback()}</Text>
                      ) : null}
                      {saveError() ? <Text role="alert">{saveError()}</Text> : null}
                    </View>
                  )}
                </View>
              )}
            </Each>
          </View>
          <View class="gap-3 rounded-2xl bg-[#FFFEF9] p-4">
            <Text role={headerRole} class="text-xl font-semibold">
              数据一览
            </Text>
            {statsRequest.busy() ? (
              <Text accessibilityLiveRegion="polite">正在读取数据一览…</Text>
            ) : null}
            {statsRequest.error() ? (
              <View class="gap-2">
                <Text role="alert">{statsRequest.error()}</Text>
                <Action label="重试统计" onPress={loadStats} />
              </View>
            ) : null}
            <Each of={Array.of(stats()).filter((value) => value !== null)}>
              {(value) => (
                <View class="flex-row flex-wrap gap-3">
                  <Text>在用衣物 {value().current.count} 件</Text>
                  <Text>穿搭 {value().outfits.total} 套</Text>
                  <Text>已清理 {value().totalClearances} 件</Text>
                  <Text>回收站 {value().trash.items + value().trash.outfits} 项</Text>
                </View>
              )}
            </Each>
          </View>
          <View class="gap-3 rounded-2xl bg-[#FFFEF9] p-4">
            <Text role={headerRole} class="text-xl font-semibold">
              衣橱管理
            </Text>
            <Action label="回收站" onPress={openTrash} disabled={saving()} />
            <Action label="退出登录" onPress={props.onLogout} disabled={saving()} />
          </View>
        </View>
      ) : null}
      {trash() ? (
        <LifecycleDialog title="回收站" busy={restoring()} onClose={leaveTrash} showMainNavigation>
          <Trash
            api={props.api}
            onAccountChange={props.onAccountChange}
            onMutation={restoring.set}
            onBack={leaveTrash}
            mutationPending={restoring()}
          />
        </LifecycleDialog>
      ) : null}
    </>
  );
}
