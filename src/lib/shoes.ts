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
    name: "Clifton 10_2026",
    initialKm: 0,
    limitKm: 750,
    usageType: "daily",
  },
  {
    id: "shoe-2",
    name: "Trabuco",
    initialKm: 0,
    limitKm: 750,
    usageType: "trail",
  },
];

export function isLegacyDefaultShoes(shoes: Shoe[]): boolean {
  if (shoes.length !== DEFAULT_SHOES.length) return false;
  return DEFAULT_SHOES.every((def, idx) => {
    const cur = shoes[idx];
    return (
      Boolean(cur) &&
      cur.id === def.id &&
      cur.name === def.name &&
      cur.initialKm === def.initialKm &&
      cur.limitKm === def.limitKm &&
      cur.usageType === def.usageType
    );
  });
}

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

export interface ResolveShoeOptions {
  date?: string;
  type?: string;
  goal?: string;
  name?: string;
  joseMode?: boolean;
}

function findHoka2025(shoes: Shoe[]): Shoe | undefined {
  return (
    shoes.find((s) => /2025/i.test(s.name)) ??
    shoes.find((s) => /hoka|clifton/i.test(s.name) && !/2026/i.test(s.name)) ??
    shoes.find((s) => s.usageType === "daily") ??
    shoes[0]
  );
}

function findHoka2026(shoes: Shoe[]): Shoe | undefined {
  return (
    shoes.find((s) => /2026/i.test(s.name)) ??
    shoes.find((s) => s.usageType === "long") ??
    shoes.find((s) => s.usageType === "daily") ??
    shoes[0]
  );
}

function findTrabuco(shoes: Shoe[]): Shoe | undefined {
  return (
    shoes.find((s) => /trabuco/i.test(s.name)) ??
    shoes.find((s) => s.usageType === "trail") ??
    shoes.find((s) => s.usageType === "daily") ??
    shoes[0]
  );
}

export function resolveShoeForSession(
  sessionId: string,
  sessionKm: number,
  isTrail: boolean,
  shoes: Shoe[],
  shoeAssignments: Record<string, string>,
  options?: ResolveShoeOptions,
): Shoe | undefined {
  const assignedId = shoeAssignments[sessionId];
  if (assignedId) {
    const found = shoes.find((s) => s.id === assignedId);
    if (found) return found;
  }

  if (options?.joseMode) {
    if (isTrail) return findTrabuco(shoes);

    const weekday = options.date ? new Date(`${options.date}T12:00:00`).getDay() : -1;
    const isLongOrRace =
      sessionKm >= 14 ||
      options.type === "Tirada Larga" ||
      options.type === "Media" ||
      options.type === "Maratón";

    if (!isLongOrRace && (weekday === 1 || weekday === 3)) {
      return findHoka2025(shoes);
    }

    return findHoka2026(shoes);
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
  sessions: { id: string; km: number; date?: string; type?: string; goal?: string }[],
  results: Record<string, { completed?: boolean; km?: number }>,
  shoeAssignments: Record<string, string>,
  options?: {
    joseMode?: boolean;
    activityDetails?: Record<string, { name?: string }>;
    garminRunTypes?: Record<string, string>;
  },
): Map<string, number> {
  const map = new Map<string, number>();
  for (const shoe of shoes) {
    map.set(shoe.id, 0);
  }
  for (const s of sessions) {
    const res = results[s.id];
    if (!res || !res.completed || !res.km || res.km <= 0) continue;
    const detailName = options?.activityDetails?.[s.id]?.name;
    const garminType = options?.garminRunTypes?.[s.id];
    const isTrail =
      garminType === "Trail running" ||
      garminType === "Ultra trail" ||
      s.type === "Trail" ||
      s.type === "TrailRun" ||
      /trail|monta[ñn]a/i.test(`${detailName ?? ""} ${s.goal ?? ""} ${s.id}`);
    const resolved = resolveShoeForSession(
      s.id,
      Math.max(res.km, s.km),
      isTrail,
      shoes,
      shoeAssignments,
      {
        date: s.date,
        type: s.type,
        goal: s.goal,
        name: detailName,
        joseMode: options?.joseMode,
      },
    );
    if (resolved) {
      map.set(resolved.id, (map.get(resolved.id) ?? 0) + res.km);
    }
  }
  return map;
}
