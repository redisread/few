import { mutationConflictCodes } from "@few/api/http";
import { effect, Scroll, signal, Text, untracked, View } from "nsh";
import { createNavStack, NavPage, NavStack } from "nsh/base";
import { observeWebAddress } from "../account-route.ts";
import { ApiError, type Client, type OutfitFilter } from "../api.ts";
import { LifecycleDialog } from "../lifecycle/dialog.tsx";
import { type Navigation, observeAndroidBack } from "../navigation.ts";
import { isAccountError } from "../owner.ts";
import { mergeCursorItems } from "../pagination.ts";
import { isNativeMobile } from "../platform.ts";
import { Action, Feedback, headerRole, Surface } from "../ui.tsx";
import { OutfitTrashPanel } from "./delete.tsx";
import { OutfitEditor } from "./editor.tsx";
import {
  type Detail,
  OutfitImage,
  OutfitMembers,
  OutfitPreview,
  OutfitStatusText,
  type OwnerProps,
} from "./presentation.tsx";
import { outfitLocation, setOutfitLocation } from "./route.ts";
import { OutfitStudio } from "./studio.tsx";

const filters = [
  { value: "all", label: "全部", count: "total" },
  { value: "favorite", label: "收藏", count: "favorite" },
  { value: "valid", label: "有效", count: "valid" },
  { value: "invalid", label: "失效", count: "invalid" },
  { value: "draft", label: "草稿", count: "draft" },
] as const;

type List = Awaited<ReturnType<Client["outfits"]>>;
type OutfitAction = "favorite" | "copy";
type OutfitRow = Pick<Detail, "id" | "isFavorite" | "name" | "imageId">;
type OutfitScreen =
  | { kind: "list" }
  | { kind: "detail"; id: string }
  | { kind: "edit"; outfit: Detail | null }
  | { kind: "studio"; outfit: Detail | null };
type OutfitRoute =
  | { kind: "list" }
  | { kind: "detail"; id: string }
  | { kind: "edit"; id: string | null }
  | { kind: "studio"; id: string | null };

