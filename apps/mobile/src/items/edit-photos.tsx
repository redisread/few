import { detectImageMime } from "@few/api/background-removal";
import { effect, Image, Picker, signal, Text, View } from "nsh";
import type { Client } from "../api.ts";
import { type CropSettings, defaultCrop } from "../photo-crop.ts";
import { capturePhoto, isWeb, renderPhoto } from "../platform.ts";
import { Action, headerRole } from "../ui.tsx";
import { MAX_PHOTO_BYTES, MAX_PHOTOS, type UploadPhoto, uploadPhotos } from "../upload.ts";

import { type CropDraft, PhotoCropDialog } from "./photo-crop-dialog.tsx";

type Photo = {
  key: string;
  existingId?: string;
  unavailable?: boolean;
  draft?: UploadPhoto;
  source?: Blob;
  url?: string;
  crop: CropSettings;
};

export function photoPreview(photo: Photo, existing: { id: string; url: string }[]) {
  if (photo.unavailable) return undefined;
  return photo.url ?? existing.find(({ id }) => id === photo.existingId)?.url;
}

export function createEditPhotos(
  api: Client,
  initialIds: string[],
  abort: AbortSignal,
  onBusy: (value: boolean) => void,
  onError: (cause: unknown, fallback: string) => void,
) {
  const existingPhotos = (ids: string[]): Photo[] =>
    ids.map((id) => ({ existingId: id, key: id, crop: defaultCrop }));
  const photos = signal(existingPhotos(initialIds));
  const original = signal(initialIds);
  const photoCrop = signal<CropDraft | null>(null);
  const previews = new Set<string>();

  function release(url: string | undefined) {
    if (url && previews.delete(url)) URL.revokeObjectURL(url);
  }
  effect(() => () => {
    for (const url of previews) URL.revokeObjectURL(url);
  });

  async function prepare(photo: Photo, source: Blob, crop: CropSettings, rendered: Blob) {
    const bytes = new Uint8Array(await rendered.arrayBuffer());
    abort.throwIfAborted();
    if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) throw Error("图片最大 8 MB，请换一张");
    const contentType = detectImageMime(bytes);
    const url = URL.createObjectURL(rendered);
    previews.add(url);
    return { ...photo, source, url, crop, draft: { key: photo.key, bytes, contentType } };
  }

  async function add(camera: boolean, replacing?: Photo) {
    const room = replacing ? 1 : MAX_PHOTOS - photos().length;
    if (!room) return;
    onBusy(true);
    try {
      const files = camera
        ? await capturePhoto()
        : (
            await Picker.pickImages({
              multiple: room > 1,
              limit: room,
              maxDimension: 2048,
              quality: 0.9,
            })
          ).map((entry) => entry.file);
      abort.throwIfAborted();
      if (files.length > room) throw Error("最多保留 5 张图片，请减少选择数量");
      for (const file of files) {
        const photo = await prepare(
          { key: crypto.randomUUID(), crop: defaultCrop },
          file,
          defaultCrop,
          await renderPhoto(file, defaultCrop, { removeBackground: true }),
        );
        if (replacing) {
          release(replacing.url);
          photos.update((current) =>
            current.map((entry) => (entry.key === replacing.key ? photo : entry)),
          );
        } else {
          photos.update((current) => [...current, photo]);
        }
      }
    } catch (cause) {
      onError(cause, camera ? "无法拍照，请检查权限" : "读取图片失败，请重试");
    } finally {
      if (!abort.aborted) onBusy(false);
    }
  }

  async function sourceFor(photo: Photo) {
    const source =
      photo.source ?? (photo.existingId ? await api.image(photo.existingId, abort) : null);
    abort.throwIfAborted();
    if (!source) throw Error("读取原图失败，请重试");
    return source;
  }

  async function applyPhoto(photo: Photo, source: Blob, crop: CropSettings, jpeg: Blob) {
    const next = await prepare(photo, source, crop, jpeg);
    release(photo.url);
    photos.update((current) => current.map((entry) => (entry.key === photo.key ? next : entry)));
  }

  function closeCrop() {
    photoCrop.set(null);
    onBusy(false);
  }

  async function openCrop(photo: Photo) {
    onBusy(true);
    try {
      const source = await sourceFor(photo);
      photoCrop.set({
        source,
        previewUrl: photo.url,
        settings: photo.crop,
        apply: (jpeg, crop) => applyPhoto(photo, source, crop, jpeg),
      });
    } catch (cause) {
      onError(cause, "读取原图失败，请重试");
      if (!abort.aborted) onBusy(false);
    }
  }

  async function transform(photo: Photo, rotate: boolean) {
    onBusy(true);
    try {
      const source = await sourceFor(photo);
      const crop: CropSettings = rotate
        ? { ...photo.crop, turns: (photo.crop.turns + 1) % 4 }
        : { ...photo.crop, aspect: photo.crop.aspect === 1 ? 0 : 1 };
      await applyPhoto(photo, source, crop, await renderPhoto(source, crop));
    } catch (cause) {
      onError(cause, "调整图片失败，请重试");
    } finally {
      if (!abort.aborted) onBusy(false);
    }
  }

  function remove(photo: Photo) {
    release(photo.url);
    photos.update((current) => current.filter((entry) => entry.key !== photo.key));
  }

  function setCover(photo: Photo) {
    photos.update((current) => [photo, ...current.filter((entry) => entry.key !== photo.key)]);
  }

  function matches(ids: string[]) {
    const current = photos();
    return (
      current.length === ids.length &&
      current.every((photo, index) => !photo.draft && photo.existingId === ids[index])
    );
  }

  function changed() {
    return !matches(original());
  }

  function rebase(ids: string[], adopt: boolean) {
    if (adopt) {
      for (const photo of photos()) release(photo.url);
      photos.set(existingPhotos(ids));
    }
    original.set(ids);
  }

  function updateUpload(key: string, patch: Partial<Pick<UploadPhoto, "slot" | "ready">>) {
    photos.update((current) =>
      current.map((photo) =>
        photo.key === key && photo.draft
          ? { ...photo, draft: { ...photo.draft, ...patch } }
          : photo,
      ),
    );
  }

  async function uploadedIds() {
    const current = photos();
    const drafts = current.flatMap((photo) => (photo.draft ? [photo.draft] : []));
    const uploaded = await uploadPhotos(api, drafts, updateUpload, abort);
    const ids = new Map(drafts.map((draft, index) => [draft.key, uploaded[index]]));
    return current.map((photo) => {
      const id = photo.draft ? ids.get(photo.key) : photo.existingId;
      if (!id) throw Error("图片上传未完成，请重试");
      return id;
    });
  }

  const hasUnavailable = () => photos().some((photo) => photo.unavailable);

  async function recheckAssets() {
    for (const photo of photos()) {
      const id = photo.draft ? photo.draft.ready : photo.existingId;
      if (!id) continue;
      const unavailable = !(await api.hasAsset(id, abort));
      abort.throwIfAborted();
      if (photo.draft) {
        if (unavailable) updateUpload(photo.key, { slot: undefined, ready: undefined });
      } else if ((photo.unavailable ?? false) !== unavailable) {
        photos.update((current) =>
          current.map((entry) => (entry.key === photo.key ? { ...entry, unavailable } : entry)),
        );
      }
    }
  }

  return {
    photos,
    photoCrop,
    openCrop,
    closeCrop,
    add,
    transform,
    remove,
    setCover,
    matches,
    changed,
    rebase,
    uploadedIds,
    hasUnavailable,
    recheckAssets,
  };
}

