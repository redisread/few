import { Scroll, Text, View } from "nsh";
import type { Navigation, NavigationAvailability, Page } from "./navigation.ts";
import { isWeb } from "./platform.ts";
import { Brand } from "./ui.tsx";

const sections = [
  { page: "wardrobe", label: "衣橱", icon: "⌂" },
  { page: "outfits", label: "穿搭", icon: "◇" },
  { page: "stats", label: "统计", icon: "▥" },
  { page: "account", label: "我的", icon: "○" },
] as const;

export function Screen(props: {
  children: Parameters<typeof View>[0]["children"];
  page: Page;
  navigation: Navigation;
  availability: NavigationAvailability;
}) {
  return (
    <View class="flex-1 bg-[#faf9f4] pt-[env(safe-area-inset-top)]">
      <View class="min-h-[66px] border-b-2 border-[#1a1d1f] bg-[#faf9f4]">
        <View class="w-full max-w-2xl self-center justify-center px-5 py-3">
          <Brand />
        </View>
      </View>
      <View class={isWeb ? "flex-1 flex-col-reverse md:flex-col" : "flex-1 flex-col-reverse"}>
        {props.availability !== "hidden" ? (
          <View
            role={isWeb ? "navigation" : undefined}
            accessibilityLabel={isWeb ? "主要导航" : undefined}
            class="border-t-2 border-[#1a1d1f] bg-white pb-[env(safe-area-inset-bottom)]"
          >
            <View class="w-full max-w-2xl flex-row self-center gap-2 px-3 py-2">
              <Each of={sections} key={(section) => section.page}>
                {(section) => {
                  const selected = props.page === section().page;
                  return (
                    <View class="relative flex-1">
                      {selected ? (
                        <View class="absolute inset-0 translate-x-[2px] translate-y-[2px] rounded-full bg-[#1a1d1f]" />
                      ) : null}
                      <View
                        role="button"
                        accessibilityLabel={section().label}
                        accessibilityState={{
                          pressed: selected,
                          disabled: props.availability === "disabled",
                        }}
                        class={
                          selected
                            ? "relative min-h-12 flex-1 items-center justify-center gap-0.5 rounded-full border-2 border-[#1a1d1f] bg-[#128a76]"
                            : "relative min-h-12 flex-1 items-center justify-center gap-0.5 rounded-full border-2 border-transparent active:bg-[#ddf2ec]"
                        }
                        onPress={() => props.navigation.go(section().page)}
                      >
                        <Text
                          class={selected ? "text-base text-white" : "text-base text-[#1a1d1f]"}
                        >
                          {section().icon}
                        </Text>
                        <Text
                          class={
                            selected
                              ? "text-xs font-bold text-white"
                              : "text-xs font-semibold text-[#1a1d1f]"
                          }
                        >
                          {section().label}
                        </Text>
                      </View>
                    </View>
                  );
                }}
              </Each>
            </View>
          </View>
        ) : null}
        <Each of={[props.page]} key={(page) => page}>
          {() => (
            <Scroll class="flex-1">
              <View class="w-full max-w-2xl self-center gap-5 px-5 pb-10 pt-5">
                {props.children}
              </View>
            </Scroll>
          )}
        </Each>
      </View>
    </View>
  );
}
