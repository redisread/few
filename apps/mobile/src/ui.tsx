import { type AccessibilityRole, signal, Text, View, type ViewRef } from "nsh";
import { Input } from "nsh/base";
import { isIOS, isWeb } from "./platform.ts";

// NSH maps its native header role to heading semantics on the Web.
export const headerRole: AccessibilityRole = "header";

export const displayFont =
  'ui-rounded, "SF Pro Rounded", "Yuanti SC", "YouYuan", "PingFang SC", sans-serif';
const focusColor = "#128a76";

const cardShadow = "0 4px 18px rgba(26, 29, 31, 0.06), 0 1px 3px rgba(26, 29, 31, 0.04)";
const primaryShadow = "0 4px 12px rgba(18, 138, 118, 0.28), 0 1px 3px rgba(18, 138, 118, 0.16)";
const secondaryShadow = "0 2px 8px rgba(26, 29, 31, 0.06), 0 1px 2px rgba(26, 29, 31, 0.04)";

type TextActionProps = {
  label: string;
  onPress: () => void;
  disabled?: boolean;
};

export type ActionVariant = "primary" | "secondary" | "ghost" | "danger";

export function BrandMark() {
  return (
    <View
      accessibilityLabel="Few 极简衣橱"
      class="h-10 w-10 rotate-[-4deg] items-center justify-center rounded-[13px] border border-[#b8dbd2] bg-[#ddf2ec]"
      style={{
        borderCurve: "continuous",
        boxShadow: "0 2px 8px rgba(12, 109, 93, 0.12)",
      }}
    >
      <Text class="text-lg font-bold text-[#0c6d5d]" style={{ fontFamily: displayFont }}>
        衣
      </Text>
    </View>
  );
}

export function Brand() {
  return (
    <View class="flex-row items-center gap-2.5">
      <BrandMark />
      <View class="flex-row items-baseline gap-1">
        <Text
          class="text-[23px] font-extrabold tracking-[-0.04em] text-[#1a1d1f]"
          style={{ fontFamily: displayFont }}
        >
          Few
        </Text>
        <Text class="text-lg font-bold text-[#1a1d1f]" style={{ fontFamily: displayFont }}>
          极简衣橱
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
    >
      <Text
        class={
          props.disabled
            ? "font-semibold text-[#8d9693]"
            : "font-semibold text-[#0c6d5d] underline underline-offset-2"
        }
      >
        {props.label}
      </Text>
    </View>
  );
}

export function Surface(props: {
  children: Parameters<typeof View>[0]["children"];
  class?: string;
}) {
  return (
    <View
      class={`rounded-[18px] border border-[#e4e8e4] bg-white ${props.class ?? ""}`}
      style={{
        borderCurve: "continuous",
        boxShadow: cardShadow,
      }}
    >
      {props.children}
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
          ? "rounded-[14px] border border-[#efc3bc] bg-[#fdeceb] px-3.5 py-2.5"
          : "rounded-[14px] border border-[#b8dbd2] bg-[#ddf2ec] px-3.5 py-2.5"
      }
      style={{ borderCurve: "continuous" }}
    >
      <Text class={error ? "text-[#b3382b]" : "text-[#0c6d5d]"}>{props.children}</Text>
    </View>
  );
}

