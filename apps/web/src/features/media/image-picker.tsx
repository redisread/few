import { Crop, ImagePlus, LoaderCircle, Star, X } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "../../components/ui/button";
import { ImageEditor } from "./image-editor";
import { processImage } from "./process-image";
import { assetUrl, uploadImage } from "./upload-image";
export function ImagePicker({
  value,
  onChange,
  onBusyChange,
  maxCount = 5,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  onBusyChange: (busy: boolean) => void;
  maxCount?: number;
}) {
  const inputId = useId();
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [failed, setFailed] = useState<File[]>([]);
  const [autoCutout, setAutoCutout] = useState(true);
  async function add(files: File[]) {
    if (files.length + value.length > maxCount) {
      setError(`最多添加${maxCount}张图片，请减少选择数量。`);
      return;
    }
    setBusy(true);
    onBusyChange(true);
    setError("");
    setFailed([]);
    const next = [...value];
    const failures: File[] = [];
    try {
      for (const file of files) {
        try {
          const blob = await processImage(file, { removeBackground: autoCutout });
          next.push(await uploadImage(blob));
          onChange([...next]);
        } catch (cause) {
          failures.push(file);
          setError(cause instanceof Error ? cause.message : "图片上传失败，请重试。");
        }
      }
    } finally {
      setFailed(failures);
      setBusy(false);
      onBusyChange(false);
    }
  }
  return (
    <section className="space-y-3" aria-label="衣物图片">
      {editing && (
        <ImageEditor
          id={editing}
          onCancel={() => {
            setEditing(null);
            onBusyChange(false);
          }}
          onSave={(id) => {
            onChange(value.map((image) => (image === editing ? id : image)));
            setEditing(null);
            onBusyChange(false);
          }}
        />
      )}
      <div className="flex flex-wrap justify-between items-center gap-2">
        <h2 className="text-sm font-medium">
          图片{" "}
          <span className="text-muted-foreground">
            {value.length}/{maxCount}
          </span>
        </h2>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground cursor-pointer select-none">
            <input
              type="checkbox"
              className="accent-primary"
              checked={autoCutout}
              disabled={busy}
              onChange={(event) => setAutoCutout(event.target.checked)}
            />
            自动抠图去底
          </label>
          <p className="text-xs text-muted-foreground">第一张为主图</p>
        </div>
      </div>
      <div className={`image-picker-grid ${value.length ? "" : "image-picker-empty"}`}>
        {value.map((id, index) => (
          <div key={id} className="image-picker-card">
            <img src={assetUrl(id)} alt={`衣物图片 ${index + 1}`} />
            <div className="image-picker-actions">
              <Button
                type="button"
                size="icon"
                variant="secondary"
                disabled={busy}
                aria-label={`调整图片 ${index + 1}`}
                onClick={() => {
                  setEditing(id);
                  onBusyChange(true);
                }}
              >
                <Crop />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="secondary"
                aria-label={`移除图片 ${index + 1}`}
                disabled={busy}
                onClick={() => onChange(value.filter((image) => image !== id))}
              >
                <X />
              </Button>
              {index > 0 && (
                <Button
                  type="button"
                  size="icon"
                  variant="secondary"
                  aria-label={`将图片 ${index + 1} 设为主图`}
                  disabled={busy}
                  onClick={() => onChange([id, ...value.filter((image) => image !== id)])}
                >
                  <Star />
                </Button>
              )}
            </div>
            {index === 0 && <span className="image-main-label">主图</span>}
          </div>
        ))}
        {value.length < maxCount && (
          <label htmlFor={inputId} className={`image-picker-add ${busy ? "opacity-50" : ""}`}>
            {busy ? <LoaderCircle className="animate-spin" /> : <ImagePlus />}
            <span>{busy ? "正在处理…" : "拍照 / 选择图片"}</span>
            <input
              id={inputId}
              className="sr-only"
              type="file"
              accept="image/*"
              multiple={maxCount > 1}
              disabled={busy}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                event.target.value = "";
                void add(files);
              }}
            />
          </label>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        支持 JPEG、PNG、WebP；默认自动去除纯色/浅色背景并保存透明底 PNG，关闭开关可保留原图。
      </p>
      {error && (
        <p role="alert" className="feedback-error">
          {error}
        </p>
      )}
      {failed.length > 0 && (
        <Button type="button" variant="outline" disabled={busy} onClick={() => add(failed)}>
          重试失败的图片
        </Button>
      )}
    </section>
  );
}
