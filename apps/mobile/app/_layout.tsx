import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SessionGate } from "../src/features/auth/session-gate";
import { WardrobeAccess } from "../src/features/wardrobe/access";
import { colors } from "../src/theme/tokens";

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <SessionGate>
        <WardrobeAccess>
          <Stack
            screenOptions={{
              headerStyle: { backgroundColor: colors.background },
              headerTintColor: colors.ink,
              contentStyle: { backgroundColor: colors.background },
              headerShadowVisible: false,
              headerBackButtonMenuEnabled: false,
              headerBackTitle: "返回",
            }}
          >
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen
              name="items/[id]"
              options={{ title: "衣物详情", headerBackTitle: "衣橱" }}
            />
            <Stack.Screen name="items/new" options={{ title: "添加衣物" }} />
            <Stack.Screen name="items/[id]/edit" options={{ title: "编辑衣物" }} />
            <Stack.Screen name="items/[id]/manage" options={{ title: "管理衣物" }} />
            <Stack.Screen name="outfits/new" options={{ title: "创建穿搭" }} />
            <Stack.Screen name="outfits/[id]" options={{ title: "穿搭详情" }} />
            <Stack.Screen name="outfits/[id]/edit" options={{ title: "编辑穿搭" }} />
            <Stack.Screen name="account" options={{ title: "个人中心" }} />
            <Stack.Screen name="trash" options={{ title: "回收站" }} />
            <Stack.Screen name="clearances" options={{ title: "清理历史" }} />
            <Stack.Screen name="restore" options={{ title: "恢复确认" }} />
          </Stack>
        </WardrobeAccess>
      </SessionGate>
    </>
  );
}
