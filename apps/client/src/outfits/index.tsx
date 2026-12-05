import { effect, signal, Text, UrlScheme, untracked, View } from "nsh";
import { accountLocation, observeWebAddress } from "../account-route.ts";
import { ApiError, type Client, type OutfitFilter } from "../api.ts";
import { isAccountError } from "../owner.ts";
import { isWeb } from "../platform.ts";
import { Action, headerRole } from "../ui.tsx";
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

const filters = [
  { value: "all", label: "全部", count: "total" },
  { value: "favorite", label: "收藏", count: "favorite" },
  { value: "valid", label: "有效", count: "valid" },
  { value: "invalid", label: "失效", count: "invalid" },
  { value: "draft", label: "草稿", count: "draft" },
] as const;

type List = Awaited<ReturnType<Client["outfits"]>>;
type Screen =
  | { kind: "list" }
  | { kind: "detail"; id: string }
  | { kind: "edit"; outfit: Detail | null };

export function Outfits(
  props: OwnerProps & { onAccount: (updateAddress?: boolean) => void; onWardrobe: () => void },
) {
  let activeRead = new AbortController();
  const screen = signal<Screen>({ kind: "list" });
  const list = signal<List | null>(null);
  const filter = signal<OutfitFilter>("all");
  const detail = signal<Detail | null>(null);
  const busy = signal(false);
  const error = signal("");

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
      const fresh = await props.api.outfits(nextFilter, null, abort);
      if (prior.revision !== result.revision || fresh.revision !== result.revision) return fresh;
      const seen = new Set(prior.outfits.map((outfit) => outfit.id));
      const outfits = [
        ...prior.outfits,
        ...result.outfits.filter((outfit) => !seen.has(outfit.id)),
      ];
      return { ...result, outfits };
    }, list.set);
  }

  function open(id: string, updateAddress = true) {
    detail.set(null);
    screen.set({ kind: "detail", id });
    if (updateAddress && outfitLocation()?.id !== id) setOutfitLocation(id);
    void read((abort) => props.api.outfit(id, abort), detail.set);
  }

  function showList(updateAddress = true) {
    screen.set({ kind: "list" });
    if (updateAddress && outfitLocation()?.id) setOutfitLocation(null);
    detail.set(null);
    void load();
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
      if (view.kind === "edit") {
        const id = view.outfit?.id ?? null;
        if (destination === null || destination.id !== id) setOutfitLocation(id);
      } else if (!destination) {
        if (accountLocation()) props.onAccount(false);
        else props.onWardrobe();
      } else if (destination.id) {
        if (view.kind !== "detail" || view.id !== destination.id) open(destination.id, false);
      } else if (view.kind !== "list") showList(false);
    });
    return () => {
      off();
      activeRead.abort();
    };
  });

  return (
    <View class="gap-5">
      <View class="flex-row flex-wrap items-center justify-between gap-3">
        <Text role={headerRole} class="text-2xl font-semibold text-[#263032]">
          穿搭
        </Text>
        {screen().kind !== "edit" ? (
          <Action label="我的" onPress={() => props.onAccount()} />
        ) : null}
      </View>
      {error() ? (
        <Text role="alert" class="text-[#9A332D]">
          {error()}
        </Text>
      ) : null}
      {screen().kind === "edit" ? (
        <OutfitEditor
          api={props.api}
          onAccountChange={props.onAccountChange}
          outfit={editorOutfit()}
          onCancel={() => {
            const id = editorOutfit()?.id;
            if (id) open(id);
            else showList();
          }}
          onSaved={open}
        />
      ) : screen().kind === "detail" ? (
        <View class="gap-4 rounded-2xl bg-[#FFFEF9] p-4">
          <Action label="返回穿搭列表" onPress={() => showList()} disabled={busy()} />
          {detail() ? (
            <Each of={detailRows()} key={(entry) => entry.id}>
              {(entry) => (
                <DetailView
                  api={props.api}
                  onAccountChange={props.onAccountChange}
                  outfit={entry()}
                  onEdit={(current) => screen.set({ kind: "edit", outfit: current })}
                />
              )}
            </Each>
          ) : busy() ? (
            <Text accessibilityLiveRegion="polite">正在读取穿搭…</Text>
          ) : (
            <Action
              label="重新读取穿搭"
              onPress={() => {
                const view = screen();
                if (view.kind === "detail") open(view.id);
              }}
            />
          )}
        </View>
      ) : (
        <View class="gap-4">
          <View class="flex-row flex-wrap gap-2">
            <Action
              label="衣橱"
              onPress={() => {
                if (isWeb) UrlScheme.setUrl("#", { history: "push" });
                props.onWardrobe();
              }}
            />
            <Action
              label="新建穿搭"
              disabled={busy()}
              primary
              onPress={() => {
                error.set("");
                screen.set({ kind: "edit", outfit: null });
              }}
            />
            <Action label="刷新穿搭" onPress={() => load()} disabled={busy()} />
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
                    disabled={busy()}
                  />
                );
              }}
            </Each>
          </View>
          {busy() ? <Text accessibilityLiveRegion="polite">正在读取穿搭…</Text> : null}
          {list()?.outfits.length === 0 ? <Text>此筛选暂无穿搭</Text> : null}
          <Each of={list()?.outfits} key={(outfit) => outfit.id}>
            {(outfit) => (
              <View class="gap-2 rounded-2xl bg-[#FFFEF9] p-4">
                <Action label={outfit().name} onPress={() => open(outfit().id)} disabled={busy()} />
                <OutfitStatusText
                  status={outfit().status}
                  missingGroups={outfit().missingGroups}
                  clearedNames={outfit()
                    .items.filter(({ cleared }) => cleared)
                    .map(({ name }) => name)}
                />
                {outfit().isFavorite ? <Text>已收藏</Text> : null}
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
              </View>
            )}
          </Each>
          {list()?.nextCursor ? (
            <Action
              label="加载更多穿搭"
              onPress={() => load(filter(), list()?.nextCursor)}
              disabled={busy()}
            />
          ) : null}
        </View>
      )}
    </View>
  );
}

function DetailView(props: OwnerProps & { outfit: Detail; onEdit: (outfit: Detail) => void }) {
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
      <Action label="编辑穿搭" onPress={() => props.onEdit(props.outfit)} primary />
    </View>
  );
}
