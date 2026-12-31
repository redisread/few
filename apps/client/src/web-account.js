export const localWebOrigin = "http://few-nsh.localhost:5192";
export const localApiPrefix = "/__few_nsh_api";

const channelName = "few-account-v1";

export function webApiPrefix(address, secure, candidate) {
  if (!address) return null;
  const url = new URL(address);
  if (url.origin === localWebOrigin) return localApiPrefix;
  return url.protocol === "https:" && secure && candidate ? "" : null;
}

export function currentWebApiPrefix(address) {
  const selector = 'meta[name="few-web-api"]';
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