export function Action(props: {
  label: string;
  leading?: Parameters<typeof View>[0]["children"];
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  variant?: ActionVariant;
  selected?: boolean;
  expanded?: boolean;
  wrapLabel?: boolean;
  full?: boolean;
  pill?: boolean;
  viewRef?: (view: ViewRef) => void;
}) {
  const focused = signal(false);
  const variant = (): ActionVariant => props.variant ?? (props.primary ? "primary" : "secondary");
  const isDisabled = () => props.disabled ?? false;
  const isSelected = () => props.selected ?? false;
  const shape = () =>
    props.pill || props.primary || props.selected || isIOS ? "rounded-full" : "rounded-[14px]";

  const colors = () => {
    const v = variant();
    if (isDisabled()) {
      if (v === "primary") {
        return {
          bg: "#b8d7d0",
          border: "#b8d7d0",
          text: "#f5faf8",
          shadow: undefined,
          glass: false,
          tint: undefined,
        };
      }
      if (v === "danger") {
        return {
          bg: "#f5eceb",
          border: "#e8d8d6",
          text: "#b8918d",
          shadow: undefined,
          glass: false,
          tint: undefined,
        };
      }
      if (v === "ghost") {
        return {
          bg: "transparent",
          border: "transparent",
          text: "#8d9693",
          shadow: undefined,
          glass: false,
          tint: undefined,
        };
      }
      return {
        bg: "#f0f2ef",
        border: "#e0e4e1",
        text: "#8d9693",
        shadow: undefined,
        glass: false,
        tint: undefined,
      };
    }
    if (v === "primary") {
      return {
        bg: "#128a76",
        border: "#0f7665",
        text: "#ffffff",
        shadow: isIOS ? undefined : primaryShadow,
        glass: isIOS,
        tint: "#128a76",
      };
    }
    if (v === "danger") {
      return {
        bg: "#fdeceb",
        border: "#e8b8b3",
        text: "#c94132",
        shadow: isIOS ? undefined : secondaryShadow,
        glass: isIOS,
        tint: "rgba(253, 236, 235, 0.85)",
      };
    }
    if (v === "ghost") {
      return {
        bg: isSelected() ? "#ddf2ec" : "transparent",
        border: "transparent",
        text: "#0c6d5d",
        shadow: undefined,
        glass: false,
        tint: undefined,
      };
    }
    if (isSelected()) {
      return {
        bg: "#ddf2ec",
        border: "#0c6d5d",
        text: "#0c6d5d",
        shadow: isIOS ? undefined : secondaryShadow,
        glass: isIOS,
        tint: "rgba(221, 242, 236, 0.9)",
      };
    }
    return {
      bg: "#ffffff",
      border: "#d5dcd8",
      text: "#1a1d1f",
      shadow: isIOS ? undefined : secondaryShadow,
      glass: isIOS,
      tint: "rgba(255, 255, 255, 0.78)",
    };
  };

  return (
    <View
      role="button"
      ref={props.viewRef}
      accessibilityLabel={props.accessibilityLabel ?? props.label}
      accessibilityState={{
        disabled: isDisabled(),
        pressed: props.selected,
        expanded: props.expanded,
      }}
      onPress={() => {
        if (!isDisabled()) props.onPress();
      }}
      class={`${props.full ? "w-full" : ""} min-h-12 items-center justify-center border px-4 py-3 ${
        props.leading ? "flex-row gap-2" : ""
      } ${shape()} ${!isDisabled() && variant() === "ghost" ? "active:bg-[#ddf2ec]" : ""}`}
      onFocus={() => focused.set(true)}
      onBlur={() => focused.set(false)}
      style={{
        backgroundColor: colors().glass ? undefined : colors().bg,
        borderColor: focused() ? focusColor : colors().border,
        borderWidth: focused() ? 2 : 1,
        borderCurve: "continuous",
        boxShadow: colors().shadow,
        maxWidth: props.wrapLabel ? "100%" : undefined,
        ...(colors().glass
          ? {
              glassEffect: "regular interactive" as const,
              glassTintColor: colors().tint,
              backdropFilter: "blur(20px)",
            }
          : {}),
      }}
    >
      {props.leading}
      <Text
        class={`font-semibold ${props.wrapLabel ? "min-w-0 max-w-full" : ""}`}
        style={{
          color: colors().text,
          ...(props.wrapLabel
            ? { numberOfLines: 2, textOverflow: "ellipsis-middle", maxWidth: "100%" }
            : {}),
        }}
      >
        {props.label}
      </Text>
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
        testID={props.testID ?? (props.kind ? `few-input-${props.kind}` : undefined)}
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
        class="min-h-12 rounded-[12px] border bg-white px-3.5 text-base text-[#1a1d1f]"
        onFocus={() => {
          focused.set(true);
          setTimeout(() => inputRef?.reveal({ vertical: "nearest" }), 50);
        }}
        onBlur={() => focused.set(false)}
        style={{
          borderCurve: "continuous",
          borderWidth: focused() ? 1.5 : 1,
          borderColor: focused()
            ? props.error
              ? "#c94132"
              : focusColor
            : props.error
              ? "#e8b8b3"
              : "#d5dcd8",
          backgroundColor: props.disabled ? "#f0f2ef" : "#ffffff",
          color: props.disabled ? "#697277" : "#1a1d1f",
        }}
      />
      {props.error ? (
        <Text role="alert" class="text-sm text-[#b3382b]">
          {props.error}
        </Text>
      ) : null}
    </View>
  );
}
