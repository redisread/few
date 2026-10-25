import type { Category } from "@shared/garment-types";

const paths: Record<Category, string> = {
  top: "M35 22 20 31 8 54 25 63 32 48 30 110 90 110 88 48 95 63 112 54 100 31 85 22Q60 40 35 22Z",
  bottom: "M32 18H88L97 112H65L60 57 55 112H23Z",
  onepiece: "M45 17H75L82 42 73 55 100 111H20L47 55 38 42Z",
  shoes: "M20 55 45 59 54 83 103 92Q116 96 109 111H13Q7 93 20 55Z",
  underwear: "M24 46H96L88 73 74 99H46L32 73Z",
  accessory: "M26 47H94L102 110H18ZM42 47V32Q60 8 78 32V47",
};
export function GarmentPlaceholder({
  category,
  color,
}: {
  category: Category;
  color?: string | null;
}) {
  return (
    <svg viewBox="0 0 120 130" className="garment-silhouette" aria-hidden="true">
      <path
        d={paths[category]}
        fill={color ?? "#e6e9e0"}
        stroke="#263830"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}
