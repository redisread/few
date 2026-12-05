import { mutationConflictCodes } from "@palette/api/http";
import {
  MAX_SCENE_NAME_LENGTH,
  MAX_SCENES,
  type Scene,
  sceneInputSchema,
} from "@palette/api/item-contracts";
import { MAX_ITEM_SCENES } from "@palette/api/item-input";
import { sceneNameKey } from "@palette/domain/scenes";
import { signal } from "nsh";
import { ApiError, type Client } from "../api.ts";
import { isAccountError } from "../owner.ts";

export type ItemScene = Pick<Scene, "id" | "name">;

export function createItemScenes(props: {
  api: Client;
  abort: AbortSignal;
  initialize?: boolean;
  selected: () => string[];
  onSelect: (ids: string[]) => void;
  onRevision?: (before: number, after: number) => void;
  onBusy: (value: boolean) => void;
  onAccountChange: () => void;
}) {
  const catalog = signal<{ revision: number; scenes: ItemScene[] } | null>(null);
  const loading = signal(false);
  const creating = signal(false);
  const open = signal(false);
  const name = signal("");
  const readError = signal("");
  const error = signal("");
  const selectionLimit = signal(false);
  const notice = signal("");
  const uncertain = signal<{ name: string; revision: number } | null>(null);
  let generation = 0;
  const canSubmit = () =>
    !creating() && !loading() && !!catalog() && (!!uncertain() || !readError());

  function reset() {
    generation++;
    catalog.set(null);
    loading.set(false);
    creating.set(false);
    open.set(false);
    name.set("");
    readError.set("");
    error.set("");
    selectionLimit.set(false);
    notice.set("");
    uncertain.set(null);
  }

  async function read() {
    if (loading()) return;
    const version = generation;
    loading.set(true);
    readError.set("");
    try {
      const result =
        props.initialize && !catalog()
          ? await props.api.bootstrap(props.abort)
          : await props.api.scenes(props.abort);
      if (props.abort.aborted || version !== generation) return;
      catalog.set(result);
      return result;
    } catch (cause) {
      if (props.abort.aborted || version !== generation) return;
      if (isAccountError(cause)) props.onAccountChange();
      else readError.set("无法读取场景，已选场景会保留。");
    } finally {
      if (!props.abort.aborted && version === generation) loading.set(false);
    }
  }

  function toggle(id: string) {
    const selected = props.selected();
    if (selected.includes(id)) props.onSelect(selected.filter((value) => value !== id));
    else if (selected.length < MAX_ITEM_SCENES) props.onSelect([...selected, id]);
    else {
      selectionLimit.set(true);
      return;
    }
    selectionLimit.set(false);
    notice.set("");
  }

  function selectCreated(id: string, before: number, after: number) {
    if (!props.selected().includes(id)) props.onSelect([...props.selected(), id]);
    props.onRevision?.(before, after);
    uncertain.set(null);
    name.set("");
    error.set("");
    open.set(false);
    notice.set("场景已创建并选中。保存衣物后生效。");
  }

  async function reconcile() {
    const attempt = uncertain();
    if (!attempt) return;
    const current = await read();
    if (props.abort.aborted || !current) {
      if (!props.abort.aborted) error.set("暂无法确认场景是否已创建，请重新核对。");
      return;
    }
    const match = current.scenes.find(
      (scene) => sceneNameKey(scene.name) === sceneNameKey(attempt.name),
    );
    if (match) selectCreated(match.id, attempt.revision, current.revision);
    else {
      uncertain.set(null);
      error.set("重读后未找到该场景。可以重试创建。");
    }
  }

  async function submit() {
    if (!canSubmit()) return;
    const current = catalog();
    if (!current) return;
    selectionLimit.set(false);
    const value = sceneInputSchema.shape.name.safeParse(name());
    if (!uncertain()) {
      if (!value.success || !sceneNameKey(value.data)) {
        error.set(
          name().trim() ? `场景名称须在 ${MAX_SCENE_NAME_LENGTH} 字以内。` : "请填写场景名称。",
        );
        return;
      }
      if (props.selected().length >= MAX_ITEM_SCENES) {
        selectionLimit.set(true);
        return;
      }
      if (current.scenes.some((scene) => sceneNameKey(scene.name) === sceneNameKey(value.data))) {
        error.set("这个场景已存在，请选用已有场景。");
        return;
      }
      if (current.scenes.length >= MAX_SCENES) {
        error.set(`每个账户最多 ${MAX_SCENES} 个场景，请使用已有场景。`);
        return;
      }
    }
    creating.set(true);
    props.onBusy(true);
    error.set("");
    try {
      if (uncertain()) {
        await reconcile();
        return;
      }
      if (!value.success) return;
      const created = await props.api.createScene(current.revision, value.data, props.abort);
      props.abort.throwIfAborted();
      catalog.set({
        revision: created.revision,
        scenes: [...current.scenes, { id: created.id, name: value.data }],
      });
      selectCreated(created.id, current.revision, created.revision);
    } catch (cause) {
      if (props.abort.aborted) return;
      if (isAccountError(cause)) props.onAccountChange();
      else if (cause instanceof ApiError && cause.code === mutationConflictCodes.revision) {
        error.set("衣橱版本已变化。已保留输入，请核对场景后再创建。");
        await read();
      } else if (cause instanceof ApiError && cause.status < 500) {
        error.set(cause.message);
        if (cause.status === 409) await read();
      } else if (value.success) {
        uncertain.set({ name: value.data, revision: current.revision });
        await reconcile();
      }
    } finally {
      if (!props.abort.aborted) {
        creating.set(false);
        props.onBusy(false);
      }
    }
  }

  function showCreate() {
    selectionLimit.set(false);
    error.set("");
    notice.set("");
    open.set(true);
  }

  function cancelCreate() {
    if (creating() || uncertain()) return;
    open.set(false);
    name.set("");
    selectionLimit.set(false);
    error.set("");
  }

  return {
    catalog,
    loading,
    creating,
    open,
    name,
    readError,
    error: () =>
      selectionLimit() && props.selected().length >= MAX_ITEM_SCENES
        ? `一件衣物最多可选 ${MAX_ITEM_SCENES} 个场景，请先取消一个已选场景。`
        : error(),
    notice,
    uncertain,
    read,
    reset,
    canSubmit,
    toggle,
    submit,
    showCreate,
    cancelCreate,
  };
}
