import { Image, Scroll, Text, View, type ViewRef } from "nsh";
import { Icon, TabBar } from "nsh/mobile";
import type { Navigation, NavigationAvailability, Page } from "./navigation.ts";
import { isIOS, isNativeMobile, isWeb } from "./platform.ts";
import { Brand } from "./ui.tsx";

const sections = [
  {
    page: "wardrobe",
    label: "衣橱",
    symbol: "tshirt",
    selectedSymbol: "tshirt.fill",
    icon: `<path d="M7 4 3 6v5l3 1v8h12v-8l3-1V6l-4-2-5 4-5-4Z"/><path d="m7 4 5 4 5-4M6 12h12"/>`,
  },
  {
    page: "outfits",
    label: "穿搭",
    symbol: "square.stack.3d.up",
    selectedSymbol: "square.stack.3d.up.fill",
    icon: `<path d="m4 7 8-4 8 4-8 4-8-4Z"/><path d="m4 12 8 4 8-4M4 17l8 4 8-4"/>`,
  },
  {
    page: "stats",
    label: "统计",
    symbol: "chart.bar",
    selectedSymbol: "chart.bar.fill",
    icon: `<path d="M4 19V5M4 19h16"/><path d="m7 15 3-3 3 2 5-6"/>`,
  },
  {
    page: "account",
    label: "我的",
    symbol: "person",
    selectedSymbol: "person.fill",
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
    if (!isIOS) setTimeout(() => sectionRefs.get(page)?.focus(), 0);
  }
  const selectedIndex = () => {
    const index = sections.findIndex((section) => section.page === props.page);
    return Math.max(index, 0);
  };

  return (
    <View
      class={`flex-1 bg-[#faf9f4] ${
        isNativeMobile && (props.page === "wardrobe" || props.page === "outfits")
          ? ""
          : "pt-[env(safe-area-inset-top)]"
      }`}
    >
      {!isNativeMobile || (props.page !== "wardrobe" && props.page !== "outfits") ? (
        <View
          class="min-h-[60px] border-b border-[#e4e8e4]"
          style={
            isIOS
              ? {
                  glassEffect: "regular" as const,
                  glassTintColor: "rgba(250, 249, 244, 0.82)",
                  backdropFilter: "blur(20px)",
                }
              : { backgroundColor: "#faf9f4" }
          }
        >
          <View class="w-full max-w-2xl self-center justify-center px-5 py-2.5">
            <Brand />
          </View>
        </View>
      ) : null}
      <View class={isWeb ? "flex-1 flex-col-reverse md:flex-col" : "flex-1 flex-col-reverse"}>
        {isIOS ? (
          <TabBar
            items={sections.map((section) => ({
              title: section.label,
              icon: <Icon symbol={section.symbol} />,
              selectedIcon: <Icon symbol={section.selectedSymbol} />,
            }))}
            selectedIndex={selectedIndex()}
            hidden={props.availability === "hidden"}
            onChange={({ index }) => {
              const target = sections[index];
              if (target && props.availability === "available") go(target.page);
            }}
          />
        ) : props.availability !== "hidden" ? (
          <Each of={[props.page]} key={(page) => page}>
            {() => (
              <View
                role={isWeb ? "navigation" : undefined}
                accessibilityLabel={isWeb ? "主要导航" : undefined}
                class="border-t border-[#e4e8e4] bg-white pb-[env(safe-area-inset-bottom)]"
                style={{ boxShadow: "0 -2px 12px rgba(26, 29, 31, 0.04)" }}
              >
                <View class="w-full max-w-2xl flex-row self-center gap-2 px-3 py-2">
                  <Each of={sections} key={(section) => section.page}>
                    {(section) => {
                      const selected = props.page === section().page;
                      return (
                        <View class="flex-1">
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
                                ? "min-h-12 flex-1 items-center justify-center gap-0.5 rounded-full bg-[#128a76]"
                                : "min-h-12 flex-1 items-center justify-center gap-0.5 rounded-full active:bg-[#ddf2ec]"
                            }
                            style={
                              selected
                                ? { boxShadow: "0 3px 10px rgba(18, 138, 118, 0.24)" }
                                : undefined
                            }
                            onPress={() => go(section().page)}
                          >
                            <Image
                              accessibilityLabel=""
                              src={iconSource(section().icon, selected ? "#ffffff" : "#454d52")}
                              class="h-5 w-5"
                            />
                            <Text
                              class={
                                selected
                                  ? "text-xs font-bold text-white"
                                  : "text-xs font-medium text-[#454d52]"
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
          {() =>
            isNativeMobile && (props.page === "wardrobe" || props.page === "outfits") ? (
              <View class="flex-1">{props.children}</View>
            ) : (
              <Scroll
                class="flex-1"
                keyboardDismissMode="on-drag"
                keyboardShouldPersistTaps="handled"
                contentInset={{ bottom: isIOS ? 96 : 24 }}
              >
                <View class="w-full max-w-2xl self-center gap-5 px-5 pb-10 pt-5">
                  {props.children}
                </View>
              </Scroll>
            )
          }
        </Each>
      </View>
    </View>
  );
}
