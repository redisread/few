import { categoryLabels, garmentTypes, seasonLabels } from "@palette/api/garment-types";
import type { Scene } from "@palette/api/item-contracts";
import { type ClearanceEntry, dispositionLabels } from "@palette/api/lifecycle";
import { effect, Image, List, Picker, signal, Text, UrlScheme, untracked, View } from "nsh";
import { observeWebAddress } from "./account-route.ts";
import { ApiError, type Client } from "./api.ts";
import { formatCalendarDate } from "./date-format.ts";
import { ItemEditor } from "./items/edit.tsx";
import {
  emptyItemFields,
  type ItemField,
  type ItemFieldErrors,
  itemFieldErrors,
  itemFields,
  parseItemFields,
} from "./items/edit-input.ts";
import { ItemFormFields } from "./items/item-form-fields.tsx";
import { type CropDraft, PhotoCropDialog } from "./items/photo-crop-dialog.tsx";
import { ItemFacts } from "./items/review-fields.tsx";
import { createItemScenes } from "./items/scenes.ts";
import { type Filters, WardrobeFilters } from "./items/wardrobe-filters.tsx";
import { LifecycleDialog } from "./lifecycle/dialog.tsx";
import { ClearanceHistoryScreen } from "./lifecycle/history.tsx";
import { type ItemAction, ItemActionPanel } from "./lifecycle/item-action.tsx";
import {
  currentPage,
  type Navigation,
  observeAndroidBack,
  setItemDraftLocation,
} from "./navigation.ts";
import { statusLabels } from "./outfits/presentation.tsx";
import { isAccountError, withOwner } from "./owner.ts";
import { mergeCursorItems } from "./pagination.ts";
import { type CropSettings, defaultCrop } from "./photo-crop.ts";
import { capturePhoto, isWeb, renderPhoto } from "./platform.ts";
import { Action, Feedback, Field, headerRole, Surface, TextAction } from "./ui.tsx";
import { MAX_PHOTOS, type UploadPhoto, uploadPhotos } from "./upload.ts";
import { returnToPreviousWebPage } from "./web-navigation.js";

type ItemList = Awaited<ReturnType<Client["list"]>>;
type Item = Awaited<ReturnType<Client["detail"]>>;
type ItemLocation = { id: string; clearanceId?: string; temporary?: boolean; visit?: string };
type HistoryLocation = { history: true; visit?: string };
type WardrobeLocation = ItemLocation | HistoryLocation;
type Destination = WardrobeLocation | "other-section";
type Photo = UploadPhoto & { url: string; file: Blob; crop: CropSettings };
type ListItem = ItemList["items"][number];
type ItemImpact = Awaited<ReturnType<Client["itemImpact"]>>;

