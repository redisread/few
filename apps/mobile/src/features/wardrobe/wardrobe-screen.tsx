import { router } from "expo-router";
import { Shirt } from "lucide-react-native";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { colors, outline } from "../../theme/tokens";
import { authClient } from "../auth/client";
import { SignOutButton } from "../auth/session-gate";
import { sampleItems } from "./sample-items";

export default function WardrobeScreen() {
  const session = authClient.useSession();
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
        <View style={styles.heading}>
          <Text style={styles.brand}>
            衣谱 <Text style={styles.wordmark}>Palette</Text>
          </Text>
          <Text style={styles.badge}>本地示例</Text>
        </View>
        <Text style={styles.title}>少一点，却刚刚好。</Text>
        <Text style={styles.description}>从喜欢的每一件，开始你的胶囊衣橱。</Text>
        <View style={styles.notice}>
          <Text style={styles.noticeTitle}>你好，{session.data?.user.name ?? "衣谱朋友"} 👋</Text>
          <Text style={styles.description}>
            你已登录。下面仍是 3 件本地示例衣物，不是账号中的真实数据。下一步接入你的衣橱。
          </Text>
        </View>
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>我的衣橱</Text>
          <Text style={styles.description}>3 件示例</Text>
        </View>
        <View style={styles.grid}>
          {sampleItems.map((item) => (
            <Pressable
              key={item.id}
              accessibilityRole="button"
              accessibilityLabel={`查看${item.name}，${item.category}，${item.color}`}
              onPress={() => router.push({ pathname: "/items/[id]", params: { id: item.id } })}
              style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            >
              <View style={[styles.picture, { backgroundColor: item.background }]}>
                <Shirt size={66} color={colors.ink} strokeWidth={1.5} />
              </View>
              <View style={styles.cardBody}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.description}>
                  {item.category} · {item.color}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
        <SignOutButton />
        <Text style={styles.footer}>穿得自在 · 留下喜欢</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  content: {
    padding: 20,
    paddingBottom: 40,
    gap: 20,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  heading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: 12,
  },
  brand: { fontSize: 30, fontWeight: "900", color: colors.ink },
  wordmark: { fontSize: 18, color: colors.primary },
  badge: {
    fontSize: 13,
    color: colors.primary,
    backgroundColor: colors.secondary,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    overflow: "hidden",
  },
  title: { fontSize: 28, fontWeight: "800", color: colors.ink, marginTop: 12 },
  description: { fontSize: 14, lineHeight: 23, color: colors.muted },
  notice: { ...outline, backgroundColor: colors.secondary, padding: 18, gap: 8 },
  noticeTitle: { fontSize: 19, fontWeight: "700", color: colors.ink },
  section: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap",
  },
  sectionTitle: { fontSize: 23, fontWeight: "800", color: colors.ink },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 16 },
  card: {
    ...outline,
    flexGrow: 1,
    flexBasis: "44%",
    maxWidth: "100%",
    backgroundColor: colors.white,
    boxShadow: "3px 3px 0px #1a1d1f",
    overflow: "hidden",
  },
  pressed: { opacity: 0.8, transform: [{ translateY: 2 }] },
  picture: {
    height: 150,
    alignItems: "center",
    justifyContent: "center",
    borderBottomWidth: 2,
    borderBottomColor: colors.ink,
  },
  cardBody: { padding: 13, gap: 5 },
  itemName: { fontSize: 16, fontWeight: "700", color: colors.ink },
  footer: { textAlign: "center", color: colors.muted, fontSize: 13, paddingTop: 12 },
});
