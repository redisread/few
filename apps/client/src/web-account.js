export const localWebOrigin = "http://palette-nsh.localhost:5192";
export const localApiPrefix = "/__palette_nsh_api";

const channelName = "palette-account-v1";
const legacyChannelName = "palette-session";

export function webApiPrefix(address, secure, candidate) {
  if (!address) return null;
  const url = new URL(address);
  if (url.origin === localWebOrigin) return localApiPrefix;
  return url.protocol === "https:" && secure && candidate ? "" : null;
}

export function currentWebApiPrefix(address) {
  const selector = 'meta[name="palette-web-api"]';
  let marker = document.querySelector(selector);
  if (!marker) {
    // Packaged NSH Web runs app code in a same-origin about:blank iframe.
    try {
      marker = window.parent.document.querySelector(selector);
    } catch {
      // An embedding page on another origin cannot opt this page in.
    }
  }
  return webApiPrefix(address, window.isSecureContext, marker?.content === "same-origin");
}

export function withWebAccountLock(operation) {
  return navigator.locks.request(channelName, operation);
}

export function announceWebAccountChange(sameOrigin) {
  for (const name of sameOrigin ? [channelName, legacyChannelName] : [channelName]) {
    const channel = new BroadcastChannel(name);
    try {
      channel.postMessage("changed");
    } finally {
      channel.close();
    }
  }
}

export function observeWebAccount(onChange, onFocus, sameOrigin) {
  const names = sameOrigin ? [channelName, legacyChannelName] : [channelName];
  const channels = names.map((name) => new BroadcastChannel(name));
  for (const channel of channels) channel.addEventListener("message", onChange);
  window.addEventListener("focus", onFocus);
  return () => {
    window.removeEventListener("focus", onFocus);
    channel.close();
  };
}
