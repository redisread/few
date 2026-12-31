import { Image, Scroll, Text, View, type ViewRef } from "nsh";
import type { Navigation, NavigationAvailability, Page } from "./navigation.ts";
import { isWeb } from "./platform.ts";
import { Brand } from "./ui.tsx";

const sections = [
  {
    page: "wardrobe",
    label: "衣橱",
    icon: `<path d="M7 4 3 6v5l3 1v8h12v-8l3-1V6l-4-2-5 4-5-4Z"/><path d="m7 4 5 4 5-4M6 12h12"/>`,
  },
  {
    page: "outfits",
    label: "穿搭",
    icon: `<path d="m4 7 8-4 8 4-8 4-8-4Z"/><path d="m4 12 8 4 8-4M4 17l8 4 8-4"/>`,
  },
  {
    page: "stats",
    label: "统计",
    icon: `<path d="M4 19V5M4 19h16"/><path d="m7 15 3-3 3 2 5-6"/>`,
  },
  {
    page: "account",
    label: "我的",
    icon: `<circle cx="12" cy="8" r="3"/><path d="M5 21a7 7 0 0 1 14 0"/>`,
  },
] as const;

function iconSource(path: string, color: string) {
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${path}</svg>`,
  )}`;
}

export function Screen(props: {
  children: Parameters<typeof View>[0]["children"];
  page: Page;
  navigation: Navigation;
  availability: NavigationAvailability;
}) {
  const sectionRefs = new Map<Page, ViewRef>();
  function go(page: Page) {
    props.navigation.go(page);
    setTimeout(() => sectionRefs.get(page)?.focus(), 0);
  }

  return (
    <View class="flex-1 bg-[#faf9f4] pt-[env(safe-area-inset-top)]">
      <View class="min-h-[66px] border-b-2 border-[#1a1d1f] bg-[#faf9f4]">
        <View class="w-full max-w-2xl self-center justify-center px-5 py-3">
          <Brand />
        </View>
      </View>
      <View class={isWeb ? "flex-1 flex-col-reverse md:flex-col" : "flex-1 flex-col-reverse"}>
        {props.availability !== "hidden" ? (
          <Each of={[props.page]} key={(page) => page}>
            {() => (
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
                            ref={(view) => sectionRefs.set(section().page, view)}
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
                            onPress={() => go(section().page)}
                          >
                            <Image
                              accessibilityLabel=""
                              src={iconSource(section().icon, selected ? "#ffffff" : "#1a1d1f")}
                              class="h-5 w-5"
                            />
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
            )}
          </Each>
        ) : null}
        <Each of={[props.page]} key={(page) => page}>
          {() => (
            <Scroll
              class="flex-1"
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              contentInset={{ bottom: 24 }}
            >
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
