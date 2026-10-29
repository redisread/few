import type { Category, GarmentTypeId } from "@palette/api/garment-types";
import { garmentArtwork } from "./garment-artwork";

type Artwork = keyof typeof garmentArtwork;
const defaults: Record<Category, Artwork> = {
  top: "tshirt",
  bottom: "pants",
  onepiece: "dress",
  shoes: "sneakers",
  underwear: "underwear",
  accessory: "bag",
};
const types: Partial<Record<GarmentTypeId, Artwork>> = {
  top_tshirt: "tshirt",
  top_shirt: "shirt",
  top_sweatshirt: "hoodie",
  top_sweater: "sweater",
  top_outerwear: "coat",
  bottom_trousers: "pants",
  bottom_shorts: "shorts",
  bottom_skirt: "skirt",
  onepiece_dress: "dress",
  onepiece_jumpsuit: "jumpsuit",
  onepiece_other: "jumpsuit",
  shoes_sneakers: "sneakers",
  shoes_casual: "skate",
  shoes_boots: "boots",
  shoes_sandals: "sandals",
  underwear_underpants: "underwear",
  underwear_underwear: "bra",
  underwear_socks: "socks",
  underwear_other: "socks",
  accessory_bag: "bag",
  accessory_hat: "cap",
  accessory_scarf: "scarf",
  accessory_belt: "belt",
  accessory_jewelry: "necklace",
};
export function GarmentPlaceholder({
  category,
  typeId,
  color,
}: {
  category: Category;
  typeId?: GarmentTypeId;
  color?: string | null;
}) {
  const key = (typeId && types[typeId]) || defaults[category];
  return (
    <svg viewBox="0 0 96 96" className="garment-silhouette" aria-hidden="true">
      <g
        fill={color ?? "#8FA3B8"}
        color={color ?? "#8FA3B8"}
        stroke="rgba(26,29,31,.24)"
        strokeWidth="1.4"
        strokeLinejoin="round"
      >
        {garmentArtwork[key]}
      </g>
    </svg>
  );
}
