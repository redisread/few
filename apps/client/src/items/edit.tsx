import { mutationConflictCodes } from "@palette/api/http";
import type { ItemDetail } from "@palette/api/item-contracts";
import type { TypeChangePlan, TypeResolution } from "@palette/api/type-changes";
import { effect, signal, Text, untracked, View } from "nsh";
import { ApiError, type Client } from "../api.ts";
import { observeAndroidBack } from "../navigation.ts";
import { isAccountError } from "../owner.ts";
import { Action, headerRole } from "../ui.tsx";
import { EditItemFields } from "./edit-fields.tsx";
import { canAdvanceAfterSceneCreation, itemFields, parseItemFields } from "./edit-input.ts";
import { createEditPhotos, EditPhotos, photoPreview } from "./edit-photos.tsx";
import { type ConflictChoice, type FieldChoices, mergeItemFields } from "./edit-review.ts";
import { ReviewItemChanges } from "./review-fields.tsx";
import { createItemScenes } from "./scenes.ts";
import { choicesForPlan, type TypeChoices, type TypeReviewDraft } from "./type-choices.ts";
import { TypeImpact } from "./type-impact.tsx";

type SaveState = "ready" | "stale" | "changed" | "unknown";

function sameImages(a: string[], b: string[]) {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export function ItemEditor(props: {
  api: Client;
  item: ItemDetail & { cleared: boolean };
  initialPreviews: { id: string; url: string }[];
  clearanceId?: string;
  exitRequest: number;
  onBusy: (active: boolean) => void;
  onExit: (readBack: boolean) => void;
  onContinue: () => void;
  onAccountChange: () => void;
}) {
  const item = props.item;
  const clearanceId = props.clearanceId;
  const baseline = signal(item);
  const fields = signal(itemFields(item));
  const revision = signal(item.revision);
  const busy = signal(false);
  const confirmDiscard = signal(false);
  const typePlan = signal<TypeChangePlan | null>(null);
  const selections = signal<TypeChoices>({});
  const saveState = signal<SaveState>("ready");
  const error = signal("");
  const remote = signal<typeof item | null>(null);
  const fieldChoices = signal<FieldChoices>({});
  const photoChoice = signal<ConflictChoice | undefined>(undefined);
  const loadedPreviews = signal<{ id: string; url: string }[]>([]);
  const previews = () => [...props.initialPreviews, ...loadedPreviews()];
  const lifetime = new AbortController();
  const abort = lifetime.signal;
  let handledExit = props.exitRequest;
  let previousTypeReview: TypeReviewDraft | null = null;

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
    if (
      sceneDraft.name().trim() ||
      photos.changed() ||
      JSON.stringify(fields()) !== JSON.stringify(itemFields(baseline()))
    ) {
      confirmDiscard.set(true);
    } else props.onExit(false);
  }

  function keepEditing() {
    confirmDiscard.set(false);
    props.onContinue();
  }

  const sceneDraft = createItemScenes({
    api: props.api,
    abort,
    selected: () => fields().sceneIds,
    onSelect: (sceneIds) => fields.update((current) => ({ ...current, sceneIds })),
    onRevision: (before, after) => {
      // Scene creation only advances an item baseline when it accounts for the entire revision change.
      if (canAdvanceAfterSceneCreation(revision(), before, after)) revision.set(after);
    },
    onBusy: setBusy,
    onAccountChange: props.onAccountChange,
  });
  const scenes = () => sceneDraft.catalog()?.scenes ?? [];

  function markItemMissing() {
    saveState.set("changed");
    error.set(
      clearanceId
        ? "该衣物已不在清理历史中，可能已移入回收站。当前输入已保留，请返回详情核对。"
        : "该衣物已移出当前衣橱。当前输入已保留，请返回详情核对。",
    );
  }

  async function refreshVersion() {
    if (busy() || sceneDraft.uncertain()) return;
    setBusy(true);
    try {
      const latest = await props.api.detail(item.id, abort);
      abort.throwIfAborted();
      if (latest.cleared !== baseline().cleared) {
        saveState.set("changed");
        error.set(
          latest.cleared
            ? "该衣物已清理，当前输入已保留。请返回详情核对。"
            : "该衣物已恢复为在用，当前输入已保留。请返回详情核对。",
        );
        return;
      }
      if (clearanceId) {
        const current = await props.api.currentClearance(item.id, abort);
        abort.throwIfAborted();
        if (current.revision !== latest.revision) {
          error.set("衣橱版本已变化，当前输入已保留。请重新核对。");
          return;
        }
        if (!current.entries.some((record) => record.id === clearanceId)) {
          saveState.set("changed");
          error.set("清理记录已变化，当前输入已保留。请返回详情核对。");
          return;
        }
      }
      if (
        !sameImages(baseline().imageIds, latest.imageIds) ||
        mergeItemFields(itemFields(baseline()), fields(), itemFields(latest)).changes.length
      ) {
        fieldChoices.set({});
        photoChoice.set(undefined);
        remote.set(latest);
        if (
          [...latest.sceneIds, ...fields().sceneIds].some(
            (id) => !scenes().some((scene) => scene.id === id),
          )
        ) {
          void sceneDraft.read();
        }
        void loadPreviews(latest.imageIds);
      } else {
        revision.set(latest.revision);
        saveState.set("ready");
        error.set("已刷新衣橱版本，当前输入已保留。请再次保存。");
      }
    } catch (cause) {
      if (abort.aborted) return;
      if (cause instanceof ApiError && cause.status === 404) {
        markItemMissing();
      } else showError(cause, "无法核对最新版本，请重试。");
    } finally {
      if (!abort.aborted) setBusy(false);
    }
  }

  async function loadPreviews(ids: string[]) {
    for (const id of ids) {
      if (abort.aborted) return;
      if (previews().some((photo) => photo.id === id)) continue;
      try {
        const blob = await props.api.image(id, abort);
        abort.throwIfAborted();
        if (previews().some((photo) => photo.id === id)) continue;
        const url = URL.createObjectURL(blob);
        loadedPreviews.update((all) => [...all, { id, url }]);
      } catch (cause) {
        if (isAccountError(cause)) {
          if (!abort.aborted) props.onAccountChange();
          return;
        }
      }
    }
  }

  const review = () => {
    const latest = remote();
    if (!latest) return null;
    const latestFields = itemFields(latest);
    const { fields: merged, changes } = mergeItemFields(
      itemFields(baseline()),
      fields(),
      latestFields,
      fieldChoices(),
    );
    const photosChanged = !sameImages(baseline().imageIds, latest.imageIds);
    const photoConflict = photosChanged && photos.changed() && !photos.matches(latest.imageIds);
    const sceneNamesMissing =
      changes.some(({ field }) => field === "sceneIds") &&
      [...latest.sceneIds, ...fields().sceneIds].some(
        (id) => !scenes().some((scene) => scene.id === id),
      );
    const ready =
      !sceneNamesMissing &&
      (!photoConflict || Boolean(photoChoice())) &&
      changes.every(({ field, conflict }) => !conflict || fieldChoices()[field]);
    return {
      latest,
      latestFields,
      merged,
      changes,
      photosChanged,
      photoConflict,
      sceneNamesMissing,
      ready,
    };
  };

  function applyReview() {
    const current = review();
    if (!current?.ready) return;
    const { latest, merged, photosChanged } = current;
    const adoptPhotos = photosChanged && (!photos.changed() || photoChoice() === "remote");
    photos.rebase(latest.imageIds, adoptPhotos);
    if (fields().typeId !== merged.typeId) previousTypeReview = null;
    fields.set(merged);
    baseline.set(latest);
    revision.set(latest.revision);
    remote.set(null);
    saveState.set("ready");
    error.set("已核对最新版本。请检查草稿后再次保存。");
  }

  async function save(resolutions?: TypeResolution[]) {
    if (busy() || saveState() !== "ready" || photos.hasUnavailable() || sceneDraft.uncertain())
      return;
    const validation = parseItemFields(fields(), []);
    if (!validation.item) {
      error.set(validation.error);
      return;
    }
    const draft = validation.item;
    let stage: "preview" | "upload" | "submit" = "preview";
    setBusy(true);
    try {
      if (draft.typeId !== baseline().typeId && !resolutions) {
        const plan = await props.api.previewItemType(item.id, draft.typeId, abort);
        abort.throwIfAborted();
        if (plan.revision !== revision())
          throw new ApiError(409, "衣橱已有更新，请先刷新版本。", mutationConflictCodes.revision);
        if (plan.outfits.length) {
          selections.set(choicesForPlan(plan, previousTypeReview));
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
          await photos.recheckAssets();
          if (photos.hasUnavailable()) {
            error.set(
              typePlan()
                ? "部分旧图已不可用，请返回编辑并移除或替换后保存。"
                : "部分旧图已不可用，请移除或替换后保存。",
            );
          } else {
            showError(cause, "图片槽位已变化，当前输入已保留，请重新保存。");
          }
        } catch (recheckError) {
          showError(recheckError, "无法核对图片，当前输入已保留。");
        }
      } else if (cause instanceof ApiError && cause.status === 404 && stage !== "upload") {
        typePlan.set(null);
        markItemMissing();
      } else if (
        cause instanceof ApiError &&
        cause.status === 409 &&
        (stage === "submit" || cause.code === mutationConflictCodes.revision)
      ) {
        const plan = typePlan();
        if (plan) previousTypeReview = { plan, choices: selections() };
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
    untracked(() => void sceneDraft.read());
    const stopBack = observeAndroidBack(() => {
      if (confirmDiscard()) keepEditing();
      else requestClose();
      return true;
    });
    return () => {
      stopBack();
      lifetime.abort();
      for (const { url } of loadedPreviews()) URL.revokeObjectURL(url);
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
  const editDisabled = () =>
    busy() || confirmDiscard() || saveState() === "unknown" || saveState() === "changed";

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
      ) : remote() ? (
        <Each
          of={Array.of(review()).filter((value) => value !== null)}
          key={(value) => value.latest.revision}
        >
          {(current) => (
            <ReviewItemChanges
              draft={fields()}
              latest={current().latestFields}
              changes={current().changes}
              scenes={scenes()}
              choices={fieldChoices()}
              onChoose={(field, choice) =>
                fieldChoices.update((all) => ({ ...all, [field]: choice }))
              }
              sceneNamesMissing={current().sceneNamesMissing}
              scenesLoading={sceneDraft.loading()}
              retryScenes={() => void sceneDraft.read()}
              photo={
                current().photosChanged
                  ? {
                      latest: current().latest.imageIds.map((id) => ({
                        id,
                        url: previews().find((photo) => photo.id === id)?.url,
                      })),
                      draft: photos.photos().map((photo) => ({
                        id: photo.key,
                        url: photoPreview(photo, previews()),
                      })),
                      conflict: current().photoConflict,
                      choice: photoChoice(),
                      onChoose: photoChoice.set,
                    }
                  : undefined
              }
              canApply={current().ready}
              onApply={applyReview}
              onCancel={() => {
                remote.set(null);
                error.set("衣橱已有更新，当前输入和照片已保留。");
              }}
            />
          )}
        </Each>
      ) : typePlan() ? (
        <Each of={activePlans()} key={(plan) => plan.revision}>
          {(plan) => (
            <TypeImpact
              plan={plan()}
              busy={busy()}
              error={error()}
              unavailablePhotos={photos.hasUnavailable()}
              selections={selections()}
              onToggle={toggleSelection}
              onCancel={() => {
                previousTypeReview = photos.hasUnavailable()
                  ? { plan: plan(), choices: selections() }
                  : null;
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
          <EditPhotos draft={photos} initialPreviews={previews()} disabled={editDisabled()} />
          <EditItemFields
            fields={fields()}
            onChange={(next) => {
              if (next.typeId !== fields().typeId) previousTypeReview = null;
              fields.set(next);
            }}
            scenes={sceneDraft}
            disabled={editDisabled()}
          />
          {error() ? (
            <Text role="alert" class="text-[#9A332D]">
              {error()}
            </Text>
          ) : null}
          <View class="flex-row flex-wrap gap-2">
            {saveState() === "stale" ? (
              <Action
                label="刷新版本并保留输入"
                onPress={refreshVersion}
                disabled={busy() || !!sceneDraft.uncertain()}
              />
            ) : saveState() === "ready" ? (
              <Action
                label={busy() ? "处理中…" : "保存衣物"}
                onPress={() => save()}
                disabled={busy() || photos.hasUnavailable() || !!sceneDraft.uncertain()}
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
