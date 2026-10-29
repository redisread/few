import { z } from "zod";
export const statsQuerySchema = z
  .strictObject({ from: z.iso.date().optional(), to: z.iso.date().optional() })
  .refine(
    (value) => !value.from || !value.to || value.from <= value.to,
    "开始日期不能晚于结束日期",
  );
export type StatsQuery = z.infer<typeof statsQuerySchema>;
export type CountGroup = { id: string; name: string; count: number };
export type WardrobeStats = {
  trash: { items: number; outfits: number };
  totalClearances: number;
  current: {
    count: number;
    pricedCount: number;
    totalPriceFen: number | null;
    priceCoverage: number | null;
    byType: CountGroup[];
    bySeason: CountGroup[];
    byScene: CountGroup[];
  };
  clearances: { count: number; byType: CountGroup[]; byDisposition: CountGroup[] };
  outfits: { total: number; valid: number; invalid: number; draft: number; favorite: number };
};
