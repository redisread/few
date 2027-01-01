import type { OutfitDetail } from "@few/api/outfit-contracts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../../components/ui/button";
import { Input } from "../../components/ui/input";
import { api } from "../../lib/http";
import { useCollectionHref } from "../../navigation/collection-navigation";

type Item = {
  id: string;
  name: string;
  category: "top" | "bottom" | "shoes";
  imageId: string | null;
};
const tracks = [
  { id: "top", label: "上装 / 外套" },
  { id: "bottom", label: "下装" },
  { id: "shoes", label: "鞋履" },
] as const;
type Track = (typeof tracks)[number]["id"];
const trackSet = new Set<string>(tracks.map((track) => track.id));

function isTrackItem(item: { category: string }): item is Item {
  return trackSet.has(item.category);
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
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Partial<Record<Track, Item>>>({});
  const [name, setName] = useState(outfit?.name ?? "");
  const [mode, setMode] = useState<"rails" | "closet">("rails");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const railRefs = useRef<Partial<Record<Track, HTMLDivElement | null>>>({});
  const preservedItemIds = useMemo(
    () =>
      (outfit?.items ?? []).filter((item) => !trackSet.has(item.category)).map((item) => item.id),
    [outfit],
  );
  useEffect(() => {
    setName(outfit?.name ?? "");
  }, [outfit?.name]);
  useEffect(() => {
    void api<{ items: Item[] }>("/items?limit=60")
      .then(({ items: next }) => {
        const loaded = next.filter(isTrackItem);
        const existingTrackItems: Item[] = [];
        for (const item of outfit?.items ?? []) {
          if (isTrackItem(item)) existingTrackItems.push(item);
        }
        const byId = new Map(loaded.map((item) => [item.id, item]));
        for (const item of existingTrackItems) {
          if (!byId.has(item.id)) byId.set(item.id, item);
        }
        const merged = Array.from(byId.values());
        setItems(merged);
        setSelected(
          Object.fromEntries(
            tracks.map((track) => {
              const fromOutfit = outfit
                ? existingTrackItems.find((item) => item.category === track.id)
                : undefined;
              const picked = outfit
                ? fromOutfit
                : merged.find((item) => item.category === track.id);
              return [track.id, picked];
            }),
          ),
        );
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "读取衣橱失败"));
  }, [outfit]);
  const selectedItems = useMemo(
    () => tracks.map((track) => selected[track.id]).filter(Boolean) as Item[],
    [selected],
  );
  useEffect(() => {
    for (const item of selectedItems) {
      const rail = railRefs.current[item.category];
      rail?.querySelector<HTMLButtonElement>(`[data-item-id="${item.id}"]`)?.scrollIntoView({
        inline: "center",
        block: "nearest",
        behavior: "smooth",
      });
    }
  }, [selectedItems]);
  const choose = (item: Item) => setSelected((current) => ({ ...current, [item.category]: item }));
  const shuffle = () => {
    setSelected((current) => ({
      ...current,
      ...Object.fromEntries(
        tracks.map((track) => {
          const choices = items.filter((item) => item.category === track.id);
          return [track.id, choices[Math.floor(Math.random() * choices.length)]];
        }),
      ),
    }));
  };
  const save = async () => {
    const itemIds = [...selectedItems.map((item) => item.id), ...preservedItemIds];
    if (!itemIds.length) return;
    setSaving(true);
    setError("");
    try {
      const result = await api<{ id: string }>(outfit ? `/outfits/${outfit.id}` : "/outfits", {
        method: outfit ? "PATCH" : "POST",
        body: JSON.stringify({
          revision,
          outfit: {
            name: name.trim() || "纸娃娃搭配",
            itemIds,
            imageId: outfit?.imageId ?? null,
          },
        }),
      });
      navigate(href(`/outfits/${result.id}`));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存搭配失败");
    } finally {
      setSaving(false);
    }
  };
  return (
    <section className="paper-doll-studio" aria-label="纸娃娃穿搭组合台">
      <header className="paper-doll-studio-head">
        <div>
          <h1>{outfit ? "编辑穿搭" : "纸娃娃穿搭组合台"}</h1>
          <p>选择三层衣物，左右滑动换一套组合</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to={href(outfit ? `/outfits/${outfit.id}/edit` : "/outfits/new")}>
              高级表单编辑
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setMode(mode === "rails" ? "closet" : "rails")}
          >
            {mode === "rails" ? "衣橱速选" : "组合轨道"}
          </Button>
        </div>
      </header>
      <div className="px-1">
        <Input
          aria-label="穿搭名称"
          placeholder="纸娃娃搭配"
          maxLength={100}
          value={name}
          disabled={saving}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      {error ? <p role="alert">{error}</p> : null}
      {mode === "rails" ? (
        <div className="paper-doll-rails">
          {tracks.map((track) => (
            <div
              className="paper-doll-rail"
              key={track.id}
              ref={(node) => {
                railRefs.current[track.id] = node;
              }}
            >
              <div className="paper-doll-rail-track">
                {items
                  .filter((item) => item.category === track.id)
                  .map((item) => (
                    <button
                      type="button"
                      className={selected[track.id]?.id === item.id ? "is-selected" : ""}
                      key={item.id}
                      data-item-id={item.id}
                      onClick={() => choose(item)}
                      aria-label={item.name}
                    >
                      {item.imageId ? (
                        <img src={`/api/assets/${item.imageId}/content`} alt={item.name} />
                      ) : (
                        <span>暂无图片</span>
                      )}
                    </button>
                  ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="paper-doll-split">
          <div className="paper-doll-figure">
            {selectedItems.map((item) =>
              item.imageId ? (
                <img key={item.id} src={`/api/assets/${item.imageId}/content`} alt={item.name} />
              ) : null,
            )}
          </div>
          <div className="paper-doll-closet">
            {items.map((item) => (
              <button
                type="button"
                key={item.id}
                onClick={() => choose(item)}
                className={
                  selectedItems.some((chosen) => chosen.id === item.id) ? "is-selected" : ""
                }
              >
                {item.imageId ? (
                  <img src={`/api/assets/${item.imageId}/content`} alt={item.name} />
                ) : null}
                <span>{item.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      <footer className="paper-doll-actions">
        <Button variant="outline" onClick={shuffle}>
          Shuffle 随机混搭
        </Button>
        <Button onClick={save} disabled={saving}>
          {saving ? "保存中…" : outfit ? "保存修改" : "保存穿搭"}
        </Button>
      </footer>
    </section>
  );
}