export function Outfits(
  props: OwnerProps & {
    navigation: Navigation;
    copyNeedsReview: { (): boolean; set(value: boolean): void };
  },
) {
  const lifetime = new AbortController();
  let activeRead = new AbortController();
  const nativeStack = createNavStack<OutfitRoute>([{ kind: "list" }]);
  const screen = signal<OutfitScreen>({ kind: "list" });
  const list = signal<List | null>(null);
  const filter = signal<OutfitFilter>("all");
  const detail = signal<Detail | null>(null);
  const busy = signal(false);
  const error = signal("");
  const mutating = signal(false);
  const mutationNotice = signal("");
  const trashId = signal<string | null>(null);
  let trashSubmitted = false;
  const copyNeedsReview = props.copyNeedsReview;
  const disabled = () => busy() || mutating();
  const useNativeStack = isNativeMobile;

  function applyNativeRoute(route: OutfitRoute) {
    if (route.kind === "list") {
      screen.set({ kind: "list" });
      detail.set(null);
      return;
    }
    if (route.kind === "detail") {
      const current = screen();
      screen.set({ kind: "detail", id: route.id });
      if (current.kind !== "detail" || current.id !== route.id) void open(route.id, false);
      return;
    }
    if (route.kind === "studio") {
      const target = route.id && detail()?.id === route.id ? detail() : null;
      screen.set({ kind: "studio", outfit: target });
      return;
    }
    const current = screen();
    if (route.id && detail()?.id === route.id) screen.set({ kind: "edit", outfit: detail() });
    else screen.set({ kind: "edit", outfit: null });
    if (current.kind !== "edit") detail.set(route.id ? detail() : null);
  }

  function pushNativeRoute(route: OutfitRoute) {
    if (!useNativeStack) return;
    const routes = nativeStack.routes();
    const current = routes[routes.length - 1];
    if (current?.kind === route.kind) {
      if (route.kind !== "detail" || (current.kind === "detail" && current.id === route.id)) return;
    }
    nativeStack.push(route);
  }

  async function read<T>(operation: (abort: AbortSignal) => Promise<T>, apply: (data: T) => void) {
    activeRead.abort();
    activeRead = new AbortController();
    const abort = activeRead.signal;
    busy.set(true);
    error.set("");
    try {
      const result = await operation(abort);
      abort.throwIfAborted();
      apply(result);
    } catch (cause) {
      if (abort.aborted) return;
      if (isAccountError(cause)) props.onAccountChange();
      else error.set(cause instanceof ApiError ? cause.message : "读取穿搭失败，请重试");
    } finally {
      if (!abort.aborted) busy.set(false);
    }
  }

  function load(nextFilter = filter(), cursor: string | null = null) {
    if (nextFilter !== filter()) list.set(null);
    filter.set(nextFilter);
    return read(async (abort) => {
      const result = await props.api.outfits(nextFilter, cursor, abort);
      const prior = cursor ? list() : null;
      if (!prior) return result;
      const outfits = mergeCursorItems(
        prior.revision,
        result.revision,
        prior.outfits,
        result.outfits,
      );
      if (!outfits) return props.api.outfits(nextFilter, null, abort);
      return { ...result, outfits };
    }, list.set);
  }

  function open(id: string, updateAddress = true, pushRoute = true) {
    if (useNativeStack && pushRoute) pushNativeRoute({ kind: "detail", id });
    detail.set(null);
    screen.set({ kind: "detail", id });
    if (updateAddress && outfitLocation()?.id !== id) setOutfitLocation(id);
    return read((abort) => props.api.outfit(id, abort), detail.set);
  }

  function showList(updateAddress = true, nextFilter = filter(), popRoute = true) {
    if (useNativeStack && popRoute && nativeStack.routes().length > 1) nativeStack.pop();
    screen.set({ kind: "list" });
    if (updateAddress && outfitLocation()?.id) setOutfitLocation(null);
    detail.set(null);
    return load(nextFilter);
  }

  function startEditor(outfit: Detail | null) {
    if (useNativeStack) pushNativeRoute({ kind: "edit", id: outfit?.id ?? null });
    screen.set({ kind: "edit", outfit });
  }

  function startStudio(outfit: Detail | null = null) {
    if (useNativeStack) nativeStack.push({ kind: "studio", id: outfit?.id ?? null });
    screen.set({ kind: "studio", outfit });
  }

  async function editFromList(id: string) {
    if (disabled()) return;
    await read(
      (abort) => props.api.outfit(id, abort),
      (loaded) => {
        detail.set(loaded);
        startStudio(loaded);
      },
    );
  }

  function refreshActionView() {
    const view = screen();
    if (view.kind === "detail") return open(view.id, false);
    list.set(null);
    return load();
  }

  function previewTrash(id: string) {
    if (disabled() || trashId()) return;
    trashSubmitted = false;
    trashId.set(id);
  }

  function closeTrash() {
    if (mutating()) return;
    trashId.set(null);
    if (trashSubmitted) void refreshActionView();
  }

  function finishTrash(id: string) {
    trashId.set(null);
    const view = screen();
    if (view.kind === "detail" && view.id === id) void showList();
    else void refreshActionView();
  }

  async function act(kind: OutfitAction, outfit: OutfitRow, revision: number) {
    if (disabled() || (kind === "copy" && copyNeedsReview())) return;
    mutating.set(true);
    mutationNotice.set("");
    error.set("");
    const initialView = screen();
    const abort = lifetime.signal;
    if (kind === "copy") copyNeedsReview.set(true);
    try {
      if (kind === "copy") {
        const result = await props.api.copyOutfit(outfit.id, revision, abort);
        abort.throwIfAborted();
        if (result.id === outfit.id) throw new ApiError(502, "副本未确认，请重试");
        copyNeedsReview.set(false);
        if (screen() === initialView) await open(result.id);
        else await refreshActionView();
      } else {
        await props.api.setOutfitFavorite(outfit.id, revision, !outfit.isFavorite, abort);
        abort.throwIfAborted();
        await refreshActionView();
      }
    } catch (cause) {
      if (abort.aborted) return;
      if (kind === "copy" && cause instanceof ApiError && cause.status < 500) {
        copyNeedsReview.set(false);
      }
      if (isAccountError(cause)) {
        props.onAccountChange();
      } else if (cause instanceof ApiError && cause.code === mutationConflictCodes.revision) {
        mutationNotice.set("衣橱已更新，请重新加载");
        await refreshActionView();
      } else if (!(cause instanceof ApiError) || cause.status >= 500) {
        if (kind === "copy") {
          if (screen() === initialView || screen().kind === "list") {
            list.set(null);
            await showList(true, "all");
          }
        } else {
          mutationNotice.set("收藏结果未确认，请重试");
          await refreshActionView();
        }
      } else error.set(cause.message);
    } finally {
      if (!abort.aborted) mutating.set(false);
    }
  }

  function detailRows() {
    const value = detail();
    return value ? [value] : [];
  }

  function editorOutfit() {
    const view = screen();
    return view.kind === "edit" ? view.outfit : null;
  }

  effect(() => {
    untracked(() => {
      const initial = outfitLocation();
      if (initial?.id) open(initial.id, false);
      else void load();
    });
    const off = observeWebAddress(() => {
      const view = screen();
      const destination = outfitLocation();
      if (trashId() && mutating()) {
        const id = view.kind === "detail" ? view.id : null;
        if (!destination || destination.id !== id) setOutfitLocation(id);
        return;
      }
      if (!mutating()) trashId.set(null);
      if (view.kind === "edit") {
        const id = view.outfit?.id ?? null;
        if (destination === null || destination.id !== id) setOutfitLocation(id);
      } else if (!destination) {
        if (view.kind !== "studio") props.navigation.followAddress();
      } else if (destination.id) {
        if (view.kind !== "detail" || view.id !== destination.id) open(destination.id, false);
      } else if (view.kind !== "studio" && view.kind !== "list") showList(false);
    });
    const stopBack = observeAndroidBack(() => {
      if (useNativeStack) return false;
      if (mutating()) return true;
      if (trashId()) {
        closeTrash();
        return true;
      }
      if (screen().kind !== "detail") return false;
      showList();
      return true;
    });
    return () => {
      off();
      stopBack();
      lifetime.abort();
      activeRead.abort();
    };
  });

  effect(() => {
    props.navigation.setAvailability(
      "outfits",
      useNativeStack && screen().kind !== "list"
        ? "hidden"
        : screen().kind === "edit"
          ? "hidden"
          : mutating()
            ? "disabled"
            : "available",
    );
  });

  const content = (route?: OutfitRoute) => {
    const routeKind = route?.kind ?? screen().kind;
    return (
      <>
        {routeKind === "list" && !useNativeStack ? (
          <Text role={headerRole} class="text-2xl font-semibold text-[#1a1d1f]">
            穿搭
          </Text>
        ) : null}
        {error() ? <Feedback variant="error">{error()}</Feedback> : null}
        {mutationNotice() ? <Feedback variant="error">{mutationNotice()}</Feedback> : null}
        {copyNeedsReview() && !mutating() ? (
          <Feedback variant="error">复制结果未确认，请到「全部」查看</Feedback>
        ) : null}
        {mutating() ? <Text accessibilityLiveRegion="polite">保存中…</Text> : null}
        {!useNativeStack || screen().kind === routeKind ? (
          <Each of={Array.of(trashId()).filter((id) => id !== null)} key={(id) => id}>
            {(id) => (
              <LifecycleDialog
                title="移入回收站"
                role="dialog"
                busy={mutating()}
                onClose={closeTrash}
              >
                <OutfitTrashPanel
                  id={id()}
                  api={props.api}
                  onAccountChange={props.onAccountChange}
                  onMutation={(pending) => {
                    if (pending) {
                      trashSubmitted = true;
                      list.set(null);
                    }
                    mutating.set(pending);
                  }}
                  onCancel={closeTrash}
                  onDone={() => finishTrash(id())}
                />
              </LifecycleDialog>
            )}
          </Each>
        ) : null}
        {routeKind === "studio" ? (
          <OutfitStudio
            api={props.api}
            onAccountChange={props.onAccountChange}
            outfit={(() => {
              const current = screen();
              return current.kind === "studio" ? current.outfit : null;
            })()}
            onDone={() => {
              if (useNativeStack && nativeStack.routes().length > 1) nativeStack.pop();
              screen.set({ kind: "list" });
              void load();
            }}
            onBack={() => {
              if (useNativeStack && nativeStack.routes().length > 1) nativeStack.pop();
              screen.set({ kind: "list" });
            }}
            onAdvancedEdit={(currentOutfit) => {
              if (currentOutfit) detail.set(currentOutfit);
              startEditor(currentOutfit);
            }}
          />
        ) : routeKind === "edit" ? (
          <OutfitEditor
            api={props.api}
            onAccountChange={props.onAccountChange}
            outfit={route?.kind === "edit" && route.id ? detail() : editorOutfit()}
            onCancel={() => {
              if (useNativeStack && nativeStack.routes().length > 1) nativeStack.pop();
              const id = editorOutfit()?.id;
              if (id) void open(id, !useNativeStack, false);
              else void showList(!useNativeStack, filter(), false);
            }}
            onSaved={(id) => {
              if (useNativeStack) {
                if (nativeStack.routes().length > 2) nativeStack.pop();
                else nativeStack.replace({ kind: "detail", id });
                void open(id, false, false);
              } else {
                void open(id, true, false);
              }
            }}
          />
        ) : routeKind === "detail" ? (
          <Surface class="gap-4 p-4">
            {!useNativeStack ? (
              <Action label="返回穿搭列表" onPress={() => showList()} disabled={disabled()} />
            ) : null}
            {detail() ? (
              <Each of={detailRows()} key={(entry) => entry.id}>
                {(entry) => (
                  <DetailView
                    api={props.api}
                    onAccountChange={props.onAccountChange}
                    outfit={entry()}
                    disabled={disabled()}
                    copyNeedsReview={copyNeedsReview()}
                    onAction={(kind, outfit) => act(kind, outfit, outfit.revision)}
                    onTrash={() => previewTrash(entry().id)}
                    onEdit={(current) => startEditor(current)}
                    onStudioEdit={(current) => startStudio(current)}
                  />
                )}
              </Each>
            ) : busy() ? (
              <Text accessibilityLiveRegion="polite">请稍候…</Text>
            ) : (
              <Action
                label="重新读取穿搭"
                disabled={disabled()}
                onPress={() => {
                  const view = screen();
                  if (view.kind === "detail") open(view.id);
                }}
              />
            )}
          </Surface>
        ) : (
          <View class="gap-4">
            <View class="flex-row flex-wrap gap-2">
              <Action
                label="打开穿搭组合台"
                disabled={disabled()}
                onPress={() => startStudio()}
                primary
              />
              <Action
                label="新建穿搭"
                disabled={disabled()}
                primary
                onPress={() => {
                  error.set("");
                  startEditor(null);
                }}
              />
              <Action label="刷新穿搭" onPress={() => load()} disabled={disabled()} />
              {copyNeedsReview() && !mutating() && filter() === "all" && list() && !error() ? (
                <Action
                  label="已核对副本"
                  onPress={() => copyNeedsReview.set(false)}
                  disabled={disabled()}
                />
              ) : null}
            </View>
            <View class="flex-row flex-wrap gap-2">
              <Each of={filters} key={(entry) => entry.value}>
                {(entry) => {
                  const selected = () => filter() === entry().value;
                  const label = () => {
                    const count = list()?.counts[entry().count];
                    return count === undefined ? entry().label : `${entry().label} ${count}`;
                  };
                  return (
                    <Action
                      label={label()}
                      selected={selected()}
                      primary={selected()}
                      onPress={() => load(entry().value)}
                      disabled={disabled()}
                    />
                  );
                }}
              </Each>
            </View>
            {busy() ? <Text accessibilityLiveRegion="polite">请稍候…</Text> : null}
            {list()?.outfits.length === 0 ? <Text>此筛选暂无穿搭</Text> : null}
            <Each of={list()?.outfits} key={(outfit) => outfit.id}>
              {(outfit) => (
                <Surface class="gap-2 p-4">
                  <Action
                    label={outfit().name}
                    onPress={() => open(outfit().id)}
                    disabled={disabled()}
                  />
                  <OutfitStatusText
                    status={outfit().status}
                    missingGroups={outfit().missingGroups}
                    clearedNames={outfit()
                      .items.filter(({ cleared }) => cleared)
                      .map(({ name }) => name)}
                  />
                  {outfit().isFavorite ? <Text>已收藏</Text> : null}
                  {outfit().imageId ? (
                    <OutfitImage
                      api={props.api}
                      onAccountChange={props.onAccountChange}
                      id={outfit().imageId ?? ""}
                      label={`${outfit().name}效果图`}
                    />
                  ) : null}
                  {outfit().items.length ? (
                    <OutfitPreview
                      api={props.api}
                      onAccountChange={props.onAccountChange}
                      items={outfit().items}
                      compact
                    />
                  ) : (
                    <Text>尚未加入衣物</Text>
                  )}
                  <OutfitActions
                    outfit={outfit()}
                    disabled={disabled()}
                    copyNeedsReview={copyNeedsReview()}
                    identifyOutfit
                    onEdit={() => void editFromList(outfit().id)}
                    onTrash={() => previewTrash(outfit().id)}
                    onAction={(kind) => {
                      const revision = list()?.revision;
                      if (revision !== undefined) void act(kind, outfit(), revision);
                    }}
                  />
                </Surface>
              )}
            </Each>
            {list()?.nextCursor ? (
              <Action
                label="加载更多"
                onPress={() => load(filter(), list()?.nextCursor)}
                disabled={disabled()}
              />
            ) : null}
          </View>
        )}
      </>
    );
  };

  if (!useNativeStack) return content();

  return (
    <NavStack
      state={nativeStack}
      class="flex-1"
      testID="few-outfits-navigation"
      onChange={({ routes }) => {
        const route = routes[routes.length - 1] ?? { kind: "list" as const };
        applyNativeRoute(route);
      }}
    >
      {(route) => (
        <NavPage
          title={
            route.kind === "list"
              ? "穿搭"
              : route.kind === "detail"
                ? "穿搭详情"
                : route.kind === "studio"
                  ? "穿搭组合台"
                  : "编辑穿搭"
          }
          headerLargeTitle={route.kind === "list"}
          headerTransparent={route.kind === "list"}
          headerBackgroundOnScroll={route.kind === "list"}
          headerShadowVisible={false}
          hidesBottomBarWhenPushed={route.kind !== "list"}
          popOnSwipe={!mutating()}
        >
          <Scroll class="flex-1" keyboardDismissMode="on-drag" contentInset={{ bottom: 96 }}>
            <View class="w-full max-w-2xl self-center gap-5 px-5 pb-10 pt-5">{content(route)}</View>
          </Scroll>
        </NavPage>
      )}
    </NavStack>
  );
}

