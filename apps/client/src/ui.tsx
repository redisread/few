import { type AccessibilityRole, signal, Text, View, type ViewRef } from "nsh";

// NSH maps its native header role to heading semantics on the Web.
export const headerRole: AccessibilityRole = "header";

import { Input } from "nsh/base";
import { isWeb } from "./platform.ts";

const focusColor = "#11817B";

export function Action(props: {
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  primary?: boolean;
  selected?: boolean;
  expanded?: boolean;
  wrapLabel?: boolean;
  viewRef?: (view: ViewRef) => void;
}) {
  const focused = signal(false);
  return (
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
      class={
        props.primary
          ? "rounded-xl px-4 py-3 border-2 bg-[#234547] active:bg-[#192F31]"
          : "rounded-xl px-4 py-3 border-2 bg-[#FFFEF9] active:bg-[#E9ECE3]"
      }
      onFocus={() => focused.set(true)}
      onBlur={() => focused.set(false)}
      style={{
        opacity: props.disabled ? 0.5 : 1,
        maxWidth: props.wrapLabel ? "100%" : undefined,
        borderColor: focused() ? focusColor : props.primary ? "transparent" : "#CBCBC1",
      }}
    >
      <Text
        class={props.primary ? "font-semibold text-white" : "font-semibold text-[#234547]"}
        style={props.wrapLabel ? { numberOfLines: 2, textOverflow: "ellipsis-middle" } : undefined}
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
  limit?: number;
  multiline?: boolean;
  onSubmit?: () => void;
}) {
  const focused = signal(false);
  return (
    <View class="gap-2">
      <Text class="font-medium text-[#263032]">{props.label}</Text>
      <Input
        accessibilityLabel={props.label}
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
        class="min-h-12 rounded-xl border-2 bg-[#FFFEF9] px-3 text-base text-[#20282A]"
        onFocus={() => focused.set(true)}
        onBlur={() => focused.set(false)}
        style={{ borderColor: focused() ? focusColor : "#CBCBC1" }}
      />
    </View>
  );
}
