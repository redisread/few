import { type Category, categories, categoryLabels } from "@few/api/garment-types";
import { mutationConflictCodes } from "@few/api/http";
import { effect, Scroll, signal, Text, View } from "nsh";
import { ApiError, type Client } from "../api.ts";
import { isWeb } from "../platform.ts";
import { Action, Feedback, Field } from "../ui.tsx";
import { type Detail, OutfitImage, type OwnerProps } from "./presentation.tsx";

type Item = Awaited<ReturnType<Client["list"]>>["items"][number];
type StudioItem = {
  key: string;
  item: Item;
  x: number;
  y: number;
  scale: number;
  z: number;
};
type Point = { clientX: number; clientY: number };
type Rect = { left: number; top: number; width: number; height: number };
type PointerTarget = {
  getBoundingClientRect?: () => Rect;
  parentElement?: PointerTarget | null;
};
type PointerLike = Point & {
  preventDefault?: () => void;
  stopPropagation?: () => void;
};
type PaperImage = {
  onload: (() => void) | null;
  onerror: (() => void) | null;
  naturalWidth?: number;
  naturalHeight?: number;
  src: string;
};
type PaperContext = {
  fillStyle: string;
  globalAlpha: number;
  fillRect: (x: number, y: number, width: number, height: number) => void;
  save: () => void;
  restore: () => void;
  translate: (x: number, y: number) => void;
  drawImage: (image: PaperImage, x: number, y: number, width: number, height: number) => void;
};
type PaperCanvas = {
  width: number;
  height: number;
  getContext: (kind: "2d") => PaperContext | null;
  toBlob: (callback: (blob: Blob | null) => void, type: string, quality: number) => void;
};
type PaperDocument = {
  createElement: (kind: "img" | "canvas") => PaperImage | PaperCanvas;
  querySelector: (selector: string) => PointerTarget | null;
};
type BrowserGlobals = {
  document?: PaperDocument;
  addEventListener: (type: string, listener: (event: Event) => void, options?: unknown) => void;
  removeEventListener: (type: string, listener: (event: Event) => void) => void;
};
const browserGlobals = globalThis as unknown as BrowserGlobals;
type InteractiveViewProps = Parameters<typeof View>[0] & {
  onPointerDown?: (event: unknown) => void;
};
const InteractiveView = View as unknown as (props: InteractiveViewProps) => ReturnType<typeof View>;

const minScale = 0.65;
const maxScale = 1.8;
const minCanvasX = 12;
const maxCanvasX = 88;
const minCanvasY = 12;
const maxCanvasY = 88;
const initialPositions = [
  { x: 50, y: 20 },
  { x: 50, y: 49 },
  { x: 50, y: 76 },
  { x: 24, y: 34 },
  { x: 76, y: 34 },
  { x: 24, y: 66 },
  { x: 76, y: 66 },
] as const;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function pointerPoint(value: unknown): Point | null {
  const point = value as Partial<Point> | null;
  if (!point || !Number.isFinite(point.clientX) || !Number.isFinite(point.clientY)) return null;
  return { clientX: point.clientX as number, clientY: point.clientY as number };
}

function rectFrom(value: unknown): Rect | null {
  const target = value as PointerTarget | null;
  const rect = target?.getBoundingClientRect?.();
  if (!rect?.width || !rect.height) return null;
  return rect;
}

function canvasRect(): Rect | null {
  if (!isWeb || !browserGlobals.document) return null;
  return rectFrom(browserGlobals.document.querySelector("[data-paper-doll-canvas]"));
}

function canvasPosition(point: Point, rect: Rect | null) {
  if (!rect) return { x: 50, y: 42 };
  return {
    x: clamp(((point.clientX - rect.left) / rect.width) * 100, minCanvasX, maxCanvasX),
    y: clamp(((point.clientY - rect.top) / rect.height) * 100, minCanvasY, maxCanvasY),
  };
}

function initialPosition(index: number) {
  return initialPositions[index % initialPositions.length] ?? initialPositions[0];
}

function isInsideRect(point: Point, rect: Rect) {
  return (
    point.clientX >= rect.left &&
    point.clientX <= rect.left + rect.width &&
    point.clientY >= rect.top &&
    point.clientY <= rect.top + rect.height
  );
}

