export const colors = {
  background: "#faf9f4",
  ink: "#1a1d1f",
  primary: "#128a76",
  secondary: "#ddf2ec",
  white: "#ffffff",
  muted: "#626865",
  border: "#dedfd6",
  danger: "#a12424",
} as const;

export const outline = {
  borderColor: colors.border,
  borderWidth: 1,
  borderRadius: 20,
} as const;
