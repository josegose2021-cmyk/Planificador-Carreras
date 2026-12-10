export type ShoeUsageType = "daily" | "long" | "trail" | "manual";

export interface Shoe {
  id: string;
  name: string;
  initialKm: number;
  limitKm: number;
  usageType: ShoeUsageType;
}

export const DEFAULT_SHOES: Shoe[] = [
  {
    id: "shoe-1",
    name: "Nike Pegasus 40",
    initialKm: 0,
    limitKm: 750,
    usageType: "daily",
  },
  {
    id: "shoe-2",
    name: "Asics Metaspeed Sky",
    initialKm: 0,
    limitKm: 500,
    usageType: "long",
  },
];

export function getShoeStatus(
  km: number,
  limit: number,
): { label: string; colorClass: string; variant: "success" | "warning" | "danger" } {
  const pct = limit > 0 ? (km / limit) * 100 : 0;
  if (pct >= 100) {
    return {
      label: "Cambio recomendado",
      colorClass: "text-destructive bg-destructive/15 border-destructive/30",
      variant: "danger",
    };
  }
  if (pct >= 80) {
    return {
      label: "Revisar amortiguación",
      colorClass: "text-amber-400 bg-amber-500/15 border-amber-500/30",
      variant: "warning",
    };
  }
  return {
    label: "En buen estado",
    colorClass: "text-[var(--success)] bg-[var(--success)]/15 border-[var(--success)]/30",
    variant: "success",
  };
}
