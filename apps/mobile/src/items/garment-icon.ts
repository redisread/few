import { type GarmentIconKind, garmentIconPaths } from "@few/api/garment-icons";

export function garmentIconSource(
  kind: GarmentIconKind,
  lineColor = "#1a1d1f",
  accentColor = "#128a76",
) {
  const paths = garmentIconPaths[kind]
    .map(
      (path) =>
        `<path d="${path.d}" fill="${path.tone === "accent" ? accentColor : "none"}" stroke="${lineColor}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/>`,
    )
    .join("");
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">${paths}</svg>`,
  )}`;
}