export function EditPhotos(props: {
  draft: ReturnType<typeof createEditPhotos>;
  initialPreviews: { id: string; url: string }[];
  disabled: boolean;
}) {
  const photos = props.draft.photos;
  const photoCrop = () => {
    const draft = props.draft.photoCrop();
    return draft ? [draft] : [];
  };
  const preview = (photo: Photo) => photoPreview(photo, props.initialPreviews);

  return (
    <View class="gap-3 rounded-[14px] border border-[#e4e8e4] bg-white p-4">
      <Each of={photoCrop()} key={(draft) => draft}>
        {(draft) => <PhotoCropDialog draft={draft()} onClose={props.draft.closeCrop} />}
      </Each>
      <Text role={headerRole} class="text-lg font-semibold">
        图片 {photos().length}/{MAX_PHOTOS}
      </Text>
      {photos().length ? <Text>第一张为主图。</Text> : null}
      <Each of={photos()} key={(photo) => photo.key}>
        {(photo, index) => (
          <View class="gap-2">
            {photo().unavailable ? (
              <Text role="alert">图片 {index() + 1} 已不可用，请移除或重新选图。</Text>
            ) : preview(photo()) ? (
              <Image
                role="image"
                src={preview(photo()) ?? ""}
                accessibilityLabel={`衣物图片 ${index() + 1}`}
                class="h-48 w-full"
                style={{ objectFit: "contain" }}
              />
            ) : (
              <Text>图片 {index() + 1} 暂无预览。</Text>
            )}
            <View class="flex-row flex-wrap gap-2">
              {photo().unavailable ? (
                <Action
                  label={`从相册替换图片 ${index() + 1}`}
                  disabled={props.disabled}
                  onPress={() => props.draft.add(false, photo())}
                />
              ) : (
                <>
                  <Action
                    label={`旋转图片 ${index() + 1}`}
                    disabled={props.disabled}
                    onPress={() => props.draft.transform(photo(), true)}
                  />
                  <Action
                    label={
                      photo().crop.aspect === 1
                        ? `恢复图片 ${index() + 1} 原比例`
                        : `方形裁剪图片 ${index() + 1}`
                    }
                    disabled={props.disabled}
                    onPress={() => props.draft.transform(photo(), false)}
                  />
                  <Action
                    label={`裁剪图片 ${index() + 1}`}
                    disabled={props.disabled}
                    onPress={() => props.draft.openCrop(photo())}
                  />
                  {index() > 0 ? (
                    <Action
                      label={`将图片 ${index() + 1} 设为主图`}
                      disabled={props.disabled}
                      onPress={() => props.draft.setCover(photo())}
                    />
                  ) : null}
                </>
              )}
              <Action
                label={`移除图片 ${index() + 1}`}
                disabled={props.disabled}
                onPress={() => props.draft.remove(photo())}
              />
            </View>
          </View>
        )}
      </Each>
      <View class="flex-row flex-wrap gap-2">
        <Action
          label="从相册选图"
          disabled={props.disabled || photos().length >= MAX_PHOTOS}
          onPress={() => props.draft.add(false)}
        />
        {!isWeb ? (
          <Action
            label="拍照"
            disabled={props.disabled || photos().length >= MAX_PHOTOS}
            onPress={() => props.draft.add(true)}
          />
        ) : null}
      </View>
    </View>
  );
}
