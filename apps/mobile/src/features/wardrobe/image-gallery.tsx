import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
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
        <Text style={[ui.muted, { textAlign: "center" }]} accessibilityLiveRegion="polite">
          {index + 1} / {images.length} · 左右滑动查看
        </Text>
      )}
    </View>
  );
}