function OutfitActions(props: {
  outfit: OutfitRow;
  disabled: boolean;
  copyNeedsReview: boolean;
  identifyOutfit?: boolean;
  onEdit?: () => void;
  onTrash: () => void;
  onAction: (kind: OutfitAction) => void;
}) {
  const favoriteLabel = () => (props.outfit.isFavorite ? "取消收藏" : "收藏穿搭");
  const accessibleLabel = (label: string) =>
    props.identifyOutfit ? `${label}，${props.outfit.name}` : label;
  return (
    <View class="flex-row flex-wrap gap-2">
      {props.onEdit ? (
        <Action
          label="编辑"
          accessibilityLabel={accessibleLabel("编辑")}
          disabled={props.disabled}
          onPress={props.onEdit}
        />
      ) : null}
      <Action
        label={favoriteLabel()}
        accessibilityLabel={accessibleLabel(favoriteLabel())}
        disabled={props.disabled}
        onPress={() => props.onAction("favorite")}
      />
      <Action
        label="复制穿搭"
        accessibilityLabel={accessibleLabel("复制穿搭")}
        disabled={props.disabled || props.copyNeedsReview}
        onPress={() => props.onAction("copy")}
      />
      <Action
        label="移入回收站"
        accessibilityLabel={accessibleLabel("移入回收站")}
        disabled={props.disabled}
        onPress={props.onTrash}
      />
    </View>
  );
}

