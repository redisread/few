import { type GarmentIconKind, garmentIconPaths } from "@few/api/garment-icons";
import type { CSSProperties } from "react";

type GarmentIconProps = {
  kind: GarmentIconKind;
  size?: number;
  className?: string;
};

export function GarmentIcon({ kind, size = 32, className }: GarmentIconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      focusable="false"
      height={size}
      role="presentation"
      style={{ "--garment-icon-accent": "var(--type-icon-accent, currentColor)" } as CSSProperties}
      viewBox="0 0 24 24"
      width={size}
      xmlns="http://www.w3.org/2000/svg"
    >
      {garmentIconPaths[kind].map((path) => (
        <path
          d={path.d}
          fill={path.tone === "accent" ? "var(--garment-icon-accent)" : "none"}
          key={`${kind}-${path.d}`}
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.65"
        />
      ))}
    </svg>
  );
}
