import { ChevronDown, ChevronRight } from "lucide-react-native";
import { type ComponentRef, type ReactNode, type RefObject, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, outline } from "../../theme/tokens";
import { Button } from "./button";
export const ui = StyleSheet.create({
  page: {
    padding: 16,
    paddingBottom: 28,
    gap: 20,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  title: { fontSize: 26, fontWeight: "800", color: colors.ink },
  text: { fontSize: 16, lineHeight: 25, color: colors.ink },
  muted: { fontSize: 14, lineHeight: 23, color: colors.muted },
  card: { ...outline, padding: 16, gap: 14, backgroundColor: colors.white },
  row: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  input: {
    ...outline,
    borderRadius: 12,
    padding: 12,
    minHeight: 48,
    fontSize: 16,
    color: colors.ink,
    backgroundColor: colors.white,
  },
  error: { color: "#9b2929", fontSize: 15, lineHeight: 24 },
});
export function Page({
  children,
  title,
  refreshing = false,
  onRefresh,
  footer,
  scrollRef,
}: {
  children: ReactNode;
  title?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: ReactNode;
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
}) {
  const insets = useSafeAreaInsets();
  const frame = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState(0);
  return (
    <View
      ref={frame}
      collapsable={false}
      style={{ flex: 1, paddingLeft: insets.left, paddingRight: insets.right }}
      onLayout={() => frame.current?.measureInWindow((_x, y) => setTop(y))}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? top : 0}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[
            ui.page,
            !footer && { paddingBottom: Math.max(insets.bottom, 28) },
          ]}
          keyboardDismissMode="on-drag"
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined
          }
        >
          {title && <Text style={ui.title}>{title}</Text>}
          {children}
        </ScrollView>
        {footer && (
          <View
            style={{
              backgroundColor: colors.background,
              borderTopWidth: 1,
              borderTopColor: colors.border,
              paddingHorizontal: 16,
              paddingTop: 10,
              paddingBottom: Math.max(insets.bottom, 12),
            }}
          >
            <View style={{ width: "100%", maxWidth: 720, alignSelf: "center", gap: 8 }}>
              {footer}
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
}
export function Card({ children }: { children: ReactNode }) {
  return <View style={ui.card}>{children}</View>;
}
export function Field({
  label,
  value,
  onChangeText,
  multiline = false,
  keyboardType = "default",
  maxLength = 2000,
  editable = true,
}: {
  label: string;
  value: string;
  onChangeText: (s: string) => void;
  multiline?: boolean;
  keyboardType?: "default" | "decimal-pad" | "email-address";
  maxLength?: number;
  editable?: boolean;
}) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={ui.text}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        multiline={multiline}
        maxLength={maxLength}
        keyboardType={keyboardType}
        editable={editable}
        style={[ui.input, multiline && { minHeight: 90, textAlignVertical: "top" }]}
      />
    </View>
  );
}
export function Choice({
  label,
  selected,
  onPress,
  disabled = false,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        ...outline,
        borderRadius: 22,
        minHeight: 44,
        justifyContent: "center",
        paddingVertical: 10,
        paddingHorizontal: 14,
        backgroundColor: selected ? colors.primary : colors.white,
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <Text style={{ color: selected ? "white" : colors.ink, fontSize: 14 }}>{label}</Text>
    </Pressable>
  );
}
export function LoadState({
  loading,
  error,
  retry,
}: {
  loading: boolean;
  error: string;
  retry: () => void;
}) {
  return (
    <>
      {loading && <ActivityIndicator accessibilityLabel="正在加载" color={colors.primary} />}
      {!!error && (
        <Card>
          <Text accessibilityRole="alert" style={ui.error}>
            {error}
          </Text>
          <Button label="重新加载" onPress={retry} disabled={loading} />
        </Card>
      )}
    </>
  );
}

export function Section({
  title,
  children,
  expanded,
  onToggle,
}: {
  title: string;
  children: ReactNode;
  expanded: boolean;
  onToggle: () => void;
}) {
  return (
    <View style={ui.card}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={onToggle}
        style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 12 }}
      >
        <Text style={[ui.text, { flex: 1, fontWeight: "700" }]}>{title}</Text>
        <ChevronDown
          size={20}
          color={colors.muted}
          style={{ transform: [{ rotate: expanded ? "180deg" : "0deg" }] }}
        />
      </Pressable>
      {expanded && children}
    </View>
  );
}

export function SettingsRow({
  label,
  detail,
  onPress,
}: {
  label: string;
  detail?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: 12,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={ui.text}>{label}</Text>
        {detail && <Text style={ui.muted}>{detail}</Text>}
      </View>
      <ChevronRight size={20} color={colors.muted} />
    </Pressable>
  );
}
