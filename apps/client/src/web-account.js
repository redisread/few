export const localWebOrigin = "http://palette-nsh.localhost:5192";
export const localApiPrefix = "/__palette_nsh_api";

const channelName = "palette-account-v1";

export function withWebAccountLock(operation) {
  return navigator.locks.request(channelName, operation);
}

export function announceWebAccountChange() {
  const channel = new BroadcastChannel(channelName);
  try {
    channel.postMessage("changed");
  } finally {
    channel.close();
  }
}

export function observeWebAccount(onChange, onFocus) {
  const channel = new BroadcastChannel(channelName);
  channel.addEventListener("message", onChange);
  window.addEventListener("focus", onFocus);
  return () => {
    window.removeEventListener("focus", onFocus);
    channel.close();
  };
}
