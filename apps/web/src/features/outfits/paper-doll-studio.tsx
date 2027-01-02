import { garmentTypes } from "@few/api/garment-types";
import type { OutfitDetail } from "@few/api/outfit-contracts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { api } from "../../lib/http";
import { useCollectionHref } from "../../navigation/collection-navigation";
import { assetUrl, uploadImage } from "../media/upload-image";

type Item = {
  id: string;
  name: string;
  category: string;
  imageId: string | null;
};
type Layer = Item & { x: number; y: number; scale: number; z: number };
type DragState = { id: string; dx: number; dy: number; followPointer?: boolean };
type ScaleState = {
  id: string;
  centerX: number;
  centerY: number;
  startDistance: number;
  startScale: number;
};
const canvasSize = 560;
const minScale = 0.5;
const maxScale = 2;
const initialPositions = [
  { x: 50, y: 20 },
  { x: 50, y: 49 },
  { x: 50, y: 76 },
  { x: 24, y: 34 },
  { x: 76, y: 34 },
  { x: 24, y: 66 },
  { x: 76, y: 66 },
] as const;
const canvasMinOffset = 12;
const canvasMaxOffset = 88;

function normalizeLayers(layers: Layer[]) {
  return [...layers]
    .sort((left, right) => left.z - right.z)
    .map((layer, index) => ({ ...layer, z: index }));
}

function containSize(sourceWidth: number, sourceHeight: number, boxSize: number) {
  if (!sourceWidth || !sourceHeight) return { width: boxSize, height: boxSize };
  const ratio = Math.min(boxSize / sourceWidth, boxSize / sourceHeight);
  return { width: sourceWidth * ratio, height: sourceHeight * ratio };
}

function categoryLabel(category: string) {
  return garmentTypes.find((type) => type.category === category)?.category === category
    ? ((
        {
          top: "上装",
          bottom: "下装",
          onepiece: "连体",
          shoes: "鞋履",
          underwear: "内衣袜类",
          accessory: "配饰",
        } as Record<string, string>
      )[category] ?? category)
    : category;
}

