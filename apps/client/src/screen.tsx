import { Scroll, Text, View } from "nsh";
import type { Navigation, NavigationAvailability, Page } from "./navigation.ts";
import { isWeb } from "./platform.ts";

const sections = [
  { page: "wardrobe", label: "衣橱" },
  { page: "outfits", label: "穿搭" },
  { page: "stats", label: "统计" },
  { page: "account", label: "我的" },
] as const;

export function Screen(props: {
  children: Parameters<typeof View>[0]["children"];
  page: Page;
  navigation: Navigation;
  availability: NavigationAvailability;
}) {
  return (
    <View class="flex-1 bg-[#F6F5EE] pt-[env(safe-area-inset-top)]">
      <View class="w-full max-w-2xl self-center px-5 py-3">
        <Text class="text-lg font-semibold text-[#234547]">Palette 衣谱</Text>
      </View>
      <View class={isWeb ? "flex-1 flex-col-reverse md:flex-col" : "flex-1 flex-col-reverse"}>
        {props.availability !== "hidden" ? (
          <View
            role={isWeb ? "navigation" : undefined}
            accessibilityLabel={isWeb ? "主要导航" : undefined}
            class="border-y border-[#CBCBC1] bg-[#FFFEF9] pb-[env(safe-area-inset-bottom)]"
          >
            <View class="w-full max-w-2xl flex-row self-center gap-1 px-3 py-2">
              <Each of={sections} key={(section) => section.page}>
                {(section) => (
                  <View
                    role="button"
                    accessibilityLabel={section().label}
                    accessibilityState={{
                      pressed: props.page === section().page,
                      disabled: props.availability === "disabled",
                    }}
                    class={
                      props.page === section().page
                        ? "min-h-12 flex-1 items-center justify-center rounded-xl bg-[#234547]"
                        : "min-h-12 flex-1 items-center justify-center rounded-xl active:bg-[#E9ECE3]"
                    }
                    onPress={() => props.navigation.go(section().page)}
                  >
                    <Text
                      class={
                        props.page === section().page
                          ? "font-semibold text-white"
                          : "font-medium text-[#234547]"
                      }
                    >
                      {section().label}
                    </Text>
                  </View>
                )}
              </Each>
            </View>
          </View>
        ) : null}
        <Each of={[props.page]} key={(page) => page}>
          {() => (
            <Scroll
              class="flex-1"
              keyboardDismissMode={
                !isWeb && props.page === "wardrobe" && props.availability === "hidden"
                  ? "on-drag"
                  : undefined
              }
            >
              <View class="w-full max-w-2xl self-center gap-5 px-5 pb-10 pt-4">
                {props.children}
              </View>
            </Scroll>
          )}
        </Each>
      </View>
    </View>
  );
}
