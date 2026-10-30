import type { ReactNode } from "react";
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
import { colors, outline } from "../../theme/tokens";
import { Button } from "./button";
export const ui = StyleSheet.create({
  page: {
    padding: 20,
    paddingBottom: 48,
    gap: 18,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
  },
  title: { fontSize: 28, fontWeight: "800", color: colors.ink },
  text: { fontSize: 16, lineHeight: 25, color: colors.ink },
  muted: { fontSize: 14, lineHeight: 23, color: colors.muted },
  card: { ...outline, padding: 18, gap: 12, backgroundColor: colors.white },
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
}: {
  children: ReactNode;
  title?: string;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={ui.page}
        contentInsetAdjustmentBehavior="automatic"
        keyboardShouldPersistTaps="handled"
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined
        }
      >
        {title && <Text style={ui.title}>{title}</Text>}
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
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
