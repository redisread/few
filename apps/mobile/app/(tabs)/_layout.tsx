import { router, Tabs } from "expo-router";
import { ChartNoAxesCombined, Layers, Shirt, UserRound } from "lucide-react-native";
import { Pressable } from "react-native";
import { colors } from "../../src/theme/tokens";
export default function MainTabs() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.ink,
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.ink,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.ink,
          borderTopWidth: 2,
        },
        headerRight: () => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="个人中心"
            onPress={() => router.push("/account")}
            style={{ padding: 14 }}
          >
            <UserRound size={24} color={colors.ink} />
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "衣橱",
          tabBarIcon: ({ color, size }) => <Shirt color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="outfits"
        options={{
          title: "穿搭",
          tabBarIcon: ({ color, size }) => <Layers color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: "统计",
          tabBarIcon: ({ color, size }) => <ChartNoAxesCombined color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
