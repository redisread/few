import { categoryLabels, type GarmentTypeId, garmentTypes } from "@palette/api/garment-types";
import { itemInputSchema } from "@palette/api/item-input";
import { effect, Image, Picker, signal, Text, UrlScheme, untracked, View } from "nsh";
import { ApiError, type Client } from "./api.ts";
import { capturePhoto, isWeb, renderPhoto } from "./platform.ts";
import { Action, Field, headerRole } from "./ui.tsx";
import { MAX_PHOTOS, type UploadPhoto, uploadPhotos } from "./upload.ts";

type ItemList = Awaited<ReturnType<Client["list"]>>;
type Item = Awaited<ReturnType<Client["detail"]>>;
type Photo = UploadPhoto & { url: string; file: Blob; turns: number; square: boolean };

function deepLink() {
  return isWeb
    ? (/#item=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(
        UrlScheme.url() ?? "",
      )?.[1] ?? "")
    : "";
}

export function Wardrobe(props: { api: Client; onLogout: () => void }) {
  const list = signal<ItemList | null>(null);
  const detail = signal<Item | null>(null);
  const image = signal("");
  const itemId = signal(deepLink());
  const editing = signal(false);
  const confirmDiscard = signal(false);
  const showTypes = signal(false);
  const name = signal("");
  const type = signal<GarmentTypeId | null>(null);
  const photos = signal<Photo[]>([]);
  const busy = signal(false);
  const error = signal("");
  const saveUnknown = signal(false);
  const lifetime = new AbortController();
  const urls = new Set<string>();
  let read = new AbortController();

  function createUrl(blob: Blob) {
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return url;
  }
  function release(url: string) {
    if (urls.delete(url)) URL.revokeObjectURL(url);
  }

  function notify(cause: unknown, fallback: string) {
    if (lifetime.signal.aborted) return;
    if (cause instanceof ApiError && cause.status === 401) {
      props.onLogout();
      return;
    }
    error.set(cause instanceof ApiError ? cause.message : fallback);
  }

  async function refresh(cursor: string | null = null) {
    if (busy()) return;
    busy.set(true);
    error.set("");
    try {
      const result = await props.api.list(cursor, lifetime.signal);
      lifetime.signal.throwIfAborted();
      if (cursor) {
        const items = list()?.items ?? [];
        const seen = new Set(items.map((item) => item.id));
        list.set({
          ...result,
          items: [...items, ...result.items.filter((item) => !seen.has(item.id))],
        });
      } else list.set(result);
    } catch (cause) {
      notify(cause, "无法读取衣橱，请检查网络后重试");
    } finally {
      busy.set(false);
    }
  }

  async function open(id: string, updateAddress = true) {
    read.abort();
    read = new AbortController();
    const { signal } = read;
    release(image());
    image.set("");
    detail.set(null);
    itemId.set(id);
    error.set("");
    if (isWeb && updateAddress) UrlScheme.setUrl(id ? `#item=${id}` : "#");
    if (!id) return;
    try {
      const item = await props.api.detail(id, signal);
      signal.throwIfAborted();
      detail.set(item);
      if (item.imageIds[0]) {
        const blob = await props.api.image(item.imageIds[0], signal);
        signal.throwIfAborted();
        image.set(createUrl(blob));
      }
    } catch (cause) {
      if (!signal.aborted) notify(cause, "无法读取衣物或私有图片，可以重新加载");
    }
  }

  function resetDraft() {
    for (const photo of photos()) release(photo.url);
    photos.set([]);
    name.set("");
    type.set(null);
    saveUnknown.set(false);
    showTypes.set(false);
    confirmDiscard.set(false);
    editing.set(false);
  }

  function closeEditor() {
    if (name() || photos().length || type()) confirmDiscard.set(true);
    else resetDraft();
  }

  async function addPhotos(camera: boolean) {
    if (busy() || saveUnknown() || photos().length >= MAX_PHOTOS) return;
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
        const jpeg = await renderPhoto(file, 0, false);
        const bytes = new Uint8Array(await jpeg.arrayBuffer());
        lifetime.signal.throwIfAborted();
        photos.update((all) => [
          ...all,
          {
            file,
            turns: 0,
            square: false,
            bytes,
            url: createUrl(jpeg),
            key: crypto.randomUUID(),
          },
        ]);
      }
    } catch (cause) {
      notify(
        cause,
        camera ? "无法拍摄照片，请检查相机权限，或改用相册" : "无法读取图片，请选择另一张",
      );
    } finally {
      busy.set(false);
    }
  }

  async function editPhoto(photo: Photo, rotate: boolean) {
    if (busy() || saveUnknown() || photo.slot) return;
    busy.set(true);
    error.set("");
    try {
      const turns = rotate ? (photo.turns + 1) % 4 : photo.turns;
      const square = rotate ? photo.square : !photo.square;
      const jpeg = await renderPhoto(photo.file, turns, square);
      const bytes = new Uint8Array(await jpeg.arrayBuffer());
      lifetime.signal.throwIfAborted();
      release(photo.url);
      const url = createUrl(jpeg);
      photos.update((all) =>
        all.map((entry) =>
          entry.key === photo.key ? { ...entry, turns, square, bytes, url } : entry,
        ),
      );
    } catch (cause) {
      notify(cause, "无法调整图片，已保留原图");
    } finally {
      busy.set(false);
    }
  }

  async function save() {
    if (busy() || saveUnknown()) return;
    const input = itemInputSchema.safeParse({ name: name(), typeId: type() });
    if (!input.success) {
      error.set(!name().trim() ? "请填写衣物名称" : "请选择衣物类型");
      return;
    }
    busy.set(true);
    error.set("");
    let submitted = false;
    try {
      const revision = (await props.api.bootstrap(lifetime.signal)).revision;
      const imageIds = await uploadPhotos(
        props.api,
        photos(),
        (key, patch) => {
          photos.update((all) =>
            all.map((photo) => (photo.key === key ? { ...photo, ...patch } : photo)),
          );
        },
        lifetime.signal,
      );
      lifetime.signal.throwIfAborted();
      submitted = true;
      const result = await props.api.createItem(
        revision,
        { ...input.data, imageIds },
        lifetime.signal,
      );
      lifetime.signal.throwIfAborted();
      resetDraft();
      await open(result.id);
    } catch (cause) {
      if (submitted && (!(cause instanceof ApiError) || cause.status >= 500)) {
        saveUnknown.set(true);
        notify(cause, "保存结果未知。请返回衣橱核查，避免重复提交");
      } else {
        notify(cause, "操作中断，已确认上传的照片会保留，可重试保存");
      }
    } finally {
      busy.set(false);
    }
  }

  effect(() => {
    untracked(() => {
      void refresh();
      const id = itemId();
      if (id) void open(id, false);
    });
    return () => {
      lifetime.abort();
      read.abort();
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
    };
  });

  return (
    <View class="gap-5">
      <View class="flex-row items-center justify-between gap-3">
        <Text role={headerRole} class="text-2xl font-semibold text-[#263032]">
          我的衣橱
        </Text>
        <Action label="退出登录" onPress={props.onLogout} />
      </View>
      {error() ? (
        <Text role="alert" class="text-[#9A332D]">
          {error()}
        </Text>
      ) : null}
      {editing() ? (
        <View class="gap-4 rounded-2xl bg-[#FFFEF9] p-4">
          <Text role={headerRole} class="text-xl font-semibold">
            录入衣物
          </Text>
          <Field
            label="衣物名称"
            limit={100}
            value={name()}
            onChange={name.set}
            disabled={busy() || saveUnknown()}
          />
          <Action
            label={
              type()
                ? (garmentTypes.find(({ id }) => id === type())?.name ?? "衣物类型")
                : "选择衣物类型"
            }
            onPress={() => showTypes.update((value) => !value)}
            disabled={busy() || saveUnknown()}
          />
          {showTypes() ? (
            <View class="flex-row flex-wrap gap-2">
              <Each of={garmentTypes} key={(entry) => entry.id}>
                {(entry) => (
                  <Action
                    label={`${categoryLabels[entry().category]} · ${entry().name}`}
                    onPress={() => {
                      type.set(entry().id);
                      showTypes.set(false);
                    }}
                  />
                )}
              </Each>
            </View>
          ) : null}
          <View class="flex-row flex-wrap gap-2">
            <Action
              label="从相册选图"
              onPress={() => addPhotos(false)}
              disabled={busy() || saveUnknown() || photos().length >= MAX_PHOTOS}
            />
            {!isWeb ? (
              <Action
                label="拍照"
                onPress={() => addPhotos(true)}
                disabled={busy() || saveUnknown() || photos().length >= MAX_PHOTOS}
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
                    disabled={busy() || saveUnknown() || !!photo().slot}
                  />
                  <Action
                    label={photo().square ? "恢复原比例" : "裁成正方形"}
                    onPress={() => editPhoto(photo(), false)}
                    disabled={busy() || saveUnknown() || !!photo().slot}
                  />
                  <Action
                    label="移除图片"
                    onPress={() => {
                      release(photo().url);
                      photos.update((all) => all.filter(({ key }) => key !== photo().key));
                    }}
                    disabled={busy() || saveUnknown()}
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
                label="放弃草稿并返回"
                onPress={() => {
                  resetDraft();
                  void refresh();
                }}
              />
              <Action label="继续编辑" onPress={() => confirmDiscard.set(false)} />
            </View>
          ) : (
            <View class="flex-row flex-wrap gap-2">
              <Action
                label={busy() ? "处理中…" : "保存衣物"}
                onPress={save}
                disabled={busy() || saveUnknown()}
                primary
              />
              <Action label="返回衣橱" onPress={closeEditor} disabled={busy()} />
            </View>
          )}
        </View>
      ) : itemId() ? (
        <View class="gap-3 rounded-2xl bg-[#FFFEF9] p-4">
          <Action
            label="返回衣橱"
            onPress={() => {
              void open("");
              void refresh();
            }}
          />
          {detail() ? (
            <Text role={headerRole} class="text-xl font-semibold">
              {detail()?.name}
            </Text>
          ) : null}
          {image() ? (
            <Image
              role="image"
              src={image()}
              accessibilityLabel={detail()?.name}
              class="w-full h-64"
              style={{ objectFit: "contain" }}
            />
          ) : null}
          {error() ? <Action label="重新加载详情" onPress={() => open(itemId(), false)} /> : null}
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
            <Action label="刷新衣橱" onPress={() => refresh()} disabled={busy()} />
          </View>
          {!list() && busy() ? <Text accessibilityLiveRegion="polite">正在读取衣橱…</Text> : null}
          {list()?.items.length === 0 ? <Text>衣橱暂无衣物</Text> : null}
          <Each of={list()?.items} key={(item) => item.id}>
            {(item) => <Action label={item().name} onPress={() => open(item().id)} />}
          </Each>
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
  );
}
