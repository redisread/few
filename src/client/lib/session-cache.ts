import { clearApiCache, setApiOwner } from "./http";

let owner: string | null = null;
let checking = false;
const channel =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("palette-session")
    : null;
export function setCacheOwner(id: string) {
  if (owner !== null && owner !== id) clearApiCache();
  owner = id;
  setApiOwner(id);
}
export function announceSessionChange() {
  owner = null;
  clearApiCache();
  channel?.postMessage("changed");
}
if (channel)
  channel.onmessage = () => {
    clearApiCache();
    window.location.reload();
  };
if (typeof window !== "undefined")
  window.addEventListener("focus", async () => {
    if (!owner || checking) return;
    checking = true;
    try {
      const response = await fetch("/api/me", { cache: "no-store" });
      if (response.status === 401 || response.status === 403) {
        clearApiCache();
        window.location.reload();
        return;
      }
      if (!response.ok) return;
      const data = (await response.json()) as { user?: { id?: string } };
      if (data.user?.id && data.user.id !== owner) {
        clearApiCache();
        window.location.reload();
      }
    } catch {
      /* 离线时保留当前视图，下一次聚焦重新校验。 */
    } finally {
      checking = false;
    }
  });
