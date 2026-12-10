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

export function resolveShoeForSession(
  sessionId: string,
  sessionKm: number,
  isTrail: boolean,
  shoes: Shoe[],
  shoeAssignments: Record<string, string>,
): Shoe | undefined {
  const assignedId = shoeAssignments[sessionId];
  if (assignedId) {
    const found = shoes.find((s) => s.id === assignedId);
    if (found) return found;
  }
  let targetUsage: ShoeUsageType = "daily";
  if (isTrail) targetUsage = "trail";
  else if (sessionKm >= 14) targetUsage = "long";

  return (
    shoes.find((s) => s.usageType === targetUsage) ??
    shoes.find((s) => s.usageType === "daily") ??
    shoes[0]
  );
}

export function computeShoeKilometers(
  shoes: Shoe[],
  sessions: { id: string; km: number; type?: string; goal?: string }[],
  results: Record<string, { completed?: boolean; km?: number }>,
  shoeAssignments: Record<string, string>,
): Map<string, number> {
  const map = new Map<string, number>();
  for (const shoe of shoes) {
    map.set(shoe.id, shoe.initialKm);
  }
  for (const s of sessions) {
    const res = results[s.id];
    if (!res || !res.completed || !res.km || res.km <= 0) continue;
    const isTrail = s.type === "TrailRun" || /trail/i.test(`${s.goal ?? ""} ${s.id}`);
    const resolved = resolveShoeForSession(s.id, res.km, isTrail, shoes, shoeAssignments);
    if (resolved) {
      map.set(resolved.id, (map.get(resolved.id) ?? 0) + res.km);
    }
  }
  return map;
}
