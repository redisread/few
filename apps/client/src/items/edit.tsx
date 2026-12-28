import { mutationConflictCodes } from "@palette/api/http";
import type { ItemDetail } from "@palette/api/item-contracts";
import type { TypeChangePlan, TypeResolution } from "@palette/api/type-changes";
import { effect, signal, Text, untracked, View } from "nsh";
import { ApiError, type Client } from "../api.ts";
import { observeAndroidBack } from "../navigation.ts";
import { isAccountError } from "../owner.ts";
import { Action, Feedback, headerRole } from "../ui.tsx";
import { EditItemFields } from "./edit-fields.tsx";
import {
  canAdvanceAfterSceneCreation,
  type ItemField,
  type ItemFieldErrors,
  itemFieldErrors,
  itemFields,
  parseItemFields,
} from "./edit-input.ts";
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
  const fieldErrors = signal<ItemFieldErrors>({});
  const validationRequest = signal(0);
  const firstError = signal<ItemField | null>(null);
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
    error.set(clearanceId ? "该衣物已不在清理历史中" : "衣橱已更新，已保留你的输入");
  }

  async function refreshVersion() {
    if (busy() || sceneDraft.uncertain()) return;
    setBusy(true);
    try {
      const latest = await props.api.detail(item.id, abort);
      abort.throwIfAborted();
      if (latest.cleared !== baseline().cleared) {
        saveState.set("changed");
        error.set("衣物状态已更新，已保留你的输入");
        return;
      }
      if (clearanceId) {
        const current = await props.api.currentClearance(item.id, abort);
        abort.throwIfAborted();
        if (current.revision !== latest.revision) {
          error.set("衣橱已更新，已保留你的输入");
          return;
        }
        if (!current.entries.some((record) => record.id === clearanceId)) {
          saveState.set("changed");
          error.set("记录已变化，请重新选择");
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
        error.set("衣橱已更新，已保留你的输入");
      }
    } catch (cause) {
      if (abort.aborted) return;
      if (cause instanceof ApiError && cause.status === 404) {
        markItemMissing();
      } else showError(cause, "读取最新内容失败，请重试");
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
    fieldErrors.set({});
    firstError.set(null);
    baseline.set(latest);
    revision.set(latest.revision);
    remote.set(null);
    saveState.set("ready");
    error.set("内容已更新，请检查后保存");
  }

  async function save(resolutions?: TypeResolution[]) {
    if (busy() || saveState() !== "ready" || photos.hasUnavailable() || sceneDraft.uncertain())
      return;
    const errors = itemFieldErrors(fields());
    fieldErrors.set(errors);
    const first = Object.keys(errors)[0] as ItemField | undefined;
    firstError.set(first ?? null);
    if (first) {
      validationRequest.update((value) => value + 1);
      error.set("请检查标红字段");
      return;
    }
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
          throw new ApiError(409, "衣橱已更新，请重新加载", mutationConflictCodes.revision);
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
            error.set("图片不可用，请替换后保存");
          } else {
            showError(cause, "图片已更新，请重试保存");
          }
        } catch (recheckError) {
          showError(recheckError, "读取图片失败，请重试");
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
        error.set("衣橱已更新，输入和照片已保留");
      } else if (stage === "submit" && (!(cause instanceof ApiError) || cause.status >= 500)) {
        typePlan.set(null);
        saveState.set("unknown");
        error.set("保存结果未确认，请返回详情查看");
      } else showError(cause, "保存失败，请重试");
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
        <View class="gap-2 rounded-[14px] border-2 border-[#1a1d1f] bg-white p-4">
          <Text>离开后会丢弃这些衣物修改。</Text>
          <Action label="放弃并返回" onPress={() => props.onExit(false)} />
          <Action label="继续编辑" onPress={keepEditing} />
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
                error.set("衣橱已更新，输入和照片已保留");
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
          <EditItemFields
            fields={fields()}
            onChange={(next, changedField) => {
              if (next.typeId !== fields().typeId) previousTypeReview = null;
              fields.set(next);
              if (changedField) {
                fieldErrors.update((current) => {
                  if (!(changedField in current)) return current;
                  const nextErrors = { ...current };
                  delete nextErrors[changedField];
                  return nextErrors;
                });
                if (firstError() === changedField) firstError.set(null);
              }
            }}
            scenes={sceneDraft}
            disabled={editDisabled()}
            errors={fieldErrors()}
            validationRequest={validationRequest}
            firstError={firstError}
          />
          <EditPhotos draft={photos} initialPreviews={previews()} disabled={editDisabled()} />
          {error() ? <Feedback variant="error">{error()}</Feedback> : null}
          <View class="flex-row flex-wrap gap-2">
            {saveState() === "stale" ? (
              <Action
                label="刷新内容并保留输入"
                onPress={refreshVersion}
                disabled={busy() || !!sceneDraft.uncertain()}
              />
            ) : saveState() === "ready" ? (
              <Action
                label={busy() ? "请稍候…" : "保存衣物"}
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
