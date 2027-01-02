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
const canvasSize = 560;
const initialPositions = [
  { x: 50, y: 18 },
  { x: 50, y: 48 },
  { x: 50, y: 76 },
] as const;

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
  const drag = useRef<{ id: string; dx: number; dy: number } | null>(null);
  useEffect(() => setName(outfit?.name ?? ""), [outfit?.name]);
  useEffect(() => {
    void api<{ items: Item[] }>("/items?limit=200")
      .then(({ items: loaded }) => {
        setItems(loaded);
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
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "读取衣橱失败"));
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
      const index = current.length;
      const position = initialPositions[index % initialPositions.length] ?? initialPositions[0];
      return [...current, { ...item, x: position.x, y: position.y, scale: 1, z: index }];
    });
    setSelectedId(item.id);
  }
  function updateLayer(id: string, patch: Partial<Layer>) {
    setLayers((current) =>
      current.map((layer) => (layer.id === id ? { ...layer, ...patch } : layer)),
    );
  }
  function onPointerDown(event: React.PointerEvent, layer: Layer) {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      id: layer.id,
      dx: event.clientX - rect.left - (layer.x / 100) * rect.width,
      dy: event.clientY - rect.top - (layer.y / 100) * rect.height,
    };
    setSelectedId(layer.id);
  }
  function onPointerMove(event: React.PointerEvent) {
    if (!drag.current) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.max(
      8,
      Math.min(92, ((event.clientX - rect.left - drag.current.dx) / rect.width) * 100),
    );
    const y = Math.max(
      8,
      Math.min(92, ((event.clientY - rect.top - drag.current.dy) / rect.height) * 100),
    );
    updateLayer(drag.current.id, { x, y });
  }
  function onPointerUp() {
    drag.current = null;
  }
  function shuffle() {
    const picked = ["top", "bottom", "shoes"]
      .map((kind, index) => {
        const options = items.filter((item) => item.category === kind);
        const item = options[Math.floor(Math.random() * options.length)];
        return item ? { ...item, ...initialPositions[index], scale: 1, z: index } : null;
      })
      .filter(Boolean) as Layer[];
    setLayers(picked);
    setSelectedId(picked[0]?.id ?? null);
  }
  async function synthesizeCover(current: Layer[]) {
    const images = await Promise.all(
      current
        .filter((item) => item.imageId)
        .map(async (item) => {
          try {
            const image = new Image();
            image.src = assetUrl(item.imageId!);
            await image.decode();
            return { item, image };
          } catch {
            return null;
          }
        }),
    );
    if (!images.length) return outfit?.imageId ?? null;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = canvasSize;
    const context = canvas.getContext("2d");
    if (!context) return outfit?.imageId ?? null;
    context.fillStyle = "#fbf4e5";
    context.fillRect(0, 0, canvasSize, canvasSize);
    for (const entry of images.sort((a, b) => a!.item.z - b!.item.z)) {
      if (!entry) continue;
      const { item, image } = entry;
      const size = 210 * item.scale;
      context.drawImage(
        image,
        (item.x / 100) * canvasSize - size / 2,
        (item.y / 100) * canvasSize - size / 2,
        size,
        size,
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
            itemIds: layers
              .slice()
              .sort((a, b) => a.z - b.z)
              .map((item) => item.id),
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
                  onPointerDown={(event) => onPointerDown(event, layer)}
                  aria-label={layer.name}
                >
                  {layer.imageId ? (
                    <img src={assetUrl(layer.imageId)} alt={layer.name} draggable={false} />
                  ) : (
                    <span>{layer.name}</span>
                  )}
                </button>
              ))}
            {!layers.length ? (
              <p className="paper-doll-canvas-empty">从右侧衣橱点击衣物加入画布</p>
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
                    updateLayer(selected.id, { scale: Math.max(0.5, selected.scale - 0.1) })
                  }
                >
                  −
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    updateLayer(selected.id, { scale: Math.min(2, selected.scale + 0.1) })
                  }
                >
                  ＋
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => updateLayer(selected.id, { z: Math.max(0, selected.z - 1) })}
                >
                  下移
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    updateLayer(selected.id, { z: Math.max(...layers.map((item) => item.z)) + 1 })
                  }
                >
                  置顶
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
        <aside className="paper-doll-canvas-closet">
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
                onClick={() => addItem(item)}
              >
                {item.imageId ? <img src={assetUrl(item.imageId)} alt={item.name} /> : null}
                <span>{item.name}</span>
              </button>
            ))}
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
