import { signal, Text, View } from "nsh";
import { ApiError } from "../api.ts";
import { type LifecycleOwner, lifecycleRequest } from "../lifecycle/request.ts";
import { Action, headerRole } from "../ui.tsx";
import type { Detail } from "./presentation.tsx";

export function OutfitTrashPanel(
  props: LifecycleOwner & { id: string; onCancel: () => void; onDone: () => void },
) {
  const preview = signal<Pick<Detail, "name" | "revision"> | null>(null);
  const missing = signal(false);
  const request = lifecycleRequest(props);
  const uncertain = "移入结果未确认，请重试";

  function load() {
    return request.run(
      async (abort) => {
        try {
          const { name, revision } = await props.api.outfit(props.id, abort);
          return { name, revision };
        } catch (cause) {
          if (cause instanceof ApiError && cause.status === 404) return null;
          throw cause;
        }
      },
      (outfit) => {
        preview.set(outfit);
        missing.set(outfit === null);
      },
      "读取穿搭失败，请重试",
    );
  }

  function submit() {
    const outfit = preview();
    if (!outfit) return;
    return request.run(
      async (abort) => {
        try {
          return await props.api.deleteOutfit(props.id, outfit.revision, abort);
        } catch (cause) {
          if (cause instanceof ApiError && cause.status === 409) {
            throw new ApiError(409, "衣橱已更新，请重新加载");
          }
          if (cause instanceof ApiError && cause.status >= 500) {
            throw new ApiError(cause.status, uncertain);
          }
          throw cause;
        }
      },
      props.onDone,
      uncertain,
      () => preview.set(null),
    );
  }

  request.start(() => void load());

  return (
    <View class="gap-3 rounded-[14px] border-2 border-[#1a1d1f] bg-white p-4">
      <Text role={headerRole} class="text-xl font-semibold">
        将这套穿搭移入回收站？
      </Text>
      <Text>成员衣物会留在衣橱。这套穿搭可从「我的」里的回收站恢复。</Text>
      {preview() ? <Text class="font-semibold">{preview()?.name}</Text> : null}
      {request.busy() ? <Text accessibilityLiveRegion="polite">请稍候…</Text> : null}
      {request.error() ? <Text role="alert">{request.error()}</Text> : null}
      {missing() ? (
        <Text role="alert">这套穿搭已无法打开，请到「我的」里的回收站核对。</Text>
      ) : null}
      {!preview() && !missing() && !request.busy() ? (
        <Action label="重新读取穿搭" onPress={load} />
      ) : null}
      <View class="flex-row flex-wrap gap-2">
        <Action
          label={missing() ? "返回穿搭列表" : "取消"}
          onPress={missing() ? props.onDone : props.onCancel}
          disabled={request.busy()}
        />
        <Action
          label="确认移入回收站"
          onPress={submit}
          disabled={!preview() || request.busy()}
          primary
        />
      </View>
    </View>
  );
}
