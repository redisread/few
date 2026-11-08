import { router, Tabs } from "expo-router";
import { ChartNoAxesCombined, Layers, Plus, Shirt, UserRound } from "lucide-react-native";
import { Pressable } from "react-native";
import { colors } from "../../src/theme/tokens";
export default function MainTabs() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTitle: "",
        headerTintColor: colors.ink,
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.ink,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: 1,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: "衣橱",
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="添加衣物"
              onPress={() => router.push("/items/new")}
              style={{ padding: 12 }}
            >
              <Plus size={24} color={colors.primary} />
            </Pressable>
          ),
          tabBarIcon: ({ color, size }) => <Shirt color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="outfits"
        options={{
          title: "穿搭",
          headerRight: () => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="创建穿搭"
              onPress={() => router.push("/outfits/new")}
              style={{ padding: 12 }}
            >
              <Plus size={24} color={colors.primary} />
            </Pressable>
          ),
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
      <Tabs.Screen
        name="account"
        options={{
          title: "我的",
          tabBarIcon: ({ color, size }) => <UserRound color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
