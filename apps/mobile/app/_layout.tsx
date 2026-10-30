import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SessionGate } from "../src/features/auth/session-gate";
import { colors } from "../src/theme/tokens";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <SessionGate>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.ink,
            contentStyle: { backgroundColor: colors.background },
            headerShadowVisible: false,
          }}
        >
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen
            name="items/[id]"
            options={{ title: "示例衣物", headerBackTitle: "衣橱" }}
          />
        </Stack>
      </SessionGate>
    </>
  );
}
