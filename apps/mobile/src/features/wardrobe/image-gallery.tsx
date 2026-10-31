import { ChevronLeft, ChevronRight } from "lucide-react-native";
import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { ui } from "../../components/ui/layout";
import { colors } from "../../theme/tokens";
import { PrivateImage } from "./private-image";

/** The image region keeps its size while private images load. */
export function ImageGallery({
  ids,
  name,
  background,
}: {
  ids: string[];
  name: string;
  background?: string | null;
}) {
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const scroll = useRef<React.ElementRef<typeof ScrollView>>(null);
  const images = ids.length ? ids : [null];
  const height = Math.min(360, Math.max(240, width));
  return (
    <View
      style={{ gap: 8 }}
      onLayout={(event) => {
        const next = event.nativeEvent.layout.width;
        if (next !== width) {
          setWidth(next);
          setIndex(0);
          scroll.current?.scrollTo({ x: 0, animated: false });
        }
      }}
    >
      <View
        style={{ height, borderRadius: 20, overflow: "hidden", backgroundColor: colors.secondary }}
      >
        {width > 0 && (
          <ScrollView
            ref={scroll}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(event) =>
              setIndex(
                Math.min(
                  images.length - 1,
                  Math.max(0, Math.round(event.nativeEvent.contentOffset.x / width)),
                ),
              )
            }
          >
            {images.map((id) => (
              <View key={id ?? "empty"} style={{ width }}>
                <PrivateImage id={id} name={name} background={background} height={height} />
              </View>
            ))}
          </ScrollView>
        )}
      </View>
      {images.length > 1 && (
        <View
          style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 12 }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="上一张图片"
            disabled={index === 0}
            accessibilityState={{ disabled: index === 0 }}
            onPress={() => {
              const next = Math.max(0, index - 1);
              setIndex(next);
              scroll.current?.scrollTo({ x: next * width, animated: true });
            }}
            style={{ padding: 12, opacity: index === 0 ? 0.35 : 1 }}
          >
            <ChevronLeft size={20} color={colors.primary} />
          </Pressable>
          <Text
            style={[ui.muted, { textAlign: "center", flexShrink: 1 }]}
            accessibilityLiveRegion="polite"
          >
            {index + 1} / {images.length} · 左右滑动查看
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="下一张图片"
            disabled={index === images.length - 1}
            accessibilityState={{ disabled: index === images.length - 1 }}
            onPress={() => {
              const next = Math.min(images.length - 1, index + 1);
              setIndex(next);
              scroll.current?.scrollTo({ x: next * width, animated: true });
            }}
            style={{ padding: 12, opacity: index === images.length - 1 ? 0.35 : 1 }}
          >
            <ChevronRight size={20} color={colors.primary} />
          </Pressable>
        </View>
      )}
    </View>
  );
}
