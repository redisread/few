import { UrlScheme } from "nsh";
import { isWeb } from "./platform.ts";

export function accountLocation() {
  const hash = isWeb ? new URL(UrlScheme.url() ?? "http://localhost").hash : "";
  return hash === "#account" ? "account" : hash === "#trash" ? "trash" : null;
}

export function setAccountLocation(trash = false, history: "push" | "replace" = "push") {
  if (isWeb) UrlScheme.setUrl(trash ? "#trash" : "#account", { history });
}

export function observeWebAddress(onAddress: () => void) {
  if (!isWeb) return () => {};
  const offChange = UrlScheme.on("change", onAddress);
  const offOpen = UrlScheme.on("open", onAddress);
  return () => {
    offChange();
    offOpen();
  };
}
