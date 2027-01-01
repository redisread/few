import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../../components/ui/button";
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

export function PaperDollStudio({ revision }: { revision: number }) {
  const href = useCollectionHref();
  const navigate = useNavigate();
  const [items, setItems] = useState<Item[]>([]);
  const [selected, setSelected] = useState<Partial<Record<Track, Item>>>({});
  const [mode, setMode] = useState<"rails" | "closet">("rails");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const railRefs = useRef<Partial<Record<Track, HTMLDivElement | null>>>({});
  useEffect(() => {
    void api<{ items: Item[] }>("/items?limit=60")
      .then(({ items: next }) => {
        setItems(next.filter((item) => tracks.some((track) => track.id === item.category)));
        setSelected(
          Object.fromEntries(
            tracks.map((track) => [track.id, next.find((item) => item.category === track.id)]),
          ),
        );
      })
      .catch((cause) => setError(cause instanceof Error ? cause.message : "读取衣橱失败"));
  }, []);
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
    if (!selectedItems.length) return;
    setSaving(true);
    setError("");
    try {
      const result = await api<{ id: string }>("/outfits", {
        method: "POST",
        body: JSON.stringify({
          revision,
          outfit: {
            name: "纸娃娃搭配",
            itemIds: selectedItems.map((item) => item.id),
            imageId: null,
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
          <h1>纸娃娃穿搭组合台</h1>
          <p>选择三层衣物，左右滑动换一套组合</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" asChild>
            <Link to={href("/outfits")}>返回</Link>
          </Button>
          <Button variant="outline" onClick={() => setMode(mode === "rails" ? "closet" : "rails")}>
            {mode === "rails" ? "衣橱速选" : "组合轨道"}
          </Button>
        </div>
      </header>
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
          {saving ? "保存中…" : "保存穿搭"}
        </Button>
      </footer>
    </section>
  );
}
