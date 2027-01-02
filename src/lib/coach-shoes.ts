import {
  computeShoeKilometers,
  getShoeStatus,
  resolveShoeForSession,
  type Shoe,
  type ShoeUsageType,
} from "@/lib/shoes";
import {
  detectGarminRunType,
  type ActivityDetails,
  type GarminRunTypeOverrides,
  type Results,
  type Session,
} from "@/lib/training";

export const SHOE_USAGE_LABELS: Record<ShoeUsageType, string> = {
  daily: "rodajes diarios",
  long: "tiradas largas / competición",
  trail: "trail",
  manual: "uso manual / secundarias",
};

export interface ShoeCoachOptions {
  joseMode?: boolean;
  activityDetails?: ActivityDetails;
  garminRunTypes?: GarminRunTypeOverrides;
}

export interface CoachShoeWear {
  id: string;
  name: string;
  usageType: ShoeUsageType;
  usageLabel: string;
  totalKm: number;
  recordedKm: number;
  limitKm: number;
  pct: number;
  statusLabel: string;
}

export interface CoachSessionShoeInfo {
  name: string;
  usageLabel: string;
  totalKm: number;
  limitKm: number;
  statusLabel: string;
}

export function computeCoachShoeWear(
  shoes: readonly Shoe[],
  sessions: readonly Session[],
  results: Results,
  shoeAssignments: Readonly<Record<string, string>>,
  options?: ShoeCoachOptions,
): CoachShoeWear[] {
  if (shoes.length === 0) return [];
  const shoeList = [...shoes];
  const kmMap = computeShoeKilometers(
    shoeList,
    [...sessions],
    results,
    { ...shoeAssignments },
    {
      ...(options?.joseMode ? { joseMode: true } : {}),
      ...(options?.activityDetails ? { activityDetails: options.activityDetails } : {}),
      ...(options?.garminRunTypes ? { garminRunTypes: options.garminRunTypes } : {}),
    },
  );

  return shoeList.map((shoe) => {
    const recordedKm = kmMap.get(shoe.id) ?? 0;
    const totalKm = shoe.initialKm + recordedKm;
    const limitKm = shoe.limitKm || 750;
    const status = getShoeStatus(totalKm, limitKm);
    return {
      id: shoe.id,
      name: shoe.name,
      usageType: shoe.usageType,
      usageLabel: SHOE_USAGE_LABELS[shoe.usageType],
      totalKm,
      recordedKm,
      limitKm,
      pct: limitKm > 0 ? Math.round((totalKm / limitKm) * 100) : 0,
      statusLabel: status.label,
    };
  });
}

export function formatCoachShoeWearLines(wear: readonly CoachShoeWear[]): string[] {
  if (wear.length === 0) {
    return ["- Sin zapatillas configuradas en la app (el corredor no ha registrado pares)."];
  }
  return wear.map(
    (w) =>
      `- ${w.name} (${w.usageLabel}): ${w.totalKm.toFixed(1)} / ${w.limitKm} km acumulados (${w.pct}% del límite · ${w.statusLabel})`,
  );
}

function sessionIsTrail(session: Session, options: ShoeCoachOptions | undefined): boolean {
  const detail = options?.activityDetails?.[session.id];
  const garminType =
    options?.garminRunTypes?.[session.id] ?? detectGarminRunType(detail?.name, session.type);
  const sessionType = String(session.type);
  return (
    garminType === "Trail running" ||
    garminType === "Ultra trail" ||
    sessionType === "Trail" ||
    sessionType === "TrailRun" ||
    /trail|monta[ñn]a/i.test(`${detail?.name ?? ""} ${session.goal}`)
  );
}

export function resolveSessionShoe(
  session: Session,
  shoes: readonly Shoe[],
  shoeAssignments: Readonly<Record<string, string>>,
  results: Results,
  options?: ShoeCoachOptions,
): Shoe | undefined {
  if (shoes.length === 0) return undefined;
  const shoeList = [...shoes];
  const assignedId = shoeAssignments[session.id];
  if (assignedId) {
    const assigned = shoeList.find((s) => s.id === assignedId);
    if (assigned) return assigned;
  }
  const detail = options?.activityDetails?.[session.id];
  const km = Math.max(detail?.distanceKm || results[session.id]?.km || 0, session.km);
  return resolveShoeForSession(
    session.id,
    km,
    sessionIsTrail(session, options),
    shoeList,
    {
      ...shoeAssignments,
    },
    {
      date: session.date,
      type: session.type,
      goal: session.goal,
      ...(detail?.name ? { name: detail.name } : {}),
      ...(options?.joseMode ? { joseMode: true } : {}),
    },
  );
}

export function sessionShoeLabel(
  session: Session,
  shoes: readonly Shoe[],
  shoeAssignments: Readonly<Record<string, string>>,
  results: Results,
  wear: readonly CoachShoeWear[],
  options?: ShoeCoachOptions,
): string {
  const shoe = resolveSessionShoe(session, shoes, shoeAssignments, results, options);
  if (!shoe) return "";
  const w = wear.find((item) => item.id === shoe.id);
  return w ? `${shoe.name} (${w.pct}% del límite)` : shoe.name;
}

export function buildSessionShoeInfo(
  shoe: Shoe,
  wear: readonly CoachShoeWear[],
): CoachSessionShoeInfo {
  const w = wear.find((item) => item.id === shoe.id) ?? computeCoachShoeWear([shoe], [], {}, {})[0];
  const totalKm = w?.totalKm ?? shoe.initialKm;
  const limitKm = w?.limitKm ?? (shoe.limitKm || 750);
  const status = getShoeStatus(totalKm, limitKm);
  return {
    name: shoe.name,
    usageLabel: SHOE_USAGE_LABELS[shoe.usageType],
    totalKm,
    limitKm,
    statusLabel: status.label,
  };
}
