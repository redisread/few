import { mutationConflictCodes } from "@palette/api/http";
import type { ItemDetail, Scene } from "@palette/api/item-contracts";
import type { TypeChangePlan, TypeResolution } from "@palette/api/type-changes";
import { effect, signal, Text, untracked, View } from "nsh";
import { ApiError, type Client } from "../api.ts";
import { observeAndroidBack } from "../navigation.ts";
import { isAccountError } from "../owner.ts";
import { Action, headerRole } from "../ui.tsx";
import { EditItemFields } from "./edit-fields.tsx";
import { itemFields, parseItemFields } from "./edit-input.ts";
import { createEditPhotos, EditPhotos } from "./edit-photos.tsx";
import { TypeImpact } from "./type-impact.tsx";

type SaveState = "ready" | "stale" | "changed" | "unknown";

function snapshot(item: ItemDetail) {
  return JSON.stringify([itemFields(item), item.imageIds]);
}

export function ItemEditor(props: {
  api: Client;
  item: ItemDetail & { cleared: boolean };
  initialPreviews: { id: string; url: string }[];
  exitRequest: number;
  onBusy: (active: boolean) => void;
  onExit: (readBack: boolean) => void;
  onContinue: () => void;
  onAccountChange: () => void;
}) {
  const item = props.item;
  const original = itemFields(item);
  const fields = signal(original);
  const revision = signal(item.revision);
  const scenes = signal<Scene[] | null>(null);
  const scenesError = signal("");
  const scenesLoading = signal(false);
  const busy = signal(false);
  const confirmDiscard = signal(false);
  const typePlan = signal<TypeChangePlan | null>(null);
  const selections = signal<Record<string, string[]>>({});
  const saveState = signal<SaveState>("ready");
  const error = signal("");
  const lifetime = new AbortController();
  const abort = lifetime.signal;
  let handledExit = props.exitRequest;

  function setBusy(value: boolean) {
    if (value) error.set("");
    busy.set(value);
    props.onBusy(value);
  }

  function showError(cause: unknown, fallback: string) {
    if (abort.aborted) return;
    if (isAccountError(cause)) props.onAccountChange();
    else error.set(cause instanceof ApiError ? cause.message : fallback);
  }

  const photos = createEditPhotos(props.api, item.imageIds, abort, setBusy, showError);
  function requestClose() {
    if (busy()) return;
    if (saveState() === "unknown") {
      props.onExit(true);
      return;
    }
    if (confirmDiscard()) return;
    if (photos.changed() || JSON.stringify(fields()) !== JSON.stringify(original)) {
      confirmDiscard.set(true);
    } else props.onExit(false);
  }

  function keepEditing() {
    confirmDiscard.set(false);
    props.onContinue();
  }

  async function readScenes() {
    if (scenesLoading()) return;
    scenesLoading.set(true);
    scenesError.set("");
    try {
      const payload = await props.api.scenes(abort);
      abort.throwIfAborted();
      scenes.set(payload.scenes);
    } catch (cause) {
      if (abort.aborted) return;
      if (isAccountError(cause)) props.onAccountChange();
      else scenesError.set("暂时无法读取场景，已选场景会保留。");
    } finally {
      if (!abort.aborted) scenesLoading.set(false);
    }
  }

  async function refreshVersion() {
    if (busy()) return;
    setBusy(true);
    try {
      const latest = await props.api.detail(item.id, abort);
      abort.throwIfAborted();
      if (latest.cleared) {
        saveState.set("changed");
        error.set("该衣物已清理，当前输入已保留。请返回详情核对。");
      } else if (snapshot(latest) !== snapshot(item)) {
        saveState.set("changed");
        error.set("该衣物已在另一端修改。当前输入已保留，请返回详情核对后再编辑。");
      } else {
        revision.set(latest.revision);
        saveState.set("ready");
        error.set("已刷新衣橱版本，当前输入已保留。请再次保存。");
      }
    } catch (cause) {
      showError(cause, "无法核对最新版本，请重试。");
    } finally {
      if (!abort.aborted) setBusy(false);
    }
  }

  async function save(resolutions?: TypeResolution[]) {
    if (busy() || saveState() !== "ready") return;
    const validation = parseItemFields(fields(), []);
    if (!validation.item) {
      error.set(validation.error);
      return;
    }
    const draft = validation.item;
    let stage: "preview" | "upload" | "submit" = "preview";
    setBusy(true);
    try {
      if (draft.typeId !== item.typeId && !resolutions) {
        const plan = await props.api.previewItemType(item.id, draft.typeId, abort);
        abort.throwIfAborted();
        if (plan.revision !== revision())
          throw new ApiError(409, "衣橱已有更新，请先刷新版本。", mutationConflictCodes.revision);
        if (plan.outfits.length) {
          selections.set(
            Object.fromEntries(
              plan.outfits
                .filter((outfit) => outfit.conflicts.length)
                .map((outfit) => [outfit.id, outfit.items.map((member) => member.id)]),
            ),
          );
          typePlan.set(plan);
          return;
        }
      }
      stage = "upload";
      const imageIds = await photos.uploadedIds();
      abort.throwIfAborted();
      stage = "submit";
      await props.api.updateItem(item.id, revision(), { ...draft, imageIds }, resolutions, abort);
      abort.throwIfAborted();
      props.onExit(true);
    } catch (cause) {
      if (abort.aborted) return;
      if (cause instanceof ApiError && cause.code === mutationConflictCodes.asset) {
        try {
          await photos.recheckUploads();
          showError(cause, "图片槽位已变化，当前输入已保留，请重新保存。");
        } catch (recheckError) {
          showError(recheckError, "无法核对图片，当前输入已保留。");
        }
      } else if (cause instanceof ApiError && cause.status === 404 && stage !== "upload") {
        typePlan.set(null);
        saveState.set("changed");
        error.set("该衣物已移出当前衣橱。当前输入已保留，请返回详情核对。");
      } else if (
        cause instanceof ApiError &&
        cause.status === 409 &&
        (stage === "submit" || cause.code === mutationConflictCodes.revision)
      ) {
        typePlan.set(null);
        saveState.set("stale");
        error.set("衣橱已有更新，当前输入和照片已保留。");
      } else if (stage === "submit" && (!(cause instanceof ApiError) || cause.status >= 500)) {
        typePlan.set(null);
        saveState.set("unknown");
        error.set("保存结果未确认。请先返回详情核对，避免重新提交。");
      } else showError(cause, "保存未完成，当前输入已保留，请重试。");
    } finally {
      if (!abort.aborted) setBusy(false);
    }
  }

  effect(() => {
    untracked(() => void readScenes());
    const stopBack = observeAndroidBack(() => {
      if (confirmDiscard()) keepEditing();
      else requestClose();
      return true;
    });
    return () => {
      stopBack();
      lifetime.abort();
    };
  });
  effect(() => {
    const request = props.exitRequest;
    if (request !== handledExit) {
      handledExit = request;
      untracked(requestClose);
    }
  });

  function toggleSelection(outfitId: string, itemId: string) {
    selections.update((current) => {
      const ids = current[outfitId] ?? [];
      return {
        ...current,
        [outfitId]: ids.includes(itemId) ? ids.filter((id) => id !== itemId) : [...ids, itemId],
      };
    });
  }

  const activePlans = () => {
    const plan = typePlan();
    return plan ? [plan] : [];
  };
  const editDisabled = () => busy() || confirmDiscard() || saveState() === "unknown";

  return (
    <View class="gap-4">
      <Text role={headerRole} class="text-xl font-semibold">
        编辑衣物
      </Text>
      {confirmDiscard() ? (
        <View class="gap-2 rounded-xl bg-[#FFFEF9] p-4">
          <Text>离开后会丢弃这些衣物修改。</Text>
          <Action label="放弃修改并返回" onPress={() => props.onExit(false)} />
          <Action label="继续编辑衣物" onPress={keepEditing} />
        </View>
      ) : typePlan() ? (
        <Each of={activePlans()} key={(plan) => plan.revision}>
          {(plan) => (
            <TypeImpact
              plan={plan()}
              busy={busy()}
              error={error()}
              selections={selections()}
              onToggle={toggleSelection}
              onCancel={() => {
                typePlan.set(null);
                error.set("");
              }}
              onConfirm={() =>
                save(
                  Object.entries(selections()).map(([outfitId, keepItemIds]) => ({
                    outfitId,
                    keepItemIds,
                  })),
                )
              }
            />
          )}
        </Each>
      ) : (
        <>
          <EditPhotos
            draft={photos}
            initialPreviews={props.initialPreviews}
            disabled={editDisabled()}
          />
          <EditItemFields
            fields={fields()}
            onChange={fields.set}
            scenes={scenes()}
            scenesError={scenesError()}
            onRetryScenes={() => void readScenes()}
            disabled={editDisabled()}
          />
          {error() ? (
            <Text role="alert" class="text-[#9A332D]">
              {error()}
            </Text>
          ) : null}
          <View class="flex-row flex-wrap gap-2">
            {saveState() === "stale" ? (
              <Action label="刷新版本并保留输入" onPress={refreshVersion} disabled={busy()} />
            ) : saveState() === "ready" ? (
              <Action
                label={busy() ? "处理中…" : "保存衣物"}
                onPress={() => save()}
                disabled={busy()}
                primary
              />
            ) : null}
            <Action
              label={saveState() === "unknown" ? "查看衣物详情" : "返回衣物详情"}
              onPress={requestClose}
              disabled={busy()}
            />
          </View>
        </>
      )}
    </View>
  );
}