function containSize(sourceWidth: number, sourceHeight: number, boxSize: number) {
  if (!sourceWidth || !sourceHeight) return { width: boxSize, height: boxSize };
  const ratio = Math.min(boxSize / sourceWidth, boxSize / sourceHeight);
  return { width: sourceWidth * ratio, height: sourceHeight * ratio };
}

function toStudioItem(item: Item, index: number): StudioItem {
  const position = initialPosition(index);
  return { key: item.id, item, ...position, scale: 1, z: index };
}

function loadedImage(blob: Blob, signal: AbortSignal): Promise<PaperImage> {
  return new Promise((resolve, reject) => {
    if (!browserGlobals.document) {
      reject(new Error("图片预览不可用"));
      return;
    }
    const image = browserGlobals.document.createElement("img") as PaperImage;
    const url = URL.createObjectURL(blob);
    const cleanup = () => {
      URL.revokeObjectURL(url);
      signal.removeEventListener("abort", abort);
    };
    const abort = () => {
      cleanup();
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    };
    image.onload = () => {
      cleanup();
      resolve(image);
    };
    image.onerror = () => {
      cleanup();
      reject(new Error("图片无法读取"));
    };
    signal.addEventListener("abort", abort, { once: true });
    image.src = url;
  });
}

async function synthesizeCover(
  api: Client,
  pieces: StudioItem[],
  signal: AbortSignal,
): Promise<string | null> {
  if (!isWeb || !browserGlobals.document || !pieces.some(({ item }) => item.imageId)) return null;
  const canvas = browserGlobals.document.createElement("canvas") as PaperCanvas;
  canvas.width = 900;
  canvas.height = 900;
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#faf9f4";
  context.fillRect(0, 0, canvas.width, canvas.height);

  const images = (
    await Promise.all(
      [...pieces]
        .sort((left, right) => left.z - right.z)
        .filter(({ item }) => item.imageId)
        .map(async (piece) => {
          const imageId = piece.item.imageId;
          if (!imageId) return null;
          try {
            const image = await loadedImage(await api.image(imageId, signal), signal);
            return { piece, image };
          } catch (cause) {
            if (signal.aborted) throw cause;
            return null;
          }
        }),
    )
  ).filter((entry): entry is { piece: StudioItem; image: PaperImage } => entry !== null);
  if (!images.length) return null;

  for (const { piece, image } of images) {
    const boxSize = 220 * piece.scale;
    const { width, height } = containSize(
      image.naturalWidth ?? 0,
      image.naturalHeight ?? 0,
      boxSize,
    );
    context.save();
    context.translate((piece.x / 100) * canvas.width, (piece.y / 100) * canvas.height);
    context.globalAlpha = 0.96;
    context.drawImage(image, -width / 2, -height / 2, width, height);
    context.restore();
  }

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.86),
  );
  if (!blob) return null;
  const assetId = await api.allocateAsset(signal);
  await api.uploadAsset(assetId, new Uint8Array(await blob.arrayBuffer()), signal, "image/jpeg");
  return assetId;
}

