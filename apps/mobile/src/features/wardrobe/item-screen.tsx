import { router, useLocalSearchParams } from "expo-router";
import { Shirt } from "lucide-react-native";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "../../components/ui/button";
import { colors, outline } from "../../theme/tokens";
import { sampleItems } from "./sample-items";

export default function ItemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = sampleItems.find((candidate) => candidate.id === id);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/"));
  if (!item)
    return (
      <View style={styles.content}>
        <Text style={styles.title}>找不到这件示例衣物</Text>
        <Button label="回到衣橱" onPress={back} />
      </View>
    );
  return (
    <ScrollView contentContainerStyle={styles.content} contentInsetAdjustmentBehavior="automatic">
      <View style={[styles.picture, { backgroundColor: item.background }]}>
        <Shirt size={120} color={colors.ink} strokeWidth={1.3} />
      </View>
      <Text style={styles.title}>{item.name}</Text>
      <Text style={styles.metadata}>
        {item.category} · {item.color} · {item.season}
      </Text>
      <View style={styles.note}>
        <Text style={styles.text}>本地示例</Text>
        <Text style={styles.description}>
          衣橱里的每一件，都值得被好好穿着。这张卡片用于体验原生页面与返回手势，尚未连接你的账号。
        </Text>
      </View>
      <Button label="回到衣橱" onPress={back} />
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  content: {
    padding: 24,
    paddingBottom: 48,
    gap: 24,
    maxWidth: 640,
    width: "100%",
    alignSelf: "center",
  },
  picture: {
    ...outline,
    minHeight: 280,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "4px 4px 0px #1a1d1f",
  },
  title: { fontSize: 28, fontWeight: "800", color: colors.ink },
  metadata: { fontSize: 17, lineHeight: 26, color: colors.muted },
  note: { ...outline, backgroundColor: colors.white, padding: 20, gap: 12 },
  text: { fontSize: 18, fontWeight: "700", color: colors.ink },
  description: { fontSize: 16, lineHeight: 27, color: colors.muted },
});
