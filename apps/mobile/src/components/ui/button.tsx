import { Pressable, StyleSheet, Text } from "react-native";
import { colors } from "../../theme/tokens";

export function Button({
  label,
  onPress,
  disabled = false,
  variant = "secondary",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "ghost" | "danger";
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        disabled && { opacity: 0.45 },
        pressed && { opacity: 0.72 },
      ]}
    >
      <Text
        style={[
          styles.label,
          {
            color:
              variant === "primary"
                ? colors.white
                : variant === "danger"
                  ? colors.danger
                  : colors.primary,
          },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 1,
  },
  primary: { backgroundColor: colors.primary },
  secondary: { backgroundColor: colors.secondary },
  ghost: { backgroundColor: "transparent" },
  danger: { backgroundColor: "#fbece8" },
  label: { fontSize: 16, fontWeight: "700", textAlign: "center" },
});
