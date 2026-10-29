import { RotateCw } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../../components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../../components/ui/dialog";
import { encodeCanvas } from "./process-image";
import { type CropSettings, renderCrop } from "./render-crop";
import { assetUrl, uploadImage } from "./upload-image";

const defaults: CropSettings = { turns: 0, aspect: null, zoom: 1, x: 50, y: 50 };
export function ImageEditor({
  id,
  onSave,
  onCancel,
}: {
  id: string;
  onSave: (id: string) => void;
  onCancel: () => void;
}) {
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [settings, setSettings] = useState(defaults);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let image: ImageBitmap | undefined;
    async function load() {
      try {
        const response = await fetch(assetUrl(id), { signal: controller.signal });
        if (!response.ok) throw new Error("图片加载失败，请关闭后重试。");
        image = await createImageBitmap(await response.blob());
        if (controller.signal.aborted) {
          image.close();
          return;
        }
        setBitmap(image);
      } catch (cause) {
        if (!controller.signal.aborted)
          setError(cause instanceof Error ? cause.message : "图片加载失败");
      }
    }
    void load();
    return () => {
      controller.abort();
      image?.close();
    };
  }, [id]);
  useEffect(() => {
    if (!bitmap) return;
    let disposed = false;
    let url: string | undefined;
    void encodeCanvas(renderCrop(bitmap, settings))
      .then((blob) => {
        if (!disposed) {
          url = URL.createObjectURL(blob);
          setPreview(url);
        }
      })
      .catch(() => {
        if (!disposed) setError("无法生成预览，请重试。");
      });
    return () => {
      disposed = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [bitmap, settings]);
  async function save() {
    if (!bitmap) return;
    setPending(true);
    setError("");
    try {
      const blob = await encodeCanvas(renderCrop(bitmap, settings));
      onSave(await uploadImage(blob));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "保存失败，请重试。");
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !pending) onCancel();
      }}
    >
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-auto">
        <DialogHeader>
          <DialogTitle>裁剪与旋转</DialogTitle>
          <DialogDescription>调整画面后保存，其他使用这张图片的衣物不受影响。</DialogDescription>
        </DialogHeader>
        <div className="image-editor-preview">
          {preview ? <img src={preview} alt="裁剪预览" /> : <p role="status">正在加载图片…</p>}
        </div>
        <div className="flex items-center justify-between gap-3">
          <label className="text-sm flex items-center gap-2">
            画面比例
            <select
              className="native-select"
              disabled={pending}
              value={settings.aspect ?? "original"}
              onChange={(event) =>
                setSettings({
                  ...settings,
                  aspect: event.target.value === "original" ? null : Number(event.target.value),
                })
              }
            >
              <option value="original">原始比例</option>
              <option value="1">正方形</option>
              <option value="0.75">竖版 3:4</option>
              <option value={4 / 3}>横版 4:3</option>
            </select>
          </label>
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => setSettings({ ...settings, turns: (settings.turns + 1) % 4 })}
          >
            <RotateCw />
            旋转90°
          </Button>
        </div>
        {(
          [
            { key: "zoom", label: "放大", min: 1, max: 3, step: 0.05 },
            { key: "x", label: "水平位置", min: 0, max: 100, step: 1 },
            { key: "y", label: "垂直位置", min: 0, max: 100, step: 1 },
          ] as const
        ).map((control) => (
          <label key={control.key} className="flex gap-4 items-center text-sm">
            {control.label}
            <input
              className="flex-1 accent-primary"
              type="range"
              min={control.min}
              max={control.max}
              step={control.step}
              value={settings[control.key]}
              disabled={pending}
              onChange={(event) =>
                setSettings({ ...settings, [control.key]: Number(event.target.value) })
              }
            />
          </label>
        ))}
        {error && (
          <p role="alert" className="feedback-error">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-3">
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => setSettings(defaults)}
          >
            重置调整
          </Button>
          <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
            取消
          </Button>
          <Button type="button" disabled={pending || !bitmap} onClick={save}>
            {pending ? "正在保存…" : "应用调整"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
