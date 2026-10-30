export function authConfiguration(value: string | undefined, development: boolean) {
  if (!value && !development) throw new Error("发布版必须配置 EXPO_PUBLIC_API_URL");
  const url = new URL(value || "http://localhost:5173");
  if (
    (url.protocol !== "https:" && !(development && url.protocol === "http:")) ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    throw new Error("EXPO_PUBLIC_API_URL 必须是 HTTPS 站点地址；开发版可使用 HTTP 本地服务");
  return {
    baseURL: url.origin,
    // SecureStore keys only accept letters, digits, '.', '-' and '_'. Encoding avoids host collisions.
    storagePrefix: `palette-${Array.from(url.origin, (char) => char.charCodeAt(0).toString(16).padStart(2, "0")).join("")}`,
  };
}
