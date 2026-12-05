import { type StatsQuery, statsQuerySchema } from "@palette/api/stats";
import { platform, UrlScheme } from "nsh";
import { BackHandler } from "nsh/mobile";
import { accountLocation, setAccountLocation } from "./account-route.ts";
import { outfitLocation, setOutfitLocation } from "./outfits/route.ts";
import { isWeb } from "./platform.ts";

export type Page = "wardrobe" | "outfits" | "stats" | "account";
export type NavigationAvailability = "available" | "disabled" | "hidden";
export type Navigation = {
  go: (page: Page) => void;
  followAddress: () => void;
  setAvailability: (page: Page, availability: NavigationAvailability) => void;
};

export function observeAndroidBack(onBack: () => boolean) {
  if (platform.os !== "android") return () => {};
  return BackHandler.on("press", onBack);
}

export function statsLocation() {
  if (!isWeb) return null;
  const hash = new URL(UrlScheme.url() ?? "http://localhost").hash;
  if (hash === "#stats") return new URLSearchParams();
  return hash.startsWith("#stats?") ? new URLSearchParams(hash.slice(7)) : null;
}

export function parseStatsLocation(address: URLSearchParams) {
  return statsQuerySchema.safeParse(Object.fromEntries(address));
}

export function setItemDraftLocation() {
  if (isWeb) UrlScheme.setUrl(`#new-item=${crypto.randomUUID()}`, { history: "push" });
}

export function setStatsLocation(filter: StatsQuery, history: "push" | "replace" = "push") {
  if (!isWeb) return;
  const query = new URLSearchParams();
  if (filter.from) query.set("from", filter.from);
  if (filter.to) query.set("to", filter.to);
  UrlScheme.setUrl(query.size ? `#stats?${query}` : "#stats", { history });
}

export function currentPage(): Page {
  if (accountLocation()) return "account";
  if (outfitLocation()) return "outfits";
  return statsLocation() ? "stats" : "wardrobe";
}

export function setPageLocation(page: Page) {
  if (page === "account") setAccountLocation();
  else if (page === "outfits") setOutfitLocation(null);
  else if (page === "stats") setStatsLocation({});
  else if (isWeb) UrlScheme.setUrl("#", { history: "push" });
}
