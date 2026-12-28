import { type AccessibilityRole, signal, Text, View, type ViewRef } from "nsh";
import { Input } from "nsh/base";
import { isWeb } from "./platform.ts";

// NSH maps its native header role to heading semantics on the Web.
export const headerRole: AccessibilityRole = "header";

export const displayFont =
  'ui-rounded, "SF Pro Rounded", "Yuanti SC", "YouYuan", "PingFang SC", sans-serif';
const focusColor = "#128a76";

type TextActionProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

export function BrandMark() {
  return (
    <View
      accessibilityLabel="Palette 衣谱"
      class="h-11 w-11 rotate-[-6deg] items-center justify-center rounded-[14px] border-2 border-[#1a1d1f] bg-[#bfe9dc]"
    >
      <Text class="text-xl font-bold text-[#0c6d5d]" style={{ fontFamily: displayFont }}>
        衣
      </Text>
    </View>
  );
}

export function Brand() {
  return (
    <View class="flex-row items-center gap-3">
      <BrandMark />
      <View class="flex-row items-baseline gap-1">
        <Text
          class="text-[25px] font-extrabold tracking-[-0.04em] text-[#1a1d1f]"
          style={{ fontFamily: displayFont }}
        >
          Palette
        </Text>
        <Text class="text-xl font-bold text-[#1a1d1f]" style={{ fontFamily: displayFont }}>
          衣谱
        </Text>
      </View>
    </View>
  );
}

export function TextAction(props: TextActionProps) {
  return (
    <View
      role="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: props.disabled ?? false }}
      hitSlop={8}
      onPress={() => {
        if (!props.disabled) props.onPress();
      }}
      class="min-h-11 items-center justify-center rounded-full px-3 py-2 active:bg-[#ddf2ec]"
      style={{ opacity: props.disabled ? 0.5 : 1 }}
    >
      <Text class="font-semibold text-[#0c6d5d] underline underline-offset-2">{props.label}</Text>
    </View>
  );
}

export function Surface(props: {
  children: Parameters<typeof View>[0]["children"];
  class?: string;
}) {
  return (
    <View class={`relative ${props.class ?? ""}`}>
      <View class="absolute inset-0 translate-x-[3px] translate-y-[3px] rounded-[14px] bg-[#1a1d1f]" />
      <View
        class={`relative rounded-[14px] border-2 border-[#1a1d1f] bg-white ${props.class ?? ""}`}
      >
        {props.children}
      </View>
    </View>
  );
}

export function Feedback(props: {
  children: Parameters<typeof Text>[0]["children"];
  variant: "error" | "success";
}) {
  const error = props.variant === "error";
  return (
    <View
      role={error ? "alert" : "status"}
      accessibilityLiveRegion="polite"
      class={
        error
          ? "rounded-lg border-2 border-[#b4402f] bg-[#fbe8e4] px-3 py-2"
          : "rounded-lg border-2 border-[#0c6d5d] bg-[#ddf2ec] px-3 py-2"
      }
    >
      <Text class={error ? "text-[#a43125]" : "text-[#0c6d5d]"}>{props.children}</Text>
    </View>
  );
}

export function Action(props: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  selected?: boolean;
  expanded?: boolean;
  wrapLabel?: boolean;
  full?: boolean;
  pill?: boolean;
  viewRef?: (view: ViewRef) => void;
}) {
  const focused = signal(false);
  const shape = props.pill || props.primary || props.selected ? "rounded-full" : "rounded-xl";
  return (
    <View class={props.full ? "relative w-full" : "relative"}>
      <View class={`absolute inset-0 translate-x-[3px] translate-y-[3px] ${shape} bg-[#1a1d1f]`} />
      <View
        role="button"
        ref={props.viewRef}
        accessibilityLabel={props.accessibilityLabel ?? props.label}
        accessibilityState={{
          disabled: props.disabled ?? false,
          pressed: props.selected,
          expanded: props.expanded,
        }}
        onPress={() => {
          if (!props.disabled) props.onPress();
        }}
        class={`${props.full ? "w-full" : ""} relative min-h-12 items-center justify-center border-2 px-4 py-3 ${shape} active:translate-x-[2px] active:translate-y-[2px] ${
          props.primary ? "border-[#1a1d1f] bg-[#128a76]" : "border-[#1a1d1f] bg-white"
        }`}
        onFocus={() => focused.set(true)}
        onBlur={() => focused.set(false)}
        style={{
          opacity: props.disabled ? 0.5 : 1,
          maxWidth: props.wrapLabel ? "100%" : undefined,
          borderColor: focused() ? focusColor : "#1a1d1f",
        }}
      >
        <Text
          class={`${props.primary ? "font-bold text-white" : "font-bold text-[#1a1d1f]"} ${props.wrapLabel ? "min-w-0 max-w-full" : ""}`}
          style={
            props.wrapLabel
              ? { numberOfLines: 2, textOverflow: "ellipsis-middle", maxWidth: "100%" }
              : undefined
          }
        >
          {props.label}
        </Text>
      </View>
    </View>
  );
}

export function Field(props: {
  label: string;
  testID?: string;
  value: string;
  onChange: (value: string) => void;
  kind?: "email" | "password";
  newPassword?: boolean;
  disabled?: boolean;
  required?: boolean;
  error?: string;
  inputRef?: (input: ViewRef) => void;
  limit?: number;
  multiline?: boolean;
  onSubmit?: () => void;
  trailing?: TextActionProps;
}) {
  const focused = signal(false);
  let inputRef: ViewRef | null = null;
  return (
    <View class="gap-2">
      <View class="flex-row items-center justify-between gap-2">
        <Text class="font-medium text-[#1a1d1f]">
          {props.label}
          {props.required ? " *" : ""}
        </Text>
        {props.trailing ? <TextAction {...props.trailing} /> : null}
      </View>
      <Input
        ref={(input) => {
          inputRef = input;
          props.inputRef?.(input);
        }}
        accessibilityLabel={props.label}
        accessibilityState={{ invalid: Boolean(props.error) }}
        testID={props.testID ?? (props.kind ? `palette-input-${props.kind}` : undefined)}
        value={props.value}
        onChange={(e) => props.onChange(e.value)}
        onSubmit={props.onSubmit}
        returnKeyType={props.onSubmit ? "go" : undefined}
        readonly={props.disabled}
        masked={props.kind === "password"}
        keyboardType={props.kind === "email" ? "email-address" : "default"}
        autoCapitalize={props.kind ? "none" : "sentences"}
        autoCorrect={!props.kind}
        autoComplete={
          props.kind === "email"
            ? "email"
            : props.kind === "password"
              ? props.newPassword
                ? isWeb
                  ? "new-password"
                  : "off"
                : "current-password"
              : "off"
        }
        maxLength={props.limit}
        multiline={props.multiline}
        class="min-h-12 rounded-[10px] border-2 bg-[#fafbf9] px-3 text-base text-[#1a1d1f]"
        onFocus={() => {
          focused.set(true);
          setTimeout(() => inputRef?.reveal({ vertical: "nearest" }), 50);
        }}
        onBlur={() => focused.set(false)}
        style={{
          borderColor: focused()
            ? props.error
              ? "#b4402f"
              : focusColor
            : props.error
              ? "#b4402f"
              : "#1a1d1f",
        }}
      />
      {props.error ? (
        <Text role="alert" class="text-sm text-[#a43125]">
          {props.error}
        </Text>
      ) : null}
    </View>
  );
}