export function PaperDollStudio({
  revision,
  outfit = null,
}: {
  revision: number;
  outfit?: OutfitDetail | null;
}) {
  const href = useCollectionHref();
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [layers, setLayers] = useState<Layer[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [category, setCategory] = useState("all");
  const [name, setName] = useState(outfit?.name ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const drag = useRef<DragState | null>(null);
  const scaleDrag = useRef<ScaleState | null>(null);
  useEffect(() => setName(outfit?.name ?? ""), [outfit?.name]);
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    async function loadItems() {
      try {
        const loaded: Item[] = [];
        let cursor: string | null = null;
        do {
          const query = new URLSearchParams({ limit: "60" });
          if (cursor) query.set("cursor", cursor);
          const page = await api<{ items: Item[]; nextCursor: string | null }>(`/items?${query}`, {
            signal: controller.signal,
          });
          loaded.push(...page.items);
          cursor = page.nextCursor;
        } while (cursor && active);
        if (!active) return;
        const byId = new Map(loaded.map((item) => [item.id, item]));
        for (const item of outfit?.items ?? []) byId.set(item.id, item);
        const merged = [...byId.values()];
        setItems(merged);
        const existing = (outfit?.items ?? []).map((item, index) => {
          const position = initialPositions[index % initialPositions.length] ?? initialPositions[0];
          return {
            id: item.id,
            name: item.name,
            category: item.category,
            imageId: item.imageId,
            x: position.x,
            y: position.y,
            scale: 1,
            z: index,
          };
        });
        setLayers(existing);
        setSelectedId(existing[0]?.id ?? null);
      } catch (cause) {
        if (cause instanceof DOMException && cause.name === "AbortError") return;
        if (active) setError(cause instanceof Error ? cause.message : "读取衣橱失败");
      }
    }
    void loadItems();
    return () => {
      active = false;
      controller.abort();
    };
  }, [outfit]);
  const visibleItems = useMemo(
    () => (category === "all" ? items : items.filter((item) => item.category === category)),
    [category, items],
  );
  const selected = layers.find((layer) => layer.id === selectedId) ?? null;
  function addItem(item: Item) {
    setLayers((current) => {
      const existing = current.find((layer) => layer.id === item.id);
      if (existing) return current;
      const ordered = normalizeLayers(current);
      const index = ordered.length;
      const position = initialPositions[index % initialPositions.length] ?? initialPositions[0];
      return [...ordered, { ...item, x: position.x, y: position.y, scale: 1, z: index }];
    });
    setSelectedId(item.id);
  }
  function updateLayer(id: string, patch: Partial<Layer>) {
    setLayers((current) =>
      current.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)),
    );
  }
  function beginCanvasDrag(event: React.PointerEvent, layer: Layer) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: layer.id,
      dx: event.clientX - rect.left - (layer.x / 100) * rect.width,
      dy: event.clientY - rect.top - (layer.y / 100) * rect.height,
    };
    scaleDrag.current = null;
    setSelectedId(layer.id);
  }
  function beginPaletteDrag(event: React.PointerEvent, item: Item) {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    addItem(item);
    drag.current = { id: item.id, dx: 0, dy: 0, followPointer: true };
    scaleDrag.current = null;
  }
  function beginScaleDrag(event: React.PointerEvent, layer: Layer) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    const centerX = rect.left + (layer.x / 100) * rect.width;
    const centerY = rect.top + (layer.y / 100) * rect.height;
    scaleDrag.current = {
      id: layer.id,
      centerX,
      centerY,
      startDistance: Math.max(1, Math.hypot(event.clientX - centerX, event.clientY - centerY)),
      startScale: layer.scale,
    };
    drag.current = null;
    setSelectedId(layer.id);
  }
  function onPointerMove(event: React.PointerEvent) {
    const scale = scaleDrag.current;
    if (scale) {
      const distance = Math.hypot(event.clientX - scale.centerX, event.clientY - scale.centerY);
      updateLayer(scale.id, {
        scale: Math.max(
          minScale,
          Math.min(maxScale, scale.startScale * (distance / scale.startDistance)),
        ),
      });
      return;
    }
    if (!drag.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const insideCanvas =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    if (drag.current.followPointer && !insideCanvas) return;
    const x = Math.max(
      canvasMinOffset,
      Math.min(canvasMaxOffset, ((event.clientX - rect.left - drag.current.dx) / rect.width) * 100),
    );
    const y = Math.max(
      canvasMinOffset,
      Math.min(canvasMaxOffset, ((event.clientY - rect.top - drag.current.dy) / rect.height) * 100),
    );
    updateLayer(drag.current.id, { x, y });
  }
  function onPointerUp() {
    drag.current = null;
    scaleDrag.current = null;
  }
  function reorderLayer(id: string, direction: "up" | "down" | "front" | "back") {
    const ordered = normalizeLayers(layers);
    const index = ordered.findIndex((layer) => layer.id === id);
    if (index < 0) return;
    const nextIndex =
      direction === "front"
        ? ordered.length - 1
        : direction === "back"
          ? 0
          : Math.max(0, Math.min(ordered.length - 1, index + (direction === "up" ? 1 : -1)));
    const [moved] = ordered.splice(index, 1);
    if (!moved) return;
    ordered.splice(nextIndex, 0, moved);
    setLayers(ordered.map((layer, layerIndex) => ({ ...layer, z: layerIndex })));
  }
  function shuffle() {
    const picked = ["top", "bottom", "shoes"]
      .map((kind, index) => {
        const options = items.filter((item) => item.category === kind);
        const item = options[Math.floor(Math.random() * options.length)];
        return item ? { ...item, ...initialPositions[index], scale: 1, z: index } : null;
      })
      .filter((layer): layer is Layer => layer !== null);
    setLayers(normalizeLayers(picked));
    setSelectedId(picked[0]?.id ?? null);
  }
  async function synthesizeCover(current: Layer[]) {
    const images = (
      await Promise.all(
        current
          .filter((item) => item.imageId)
          .map(async (item) => {
            const imageId = item.imageId;
            if (!imageId) return null;
            try {
              const image = new Image();
              image.src = assetUrl(imageId);
              await image.decode();
              return { item, image };
            } catch {
              return null;
            }
          }),
      )
    ).filter((entry): entry is { item: Layer; image: HTMLImageElement } => entry !== null);
    if (!images.length) return outfit?.imageId ?? null;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = canvasSize;
    const context = canvas.getContext("2d");
    if (!context) return outfit?.imageId ?? null;
    context.fillStyle = "#fbf4e5";
    context.fillRect(0, 0, canvasSize, canvasSize);
    for (const { item, image } of images.sort((a, b) => a.item.z - b.item.z)) {
      const boxSize = 210 * item.scale;
      const { width, height } = containSize(image.naturalWidth, image.naturalHeight, boxSize);
      context.drawImage(
        image,
        (item.x / 100) * canvasSize - width / 2,
        (item.y / 100) * canvasSize - height / 2,
        width,
        height,
      );
    }
    try {
      return await uploadImage(
        await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (blob) => (blob ? resolve(blob) : reject(new Error("封面合成失败"))),
            "image/png",
          ),
        ),
      );
    } catch {
      return outfit?.imageId ?? null;
    }
  }
  async function save() {
    if (!layers.length) return;
    setSaving(true);
    setError("");
    try {
      const imageId = await synthesizeCover(layers);
      const result = await api<{ id: string }>(outfit ? `/outfits/${outfit.id}` : "/outfits", {
        method: outfit ? "PATCH" : "POST",
        body: JSON.stringify({
          revision,
          outfit: {
            name: name.trim() || "纸娃娃搭配",
            itemIds: normalizeLayers(layers).map((item) => item.id),
            imageId,
          },
        }),
      });
      navigate(href(`/outfits/${result.id}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存搭配失败");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="paper-doll-studio paper-doll-canvas-studio" aria-label="纸娃娃自由画布">
      <header className="paper-doll-studio-head">
        <div>
          <h1>{outfit ? "编辑穿搭" : "纸娃娃拼贴工作台"}</h1>
          <p>点击或拖动衣物到画布，自由调整大小与层级</p>
        </div>
        <Button variant="outline" size="sm" asChild>
          <Link to={href(outfit ? `/outfits/${outfit.id}/edit` : "/outfits/new")}>
            高级表单编辑
          </Link>
        </Button>
      </header>
      <Input
        aria-label="穿搭名称"
        placeholder="纸娃娃搭配"
        maxLength={100}
        value={name}
        disabled={saving}
        onChange={(event) => setName(event.target.value)}
      />
      {error ? <p role="alert">{error}</p> : null}
      <div className="paper-doll-canvas-layout">
        <div className="paper-doll-canvas-column">
          <div
            ref={canvasRef}
            className="paper-doll-free-canvas"
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
          >
            {layers
              .slice()
              .sort((a, b) => a.z - b.z)
              .map((layer) => (
                <button
                  type="button"
                  key={layer.id}
                  className={`paper-doll-canvas-item ${selectedId === layer.id ? "is-selected" : ""}`}
                  style={{
                    left: `${layer.x}%`,
                    top: `${layer.y}%`,
                    zIndex: layer.z,
                    transform: `translate(-50%, -50%) scale(${layer.scale})`,
                  }}
                  onPointerDown={(event) => beginCanvasDrag(event, layer)}
                  onClick={() => setSelectedId(layer.id)}
                  aria-label={layer.name}
                >
                  {layer.imageId ? (
                    <img src={assetUrl(layer.imageId)} alt={layer.name} draggable={false} />
                  ) : (
                    <span>{layer.name}</span>
                  )}
                  {selectedId === layer.id ? (
                    <span
                      className="paper-doll-scale-handle"
                      role="slider"
                      tabIndex={0}
                      aria-label={`调整${layer.name}大小`}
                      aria-valuemin={minScale}
                      aria-valuemax={maxScale}
                      aria-valuenow={Math.round(layer.scale * 100) / 100}
                      onPointerDown={(event) => beginScaleDrag(event, layer)}
                    >
                      ↘
                    </span>
                  ) : null}
                </button>
              ))}
            {!layers.length ? (
              <p className="paper-doll-canvas-empty">点击衣橱中的衣物，或将其拖到这里</p>
            ) : null}
          </div>
          <div className="paper-doll-canvas-tools">
            {selected ? (
              <>
                <strong>{selected.name}</strong>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    updateLayer(selected.id, { scale: Math.max(minScale, selected.scale - 0.1) })
                  }
                >
                  缩小
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    updateLayer(selected.id, { scale: Math.min(maxScale, selected.scale + 0.1) })
                  }
                >
                  放大
                </Button>
                <Button size="sm" variant="outline" onClick={() => reorderLayer(selected.id, "up")}>
                  上移
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => reorderLayer(selected.id, "down")}
                >
                  下移
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => reorderLayer(selected.id, "front")}
                >
                  置顶
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => reorderLayer(selected.id, "back")}
                >
                  置底
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    setLayers((current) => current.filter((item) => item.id !== selected.id));
                    setSelectedId(null);
                  }}
                >
                  移除
                </Button>
              </>
            ) : (
              <span>选择画布衣物编辑</span>
            )}
          </div>
        </div>
        <aside
          className="paper-doll-canvas-closet"
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        >
          <div className="paper-doll-category-tabs">
            <button
              type="button"
              className={category === "all" ? "is-selected" : ""}
              onClick={() => setCategory("all")}
            >
              全部
            </button>
            {[...new Set(items.map((item) => item.category))].map((kind) => (
              <button
                type="button"
                key={kind}
                className={category === kind ? "is-selected" : ""}
                onClick={() => setCategory(kind)}
              >
                {categoryLabel(kind)}
              </button>
            ))}
          </div>
          <div className="paper-doll-item-grid">
            {visibleItems.map((item) => (
              <button
                type="button"
                key={item.id}
                className={layers.some((layer) => layer.id === item.id) ? "is-selected" : ""}
                onPointerDown={(event) => beginPaletteDrag(event, item)}
                onClick={() => addItem(item)}
              >
                {item.imageId ? (
                  <img src={assetUrl(item.imageId)} alt={item.name} draggable={false} />
                ) : (
                  <span className="paper-doll-item-placeholder">暂无图片</span>
                )}
                <span>{item.name}</span>
              </button>
            ))}
            {!visibleItems.length ? (
              <p className="paper-doll-closet-empty">衣橱暂无可用单品</p>
            ) : null}
          </div>
        </aside>
      </div>
      <footer className="paper-doll-actions">
        <Button variant="outline" onClick={shuffle}>
          Shuffle 随机混搭
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            setLayers([]);
            setSelectedId(null);
          }}
        >
          清空画布
        </Button>
        <Button onClick={save} disabled={saving}>
          {saving ? "保存中…" : outfit ? "保存修改" : "保存穿搭"}
        </Button>
      </footer>
    </section>
  );
}
