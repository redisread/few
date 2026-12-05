export function returnToPreviousWebPage() {
  window.history.back();
}

export function observeWebEscape(onEscape) {
  function onKey(event) {
    if (event.key === "Escape" && !event.defaultPrevented) onEscape();
  }
  window.addEventListener("keydown", onKey, true);
  return () => window.removeEventListener("keydown", onKey, true);
}
