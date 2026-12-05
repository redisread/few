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
