export function returnToPreviousWebPage() {
  window.history.back();
}

export function rememberWebParent(parentHash) {
  window.history.replaceState({ ...window.history.state, paletteParentHash: parentHash }, "");
}

export function returnToWebParent(parentHash) {
  if (window.history.state?.paletteParentHash !== parentHash) return false;
  returnToPreviousWebPage();
  return true;
}

export function observeWebEscape(onEscape) {
  function onKey(event) {
    if (event.key === "Escape" && !event.defaultPrevented) onEscape();
  }
  window.addEventListener("keydown", onKey, true);
  return () => window.removeEventListener("keydown", onKey, true);
}