function WardrobeCard(props: {
  api: Client;
  item: () => ListItem;
  scenes: Scene[];
  disabled: boolean;
  onAccountChange: () => void;
  onPress: () => void;
}) {
  const imageUrl = signal("");
  const imageLoading = signal(false);
  const imageUnavailable = signal(false);
  const imageRetry = signal(0);
  effect(() => {
    imageRetry();
    const item = props.item();
    const imageId = item.imageId;
    const controller = new AbortController();
    let source: string | undefined;
    untracked(() => {
      imageUrl.set("");
      imageLoading.set(Boolean(imageId));
      imageUnavailable.set(false);
      if (!imageId) return;
      void props.api
        .image(imageId, controller.signal)
        .then((blob) => {
          controller.signal.throwIfAborted();
          source = URL.createObjectURL(blob);
          imageUrl.set(source);
        })
        .catch((cause) => {
          if (controller.signal.aborted) return;
          if (isAccountError(cause)) props.onAccountChange();
          else imageUnavailable.set(true);
        })
        .finally(() => {
          if (!controller.signal.aborted) imageLoading.set(false);
        });
    });
    return () => {
      controller.abort();
      if (source) URL.revokeObjectURL(source);
    };
  });

  const currentItem = () => props.item();
  const typeName = () =>
    garmentTypes.find((type) => type.id === currentItem().typeId)?.name ?? "衣物";
  const itemScenes = () =>
    props.scenes.filter((scene) => currentItem().sceneIds.includes(scene.id)).slice(0, 2);
  return (
    <View class="relative gap-1">
      <View class="absolute inset-0 translate-x-[3px] translate-y-[3px] rounded-[14px] bg-[#1a1d1f]" />
      <View
        role="button"
        accessibilityLabel={currentItem().name}
        accessibilityState={{ disabled: props.disabled }}
        onPress={() => {
          if (!props.disabled) props.onPress();
        }}
        class="relative overflow-hidden rounded-[14px] border-2 border-[#1a1d1f] bg-white"
        style={{ opacity: props.disabled ? 0.5 : 1 }}
      >
        <View class="h-36 items-center justify-center bg-[#e4effa]">
          {imageUrl() ? (
            <Image
              role="image"
              src={imageUrl()}
              accessibilityLabel={currentItem().name}
              class="h-full w-full"
              style={{ objectFit: "contain" }}
            />
          ) : imageLoading() ? (
            <Text accessibilityLiveRegion="polite" class="text-sm text-[#454d52]">
              正在加载图片…
            </Text>
          ) : imageUnavailable() ? (
            <View class="items-center gap-1">
              <Text class="text-sm text-[#454d52]">图片不可用</Text>
              <TextAction
                label="重试图片"
                onPress={() => imageRetry.update((value) => value + 1)}
              />
            </View>
          ) : (
            <Text class="text-lg font-semibold text-[#0c6d5d]">
              {categoryLabels[currentItem().category]}
            </Text>
          )}
        </View>
        <View class="gap-1 p-3">
          <Text class="font-bold text-[#1a1d1f]">{currentItem().name}</Text>
          <Text class="text-sm text-[#454d52]">
            {typeName()}
            {currentItem().brand ? ` · ${currentItem().brand}` : ""}
          </Text>
          <View class="flex-row flex-wrap gap-1">
            {currentItem().seasons.map((season) => (
              <Text class="rounded-full bg-[#f0f3f1] px-2 py-1 text-xs text-[#454d52]">
                {seasonLabels[season]}
              </Text>
            ))}
            {itemScenes().map((scene) => (
              <Text class="rounded-full bg-[#ddf2ec] px-2 py-1 text-xs text-[#0c6d5d]">
                {scene.name}
              </Text>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}

const itemUuid = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const itemLink = new RegExp(`^#item=(${itemUuid})$`, "i");
const clearanceLink = new RegExp(`^#clearance=(${itemUuid}):(${itemUuid})$`, "i");
const clearanceEditorLink = new RegExp(
  `^#edit-clearance=(${itemUuid}):(${itemUuid}):${itemUuid}$`,
  "i",
);

function wardrobeLocation(): WardrobeLocation {
  const address = isWeb ? (UrlScheme.url() ?? "") : "";
  const fragment = address.indexOf("#");
  const [hash, visit] = (fragment < 0 ? "" : address.slice(fragment)).split("?visit=", 2);
  if (hash === "#clearances") return { history: true, visit };
  const clearance = clearanceLink.exec(hash);
  if (clearance) return { id: clearance[1], clearanceId: clearance[2], visit };
  const editor = clearanceEditorLink.exec(hash);
  if (editor) return { id: editor[1], clearanceId: editor[2], temporary: true, visit };
  return { id: itemLink.exec(hash)?.[1] ?? "" };
}

function visitHash(hash: string, visit?: string) {
  return visit ? `${hash}?visit=${visit}` : hash;
}

function itemHash(id: string, clearanceId?: string) {
  if (clearanceId) return `#clearance=${id}:${clearanceId}`;
  return id ? `#item=${id}` : "#";
}

export function Wardrobe(props: {
  api: Client;
  lifecycleApi: Client;
  owner: string;
  navigation: Navigation;
  fromStats: boolean;
  onFinishCreation: (restoreOrigin: boolean) => void;
  onRestoreCreationAddress: () => void;
  onAccountChange: () => void;
}) {
  const initialLocation = wardrobeLocation();
  const list = signal<ItemList | null>(null);
  const search = signal("");
  const appliedSearch = signal("");
  const filters = signal<Filters>({ seasons: [] });
  const scenes = signal<Scene[] | null>(null);
  const sceneError = signal("");
  const loadingScenes = signal(false);
  const isFiltered = () => {
    const { category, type, scene, seasons } = filters();
    return Boolean(appliedSearch() || category || type || scene || seasons.length);
  };
  const detail = signal<Item | null>(null);
  const detailScenes = signal<Scene[]>([]);
  const detailScenesLoading = signal(false);
  const relatedOutfits = signal<ItemImpact["outfits"] | null>(null);
  const relatedOutfitsLoading = signal(false);
  const relatedOutfitsError = signal("");
  const privatePhotos = signal<{ id: string; url: string }[]>([]);
  const privatePhotosLoading = signal(false);
  const privatePhotosError = signal("");
  const itemId = signal("history" in initialLocation ? "" : initialLocation.id);
  const historyRecord = signal(
    "history" in initialLocation ? undefined : initialLocation.clearanceId,
  );
  const historyEntry = signal<ClearanceEntry | null>(null);
  const historyNotice = signal("");
  const historyScope = signal<"current" | "all">("current");
  const editing = signal(props.fromStats);
  const editingItem = signal<Item | null>(null);
  const itemEditBusy = signal(false);
  const itemEditExit = signal(0);
  const lifecycle = signal<ItemAction | "history" | null>(null);
  const lifecycleBusy = signal(false);
  const confirmDiscard = signal(false);
  const fields = signal(emptyItemFields());
  const fieldErrors = signal<ItemFieldErrors>({});
  const validationRequest = signal(0);
  const firstError = signal<ItemField | null>(null);
  const photos = signal<Photo[]>([]);
  const photoCrop = signal<CropDraft | null>(null);
  const activeCrop = () => {
    const draft = photoCrop();
    return draft ? [draft] : [];
  };
  const busy = signal(false);
  const error = signal("");
  const saveUnknown = signal(false);
  const returnsToStats = () => props.fromStats && !saveUnknown();
  const lifetime = new AbortController();
  const urls = new Set<string>();
  const historyVisits = new Set<string>();
  let read = new AbortController();
  let requestedDestination: Destination | null = null;
  let itemEditDestination: Destination | null = null;
  let itemEditFollowsDetail = false;
  let itemEditVisit: string | undefined;
  let historyListVisit: string | undefined;

  const sceneDraft = createItemScenes({
    api: props.lifecycleApi,
    abort: lifetime.signal,
    initialize: true,
    selected: () => fields().sceneIds,
    onSelect: (sceneIds) => fields.update((current) => ({ ...current, sceneIds })),
    onBusy: busy.set,
    onAccountChange: props.onAccountChange,
  });
  const hasCreationDraft = () =>
    Boolean(
      fields().name.trim() ||
        fields().typeId ||
        fields().colorName.trim() ||
        fields().colorHex.trim() ||
        fields().brand.trim() ||
        fields().purchasedOn.trim() ||
        fields().price.trim() ||
        fields().notes.trim() ||
        fields().seasons.length ||
        fields().sceneIds.length ||
        photos().length ||
        sceneDraft.name().trim(),
    );

  function createUrl(blob: Blob) {
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return url;
  }
  function release(url: string) {
    if (urls.delete(url)) URL.revokeObjectURL(url);
  }

  function forOwner<T>(operation: () => Promise<T>, signal = lifetime.signal) {
    return withOwner(props.api, props.owner, signal, operation);
  }

  function notify(cause: unknown, fallback: string) {
    if (lifetime.signal.aborted) return;
    if (isAccountError(cause)) {
      props.onAccountChange();
      return;
    }
    error.set(cause instanceof ApiError ? cause.message : fallback);
  }

  async function refresh(cursor: string | null = null) {
    if (busy()) return;
    busy.set(true);
    error.set("");
    const { signal } = lifetime;
    const { category, type, seasons, scene } = filters();
    const query = { q: appliedSearch(), category, type, season: seasons.join(","), scene };
    try {
      const result = await props.lifecycleApi.list(cursor, signal, query);
      signal.throwIfAborted();
      const previous = cursor ? list() : null;
      if (!previous) {
        list.set(result);
      } else {
        const items = mergeCursorItems(
          previous.revision,
          result.revision,
          previous.items,
          result.items,
        );
        if (!items) {
          list.set(null);
          const fresh = await props.lifecycleApi.list(null, signal, query);
          signal.throwIfAborted();
          list.set(fresh);
        } else {
          list.set({ ...result, items });
        }
      }
    } catch (cause) {
      notify(cause, "读取衣橱失败，请重试");
    } finally {
      busy.set(false);
    }
  }

  function applyQuery(q: string, next: Filters) {
    if (busy()) return;
    const term = q.trim();
    appliedSearch.set(term);
    search.set(term);
    filters.set(next);
    list.set(null);
    void refresh();
  }

  async function loadFilterScenes() {
    if (loadingScenes()) return;
    const { signal } = lifetime;
    loadingScenes.set(true);
    sceneError.set("");
    try {
      const result = await props.lifecycleApi.scenes(signal);
      signal.throwIfAborted();
      scenes.set(result.scenes);
    } catch (cause) {
      if (signal.aborted) return;
      if (isAccountError(cause)) props.onAccountChange();
      else sceneError.set("读取场景失败，请重试");
    } finally {
      loadingScenes.set(false);
    }
  }

  async function readDetailScenes(signal: AbortSignal) {
    if (detailScenesLoading()) return;
    detailScenesLoading.set(true);
    try {
      const { scenes } = await props.lifecycleApi.scenes(signal);
      if (!signal.aborted) detailScenes.set(scenes);
    } catch (cause) {
      if (!signal.aborted && isAccountError(cause)) props.onAccountChange();
    } finally {
      if (!signal.aborted) detailScenesLoading.set(false);
    }
  }

  async function readRelatedOutfits(id: string, signal: AbortSignal) {
    if (relatedOutfitsLoading()) return;
    relatedOutfitsLoading.set(true);
    relatedOutfitsError.set("");
    try {
      const result = await forOwner(() => props.api.itemImpact(id, signal), signal);
      signal.throwIfAborted();
      relatedOutfits.set(result.outfits);
    } catch (cause) {
      if (signal.aborted) return;
      if (isAccountError(cause)) props.onAccountChange();
      else
        relatedOutfitsError.set(
          cause instanceof ApiError ? cause.message : "读取关联穿搭失败，请重试",
        );
    } finally {
      if (!signal.aborted) relatedOutfitsLoading.set(false);
    }
  }

  async function open(id: string, updateAddress = true, clearanceId?: string) {
    lifecycle.set(null);
    historyRecord.set(clearanceId);
    historyEntry.set(null);
    historyNotice.set("");
    read.abort();
    read = new AbortController();
    detailScenesLoading.set(false);
    relatedOutfitsLoading.set(false);
    relatedOutfitsError.set("");
    relatedOutfits.set(null);
    const { signal } = read;
    for (const photo of privatePhotos()) release(photo.url);
    privatePhotos.set([]);
    privatePhotosLoading.set(false);
    privatePhotosError.set("");
    detail.set(null);
    itemId.set(id);
    error.set("");
    if (isWeb && updateAddress) {
      const hash = itemHash(id, clearanceId);
      if (clearanceId) pushHistoryVisit(hash);
      else UrlScheme.setUrl(hash, { history: "push" });
    }
    if (!id) {
      await refresh();
      return;
    }
    try {
      await forOwner(async () => {
        const item = await props.api.detail(id, signal);
        signal.throwIfAborted();
        if (clearanceId) {
          if (!item.cleared) {
            historyNotice.set("该衣物已恢复为在用。");
            return;
          }
          const current = await props.lifecycleApi.currentClearance(id, signal);
          signal.throwIfAborted();
          if (current.revision !== item.revision) {
            error.set("衣橱已更新，请重新加载");
            return;
          }
          const entry = current.entries.find((value) => value.id === clearanceId);
          if (!entry) {
            historyNotice.set("记录已变化，请重新选择");
            return;
          }
          historyEntry.set(entry);
        }
        detail.set(item);
        void readRelatedOutfits(item.id, signal);
        privatePhotosLoading.set(item.imageIds.length > 0);
        const photoFailures: unknown[] = [];
        try {
          await Promise.all(
            item.imageIds.map(async (imageId) => {
              try {
                const blob = await props.lifecycleApi.image(imageId, signal);
                signal.throwIfAborted();
                const url = createUrl(blob);
                privatePhotos.update((photos) => [...photos, { id: imageId, url }]);
              } catch (cause) {
                if (!signal.aborted) photoFailures.push(cause);
              }
            }),
          );
          if (photoFailures.length && photoFailures.some(isAccountError)) {
            props.onAccountChange();
          } else if (photoFailures.length) {
            privatePhotosError.set("图片加载失败，请重试");
          }
        } finally {
          if (!signal.aborted) privatePhotosLoading.set(false);
        }
        if (item.sceneIds.length) await readDetailScenes(signal);
      }, signal);
    } catch (cause) {
      if (signal.aborted) return;
      if (clearanceId && cause instanceof ApiError && cause.status === 404 && !detail()) {
        historyNotice.set("该衣物已不在清理历史中");
      } else notify(cause, "读取衣物失败，请重试");
    }
  }

  function showItemEditor(item: Item, opening = false) {
    if (!isWeb) return;
    const location = wardrobeLocation();
    const clearanceId = historyRecord();
    const draftId = crypto.randomUUID();
    if (clearanceId) {
      if (opening) itemEditVisit = location.visit;
      else if (!("history" in location)) itemEditVisit = undefined;
      // Keep one browser entry for the historical item, including on editor reload.
      UrlScheme.setUrl(
        visitHash(`#edit-clearance=${item.id}:${clearanceId}:${draftId}`, itemEditVisit),
        {
          history: opening ? "replace" : "push",
        },
      );
      return;
    }
    itemEditFollowsDetail = !("history" in location) && location.id === item.id;
    UrlScheme.setUrl(`#edit-item=${draftId}`, { history: "push" });
  }

  function startItemEditor(item: Item) {
    itemEditDestination = null;
    showItemEditor(item, true);
    editingItem.set(item);
  }

  function resumeItemEditor() {
    const item = editingItem();
    if (item && itemEditDestination !== null) showItemEditor(item);
    itemEditDestination = null;
  }

  function finishItemEditor(readBack: boolean) {
    const item = editingItem();
    if (!item) return;
    const destination = itemEditDestination;
    itemEditDestination = null;
    editingItem.set(null);
    itemEditBusy.set(false);
    const clearanceId = historyRecord();
    if (clearanceId && isWeb && "history" in wardrobeLocation()) {
      void open(item.id, true, clearanceId);
    } else if (!readBack && destination !== null) {
      navigate(destination);
    } else if (isWeb && !clearanceId && itemEditFollowsDetail && destination === null) {
      returnToPreviousWebPage();
    } else {
      if (isWeb)
        UrlScheme.setUrl(visitHash(itemHash(item.id, clearanceId), itemEditVisit), {
          history: "replace",
        });
      void open(item.id, false, clearanceId);
    }
    itemEditVisit = undefined;
  }

  function showHistory(visit?: string) {
    if (itemId()) void open("", false);
    historyListVisit = visit;
    lifecycle.set("history");
  }

  function pushHistoryVisit(hash: string) {
    const visit = crypto.randomUUID();
    historyVisits.add(visit);
    UrlScheme.setUrl(visitHash(hash, visit), { history: "push" });
    return visit;
  }

  function returnToHistoryParent(fallback: string) {
    const { visit } = wardrobeLocation();
    if (visit && historyVisits.has(visit)) {
      returnToPreviousWebPage();
      return true;
    }
    UrlScheme.setUrl(fallback, { history: "replace" });
    return false;
  }

  function startHistory() {
    historyScope.set("current");
    showHistory(isWeb ? pushHistoryVisit("#clearances") : undefined);
  }

  function returnToHistory() {
    if (isWeb && returnToHistoryParent("#clearances")) return;
    showHistory();
  }

  function closeLifecycle() {
    if (lifecycleBusy()) return;
    if (lifecycle() === "history") {
      if (isWeb && returnToHistoryParent("#")) return;
      void open("", false);
    } else lifecycle.set(null);
  }

  function openLocation(location: WardrobeLocation) {
    if ("history" in location) showHistory(location.visit);
    else {
      if (isWeb && location.temporary)
        UrlScheme.setUrl(visitHash(itemHash(location.id, location.clearanceId), location.visit), {
          history: "replace",
        });
      void open(location.id, false, location.clearanceId);
    }
  }

  function navigate(destination: Destination) {
    props.onFinishCreation(false);
    if (destination === "other-section") props.navigation.followAddress();
    else openLocation(destination);
  }

  function restoreEditorAddress() {
    if (props.fromStats) {
      props.onRestoreCreationAddress();
      setItemDraftLocation();
    } else UrlScheme.setUrl(itemId() ? `#item=${itemId()}` : "#", { history: "push" });
  }

  function resetDraft() {
    for (const photo of photos()) release(photo.url);
    photos.set([]);
    fields.set(emptyItemFields());
    fieldErrors.set({});
    firstError.set(null);
    sceneDraft.reset();
    saveUnknown.set(false);
    confirmDiscard.set(false);
    requestedDestination = null;
    editing.set(false);
  }

  function closeEditor() {
    if (busy()) return;
    if (hasCreationDraft()) confirmDiscard.set(true);
    else {
      resetDraft();
      props.onFinishCreation(true);
    }
  }

  async function addPhotos(camera: boolean) {
    if (busy() || confirmDiscard() || saveUnknown() || photos().length >= MAX_PHOTOS) return;
    busy.set(true);
    error.set("");
    try {
      const files = camera
        ? await capturePhoto()
        : (
            await Picker.pickImages({
              multiple: true,
              limit: MAX_PHOTOS - photos().length,
              maxDimension: 2048,
              quality: 0.9,
            })
          ).map(({ file }) => file);
      for (const file of files.slice(0, MAX_PHOTOS - photos().length)) {
        lifetime.signal.throwIfAborted();
        const jpeg = await renderPhoto(file);
        const bytes = new Uint8Array(await jpeg.arrayBuffer());
        lifetime.signal.throwIfAborted();
        photos.update((all) => [
          ...all,
          {
            file,
            crop: defaultCrop,
            bytes,
            url: createUrl(jpeg),
            key: crypto.randomUUID(),
          },
        ]);
      }
    } catch (cause) {
      notify(cause, camera ? "无法拍照，请检查权限" : "读取图片失败，请重试");
    } finally {
      busy.set(false);
    }
  }

  async function applyPhoto(photo: Photo, jpeg: Blob, crop: CropSettings) {
    const bytes = new Uint8Array(await jpeg.arrayBuffer());
    lifetime.signal.throwIfAborted();
    const url = createUrl(jpeg);
    release(photo.url);
    photos.update((all) =>
      all.map((entry) => (entry.key === photo.key ? { ...entry, crop, bytes, url } : entry)),
    );
  }

  function closeCrop() {
    photoCrop.set(null);
    busy.set(false);
  }

  function openCrop(photo: Photo) {
    if (busy() || confirmDiscard() || saveUnknown() || photo.slot) return;
    busy.set(true);
    error.set("");
    photoCrop.set({
      source: photo.file,
      previewUrl: photo.url,
      settings: photo.crop,
      apply: (jpeg, crop) => applyPhoto(photo, jpeg, crop),
    });
  }

  async function editPhoto(photo: Photo, rotate: boolean) {
    if (busy() || confirmDiscard() || saveUnknown() || photo.slot) return;
    busy.set(true);
    error.set("");
    try {
      const crop: CropSettings = rotate
        ? { ...photo.crop, turns: (photo.crop.turns + 1) % 4 }
        : { ...photo.crop, aspect: photo.crop.aspect === 1 ? 0 : 1 };
      await applyPhoto(photo, await renderPhoto(photo.file, crop), crop);
    } catch (cause) {
      notify(cause, "调整图片失败，已保留原图");
    } finally {
      busy.set(false);
    }
  }

  function updateUpload(key: string, patch: Partial<Pick<UploadPhoto, "slot" | "ready">>) {
    photos.update((all) =>
      all.map((photo) => (photo.key === key ? { ...photo, ...patch } : photo)),
    );
  }

  async function save() {
    if (busy() || saveUnknown() || sceneDraft.uncertain()) return;
    const errors = itemFieldErrors(fields());
    fieldErrors.set(errors);
    const first = Object.keys(errors)[0] as ItemField | undefined;
    firstError.set(first ?? null);
    if (first) {
      validationRequest.update((value) => value + 1);
      error.set("请检查标红字段");
      return;
    }
    const input = parseItemFields(fields(), []);
    if (!input.item) {
      error.set(input.error);
      return;
    }
    busy.set(true);
    error.set("");
    let submitted = false;
    try {
      const result = await forOwner(async () => {
        const revision = (await props.api.bootstrap(lifetime.signal)).revision;
        const imageIds = await uploadPhotos(props.api, photos(), updateUpload, lifetime.signal);
        lifetime.signal.throwIfAborted();
        submitted = true;
        try {
          return await props.api.createItem(revision, { ...input.item, imageIds }, lifetime.signal);
        } catch (cause) {
          if (!(cause instanceof ApiError) || cause.status !== 409) throw cause;
          submitted = false;
          for (const photo of photos()) {
            if (photo.ready && !(await props.api.hasAsset(photo.ready, lifetime.signal))) {
              updateUpload(photo.key, { slot: undefined, ready: undefined });
            }
          }
          throw cause;
        }
      });
      lifetime.signal.throwIfAborted();
      resetDraft();
      props.onFinishCreation(false);
      await open(result.id);
    } catch (cause) {
      if (submitted && (!(cause instanceof ApiError) || cause.status >= 500)) {
        saveUnknown.set(true);
        notify(cause, "保存结果未确认，请返回衣橱查看");
      } else {
        notify(cause, "已上传的照片已保留，可重试保存");
      }
    } finally {
      busy.set(false);
    }
  }

  effect(() => {
    untracked(() => {
      if (!props.fromStats) void refresh();
      if ("history" in initialLocation || initialLocation.id) openLocation(initialLocation);
    });
    const stopNavigation = observeWebAddress(() => {
      const destination: Destination =
        currentPage() === "wardrobe" ? wardrobeLocation() : "other-section";
      const editor = editingItem();
      if (editor) {
        if (itemEditBusy()) showItemEditor(editor);
        else {
          itemEditDestination = destination;
          itemEditExit.update((request) => request + 1);
        }
      } else if (lifecycleBusy()) {
        const current =
          lifecycle() === "history"
            ? visitHash("#clearances", historyListVisit)
            : itemHash(itemId(), historyRecord());
        UrlScheme.setUrl(current, { history: "push" });
      } else if (editing()) {
        if (busy()) {
          restoreEditorAddress();
        } else if (hasCreationDraft()) {
          requestedDestination = destination;
          confirmDiscard.set(true);
        } else {
          resetDraft();
          navigate(destination);
        }
      } else {
        navigate(destination);
      }
    });
    const stopBack = observeAndroidBack(() => {
      if (lifecycle() || editingItem()) return true;
      if (editing()) {
        if (confirmDiscard()) confirmDiscard.set(false);
        else closeEditor();
        return true;
      }
      if (!itemId()) return false;
      if (historyRecord()) returnToHistory();
      else void open("");
      return true;
    });
    return () => {
      stopNavigation();
      stopBack();
      lifetime.abort();
      read.abort();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  });

  effect(() => {
    if (editing()) untracked(() => void sceneDraft.read());
  });

  effect(() => {
    props.navigation.setAvailability(
      "wardrobe",
      editing() || editingItem() ? "hidden" : lifecycle() ? "disabled" : "available",
    );
  });

  return (
    <>
      <Each of={activeCrop()} key={(draft) => draft}>
        {(draft) => <PhotoCropDialog draft={draft()} onClose={closeCrop} />}
      </Each>
      {!editingItem() && (!isWeb || lifecycle() !== "history") ? (
        <View class="gap-5">
          <Text role={headerRole} class="text-2xl font-semibold text-[#1a1d1f]">
            我的衣橱
          </Text>
          {error() ? <Feedback variant="error">{error()}</Feedback> : null}
          {editing() ? (
            <View class="gap-4 rounded-[14px] border-2 border-[#1a1d1f] bg-white p-4">
              <Text role={headerRole} class="text-xl font-semibold">
                录入衣物
              </Text>
              <ItemFormFields
                fields={fields()}
                onChange={(next, changedField) => {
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
                disabled={busy() || confirmDiscard() || saveUnknown()}
                errors={fieldErrors()}
                validationRequest={validationRequest}
                firstError={firstError}
              />
              <View class="flex-row flex-wrap gap-2">
                <Action
                  label="从相册选图"
                  onPress={() => addPhotos(false)}
                  disabled={
                    busy() || confirmDiscard() || saveUnknown() || photos().length >= MAX_PHOTOS
                  }
                />
                {!isWeb ? (
                  <Action
                    label="拍照"
                    onPress={() => addPhotos(true)}
                    disabled={
                      busy() || confirmDiscard() || saveUnknown() || photos().length >= MAX_PHOTOS
                    }
                  />
                ) : null}
              </View>
              <Each of={photos()} key={(photo) => photo.key}>
                {(photo, index) => (
                  <View class="gap-2">
                    <Image
                      role="image"
                      src={photo().url}
                      accessibilityLabel={`衣物图片 ${index() + 1}`}
                      class="w-full h-48"
                      style={{ objectFit: "contain" }}
                    />
                    <View class="flex-row flex-wrap gap-2">
                      <Action
                        label="旋转 90°"
                        onPress={() => editPhoto(photo(), true)}
                        disabled={busy() || confirmDiscard() || saveUnknown() || !!photo().slot}
                      />
                      <Action
                        label={photo().crop.aspect === 1 ? "恢复原比例" : "裁成正方形"}
                        onPress={() => editPhoto(photo(), false)}
                        disabled={busy() || confirmDiscard() || saveUnknown() || !!photo().slot}
                      />
                      <Action
                        label={`裁剪图片 ${index() + 1}`}
                        onPress={() => openCrop(photo())}
                        disabled={busy() || confirmDiscard() || saveUnknown() || !!photo().slot}
                      />
                      <Action
                        label="移除图片"
                        onPress={() => {
                          release(photo().url);
                          photos.update((all) => all.filter(({ key }) => key !== photo().key));
                        }}
                        disabled={busy() || confirmDiscard() || saveUnknown()}
                      />
                    </View>
                    {photo().ready ? <Text>已上传</Text> : null}
                  </View>
                )}
              </Each>
              {saveUnknown() ? (
                <Text role="alert">请确认衣橱里是否已有该衣物，再决定是否重新录入。</Text>
              ) : null}
              {confirmDiscard() ? (
                <View class="gap-2">
                  <Text>离开会丢弃此录入草稿。</Text>
                  <Action
                    label="放弃并返回"
                    disabled={busy()}
                    onPress={() => {
                      const destination = requestedDestination;
                      const returnToStats = returnsToStats();
                      resetDraft();
                      if (destination !== null) navigate(destination);
                      else if (returnToStats) props.onFinishCreation(true);
                      else if (props.fromStats) {
                        if (isWeb) UrlScheme.setUrl("#", { history: "replace" });
                        navigate({ id: "" });
                      } else void refresh();
                    }}
                  />
                  <Action
                    label="继续编辑"
                    onPress={() => {
                      if (requestedDestination !== null && isWeb) {
                        restoreEditorAddress();
                      }
                      requestedDestination = null;
                      confirmDiscard.set(false);
                    }}
                  />
                </View>
              ) : (
                <View class="flex-row flex-wrap gap-2">
                  <Action
                    label={busy() ? "请稍候…" : "保存衣物"}
                    onPress={save}
                    disabled={
                      busy() || confirmDiscard() || saveUnknown() || !!sceneDraft.uncertain()
                    }
                    primary
                  />
                  <Action
                    label={returnsToStats() ? "返回统计" : "返回衣橱"}
                    onPress={closeEditor}
                    disabled={busy()}
                  />
                </View>
              )}
            </View>
          ) : itemId() ? (
            <View class="gap-4">
              <Surface class="gap-3 p-4">
                {historyRecord() ? (
                  <Action label="返回清理历史" onPress={returnToHistory} />
                ) : (
                  <Action label="返回衣橱" onPress={() => open("")} />
                )}
                {historyNotice() ? (
                  <Text accessibilityLiveRegion="polite">{historyNotice()}</Text>
                ) : null}
                {detail() ? (
                  <View class="gap-2">
                    <Text role={headerRole} class="text-xl font-semibold">
                      {detail()?.name}
                    </Text>
                    <Each
                      of={Array.of(historyEntry()).filter((entry) => entry !== null)}
                      key={(entry) => entry.id}
                    >
                      {(entry) => (
                        <View class="gap-2">
                          <Text>
                            {formatCalendarDate(entry().clearedOn)} ·{" "}
                            {dispositionLabels[entry().disposition]}
                          </Text>
                          {entry().reason ? <Text>{entry().reason}</Text> : null}
                        </View>
                      )}
                    </Each>
                    <Each
                      of={Array.of(detail()).filter((item) => item !== null)}
                      key={(item) => item.id}
                    >
                      {(item) => (
                        <ItemFacts
                          fields={itemFields(item())}
                          scenes={detailScenes()}
                          scenesLoading={detailScenesLoading()}
                          onRetryScenes={() => {
                            const { signal } = read;
                            void forOwner(() => readDetailScenes(signal), signal).catch((cause) => {
                              if (!signal.aborted) notify(cause, "读取场景失败，请重试");
                            });
                          }}
                        />
                      )}
                    </Each>
                  </View>
                ) : null}
                {privatePhotosLoading() ? (
                  <Text accessibilityLiveRegion="polite">正在加载图片…</Text>
                ) : null}
                {privatePhotosError() ? (
                  <View class="gap-2">
                    <Feedback variant="error">{privatePhotosError()}</Feedback>
                    <Action
                      label="重新加载图片"
                      onPress={() => open(itemId(), false, historyRecord())}
                      disabled={busy()}
                    />
                  </View>
                ) : null}
                <Each of={privatePhotos()} key={(photo) => photo.id}>
                  {(photo, index) => (
                    <Image
                      role="image"
                      src={photo().url}
                      accessibilityLabel={
                        index() === 0 ? detail()?.name : `${detail()?.name} · 图片 ${index() + 1}`
                      }
                      class="h-64 w-full rounded-[10px] border-2 border-[#1a1d1f] bg-[#e4effa]"
                      style={{ objectFit: "contain" }}
                    />
                  )}
                </Each>
                {detail() ? (
                  <View class="gap-3 rounded-[10px] bg-[#f0f3f1] p-3">
                    <Text role={headerRole} class="text-lg font-semibold">
                      关联穿搭{relatedOutfits() ? ` · ${relatedOutfits()?.length}` : ""}
                    </Text>
                    {relatedOutfitsLoading() ? (
                      <Text accessibilityLiveRegion="polite">请稍候…</Text>
                    ) : null}
                    {relatedOutfitsError() ? (
                      <Feedback variant="error">{relatedOutfitsError()}</Feedback>
                    ) : null}
                    {!relatedOutfitsLoading() &&
                    !relatedOutfitsError() &&
                    relatedOutfits()?.length === 0 ? (
                      <Text class="text-[#454d52]">还没有穿搭使用这件衣物。</Text>
                    ) : null}
                    <Each of={relatedOutfits() ?? []} key={(outfit) => outfit.id}>
                      {(outfit) => (
                        <View class="gap-1 rounded-[10px] border-2 border-[#1a1d1f] bg-white p-3">
                          <View class="flex-row items-center justify-between gap-2">
                            <Text class="min-w-0 flex-1 font-semibold">{outfit().name}</Text>
                            <Text class="rounded-full bg-[#f0f3f1] px-2 py-1 text-xs text-[#454d52]">
                              {statusLabels[outfit().status]}
                            </Text>
                          </View>
                          <Text class="text-sm text-[#454d52]">{outfit().summary}</Text>
                        </View>
                      )}
                    </Each>
                    {relatedOutfitsError() ? (
                      <Action
                        label="重新读取关联穿搭"
                        onPress={() => {
                          const item = detail();
                          if (item) void readRelatedOutfits(item.id, read.signal);
                        }}
                      />
                    ) : null}
                  </View>
                ) : null}
                {error() ? (
                  <Action label="重新加载" onPress={() => open(itemId(), false, historyRecord())} />
                ) : null}
              </Surface>
              {detail() ? (
                <View class="gap-2">
                  <View class="flex-row flex-wrap gap-2">
                    {!detail()?.cleared || historyEntry() ? (
                      <Action
                        label="编辑衣物"
                        onPress={() => {
                          const item = detail();
                          if (item) startItemEditor(item);
                        }}
                        disabled={busy()}
                        pill
                      />
                    ) : null}
                    {!historyRecord() ? (
                      <>
                        <Action
                          label="清理衣物"
                          onPress={() => lifecycle.set("clear")}
                          disabled={busy()}
                          pill
                        />
                        <Action
                          label="移入回收站"
                          onPress={() => lifecycle.set("delete")}
                          disabled={busy()}
                          pill
                        />
                      </>
                    ) : null}
                  </View>
                  {!historyRecord() ? (
                    <Text class="w-full text-[#454d52]">不用的衣物可清理，误录可移入回收站。</Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : (
            <View class="gap-3">
              <View class="flex-row flex-wrap gap-2">
                <Action
                  label="录入衣物"
                  onPress={() => {
                    error.set("");
                    editing.set(true);
                  }}
                  primary
                />
                <Action label="清理历史" onPress={startHistory} disabled={busy()} />
                <Action label="刷新衣橱" onPress={() => refresh()} disabled={busy()} />
              </View>
              <Field
                label="搜索衣物"
                value={search()}
                onChange={search.set}
                onSubmit={() => applyQuery(search(), filters())}
                limit={100}
              />
              <View class="flex-row flex-wrap gap-2">
                <Action
                  label="搜索"
                  onPress={() => applyQuery(search(), filters())}
                  disabled={busy()}
                />
                <WardrobeFilters
                  value={filters()}
                  scenes={scenes()}
                  sceneError={sceneError()}
                  disabled={busy()}
                  canClear={isFiltered()}
                  onOpen={loadFilterScenes}
                  onApply={(next) => applyQuery(search(), next)}
                  onClear={() => applyQuery("", { seasons: [] })}
                />
              </View>
              {!list() && busy() ? <Text accessibilityLiveRegion="polite">请稍候…</Text> : null}
              {!busy() && list()?.items.length === 0 ? (
                <View class="items-center gap-3 rounded-[14px] border-2 border-dashed border-[#1a1d1f] bg-[#f0f3f1] p-6">
                  <Text role={headerRole} class="text-lg font-semibold">
                    {isFiltered() ? "没有符合条件的衣物" : "衣橱暂无衣物"}
                  </Text>
                  <Text class="text-center text-[#454d52]">
                    {isFiltered() ? "换个关键词或清除筛选" : "从第一件衣物开始整理"}
                  </Text>
                  {!isFiltered() ? (
                    <Action label="录入第一件衣物" onPress={() => editing.set(true)} primary />
                  ) : null}
                </View>
              ) : null}
              {list()?.items.length ? (
                <List
                  each={list()?.items ?? []}
                  numColumns={2}
                  estimatedItemSize={220}
                  viewport="parent"
                  contentClass="gap-4"
                  keyExtractor={(item) => item.id}
                  onPrefetch={({ first, last }) => {
                    const items = list()?.items ?? [];
                    for (let index = first; index <= last && index < items.length; index += 1) {
                      const imageId = items[index]?.imageId;
                      if (imageId)
                        void props.lifecycleApi.image(imageId, lifetime.signal).catch(() => {});
                    }
                  }}
                >
                  {(item) => (
                    <WardrobeCard
                      api={props.lifecycleApi}
                      item={item}
                      scenes={scenes() ?? []}
                      disabled={busy()}
                      onAccountChange={props.onAccountChange}
                      onPress={() => open(item().id)}
                    />
                  )}
                </List>
              ) : null}
              {list()?.nextCursor ? (
                <Action
                  label="加载更多"
                  onPress={() => refresh(list()?.nextCursor)}
                  disabled={busy()}
                />
              ) : null}
            </View>
          )}
        </View>
      ) : null}
      <Each of={Array.of(editingItem()).filter((item) => item !== null)} key={(item) => item.id}>
        {(item) => (
          <ItemEditor
            item={item()}
            clearanceId={historyRecord()}
            api={props.lifecycleApi}
            initialPreviews={privatePhotos()}
            exitRequest={itemEditExit()}
            onBusy={itemEditBusy.set}
            onExit={finishItemEditor}
            onContinue={resumeItemEditor}
            onAccountChange={props.onAccountChange}
          />
        )}
      </Each>
      {lifecycle() === "history" ? (
        <ClearanceHistoryScreen
          api={props.lifecycleApi}
          onAccountChange={props.onAccountChange}
          onMutation={lifecycleBusy.set}
          onBack={closeLifecycle}
          onOpen={(entry) => void open(entry.itemId, true, entry.id)}
          scope={historyScope()}
          onScopeChange={historyScope.set}
          mutationPending={lifecycleBusy()}
        />
      ) : lifecycle() ? (
        <LifecycleDialog title="确认衣物操作" busy={lifecycleBusy()} onClose={closeLifecycle}>
          <ItemActionPanel
            api={props.lifecycleApi}
            onAccountChange={props.onAccountChange}
            onMutation={lifecycleBusy.set}
            id={itemId()}
            action={lifecycle() === "delete" ? "delete" : "clear"}
            onBack={closeLifecycle}
            onDone={() => open("")}
          />
        </LifecycleDialog>
      ) : null}
    </>
  );
}
