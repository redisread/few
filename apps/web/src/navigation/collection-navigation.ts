import { useLocation } from "react-router";

const keys = ["q", "category", "season", "scene", "type", "cursor", "page", "limit", "filter"];
export function collectionSearch(search: string, outfit = false) {
  const source = new URLSearchParams(search);
  const target = new URLSearchParams();
  for (const key of outfit
    ? ["filter", "cursor", "limit"]
    : keys.filter((key) => key !== "filter")) {
    const value = source.get(key);
    if (value) target.set(key, value);
  }
  return target.size ? `?${target}` : "";
}
export function useCollectionHref() {
  const location = useLocation();
  return (path: string) => {
    const url = new URL(path, "https://few.invalid");
    const outfitOrigin = location.pathname.match(/^(\/(?:clearances\/)?items\/[^/]+)\/outfits\//i);
    if (outfitOrigin && url.pathname.startsWith("/outfits")) {
      url.pathname =
        url.pathname === "/outfits"
          ? (outfitOrigin[1] ?? "/")
          : `${outfitOrigin[1]}${url.pathname}`;
    }
    const outfit = location.pathname.toLowerCase().startsWith("/outfits");
    const itemOrigin = location.pathname.match(/^\/outfits\/([^/]+)\/items\//i);
    if (itemOrigin && url.pathname.startsWith("/items/"))
      url.pathname = `/outfits/${itemOrigin[1]}${url.pathname}`;
    if (location.pathname.toLowerCase().startsWith("/clearances")) {
      if (url.pathname.startsWith("/items/")) url.pathname = `/clearances${url.pathname}`;
      if (url.pathname.startsWith("/clearances")) {
        const source = new URLSearchParams(location.search);
        for (const key of ["scope", "itemId", "cursor", "limit"]) {
          const value = source.get(key);
          if (value && !url.searchParams.has(key)) url.searchParams.set(key, value);
        }
        return url.pathname + url.search;
      }
    }
    if (outfit !== url.pathname.toLowerCase().startsWith("/outfits")) return path;
    const search = new URLSearchParams(collectionSearch(location.search, outfit));
    for (const [key, value] of url.searchParams) search.set(key, value);
    return url.pathname + (search.size ? `?${search}` : "");
  };
}
