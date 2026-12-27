import { MAX_SCENE_NAME_LENGTH } from "@palette/api/item-contracts";
import { Text, View } from "nsh";
import { Action, Field, headerRole } from "../ui.tsx";
import type { createItemScenes } from "./scenes.ts";

export function ItemSceneFields(props: {
  draft: ReturnType<typeof createItemScenes>;
  selected: string[];
  disabled: boolean;
}) {
  const draft = props.draft;
  const unavailable = () => props.disabled || draft.loading();
  return (
    <View class="gap-3">
      <Text role={headerRole} class="text-lg font-semibold">
        场景
      </Text>
      {draft.readError() ? (
        <View class="gap-2">
          <Text role="alert">{draft.readError()}</Text>
          {!draft.uncertain() ? (
            <Action
              label="重新读取场景"
              disabled={unavailable()}
              onPress={() => void draft.read()}
            />
          ) : null}
        </View>
      ) : null}
      {draft.loading() ? <Text accessibilityLiveRegion="polite">请稍候…</Text> : null}
      <View class="flex-row flex-wrap gap-2">
        <Each of={draft.catalog()?.scenes ?? []} key={(scene) => scene.id}>
          {(scene) => (
            <View style={{ maxWidth: "100%" }}>
              <Action
                label={scene().name}
                wrapLabel
                full={scene().name.length > 20}
                selected={props.selected.includes(scene().id)}
                primary={props.selected.includes(scene().id)}
                disabled={props.disabled || !!draft.uncertain()}
                onPress={() => draft.toggle(scene().id)}
              />
            </View>
          )}
        </Each>
      </View>
      {draft.notice() ? <Text accessibilityLiveRegion="polite">{draft.notice()}</Text> : null}
      {draft.error() ? <Text role="alert">{draft.error()}</Text> : null}
      {draft.open() ? (
        <View class="gap-2">
          <Field
            label="场景名称"
            testID="palette-input-scene-name"
            limit={MAX_SCENE_NAME_LENGTH}
            value={draft.name()}
            onChange={draft.name.set}
            disabled={props.disabled || !!draft.uncertain()}
            onSubmit={() => {
              if (!props.disabled && draft.canSubmit()) void draft.submit();
            }}
          />
          <View class="flex-row flex-wrap gap-2">
            <Action
              label={
                draft.creating() ? "请稍候…" : draft.uncertain() ? "核对创建结果" : "创建并选用"
              }
              disabled={props.disabled || !draft.canSubmit()}
              primary
              onPress={() => void draft.submit()}
            />
            <Action
              label="取消"
              disabled={props.disabled || !!draft.uncertain()}
              onPress={draft.cancelCreate}
            />
          </View>
        </View>
      ) : (
        <Action
          label="新增场景"
          disabled={props.disabled || !draft.canSubmit()}
          onPress={draft.showCreate}
        />
      )}
    </View>
  );
}
