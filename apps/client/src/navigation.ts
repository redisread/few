import type { StatsQuery } from "@palette/api/stats";
import { UrlScheme } from "nsh";
import { accountLocation, setAccountLocation } from "./account-route.ts";
import { outfitLocation, setOutfitLocation } from "./outfits/route.ts";
import { isWeb } from "./platform.ts";

export type Page = "wardrobe" | "outfits" | "stats" | "account";
export type Navigation = { go: (page: Page) => void; followAddress: () => void };

export function statsLocation() {
  if (!isWeb) return null;
  const hash = new URL(UrlScheme.url() ?? "http://localhost").hash;
  if (hash === "#stats") return new URLSearchParams();
  return hash.startsWith("#stats?") ? new URLSearchParams(hash.slice(7)) : null;
}

export function setStatsLocation(filter: StatsQuery) {
  if (!isWeb) return;
  const query = new URLSearchParams();
  if (filter.from) query.set("from", filter.from);
  if (filter.to) query.set("to", filter.to);
  UrlScheme.setUrl(query.size ? `#stats?${query}` : "#stats", { history: "push" });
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