export function OutfitStudio(
  props: OwnerProps & {
    outfit?: Detail | null;
    onDone: (id: string) => void;
    onBack: () => void;
    onAdvancedEdit?: (outfit: Detail | null) => void;
  },
) {
  const original = props.outfit ?? null;
  const items = signal<Item[]>([]);
  const canvasItems = signal<StudioItem[]>(
    (original?.items ?? []).map((item, index) => toStudioItem(item, index)),
  );
  const selectedKey = signal<string | null>(original?.items[0]?.id ?? null);
  const name = signal(original?.name ?? "");
  const revision = signal<number | null>(original?.revision ?? null);
  const mode = signal<"canvas" | "closet">("canvas");
  const busy = signal(false);
  const error = signal("");
  const loaded = signal(false);
  const lifetime = new AbortController();

  effect(() => {
    return () => lifetime.abort();
  });

  effect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const all: Item[] = [];
        let cursor: string | null = null;
        let firstRevision: number | null = null;
        do {
          const result = await props.api.list(cursor, controller.signal, { limit: 60 });
          if (controller.signal.aborted) return;
          firstRevision ??= result.revision;
          all.push(...result.items);
          cursor = result.nextCursor;
        } while (cursor);
        const byId = new Map(all.map((item) => [item.id, item]));
        for (const item of original?.items ?? []) {
          if (!byId.has(item.id)) byId.set(item.id, item);
        }
        const merged = Array.from(byId.values());
        items.set(merged);
        if (original === null && firstRevision !== null) revision.set(firstRevision);
        if (original) {
          canvasItems.set(original.items.map((item, index) => toStudioItem(item, index)));
          selectedKey.set(original.items[0]?.id ?? null);
        }
        loaded.set(true);
      } catch (cause) {
        if (!controller.signal.aborted) {
          error.set(cause instanceof Error ? cause.message : "读取衣橱失败");
        }
      }
    })();
    return () => controller.abort();
  });

  const selected = () => canvasItems().find(({ key }) => key === selectedKey()) ?? null;
  const orderedItems = () => [...canvasItems()].sort((left, right) => left.z - right.z);
  const itemsByCategory = (category: Category) =>
    items().filter((item) => item.category === category);

  function addItem(item: Item, position?: { x: number; y: number }) {
    const existing = canvasItems().find((piece) => piece.item.id === item.id);
    if (existing) {
      selectedKey.set(existing.key);
      return existing;
    }
    const fallback = initialPosition(canvasItems().length);
    const piece: StudioItem = {
      key: item.id,
      item,
      x: position?.x ?? fallback.x,
      y: position?.y ?? fallback.y,
      scale: 1,
      z: canvasItems().reduce((highest, current) => Math.max(highest, current.z), -1) + 1,
    };
    canvasItems.update((current) => [...current, piece]);
    selectedKey.set(piece.key);
    return piece;
  }

  function addItemFromPress(item: Item) {
    if (!busy()) addItem(item);
  }

  function updatePiece(key: string, update: (piece: StudioItem) => StudioItem) {
    canvasItems.update((current) =>
      current.map((piece) => (piece.key === key ? update(piece) : piece)),
    );
  }

  function beginDrag(key: string, event: unknown, followPointer = false) {
    if (!isWeb || busy()) return;
    const point = pointerPoint(event);
    if (!point) return;
    const source = canvasItems().find((piece) => piece.key === key);
    if (!source) return;
    selectedKey.set(key);
    (event as PointerLike).preventDefault?.();
    const rect = canvasRect();
    const startX = source.x;
    const startY = source.y;
    const move = (nextEvent: Event) => {
      const next = pointerPoint(nextEvent);
      if (!next) return;
      const currentRect = canvasRect() ?? rect;
      if (followPointer) {
        if (!currentRect || !isInsideRect(next, currentRect)) return;
        const position = canvasPosition(next, currentRect);
        updatePiece(key, (piece) => ({ ...piece, x: position.x, y: position.y }));
        return;
      }
      const width = currentRect?.width || 320;
      const height = currentRect?.height || 420;
      updatePiece(key, (piece) => ({
        ...piece,
        x: clamp(startX + ((next.clientX - point.clientX) / width) * 100, minCanvasX, maxCanvasX),
        y: clamp(startY + ((next.clientY - point.clientY) / height) * 100, minCanvasY, maxCanvasY),
      }));
    };
    const end = () => {
      browserGlobals.removeEventListener("pointermove", move);
      browserGlobals.removeEventListener("pointerup", end);
      browserGlobals.removeEventListener("pointercancel", end);
    };
    browserGlobals.addEventListener("pointermove", move);
    browserGlobals.addEventListener("pointerup", end, { once: true });
    browserGlobals.addEventListener("pointercancel", end, { once: true });
  }

  function beginPaletteDrag(item: Item, event: unknown) {
    if (busy()) return;
    const point = pointerPoint(event);
    const rect = canvasRect();
    const piece = addItem(item, point && rect ? canvasPosition(point, rect) : undefined);
    if (point) beginDrag(piece.key, event, true);
  }

  function beginScaleDrag(key: string, event: unknown) {
    if (!isWeb || busy()) return;
    const point = pointerPoint(event);
    const source = canvasItems().find((piece) => piece.key === key);
    const rect = canvasRect();
    if (!point || !source || !rect) return;
    const centerX = rect.left + (source.x / 100) * rect.width;
    const centerY = rect.top + (source.y / 100) * rect.height;
    const startDistance = Math.max(1, Math.hypot(point.clientX - centerX, point.clientY - centerY));
    (event as PointerLike).preventDefault?.();
    (event as PointerLike).stopPropagation?.();
    const move = (nextEvent: Event) => {
      const next = pointerPoint(nextEvent);
      if (!next) return;
      const distance = Math.hypot(next.clientX - centerX, next.clientY - centerY);
      updatePiece(key, (piece) => ({
        ...piece,
        scale:
          Math.round(clamp(source.scale * (distance / startDistance), minScale, maxScale) * 100) /
          100,
      }));
    };
    const end = () => {
      browserGlobals.removeEventListener("pointermove", move);
      browserGlobals.removeEventListener("pointerup", end);
      browserGlobals.removeEventListener("pointercancel", end);
    };
    browserGlobals.addEventListener("pointermove", move);
    browserGlobals.addEventListener("pointerup", end, { once: true });
    browserGlobals.addEventListener("pointercancel", end, { once: true });
    selectedKey.set(key);
  }

  function removeSelected() {
    const key = selectedKey();
    if (!key) return;
    canvasItems.update((current) => current.filter((piece) => piece.key !== key));
    selectedKey.set(null);
  }

  function clearCanvas() {
    canvasItems.set([]);
    selectedKey.set(null);
  }

  function scaleSelected(delta: number) {
    const key = selectedKey();
    if (!key) return;
    updatePiece(key, (piece) => ({
      ...piece,
      scale: Math.round(clamp(piece.scale + delta, minScale, maxScale) * 100) / 100,
    }));
  }

  function resetScale() {
    const key = selectedKey();
    if (key) updatePiece(key, (piece) => ({ ...piece, scale: 1 }));
  }

  function moveLayer(direction: "front" | "back" | "up" | "down") {
    const key = selectedKey();
    if (!key) return;
    const sorted = orderedItems();
    const index = sorted.findIndex((piece) => piece.key === key);
    if (index < 0) return;
    const nextIndex =
      direction === "front"
        ? sorted.length - 1
        : direction === "back"
          ? 0
          : clamp(index + (direction === "up" ? 1 : -1), 0, sorted.length - 1);
    const [piece] = sorted.splice(index, 1);
    sorted.splice(nextIndex, 0, piece);
    canvasItems.set(sorted.map((entry, order) => ({ ...entry, z: order })));
  }

  function shuffle() {
    const current = canvasItems();
    if (!current.length) {
      const picked = (["top", "bottom", "shoes"] as Category[])
        .map((category, index) => {
          const options = itemsByCategory(category);
          const item = options[Math.floor(Math.random() * options.length)];
          return item ? toStudioItem(item, index) : null;
        })
        .filter((piece): piece is StudioItem => piece !== null);
      canvasItems.set(picked.map((piece, index) => ({ ...piece, z: index })));
      selectedKey.set(picked[0]?.key ?? null);
      return;
    }

    const next = current.map((piece) => {
      const choices = itemsByCategory(piece.item.category).filter(
        (item) => item.id !== piece.item.id,
      );
      const item = choices[Math.floor(Math.random() * choices.length)] ?? piece.item;
      const position = initialPosition(Math.floor(Math.random() * initialPositions.length));
      return {
        ...piece,
        item,
        key: item.id,
        x: position.x,
        y: position.y,
        scale: Math.round((0.85 + Math.random() * 0.3) * 100) / 100,
      };
    });
    const unique = new Map(next.map((piece) => [piece.key, piece]));
    canvasItems.set(Array.from(unique.values()).map((piece, index) => ({ ...piece, z: index })));
    selectedKey.set(canvasItems()[0]?.key ?? null);
  }

  async function save() {
    const itemIds = orderedItems().map(({ item }) => item.id);
    if (!itemIds.length) {
      error.set("至少加入一件衣物");
      return;
    }
    busy.set(true);
    error.set("");
    const saveAbort = new AbortController();
    const saveSignal = AbortSignal.any([saveAbort.signal, lifetime.signal]);
    try {
      const expectedRevision = revision() ?? (await props.api.bootstrap(saveSignal)).revision;
      let imageId = original?.imageId ?? null;
      try {
        const regenerated = await synthesizeCover(props.api, orderedItems(), saveSignal);
        if (regenerated) imageId = regenerated;
      } catch {
        // Keep the existing cover when a browser cannot regenerate it.
      }
      const saved = await props.api.saveOutfit(
        original?.id ?? null,
        expectedRevision,
        {
          name: name().trim() || "纸娃娃搭配",
          itemIds,
          imageId,
        },
        saveSignal,
      );
      props.onDone(saved.id);
    } catch (cause) {
      if (saveSignal.aborted) return;
      if (cause instanceof ApiError && cause.code === mutationConflictCodes.revision) {
        error.set("衣橱已更新，已保留你的拼贴，请返回后重新读取再保存");
      } else {
        error.set(cause instanceof Error ? cause.message : "保存搭配失败，请重试");
      }
    } finally {
      saveAbort.abort();
      busy.set(false);
    }
  }

  const ItemImage = ({ item }: { item: Item }) =>
    item.imageId ? (
      <OutfitImage
        api={props.api}
        onAccountChange={props.onAccountChange}
        id={item.imageId}
        label={item.name}
        thumbnail
      />
    ) : (
      <View class="h-20 w-full items-center justify-center rounded-xl bg-[#edf3f8]">
        <Text class="px-1 text-center text-xs">暂无图片</Text>
      </View>
    );

  return (
    <View class="gap-4">
      <View class="flex-row flex-wrap items-start justify-between gap-3">
        <View class="min-w-0 flex-1">
          <Text class="text-2xl font-semibold">
            {original ? "编辑纸娃娃穿搭" : "纸娃娃自由拼贴工作台"}
          </Text>
          <Text class="text-sm text-[#687179]">点击或拖入衣物，拖动画布中的单品自由排版</Text>
        </View>
        <View class="flex-row flex-wrap gap-2">
          <Action label="返回" onPress={props.onBack} disabled={busy()} />
          {props.onAdvancedEdit ? (
            <Action
              label="高级表单编辑"
              onPress={() => props.onAdvancedEdit?.(original)}
              disabled={busy()}
            />
          ) : null}
          <View class="flex-row flex-wrap gap-2">
            <Action label="画布" onPress={() => mode.set("canvas")} primary={mode() === "canvas"} />
            <Action label="衣橱" onPress={() => mode.set("closet")} primary={mode() === "closet"} />
          </View>
        </View>
      </View>
      <Field
        label="穿搭名称（留空默认「纸娃娃搭配」）"
        value={name()}
        onChange={name.set}
        limit={100}
        disabled={busy()}
      />
      {error() ? <Feedback variant="error">{error()}</Feedback> : null}
      {!loaded() ? <Text accessibilityLiveRegion="polite">正在读取衣橱…</Text> : null}

      {mode() === "canvas" ? (
        <>
          <View
            class="relative h-[300px] min-h-[280px] w-full overflow-hidden rounded-[18px] border-2 border-[#1a1d1f] bg-[#faf9f4]"
            data-paper-doll-canvas="true"
            style={
              {
                height: 300,
                minHeight: 280,
                touchAction: "none",
              } as unknown as Parameters<typeof View>[0]["style"]
            }
          >
            <Text class="absolute left-3 top-3 text-xs text-[#687179]">
              {canvasItems().length
                ? `${canvasItems().length} 件单品`
                : "点击衣橱中的衣物，或将其拖到这里"}
            </Text>
            {orderedItems().map((piece) => (
              <InteractiveView
                class={`absolute w-[104px] overflow-hidden rounded-2xl border-2 bg-white p-1 ${selectedKey() === piece.key ? "border-[#128a76] shadow-lg" : "border-transparent"}`}
                style={{
                  left: `${piece.x}%`,
                  top: `${piece.y}%`,
                  zIndex: piece.z + 1,
                  transform: `translate(-50%, -50%) scale(${piece.scale})`,
                  transformOrigin: "center",
                }}
                onPress={() => selectedKey.set(piece.key)}
                onPointerDown={(event) => beginDrag(piece.key, event)}
              >
                <ItemImage item={piece.item} />
                <Text class="truncate px-1 py-1 text-center text-xs">{piece.item.name}</Text>
                {selectedKey() === piece.key ? (
                  <InteractiveView
                    class="absolute -bottom-2 -right-2 h-7 w-7 items-center justify-center rounded-full border-2 border-[#128a76] bg-white"
                    onPointerDown={(event) => beginScaleDrag(piece.key, event)}
                  >
                    <Text class="text-[#128a76]">↘</Text>
                  </InteractiveView>
                ) : null}
              </InteractiveView>
            ))}
          </View>
          <View class="flex-row flex-wrap gap-2">
            <Action label="缩小" onPress={() => scaleSelected(-0.1)} disabled={!selected()} />
            <Action label="放大" onPress={() => scaleSelected(0.1)} disabled={!selected()} />
            <Action label="重置比例" onPress={resetScale} disabled={!selected()} />
            <Action label="移到最前" onPress={() => moveLayer("front")} disabled={!selected()} />
            <Action label="上移一层" onPress={() => moveLayer("up")} disabled={!selected()} />
            <Action label="下移一层" onPress={() => moveLayer("down")} disabled={!selected()} />
            <Action label="移到最后" onPress={() => moveLayer("back")} disabled={!selected()} />
            <Action label="移除选中" onPress={removeSelected} disabled={!selected()} />
            <Action label="清空画布" onPress={clearCanvas} disabled={!canvasItems().length} />
          </View>
          {selected() ? (
            <Text class="text-sm text-[#454d52]">
              已选中「{selected()?.item.name}」，比例 {Math.round((selected()?.scale ?? 1) * 100)}%
            </Text>
          ) : null}
          <View class="gap-3">
            <Text class="font-semibold">衣橱单品</Text>
            {categories.map((category) => {
              const categoryItems = itemsByCategory(category);
              if (!categoryItems.length) return null;
              return (
                <View class="gap-2">
                  <Text class="text-sm font-semibold text-[#454d52]">
                    {categoryLabels[category]}
                  </Text>
                  <Scroll horizontal class="w-full" contentInset={{ right: 24 }}>
                    <View class="flex-row gap-2 pr-6">
                      {categoryItems.map((item) => (
                        <InteractiveView
                          class={`w-24 shrink-0 gap-1 rounded-xl p-1 ${canvasItems().some((piece) => piece.item.id === item.id) ? "bg-[#ddf2ec]" : "bg-white"}`}
                          onPress={() => addItemFromPress(item)}
                          onPointerDown={(event) => beginPaletteDrag(item, event)}
                        >
                          <ItemImage item={item} />
                          <Text class="truncate px-1 text-xs">{item.name}</Text>
                        </InteractiveView>
                      ))}
                    </View>
                  </Scroll>
                </View>
              );
            })}
          </View>
        </>
      ) : (
        <Scroll class="max-h-[32rem]" contentInset={{ bottom: 16 }}>
          <View class="grid grid-cols-2 gap-2">
            {items().map((item) => (
              <InteractiveView
                class={`gap-1 rounded-xl p-1 ${canvasItems().some((piece) => piece.item.id === item.id) ? "bg-[#ddf2ec]" : "bg-white"}`}
                onPress={() => addItemFromPress(item)}
                onPointerDown={(event) => beginPaletteDrag(item, event)}
              >
                <ItemImage item={item} />
                <Text class="px-1 text-xs">{item.name}</Text>
                <Text class="px-1 text-[11px] text-[#687179]">{categoryLabels[item.category]}</Text>
              </InteractiveView>
            ))}
          </View>
        </Scroll>
      )}
      <View class="flex-row flex-wrap items-center gap-2 pb-4">
        <Action label="Shuffle 随机混搭" onPress={shuffle} disabled={busy() || !loaded()} />
        <Action
          label={busy() ? "保存中…" : original ? "保存修改" : "保存穿搭"}
          primary
          onPress={save}
          disabled={busy() || !loaded()}
        />
      </View>
    </View>
  );
}
