import { Pressable, StyleSheet, Text } from "react-native";
import { colors, outline } from "../../theme/tokens";

export function Button({
  label,
  onPress,
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        disabled && { opacity: 0.5 },
        pressed && styles.pressed,
      ]}
    >
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    ...outline,
    backgroundColor: colors.primary,
    minHeight: 52,
    paddingHorizontal: 20,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "3px 3px 0px #1a1d1f",
  },
  pressed: { transform: [{ translateX: 2 }, { translateY: 2 }], boxShadow: "1px 1px 0px #1a1d1f" },
  label: { color: colors.white, fontSize: 17, fontWeight: "700" },
});