function DetailView(
  props: OwnerProps & {
    outfit: Detail;
    disabled: boolean;
    copyNeedsReview: boolean;
    onAction: (kind: OutfitAction, outfit: Detail) => void;
    onEdit: (outfit: Detail) => void;
    onStudioEdit: (outfit: Detail) => void;
    onTrash: () => void;
  },
) {
  return (
    <View class="gap-3">
      <Text role={headerRole} class="text-xl font-semibold">
        {props.outfit.name}
      </Text>
      <OutfitStatusText status={props.outfit.status} missingGroups={props.outfit.missingGroups} />
      {props.outfit.isFavorite ? <Text>已收藏</Text> : null}
      {props.outfit.imageId ? (
        <OutfitImage
          api={props.api}
          onAccountChange={props.onAccountChange}
          id={props.outfit.imageId}
          label="穿搭效果图"
        />
      ) : null}
      <OutfitPreview
        api={props.api}
        onAccountChange={props.onAccountChange}
        items={props.outfit.items}
      />
      <OutfitMembers items={props.outfit.items} />
      <OutfitActions
        outfit={props.outfit}
        disabled={props.disabled}
        copyNeedsReview={props.copyNeedsReview}
        onAction={(kind) => props.onAction(kind, props.outfit)}
        onTrash={props.onTrash}
      />
      <View class="flex-row flex-wrap gap-2">
        <Action
          label="纸娃娃编辑"
          onPress={() => props.onStudioEdit(props.outfit)}
          disabled={props.disabled}
          primary
        />
        <Action
          label="编辑穿搭"
          onPress={() => props.onEdit(props.outfit)}
          disabled={props.disabled}
        />
      </View>
    </View>
  );
}
