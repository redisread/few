import { effect, Image, signal, Text, View } from "nsh";
import { Slider } from "nsh/base";
import { LifecycleDialog } from "../lifecycle/dialog.tsx";
import { type CropSettings, defaultCrop, landscapeAspect } from "../photo-crop.ts";
import { photoRenderer } from "../platform.ts";
import { Action, Feedback, headerRole } from "../ui.tsx";

const ratios = [
  { label: "原比例", value: 0 },
  { label: "1:1", value: 1 },
  { label: "3:4", value: 0.75 },
  { label: "4:3", value: landscapeAspect },
] as const;

const controls = [
  { key: "zoom", label: "放大", min: 1, max: 3, step: 0.05 },
  { key: "x", label: "水平位置", min: 0, max: 100, step: 1 },
  { key: "y", label: "垂直位置", min: 0, max: 100, step: 1 },
] as const;

export type CropDraft = {
  source: Blob;
  previewUrl?: string;
  settings: CropSettings;
  apply: (jpeg: Blob, settings: CropSettings) => Promise<void>;
};

export function PhotoCropDialog(props: { draft: CropDraft; onClose: () => void }) {
  const initial = props.draft.settings;
  const suppliedPreview = props.draft.previewUrl;
  const originalUrl = suppliedPreview ?? URL.createObjectURL(props.draft.source);
  const settings = signal(initial);
  function isUnchanged(crop: CropSettings) {
    return (
      crop.turns === initial.turns &&
      crop.aspect === initial.aspect &&
      crop.zoom === initial.zoom &&
      ((crop.aspect === 0 && crop.zoom === 1) || (crop.x === initial.x && crop.y === initial.y))
    );
  }
  const preview = signal<{ crop: CropSettings; jpeg: Blob; url: string } | null>(null);
  const failure = signal<CropSettings | null>(null);
  const applying = signal(false);
  const applyError = signal(false);
  let url: string | undefined;
  let renderQueue = Promise.resolve();
  let render: ReturnType<typeof photoRenderer> | undefined;

  effect(() => {
    const crop = settings();
    if (isUnchanged(crop)) return;
    let disposed = false;
    const timer = setTimeout(() => {
      renderQueue = renderQueue.then(async () => {
        if (disposed) return;
        try {
          render ??= photoRenderer(props.draft.source);
          const jpeg = await render(crop);
          if (disposed) return;
          const next = URL.createObjectURL(jpeg);
          if (url) URL.revokeObjectURL(url);
          url = next;
          preview.set({ crop, jpeg, url: next });
        } catch {
          if (!disposed) failure.set(crop);
        }
      });
    }, 120);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  });
  effect(() => () => {
    if (url) URL.revokeObjectURL(url);
    if (!suppliedPreview) URL.revokeObjectURL(originalUrl);
  });

  function update(patch: Partial<CropSettings>) {
    applyError.set(false);
    settings.update((current) => ({ ...current, ...patch }));
  }

  async function apply() {
    if (applying()) return;
    if (isUnchanged(settings())) {
      props.onClose();
      return;
    }
    const current = preview();
    if (!current || current.crop !== settings()) return;

    applying.set(true);
    applyError.set(false);
    try {
      await props.draft.apply(current.jpeg, current.crop);
      props.onClose();
    } catch {
      applyError.set(true);
    } finally {
      applying.set(false);
    }
  }

  const ready = () => isUnchanged(settings()) || preview()?.crop === settings();
  const previewUrl = () => (isUnchanged(settings()) ? originalUrl : preview()?.url);
  return (
    <LifecycleDialog role="dialog" title="裁剪与旋转" busy={applying()} onClose={props.onClose}>
      <Text role={headerRole} class="pt-4 text-xl font-semibold">
        裁剪与旋转
      </Text>
      <View class="h-48 rounded-xl bg-[#f0f3f1]">
        {previewUrl() ? (
          <Image
            role="image"
            accessibilityLabel="裁剪预览"
            src={previewUrl() ?? ""}
            class="h-full w-full"
            style={{ objectFit: "contain" }}
          />
        ) : null}
      </View>
      {!ready() && failure() !== settings() ? <Text>请稍候…</Text> : null}
      {failure() === settings() ? (
        <View class="gap-2">
          <Feedback variant="error">生成预览失败，请重试</Feedback>
          <Action label="重试预览" onPress={() => update({})} />
        </View>
      ) : null}
      <Text class="font-medium">画面比例</Text>
      <View class="flex-row flex-wrap gap-2">
        {ratios.map(({ label, value }) => (
          <Action
            label={label}
            primary={settings().aspect === value}
            selected={settings().aspect === value}
            disabled={applying()}
            onPress={() => update({ aspect: value })}
          />
        ))}
      </View>
      {controls.map(({ key, label, min, max, step }) => (
        <View class="gap-1">
          <Text>
            {label} {key === "zoom" ? `${settings()[key].toFixed(2)}×` : `${settings()[key]}%`}
          </Text>
          <Slider
            class="w-full px-3"
            accessibilityLabel={label}
            value={settings()[key]}
            min={min}
            max={max}
            step={step}
            disabled={applying()}
            trackClass="h-10 justify-center"
            indicatorClass="h-1.5 rounded-full bg-[#1a1d1f]"
            rangeClass="h-full rounded-full bg-[#1a1d1f]"
            thumbClass="size-5 rounded-full border border-[#1a1d1f] bg-white"
            onChange={({ value }) => {
              if (typeof value === "number") update({ [key]: value });
            }}
          />
        </View>
      ))}
      {applyError() ? <Feedback variant="error">调整图片失败，请重试</Feedback> : null}
      <View class="flex-row flex-wrap gap-2">
        <Action
          label="旋转 90°"
          disabled={applying()}
          onPress={() => update({ turns: (settings().turns + 1) % 4 })}
        />
        <Action label="重置调整" disabled={applying()} onPress={() => update(defaultCrop)} />
        <Action label="取消裁剪" disabled={applying()} onPress={props.onClose} />
        <Action label="应用调整" primary disabled={applying() || !ready()} onPress={apply} />
      </View>
    </LifecycleDialog>
  );
}
