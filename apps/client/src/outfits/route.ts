import { UrlScheme } from "nsh";
import { isWeb } from "../platform.ts";

const outfitHash = /^#outfit(?:=([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}))?$/i;

export function outfitLocation() {
  const match = isWeb ? outfitHash.exec(new URL(UrlScheme.url() ?? "http://localhost").hash) : null;
  return match ? { id: match[1] ?? null } : null;
}

export function setOutfitLocation(id: string | null, history: "push" | "replace" = "push") {
  if (isWeb) UrlScheme.setUrl(id ? `#outfit=${id}` : "#outfit", { history });
}
