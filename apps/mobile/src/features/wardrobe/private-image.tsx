import { Shirt } from "lucide-react-native";
import { useMemo, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "../../theme/tokens";
import { useWardrobeAccess } from "./access";

export function PrivateImage({
  id,
  name,
  height = 180,
  background,
}: {
  id: string | null;
  name: string;
  height?: number;
  background?: string | null;
}) {
  const { ownerId, cookie, reader } = useWardrobeAccess();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const source = useMemo(
    () =>
      id
        ? {
            uri: reader.imageURL(id, ownerId),
            headers: { Cookie: cookie },
            cache: "reload" as const,
          }
        : null,
    [id, ownerId, reader, cookie],
  );
  return (
    <View style={[styles.frame, { height, backgroundColor: background ?? colors.secondary }]}>
      {!source ? (
        <Shirt accessibilityLabel="暂无图片" size={64} color={colors.ink} strokeWidth={1.4} />
      ) : failed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`重新加载${name}的图片`}
          onPress={() => {
            setFailed(false);
            setLoading(true);
            setAttempt((value) => value + 1);
          }}
          style={styles.fallback}
        >
          <Text style={styles.text}>图片暂时无法加载</Text>
          <Text style={styles.text}>点击重试</Text>
        </Pressable>
      ) : (
        <>
          <Image
            key={`${ownerId}-${id}-${attempt}`}
            source={source}
            accessibilityLabel={name}
            style={StyleSheet.absoluteFill}
            resizeMode="contain"
            onLoadStart={() => setLoading(true)}
            onLoad={() => setLoading(false)}
            onError={() => {
              setLoading(false);
              setFailed(true);
            }}
          />
          {loading && <ActivityIndicator color={colors.primary} accessibilityLabel="图片加载中" />}
        </>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  frame: { alignItems: "center", justifyContent: "center", overflow: "hidden" },
  fallback: { padding: 16, gap: 8 },
  text: { color: colors.ink, fontSize: 13, textAlign: "center" },
});
