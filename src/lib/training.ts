export type SessionType =
  | "Carrera Grupo"
  | "Carrera Suave"
  | "Tirada Larga"
  | "Activación"
  | "Maratón"
  | "Trail"
  | "10K"
  | "Media";
export const SESSION_TYPES: readonly SessionType[] = [
  "Carrera Grupo",
  "Carrera Suave",
  "Tirada Larga",
  "Activación",
  "Maratón",
  "Trail",
  "10K",
  "Media",
];
export type GarminRunType =
  | "Carrera"
  | "Trail running"
  | "Carrera en cinta"
  | "Carrera en pista"
  | "Carrera virtual"
  | "Ultra trail"
  | "Carrera de obstáculos";
export const GARMIN_RUN_TYPES: readonly GarminRunType[] = [
  "Carrera",
  "Trail running",
  "Carrera en cinta",
  "Carrera en pista",
  "Carrera virtual",
  "Ultra trail",
  "Carrera de obstáculos",
];
export interface Session {
  id: string;
  date: string;
  week: number;
  type: SessionType;
  km: number;
  goal: string;
  gels: number;
  elevationGain?: number;
  specialRace?: boolean;
  extra?: boolean;
}
export const MAX_SESSION_NOTES_LENGTH = 500;
export function roundTo2Decimals(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}
export function sanitizeSessionNotes(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim().slice(0, MAX_SESSION_NOTES_LENGTH);
  return trimmed.length > 0 ? trimmed : undefined;
}
export interface Result {
  km: number;
  seconds: number;
  hr: number;
  cadence: number;
  zones: number[];
  completed: boolean;
  source: "manual" | "Garmin";
  notes?: string;
  thresholdHr?: number;
}
export type Results = Record<string, Result>;
export type Moves = Record<string, string>;
export type TypeOverrides = Record<string, SessionType>;
export type GarminRunTypeOverrides = Record<string, GarminRunType>;
export interface SessionPlanOverride {
  km: number;
  goal: string;
  gels: number;
}
export type SessionPlanOverrides = Record<string, SessionPlanOverride>;
export type TargetModality = "half-marathon" | "marathon" | "long-trail";
export type RacePacingStrategy = "constant" | "negative";
export interface RaceDayStrategy {
  targetTime: string;
  strategy: RacePacingStrategy;
  gels: number;
  carbsPerGel?: number;
  carbsPerHourTarget?: number;
}
export type MilestonePriority = "B" | "C";
export interface CustomMilestone {
  id: string;
  name: string;
  date: string;
  distanceKm: number;
  priority: MilestonePriority;
}
export type ExperienceLevel = "beginner" | "intermediate" | "experienced";
export type RecentRaceDistance = "10k" | "hm";
export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6;
export type SessionsPerWeek = 3 | 4 | 5;
export interface RunnerProfile {
  name: string;
  raceName?: string;
  raceDate: string;
  modality?: TargetModality;
  elevationGain?: number;
  age?: number;
  experience: ExperienceLevel;
  recentDistance?: RecentRaceDistance;
  recentTime?: string;
  targetTime: string;
  thresholdHr: number;
  totalWeeks: number;
  sessionsPerWeek: SessionsPerWeek;
  trainingDays: WeekdayIndex[];
  customMilestones?: CustomMilestone[];
  carbsPerGel?: number;
  carbsPerHourTarget?: number;
  isExamplePlan?: boolean;
  createdAt?: string;
}

export const GEL_DURATION_THRESHOLD_MIN = 75;
export const CARBS_PER_GEL_OPTIONS = [20, 22, 25, 30, 35, 40, 45, 50, 55] as const;
export const DEFAULT_CARBS_PER_GEL = 25;
export const CARBS_PER_HOUR_OPTIONS = [30, 45, 60, 75, 90] as const;
export const DEFAULT_CARBS_PER_HOUR = 60;

export const STRENGTH_TRANSFER_RECOMMENDATION =
  "6 x 80m progresivos suaves al terminar la sesión de fuerza/gimnasio";
export const PRECOMPETITIVE_ACTIVATION_TITLE = "Activación Precompetitiva";
export const PRECOMPETITIVE_ACTIVATION_DETAIL =
  "20 minutos de trote muy suave (Z1) + 5 progresivos cortos de 60 metros + movilidad/flexibilidad suave";
export const PRECOMPETITIVE_ACTIVATION_GOAL = `${PRECOMPETITIVE_ACTIVATION_TITLE}: ${PRECOMPETITIVE_ACTIVATION_DETAIL}`;

export interface WeekStrengthTransferInfo {
  recommended: boolean;
  reason: "carga" | "descarga" | "competicion";
  title: string;
  recommendation: string | null;
  detail: string;
}

export function normalizeCarbsPerGel(value?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_CARBS_PER_GEL;
  }
  return Math.max(10, Math.min(80, Math.round(value)));
}

export function normalizeCarbsPerHour(value?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return DEFAULT_CARBS_PER_HOUR;
  }
  return Math.max(15, Math.min(120, Math.round(value)));
}

export function defaultCarbsPerHourForExperience(experience?: ExperienceLevel): number {
  if (experience === "beginner") return 45;
  if (experience === "experienced") return 75;
  return DEFAULT_CARBS_PER_HOUR;
}

export function estimateLthr(age: number, experience: ExperienceLevel): number {
  const safeAge = Math.max(15, Math.min(90, Math.round(age || 35)));
  const maxHr = 208 - 0.7 * safeAge;
  const pct = experience === "beginner" ? 0.84 : experience === "experienced" ? 0.9 : 0.87;
  return Math.max(130, Math.min(200, Math.round(maxHr * pct)));
}
export interface MilestoneSpec {
  date: string;
  name: string;
}
export interface HrZoneInfo {
  zone: 1 | 2 | 3 | 4 | 5;
  code: string;
  name: string;
  range: string;
  min?: number;
  max?: number;
  colorVar: string;
}
export interface TrainingPaces {
  rmCenterSec: number;
  rmLowSec: number;
  rmHighSec: number;
  rmRange: string;
  rmCenterLabel: string;
  z2LowSec: number;
  z2HighSec: number;
  z2Range: string;
  z1LowSec: number;
  z1HighSec: number;
  z1Range: string;
  z4LowSec: number;
  z4HighSec: number;
  z4Range: string;
  longLowSec: number;
  longHighSec: number;
  longRange: string;
}
export interface GeneratedTrainingPlan {
  profile: RunnerProfile;
  plan: Session[];
  weekLabels: Record<number, string>;
  strengthTransferWeeks: Record<number, string>;
  milestones: MilestoneSpec[];
  startDate: string;
  raceDate: string;
  totalWeeks: number;
  thresholdHr: number;
  paces: TrainingPaces;
  hrZones: HrZoneInfo[];
}
export const DEFAULT_TRAINING_DAYS: Record<SessionsPerWeek, WeekdayIndex[]> = {
  3: [0, 2, 5],
  4: [0, 2, 3, 5],
  5: [0, 1, 2, 3, 5],
};
export const START = "2026-11-30";
export const RACE = "2027-04-25";
export const THRESHOLD = 166;
export const MIN_THRESHOLD_HR = 100;
export const MAX_THRESHOLD_HR = 230;
export function normalizeThresholdHr(value?: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return THRESHOLD;
  }
  return Math.max(MIN_THRESHOLD_HR, Math.min(MAX_THRESHOLD_HR, Math.round(value)));
}
export const DEFAULT_SUB4_PROFILE: RunnerProfile = {
  name: "",
  raceName: "Maratón Rock´n´Roll Madrid",
  raceDate: RACE,
  experience: "intermediate",
  targetTime: "04:00:00",
  thresholdHr: THRESHOLD,
  totalWeeks: 21,
  sessionsPerWeek: 4,
  trainingDays: [0, 2, 3, 5],
  isExamplePlan: true,
};
export const weekLabels: Record<number, string> = {
  4: "Descarga",
  8: "Descarga",
  12: "Descarga",
  14: "Pico",
  16: "Descarga",
  18: "Tapering 1",
  19: "Tapering 2",
  20: "Tapering 3",
  21: "Semana Maratón",
};
type WeekInput = [number[], string[], number];
const weeks: WeekInput[] = [
  [[8, 8, 8, 18], ["Series Z4", "Tempo 149–154 ppm", "Z2 134–148 ppm", "18 km Z2"], 2],
  [[9, 9, 8, 20], ["Series Z4", "Tempo", "Z2", "20 km Z2"], 3],
  [[10, 10, 9, 22], ["Series Z4", "Tempo", "Z2", "18 km Z2 + 4 km a 5:35–5:40"], 3],
  [[8, 8, 7, 15], ["Z2", "Z2", "Z1–Z2", "15 km suaves <138 ppm"], 2],
  [[10, 10, 9, 23], ["Series Z4", "Tempo", "Z2", "23 km Z2"], 4],
  [
    [10, 11, 9, 25],
    ["Series Z4", "5 km ritmo maratón 5:35–5:40", "Z2", "20 km Z2 + 5 km a 5:35–5:40"],
    4,
  ],
  [[11, 11, 9, 27], ["Series largas Z4", "6 km ritmo maratón", "Z2", "27 km Z2 constante"], 5],
  [[8, 9, 7, 18], ["Z2", "Z2", "Z1–Z2", "18 km suaves <140 ppm"], 3],
  [[11, 11, 10, 26], ["Series Z4", "6 km ritmo maratón", "Z2", "20 km Z2 + 6 km a 5:35–5:40"], 5],
  [[11, 12, 9, 28], ["Series 2000 m Z4", "7 km ritmo maratón", "Z2", "28 km Z2 constante"], 5],
  [[11, 12, 10, 29], ["Series Z4", "8 km ritmo maratón", "Z2", "21 km Z2 + 8 km a 5:35–5:40"], 5],
  [[9, 9, 8, 19], ["Z2", "Z2", "Z1–Z2", "19 km suaves <142 ppm"], 3],
  [
    [12, 12, 10, 30],
    ["Series 2000–3000 m Z4", "8 km ritmo maratón", "Z2", "22 km Z2 + 8 km a 5:35–5:40"],
    6,
  ],
  [
    [12, 13, 10, 32],
    ["Series Z4", "9 km ritmo maratón", "Z2", "PICO MÁXIMO · 22 km Z2 + 10 km a 5:35–5:40"],
    6,
  ],
  [[11, 12, 10, 30], ["Series Z4", "8 km ritmo maratón", "Z2", "20 km Z2 + 10 km a 5:35–5:40"], 6],
  [[9, 9, 8, 20], ["Z2", "Z2", "Z1–Z2", "20 km suaves <142 ppm"], 3],
  [
    [11, 13, 10, 28],
    [
      "Series Z4",
      "10 km ritmo maratón",
      "Z2",
      "ÚLTIMA TIRADA LARGA · 18 km Z2 + 10 km a 5:35–5:40",
    ],
    5,
  ],
  [
    [10, 11, 8, 22],
    ["Series cortas vivas", "6 km ritmo maratón", "Z2", "16 km Z2 + 6 km a 5:35–5:40"],
    4,
  ],
  [
    [9, 9, 7, 16],
    ["Cambios de ritmo cortos", "5 km ritmo maratón", "Z2", "12 km Z2 + 4 km a 5:35–5:40"],
    2,
  ],
  [[8, 8, 6, 12], ["4 rectas", "3 km ritmo maratón", "Suaves <138 ppm", "12 km Z2 cómoda"], 1],
  [
    [7, 6, 3, 42.2],
    [
      "Suaves en grupo",
      "Suaves + 2 km a 5:35",
      PRECOMPETITIVE_ACTIVATION_GOAL,
      "Objetivo Sub-4h · 5:35–5:40 min/km · 138–152 ppm",
    ],
    8,
  ],
];
export const plan: Session[] = weeks.flatMap(([kms, goals, gels], i) =>
  kms.map((km, j) => {
    const offsets = i === 20 ? [0, 2, 5, 6] : [0, 2, 3, 5];
    const date = new Date(`${START}T12:00:00Z`);
    date.setUTCDate(date.getUTCDate() + i * 7 + (offsets[j] ?? 0));
    const type: SessionType =
      i === 20 && j === 3
        ? "Maratón"
        : i === 20 && j === 2
          ? "Activación"
          : j === 3
            ? "Tirada Larga"
            : j === 2
              ? "Carrera Suave"
              : "Carrera Grupo";
    return {
      id: `w${i + 1}-s${j + 1}`,
      date: date.toISOString().slice(0, 10),
      week: i + 1,
      type,
      km,
      goal: goals[j] ?? "",
      gels: j === 3 ? gels : 0,
    };
  }),
);
export function isDate(value: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value));
}
export function weekDays(date: string) {
  const day = new Date(`${date}T12:00:00Z`);
  const monday = new Date(day);
  monday.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const next = new Date(monday);
    next.setUTCDate(monday.getUTCDate() + i);
    return next.toISOString().slice(0, 10);
  });
}
export function applyMoves(sessions: Session[], moves: Moves): Session[] {
  const dates = new Map(sessions.map((s) => [s.id, s.date]));
  const byId = new Map(sessions.map((s) => [s.id, s]));
  for (const [id, target] of Object.entries(moves)) {
    const mover = byId.get(id);
    if (!mover || !isDate(target)) continue;
    const from = dates.get(id);
    if (!from || from === target) continue;
    const occupant = sessions.find((s) => s.id !== id && dates.get(s.id) === target);
    dates.set(id, target);
    if (occupant) dates.set(occupant.id, from);
  }
  return sessions.map((s) => ({ ...s, date: dates.get(s.id) ?? s.date }));
}
export function applyTypeOverrides(sessions: Session[], typeOverrides: TypeOverrides): Session[] {
  return sessions.map((s) => {
    const override = typeOverrides[s.id];
    return override && SESSION_TYPES.includes(override) ? { ...s, type: override } : s;
  });
}
export function applyPlanOverrides(
  sessions: Session[],
  planOverrides: SessionPlanOverrides,
): Session[] {
  return sessions.map((s) => {
    const override = planOverrides[s.id];
    if (!override) return s;
    const km = Number.isFinite(override.km)
      ? Math.max(0, Math.min(300, Math.round(override.km * 100) / 100))
      : s.km;
    const gels = Number.isFinite(override.gels)
      ? Math.max(0, Math.min(30, Math.round(override.gels)))
      : s.gels;
    const goal =
      typeof override.goal === "string" && override.goal.trim()
        ? override.goal.trim().slice(0, 200)
        : s.goal;
    return { ...s, km, goal, gels };
  });
}
export function migrateResults(results: Results, sessions: Session[] = plan): Results {
  const byDate = new Map(sessions.map((s) => [s.date, s.id]));
  const next: Results = {};
  for (const [key, value] of Object.entries(results)) {
    const id = byDate.get(key) ?? key;
    next[id] = {
      ...value,
      km: roundTo2Decimals(value.km),
      seconds: Math.round(value.seconds || 0),
      hr: Math.round(value.hr || 0),
      cadence: Math.round(value.cadence || 0),
      ...(typeof value.thresholdHr === "number" && Number.isFinite(value.thresholdHr)
        ? { thresholdHr: normalizeThresholdHr(value.thresholdHr) }
        : {}),
    };
  }
  return next;
}
export function mondayOfDate(date: string): string {
  const day = new Date(`${date}T12:00:00Z`);
  const monday = new Date(day);
  monday.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}
export function weekdayOfDate(date: string): WeekdayIndex {
  const day = new Date(`${date}T12:00:00Z`);
  return ((day.getUTCDay() + 6) % 7) as WeekdayIndex;
}
export function addDays(date: string, days: number): string {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
}
export function computePlanStartDate(raceDate: string, totalWeeks: number): string {
  const weeksCount = Math.max(8, Math.min(24, Math.round(totalWeeks || 21)));
  const raceMonday = mondayOfDate(isDate(raceDate) ? raceDate : RACE);
  return addDays(raceMonday, -(weeksCount - 1) * 7);
}
export function currentWeek(today: string, startDate = START, totalWeeks = 21) {
  return Math.max(
    1,
    Math.min(totalWeeks, Math.floor((Date.parse(today) - Date.parse(startDate)) / 604800000) + 1),
  );
}
export function daysToRace(today: string, raceDate = RACE) {
  return Math.max(0, Math.ceil((Date.parse(raceDate) - Date.parse(today)) / 86400000));
}
export const milestones = [
  { date: "2026-12-13", name: "Trail de Cercedilla" },
  { date: "2026-12-31", name: "San Silvestre Vallecana" },
  { date: "2027-02-20", name: "Trail Minitrail do Castelo 19K" },
  { date: "2027-03-06", name: "La tirada más larga" },
  { date: "2027-04-10", name: "Media Maratón de Mérida" },
  { date: "2027-04-25", name: "Maratón de Madrid" },
] as const;
export function currentMilestone(
  today: string,
  list: readonly MilestoneSpec[] = milestones,
): MilestoneSpec | null {
  return (
    [...list].sort((a, b) => a.date.localeCompare(b.date)).find((m) => m.date >= today) ?? null
  );
}
export function computeHrZoneBounds(thresholdHr = THRESHOLD) {
  const lthr = Math.max(100, Math.min(230, Math.round(thresholdHr || THRESHOLD)));
  const z2Min = Math.round(lthr * 0.81);
  const z2Max = Math.round(lthr * 0.89);
  const z3Min = z2Max + 1;
  const z3Max = Math.round(lthr * 0.93);
  const z4Min = z3Max + 1;
  const z4Max = lthr;
  return { lthr, z1Max: z2Min - 1, z2Min, z2Max, z3Min, z3Max, z4Min, z4Max };
}
export function computeHrZones(thresholdHr = THRESHOLD): HrZoneInfo[] {
  const b = computeHrZoneBounds(thresholdHr);
  return [
    {
      zone: 1,
      code: "Z1",
      name: "Recuperación",
      range: `< ${b.z2Min} ppm`,
      max: b.z1Max,
      colorVar: "var(--zone-1)",
    },
    {
      zone: 2,
      code: "Z2",
      name: "Base aeróbica",
      range: `${b.z2Min}–${b.z2Max} ppm`,
      min: b.z2Min,
      max: b.z2Max,
      colorVar: "var(--zone-2)",
    },
    {
      zone: 3,
      code: "Z3",
      name: "Tempo",
      range: `${b.z3Min}–${b.z3Max} ppm`,
      min: b.z3Min,
      max: b.z3Max,
      colorVar: "var(--zone-3)",
    },
    {
      zone: 4,
      code: "Z4",
      name: "Umbral",
      range: `${b.z4Min}–${b.z4Max} ppm`,
      min: b.z4Min,
      max: b.z4Max,
      colorVar: "var(--zone-4)",
    },
    {
      zone: 5,
      code: "Z5",
      name: "VO₂máx",
      range: `> ${b.z4Max} ppm`,
      min: b.z4Max + 1,
      colorVar: "var(--zone-5)",
    },
  ];
}
export function zone(hr: number, thresholdHr = THRESHOLD) {
  const b = computeHrZoneBounds(thresholdHr);
  return hr < b.z2Min ? 1 : hr <= b.z2Max ? 2 : hr <= b.z3Max ? 3 : hr <= b.z4Max ? 4 : 5;
}
export function duration(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), Math.floor(seconds % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}
export function formatShortDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
export function distanceStatus(actualKm: number, targetKm: number) {
  return actualKm < targetKm ? "below" : actualKm > targetKm ? "above" : "equal";
}
export function formatPaceSeconds(secPerKm: number): string {
  if (!Number.isFinite(secPerKm) || secPerKm <= 0) return "—";
  const rounded = Math.round(secPerKm);
  return `${Math.floor(rounded / 60)}:${String(rounded % 60).padStart(2, "0")}`;
}
export function pace(km: number, seconds: number) {
  if (!km || !seconds) return "—";
  const s = Math.round(seconds / km);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
export function parseDuration(value: string) {
  const p = value.trim().split(":").map(Number);
  if (
    p.length !== 3 ||
    p.some((v) => !Number.isFinite(v) || v < 0) ||
    (p[1] ?? 0) > 59 ||
    (p[2] ?? 0) > 59
  )
    throw new Error("Introduce el tiempo en formato HH:MM:SS.");
  return (p[0] ?? 0) * 3600 + (p[1] ?? 0) * 60 + (p[2] ?? 0);
}
export function parseFlexibleDuration(value: string): number {
  const trimmed = value.trim();
  if (!trimmed) throw new Error("Introduce un tiempo válido.");
  const parts = trimmed.split(":").map(Number);
  if (parts.some((v) => !Number.isFinite(v) || v < 0)) {
    throw new Error("Usa formato MM:SS o H:MM:SS.");
  }
  if (parts.length === 2) {
    const [mins, secs] = parts;
    if ((secs ?? 0) > 59 || (mins ?? 0) > 300) throw new Error("Usa formato MM:SS.");
    const total = (mins ?? 0) * 60 + (secs ?? 0);
    if (total <= 0) throw new Error("El tiempo debe ser mayor que cero.");
    return total;
  }
  if (parts.length === 3) {
    const total = parseDuration(trimmed);
    if (total <= 0) throw new Error("El tiempo debe ser mayor que cero.");
    return total;
  }
  throw new Error("Usa formato MM:SS (ej. 45:00) o H:MM:SS (ej. 1:42:00).");
}
export function predictTargetTimeRiegel(
  recentSeconds: number,
  recentDistanceKm: number,
  targetModality: TargetModality = "marathon",
  elevationGain = 0,
): number {
  if (recentSeconds <= 0 || recentDistanceKm <= 0) return 0;
  let targetDistanceKm = 42.195;
  if (targetModality === "half-marathon") {
    targetDistanceKm = 21.0975;
  } else if (targetModality === "long-trail") {
    const equivKm = 42.195 + Math.max(0, elevationGain) / 100;
    targetDistanceKm = equivKm;
  }
  return Math.round(recentSeconds * Math.pow(targetDistanceKm / recentDistanceKm, 1.06));
}

export function predictMarathonRiegel(recentSeconds: number, recentDistanceKm: number): number {
  return predictTargetTimeRiegel(recentSeconds, recentDistanceKm, "marathon");
}

export function computeTrainingPaces(
  targetSeconds: number,
  modalityOrDistance?: TargetModality | number,
  elevationGain?: number,
): TrainingPaces {
  let distanceKm = 42.195;
  if (typeof modalityOrDistance === "number" && modalityOrDistance > 0) {
    distanceKm = modalityOrDistance;
  } else if (modalityOrDistance === "half-marathon") {
    distanceKm = 21.0975;
  } else if (modalityOrDistance === "long-trail") {
    distanceKm = 42.195 + Math.max(0, elevationGain ?? 1500) / 100;
  }

  const isHalfMarathon =
    modalityOrDistance === "half-marathon" || Math.abs(distanceKm - 21.0975) < 0.5;
  const isMarathon =
    !isHalfMarathon &&
    (modalityOrDistance === "marathon" ||
      modalityOrDistance === undefined ||
      Math.abs(distanceKm - 42.195) < 0.5);

  const safeTarget = Math.max(
    isHalfMarathon ? 3600 : 7200,
    Math.min(43200, Math.round(targetSeconds || (isHalfMarathon ? 6300 : 14400))),
  );
  const isSub4Default = isMarathon && safeTarget === 14400;

  const rmHighSec = isSub4Default ? 340 : Math.round(safeTarget / distanceKm);
  const rmLowSec = Math.max(150, rmHighSec - 5);
  const z2LowSec = isSub4Default ? 355 : isHalfMarathon ? rmHighSec + 25 : rmHighSec + 15;
  const z2HighSec = isSub4Default ? 380 : isHalfMarathon ? rmHighSec + 55 : rmHighSec + 40;
  const z1LowSec = isSub4Default ? 365 : isHalfMarathon ? rmHighSec + 40 : rmHighSec + 25;
  const z1HighSec = isSub4Default ? 395 : isHalfMarathon ? rmHighSec + 75 : rmHighSec + 55;
  const z4LowSec = Math.max(150, isHalfMarathon ? rmHighSec - 25 : rmHighSec - 35);
  const z4HighSec = Math.max(165, isHalfMarathon ? rmHighSec - 10 : rmHighSec - 15);
  const longLowSec = isSub4Default ? 350 : isHalfMarathon ? rmHighSec + 15 : rmHighSec + 10;
  const longHighSec = isSub4Default ? 375 : isHalfMarathon ? rmHighSec + 45 : rmHighSec + 35;

  return {
    rmCenterSec: rmLowSec,
    rmLowSec,
    rmHighSec,
    rmRange: `${formatPaceSeconds(rmLowSec)}–${formatPaceSeconds(rmHighSec)}`,
    rmCenterLabel: formatPaceSeconds(rmLowSec),
    z2LowSec,
    z2HighSec,
    z2Range: `${formatPaceSeconds(z2LowSec)}–${formatPaceSeconds(z2HighSec)}`,
    z1LowSec,
    z1HighSec,
    z1Range: `${formatPaceSeconds(z1LowSec)}–${formatPaceSeconds(z1HighSec)}`,
    z4LowSec,
    z4HighSec,
    z4Range: `${formatPaceSeconds(z4LowSec)}–${formatPaceSeconds(z4HighSec)}`,
    longLowSec,
    longHighSec,
    longRange: `${formatPaceSeconds(longLowSec)}–${formatPaceSeconds(longHighSec)}`,
  };
}
const DESCARGA_TEMPLATE_INDICES = new Set([3, 7, 11, 15]);
const BUILD_TEMPLATE_INDICES = [0, 1, 2, 4, 5, 6, 8, 9, 10, 12];
function buildTemplateWeekSequence(totalWeeks: number): number[] {
  if (totalWeeks === 21) return Array.from({ length: 21 }, (_, i) => i);
  const tail =
    totalWeeks >= 14
      ? [13, 14, 15, 16, 17, 18, 19, 20]
      : totalWeeks >= 11
        ? [13, 15, 16, 17, 18, 19, 20]
        : [13, 15, 17, 18, 19, 20];
  const prefixCount = Math.max(1, totalWeeks - tail.length);
  const prefix: number[] = [];
  for (let i = 0; i < prefixCount; i += 1) {
    const isDescargaSlot = prefixCount >= 5 && i > 0 && i < prefixCount - 1 && (i + 1) % 4 === 0;
    if (isDescargaSlot) {
      prefix.push(i < 5 ? 3 : i < 9 ? 7 : 11);
    } else {
      const ratio = prefixCount === 1 ? 0 : i / Math.max(1, prefixCount - 1);
      const sampledIdx =
        BUILD_TEMPLATE_INDICES[
          Math.min(
            BUILD_TEMPLATE_INDICES.length - 1,
            Math.round(ratio * (BUILD_TEMPLATE_INDICES.length - 1)),
          )
        ] ?? 0;
      prefix.push(sampledIdx);
    }
  }
  return [...prefix, ...tail].slice(0, totalWeeks);
}
export function normalizeTrainingDays(
  sessionsPerWeek: SessionsPerWeek,
  days: readonly WeekdayIndex[],
): WeekdayIndex[] {
  const unique = Array.from(new Set(days.filter((d): d is WeekdayIndex => d >= 0 && d <= 6))).sort(
    (a, b) => a - b,
  );
  if (unique.length === sessionsPerWeek) return unique;
  if (unique.length > sessionsPerWeek) return unique.slice(0, sessionsPerWeek);
  const fallback = DEFAULT_TRAINING_DAYS[sessionsPerWeek];
  const combined = [...unique];
  for (const d of fallback) {
    if (combined.length >= sessionsPerWeek) break;
    if (!combined.includes(d)) combined.push(d);
  }
  for (
    let d = 0 as WeekdayIndex;
    d <= 6 && combined.length < sessionsPerWeek;
    d = (d + 1) as WeekdayIndex
  ) {
    if (!combined.includes(d)) combined.push(d);
  }
  return combined.sort((a, b) => a - b);
}
function personalizeGoalText(
  goal: string,
  paces: TrainingPaces,
  bounds: ReturnType<typeof computeHrZoneBounds>,
  targetShort: string,
): string {
  return goal
    .replace(/5:35–5:40/g, paces.rmRange)
    .replace(/5:35/g, paces.rmCenterLabel)
    .replace(/134–148 ppm/g, `${bounds.z2Min}–${bounds.z2Max} ppm`)
    .replace(/149–154 ppm/g, `${bounds.z3Min}–${bounds.z3Max} ppm`)
    .replace(/138–152 ppm/g, `${bounds.z2Min + 4}–${bounds.z3Max - 2} ppm`)
    .replace(/<138 ppm/g, `<${Math.max(bounds.z1Max, bounds.z2Min + 2)} ppm`)
    .replace(/<140 ppm/g, `<${Math.max(bounds.z1Max + 2, bounds.z2Min + 4)} ppm`)
    .replace(/<142 ppm/g, `<${Math.max(bounds.z1Max + 4, bounds.z2Min + 6)} ppm`)
    .replace(/Sub-4h/g, `Objetivo ${targetShort}`);
}
function adjustBeginnerLongGoal(goal: string, originalKm: number, cappedKm: number): string {
  if (originalKm === cappedKm) return goal;
  const plusMatch = /^([^0-9]*)(\d+)\s*km\s*Z2\s*\+\s*(\d+)\s*km(.*)$/i.exec(goal);
  if (plusMatch) {
    const prefix = plusMatch[1] ?? "";
    const fastKm = Number(plusMatch[3] ?? 0);
    const suffix = plusMatch[4] ?? "";
    const adjustedFast = Math.min(fastKm, Math.max(4, Math.round(cappedKm * 0.3)));
    const z2Km = Math.max(8, cappedKm - adjustedFast);
    return `${prefix}${z2Km} km Z2 + ${adjustedFast} km${suffix}`;
  }
  return goal.replace(new RegExp(`\\b${originalKm}\\s*km\\b`, "i"), `${cappedKm} km`);
}
function computePreRaceWeekOffsets(
  chosenDays: WeekdayIndex[],
  raceDayOffset: WeekdayIndex,
  count: number,
): WeekdayIndex[] {
  const beforeRace = chosenDays.filter((d) => d < raceDayOffset);
  if (beforeRace.length >= count) {
    const selected = beforeRace.slice(0, count);
    if (raceDayOffset >= 1 && !selected.includes((raceDayOffset - 1) as WeekdayIndex)) {
      selected[selected.length - 1] = (raceDayOffset - 1) as WeekdayIndex;
    }
    return selected.sort((a, b) => a - b);
  }
  const pool: WeekdayIndex[] = [];
  for (let d = 0 as WeekdayIndex; d < raceDayOffset; d = (d + 1) as WeekdayIndex) {
    pool.push(d);
  }
  for (const d of beforeRace) {
    if (!pool.includes(d)) pool.push(d);
  }
  const result = new Set<WeekdayIndex>(beforeRace);
  if (raceDayOffset >= 1) result.add((raceDayOffset - 1) as WeekdayIndex);
  for (const d of pool) {
    if (result.size >= count) break;
    result.add(d);
  }
  while (result.size < count) {
    for (let d = 0 as WeekdayIndex; d <= 6 && result.size < count; d = (d + 1) as WeekdayIndex) {
      if (d !== raceDayOffset) result.add(d);
    }
  }
  return Array.from(result)
    .slice(0, count)
    .sort((a, b) => a - b);
}
export function isDefaultExampleProfile(profile: RunnerProfile): boolean {
  if (profile.isExamplePlan) return true;
  let targetSec = 14400;
  try {
    targetSec = parseDuration(profile.targetTime);
  } catch {
    return false;
  }
  const days = normalizeTrainingDays(profile.sessionsPerWeek, profile.trainingDays);
  return (
    profile.raceDate === RACE &&
    profile.totalWeeks === 21 &&
    targetSec === 14400 &&
    profile.thresholdHr === THRESHOLD &&
    profile.experience !== "beginner" &&
    profile.sessionsPerWeek === 4 &&
    days.join(",") === "0,2,3,5"
  );
}
export type PlanVariant = "jose-2027";
export const JOSE_MILESTONES: readonly MilestoneSpec[] = [
  { date: "2026-12-13", name: "Trail de Cercedilla" },
  { date: "2026-12-31", name: "San Silvestre Vallecana" },
  { date: "2027-02-20", name: "Trail de Quiroga" },
  { date: "2027-03-06", name: "La tirada más larga" },
  { date: "2027-04-10", name: "Media Maratón de Mérida" },
  { date: "2027-04-25", name: "Maratón de Madrid" },
];

export function applyJosePlanAdaptations(generated: GeneratedTrainingPlan): GeneratedTrainingPlan {
  const nextPlan: Session[] = [];

  for (const s of generated.plan) {
    // Semana 2 (Dom 13 Dic): Trail Cercedilla (+510 m) como carrera especial
    if (s.date === "2026-12-12" || s.id === "w2-s4") {
      nextPlan.push({
        ...s,
        date: "2026-12-13",
        type: "Trail",
        goal: "Trail Cercedilla",
        gels: 0,
        elevationGain: 510,
        specialRace: true,
      });
      continue;
    }

    // Semana 5 (28 Dic - 3 Ene): suavizar Lun/Mié/Sáb y fijar San Silvestre Vallecana el Jue 31 Dic
    if (s.date === "2026-12-28" || s.id === "w5-s1") {
      nextPlan.push({
        ...s,
        km: 9,
        type: "Carrera Grupo",
        goal: "Rodaje Z2 + cambios suaves (sin series fuertes)",
      });
      continue;
    }
    if (s.date === "2026-12-30" || s.id === "w5-s2") {
      nextPlan.push({
        ...s,
        km: 6,
        type: "Activación",
        goal: "Trote suave Z1–Z2 + 4 progresivos",
      });
      continue;
    }
    if (s.date === "2026-12-31" || s.id === "w5-s3") {
      nextPlan.push({
        ...s,
        date: "2026-12-31",
        km: 10,
        type: "10K",
        goal: "San Silvestre Vallecana · Carrera 10K (Z4 / ritmo vivo)",
      });
      continue;
    }
    if (s.date === "2027-01-02" || s.id === "w5-s4") {
      nextPlan.push({
        ...s,
        km: 20,
        type: "Tirada Larga",
        goal: "20 km suaves Z2 (134–145 ppm)",
      });
      continue;
    }

    // Semana 12 (15 - 21 Feb): suavizar Lun/Mié, descanso Jueves y Trail de Quiroga el Sáb 20 Feb
    if (s.date === "2027-02-15" || s.id === "w12-s1") {
      nextPlan.push({
        ...s,
        km: 8,
        type: "Carrera Suave",
        goal: "8 km Z1 (<134 ppm)",
      });
      continue;
    }
    if (s.date === "2027-02-17" || s.id === "w12-s2") {
      nextPlan.push({
        ...s,
        km: 6,
        type: "Carrera Suave",
        goal: "6 km Z1 (<134 ppm)",
      });
      continue;
    }
    if (s.date === "2027-02-18" || s.id === "w12-s3") {
      continue;
    }
    if (s.date === "2027-02-20" || s.id === "w12-s4") {
      nextPlan.push({
        ...s,
        date: "2027-02-20",
        km: 19,
        type: "Trail",
        goal: "Trail de Quiroga (19 km / +1.000 m) · Regular subidas y bajadas con paso corto",
      });
      continue;
    }

    // Semana 19 (5 - 11 Abr): suavizar Lun/Mié, descanso Jueves y MM Mérida el Sáb 10 Abr
    if (s.date === "2027-04-05" || s.id === "w19-s1") {
      nextPlan.push({
        ...s,
        km: 8,
        type: "Carrera Grupo",
        goal: "8 km suaves + 4 progresivos",
      });
      continue;
    }
    if (s.date === "2027-04-07" || s.id === "w19-s2") {
      nextPlan.push({
        ...s,
        km: 6,
        type: "Activación",
        goal: "6 km cómodos a ritmo suave",
      });
      continue;
    }
    if (s.date === "2027-04-08" || s.id === "w19-s3") {
      continue;
    }
    if (s.date === "2027-04-10" || s.id === "w19-s4") {
      nextPlan.push({
        ...s,
        date: "2027-04-10",
        km: 21.1,
        type: "Media",
        goal: "Media Maratón de Mérida (21,1 km) · Ensayo oficial a ritmo maratón (5:35–5:40/km)",
      });
      continue;
    }

    nextPlan.push(s);
  }

  // Asegurar que la San Silvestre Vallecana del 31 de diciembre exista aunque el usuario eligiera 3 días/semana
  if (!nextPlan.some((s) => s.date === "2026-12-31")) {
    nextPlan.push({
      id: "w5-s3",
      date: "2026-12-31",
      week: 5,
      type: "10K",
      km: 10,
      goal: "San Silvestre Vallecana · Carrera 10K (Z4 / ritmo vivo)",
      gels: 0,
    });
    nextPlan.sort((a, b) => a.date.localeCompare(b.date));
  } else {
    nextPlan.sort((a, b) => a.date.localeCompare(b.date));
  }

  return {
    ...generated,
    plan: nextPlan,
    milestones: [...JOSE_MILESTONES],
  };
}

export function getWeekStrengthTransferRecommendation(params: {
  week: number;
  totalWeeks: number;
  weekLabels?: Record<number, string>;
  sessions: Session[];
  modality?: TargetModality;
}): WeekStrengthTransferInfo {
  const label = params.weekLabels?.[params.week] ?? "";
  if (/descarga|tapering/i.test(label)) {
    return {
      recommended: false,
      reason: "descarga",
      title: "Transferencia post-fuerza",
      recommendation: null,
      detail:
        "Semana de descarga/tapering: prioriza la recuperación muscular sin progresivos tras la fuerza.",
    };
  }
  const weekSessions = params.sessions.filter((s) => s.week === params.week && !s.extra);
  const isCompetition =
    params.week === params.totalWeeks ||
    /semana\s*(marat[oó]n|carrera)|competici[oó]n/i.test(label) ||
    weekSessions.some((s) => {
      if (/Carrera C/i.test(s.goal)) return false;
      if (s.specialRace) return true;
      if (s.type === "Maratón" || s.type === "Media" || s.type === "10K") return true;
      if (s.type === "Trail" && params.modality !== "long-trail") return true;
      return false;
    });
  if (isCompetition) {
    return {
      recommended: false,
      reason: "competicion",
      title: "Transferencia post-fuerza",
      recommendation: null,
      detail:
        "Semana de competición: reserva las piernas para la prueba sin carga adicional tras la fuerza.",
    };
  }
  return {
    recommended: true,
    reason: "carga",
    title: "Transferencia post-fuerza",
    recommendation: STRENGTH_TRANSFER_RECOMMENDATION,
    detail: "Transfiere el trabajo muscular a la técnica de carrera sin añadir fatiga.",
  };
}

function buildStrengthTransferWeeks(
  totalWeeks: number,
  weekLabelsMap: Record<number, string>,
  sessions: Session[],
  modality?: TargetModality,
): Record<number, string> {
  const result: Record<number, string> = {};
  for (let week = 1; week <= totalWeeks; week += 1) {
    const info = getWeekStrengthTransferRecommendation({
      week,
      totalWeeks,
      weekLabels: weekLabelsMap,
      sessions,
      modality,
    });
    if (info.recommended && info.recommendation) {
      result[week] = info.recommendation;
    }
  }
  return result;
}

export function generateTrainingPlan(
  rawProfile: RunnerProfile,
  options?: { planVariant?: PlanVariant },
): GeneratedTrainingPlan {
  const totalWeeks = Math.max(8, Math.min(24, Math.round(rawProfile.totalWeeks || 21)));
  const sessionsPerWeek: SessionsPerWeek =
    rawProfile.sessionsPerWeek === 3 || rawProfile.sessionsPerWeek === 5
      ? rawProfile.sessionsPerWeek
      : 4;
  const trainingDays = normalizeTrainingDays(sessionsPerWeek, rawProfile.trainingDays);
  const raceDate = isDate(rawProfile.raceDate) ? rawProfile.raceDate : RACE;
  const thresholdHr = Math.max(100, Math.min(230, Math.round(rawProfile.thresholdHr || THRESHOLD)));
  let targetSeconds = 14400;
  try {
    targetSeconds = parseDuration(rawProfile.targetTime);
  } catch {
    targetSeconds = 14400;
  }
  const profile: RunnerProfile = {
    ...rawProfile,
    name: rawProfile.name.trim() || "Corredor",
    raceDate,
    thresholdHr,
    totalWeeks,
    sessionsPerWeek,
    trainingDays,
  };
  const paces = computeTrainingPaces(targetSeconds, profile.modality, profile.elevationGain);
  const bounds = computeHrZoneBounds(thresholdHr);
  const hrZones = computeHrZones(thresholdHr);
  const targetShort = formatShortDuration(targetSeconds);

  const finalize = (
    result: Omit<GeneratedTrainingPlan, "strengthTransferWeeks">,
  ): GeneratedTrainingPlan => {
    const baseResult: GeneratedTrainingPlan = {
      ...result,
      strengthTransferWeeks: buildStrengthTransferWeeks(
        result.totalWeeks,
        result.weekLabels,
        result.plan,
        result.profile.modality,
      ),
    };
    if (options?.planVariant !== "jose-2027") return baseResult;
    const adapted = applyJosePlanAdaptations(baseResult);
    return {
      ...adapted,
      strengthTransferWeeks: buildStrengthTransferWeeks(
        adapted.totalWeeks,
        adapted.weekLabels,
        adapted.plan,
        adapted.profile.modality,
      ),
    };
  };

  if (isDefaultExampleProfile(profile)) {
    return finalize({
      profile,
      plan:
        thresholdHr === THRESHOLD
          ? plan
          : plan.map((s) => ({
              ...s,
              goal: s.goal
                .replace(/134–148 ppm/g, `${bounds.z2Min}–${bounds.z2Max} ppm`)
                .replace(/149–154 ppm/g, `${bounds.z3Min}–${bounds.z3Max} ppm`)
                .replace(/138–152 ppm/g, `${bounds.z2Min + 4}–${bounds.z3Max - 2} ppm`)
                .replace(/<138 ppm/g, `<${Math.max(bounds.z1Max, bounds.z2Min + 2)} ppm`)
                .replace(/<140 ppm/g, `<${Math.max(bounds.z1Max + 2, bounds.z2Min + 4)} ppm`)
                .replace(/<142 ppm/g, `<${Math.max(bounds.z1Max + 4, bounds.z2Min + 6)} ppm`),
            })),
      weekLabels,
      milestones: [...milestones],
      startDate: START,
      raceDate: RACE,
      totalWeeks: 21,
      thresholdHr,
      paces,
      hrZones,
    });
  }

  const startDate = computePlanStartDate(raceDate, totalWeeks);
  const templateSeq = buildTemplateWeekSequence(totalWeeks);
  const generatedLabels: Record<number, string> = {};
  const generatedSessions: Session[] = [];
  const raceDayOffset = weekdayOfDate(raceDate);
  const initialPhaseCutoff = Math.max(2, Math.ceil(totalWeeks * 0.35));

  const modality = profile.modality ?? "marathon";

  templateSeq.forEach((tIdx, wIdx) => {
    const weekNumber = wIdx + 1;
    const isLastWeek = wIdx === totalWeeks - 1;
    const template = weeks[tIdx] ?? weeks[0]!;
    const [rawKms, rawGoals, baseGels] = template;

    if (DESCARGA_TEMPLATE_INDICES.has(tIdx)) generatedLabels[weekNumber] = "Descarga";
    else if (tIdx === 13) generatedLabels[weekNumber] = "Pico";
    else if (tIdx === 17) generatedLabels[weekNumber] = "Tapering 1";
    else if (tIdx === 18) generatedLabels[weekNumber] = "Tapering 2";
    else if (tIdx === 19) generatedLabels[weekNumber] = "Tapering 3";
    else if (tIdx === 20) generatedLabels[weekNumber] = "Semana Carrera";

    const weekMonday = addDays(startDate, wIdx * 7);
    const scaleKm = (km: number, isLongRun: boolean): number => {
      let next = km;
      if (modality === "half-marathon") {
        next = Math.min(19, Math.round(next * 0.65));
      } else if (modality === "long-trail") {
        next = Math.min(32, Math.round(next * 0.85));
      }
      if (isLastWeek && isLongRun) {
        return modality === "half-marathon" ? 21.1 : modality === "long-trail" ? 42.2 : 42.2;
      }
      if (profile.experience === "beginner") {
        if (wIdx < initialPhaseCutoff) {
          next = Math.max(3, Math.round(next * 0.9));
        }
        if (isLongRun && next > 28) {
          next = 28;
        }
      }
      return next;
    };

    const s0Km = scaleKm(rawKms[0] ?? 8, false);
    const s1Km = scaleKm(rawKms[1] ?? 8, false);
    const s2Km = scaleKm(rawKms[2] ?? 8, false);
    const origLongKm = rawKms[3] ?? 18;
    const s3Km = scaleKm(origLongKm, true);

    const g0 = personalizeGoalText(rawGoals[0] ?? "Series Z4", paces, bounds, targetShort);
    const g1 = personalizeGoalText(rawGoals[1] ?? "Tempo", paces, bounds, targetShort);
    const g2 = personalizeGoalText(rawGoals[2] ?? "Z2", paces, bounds, targetShort);
    let g3Raw = personalizeGoalText(rawGoals[3] ?? `${s3Km} km Z2`, paces, bounds, targetShort);

    if (modality === "long-trail" && !isLastWeek) {
      const hoursEst = (s3Km / 8).toFixed(1);
      const elevPerLong = profile.elevationGain
        ? Math.round((profile.elevationGain / totalWeeks) * 1.5)
        : 800;
      g3Raw = `Tirada Trail · ${s3Km} km (~${hoursEst}h Z2) +${elevPerLong}m D+ (Práctica hidratación/geles)`;
    }

    const g3 =
      profile.experience === "beginner" && !isLastWeek
        ? adjustBeginnerLongGoal(g3Raw, origLongKm, s3Km)
        : g3Raw;

    const adjustedGels =
      !isLastWeek && profile.experience === "beginner" && s3Km < origLongKm
        ? Math.max(1, Math.round((baseGels * s3Km) / origLongKm))
        : baseGels;

    type DraftSession = {
      km: number;
      goal: string;
      type: SessionType;
      gels: number;
    };
    const drafts: DraftSession[] = [];

    if (sessionsPerWeek === 3) {
      const combineQuality =
        !isLastWeek && !DESCARGA_TEMPLATE_INDICES.has(tIdx)
          ? wIdx % 2 === 1 && /ritmo|tempo/i.test(g1)
            ? { km: Math.max(s0Km, s1Km), goal: g1 }
            : {
                km: Math.max(s0Km, s1Km),
                goal: /ritmo/i.test(g1) ? `${g0} + ${g1}` : g0,
              }
          : { km: s0Km, goal: g0 };
      drafts.push({
        km: combineQuality.km,
        goal: combineQuality.goal,
        type: "Carrera Grupo",
        gels: 0,
      });
      drafts.push({
        km: isLastWeek ? 3 : s2Km,
        goal: isLastWeek ? PRECOMPETITIVE_ACTIVATION_GOAL : g2,
        type: isLastWeek ? "Activación" : "Carrera Suave",
        gels: 0,
      });
      drafts.push({
        km: s3Km,
        goal: g3,
        type: isLastWeek
          ? modality === "half-marathon"
            ? "Media"
            : modality === "long-trail"
              ? "Trail"
              : "Maratón"
          : modality === "long-trail"
            ? "Trail"
            : "Tirada Larga",
        gels: adjustedGels,
      });
    } else if (sessionsPerWeek === 4) {
      drafts.push({ km: s0Km, goal: g0, type: "Carrera Grupo", gels: 0 });
      drafts.push({ km: s1Km, goal: g1, type: "Carrera Grupo", gels: 0 });
      drafts.push({
        km: isLastWeek ? 3 : s2Km,
        goal: isLastWeek ? PRECOMPETITIVE_ACTIVATION_GOAL : g2,
        type: isLastWeek ? "Activación" : "Carrera Suave",
        gels: 0,
      });
      drafts.push({
        km: s3Km,
        goal: g3,
        type: isLastWeek
          ? modality === "half-marathon"
            ? "Media"
            : modality === "long-trail"
              ? "Trail"
              : "Maratón"
          : modality === "long-trail"
            ? "Trail"
            : "Tirada Larga",
        gels: adjustedGels,
      });
    } else {
      const regenKm = isLastWeek
        ? 4
        : DESCARGA_TEMPLATE_INDICES.has(tIdx) || tIdx >= 17
          ? 5
          : profile.experience === "beginner"
            ? 5
            : 6;
      const regenGoal = `Rodaje regenerativo Z1–Z2 < ${bounds.z2Min} ppm`;
      drafts.push({ km: s0Km, goal: g0, type: "Carrera Grupo", gels: 0 });
      drafts.push({ km: regenKm, goal: regenGoal, type: "Carrera Suave", gels: 0 });
      drafts.push({ km: s1Km, goal: g1, type: "Carrera Grupo", gels: 0 });
      drafts.push({
        km: isLastWeek ? 3 : s2Km,
        goal: isLastWeek ? PRECOMPETITIVE_ACTIVATION_GOAL : g2,
        type: isLastWeek ? "Activación" : "Carrera Suave",
        gels: 0,
      });
      drafts.push({
        km: s3Km,
        goal: g3,
        type: isLastWeek
          ? modality === "half-marathon"
            ? "Media"
            : modality === "long-trail"
              ? "Trail"
              : "Maratón"
          : modality === "long-trail"
            ? "Trail"
            : "Tirada Larga",
        gels: adjustedGels,
      });
    }

    const weekDayOffsets: WeekdayIndex[] = isLastWeek
      ? [
          ...computePreRaceWeekOffsets(trainingDays, raceDayOffset, drafts.length - 1),
          raceDayOffset,
        ]
      : trainingDays;

    drafts.forEach((draft, j) => {
      const offset = weekDayOffsets[j] ?? j;
      generatedSessions.push({
        id: `w${weekNumber}-s${j + 1}`,
        date: isLastWeek && j === drafts.length - 1 ? raceDate : addDays(weekMonday, offset),
        week: weekNumber,
        type: draft.type,
        km: draft.km,
        goal: draft.goal,
        gels: draft.gels,
      });
    });
  });

  // Ensure the day before Target Race always has Activación Precompetitiva (e.g. if race is on Monday or early week)
  const targetPreRaceDate = addDays(raceDate, -1);
  if (targetPreRaceDate >= startDate) {
    const existingPreRace = generatedSessions.find((s) => s.date === targetPreRaceDate);
    if (existingPreRace) {
      if (existingPreRace.date !== raceDate && !existingPreRace.specialRace) {
        existingPreRace.type = "Activación";
        existingPreRace.km = 3;
        existingPreRace.gels = 0;
        existingPreRace.goal = PRECOMPETITIVE_ACTIVATION_GOAL;
      }
    } else {
      generatedSessions.push({
        id: `pre-${raceDate}`,
        date: targetPreRaceDate,
        week: currentWeek(targetPreRaceDate, startDate, totalWeeks),
        type: "Activación",
        km: 3,
        goal: PRECOMPETITIVE_ACTIVATION_GOAL,
        gels: 0,
      });
    }
  }

  // Apply Custom Milestones Adaptations
  const generatedMilestones: MilestoneSpec[] = [];
  const addUniqueMilestone = (date: string, name: string) => {
    if (!generatedMilestones.some((m) => m.date === date)) {
      generatedMilestones.push({ date, name });
    }
  };

  if (Array.isArray(profile.customMilestones) && profile.customMilestones.length > 0) {
    const priorityBActivationDates: string[] = [];

    for (const cm of profile.customMilestones) {
      if (!isDate(cm.date)) continue;
      // Find session on or closest to milestone date
      let targetSession = generatedSessions.find((s) => s.date === cm.date);
      if (!targetSession) {
        // Find closest session in same week
        const cmWeek = currentWeek(cm.date, startDate, totalWeeks);
        const weekSess = generatedSessions.filter((s) => s.week === cmWeek && !s.specialRace);
        targetSession = weekSess[weekSess.length - 1] ?? generatedSessions[0];
        if (
          targetSession &&
          cm.date >= startDate &&
          cm.date <= raceDate &&
          cm.date !== raceDate &&
          !generatedSessions.some((s) => s.date === cm.date)
        ) {
          targetSession.date = cm.date;
          targetSession.week = cmWeek;
        }
      }

      if (targetSession) {
        targetSession.type =
          cm.distanceKm >= 40
            ? "Maratón"
            : cm.distanceKm >= 20
              ? "Media"
              : cm.distanceKm >= 10
                ? "10K"
                : "Trail";
        targetSession.km = cm.distanceKm;
        targetSession.goal = `${cm.name} · ${cm.distanceKm} km (${cm.priority === "B" ? "Test / Carrera B" : "Entrenamiento / Carrera C"})`;
        targetSession.specialRace = true;
        if (profile.elevationGain) {
          targetSession.elevationGain = Math.round(profile.elevationGain / totalWeeks);
        }

        if (cm.priority === "B") {
          // Mini-taper: reduce volume of preceding 3 sessions by 25%
          const idx = generatedSessions.findIndex((s) => s.id === targetSession?.id);
          if (idx > 0) {
            for (let k = Math.max(0, idx - 3); k < idx; k += 1) {
              const prev = generatedSessions[k];
              if (prev && !prev.specialRace && prev.date !== targetPreRaceDate) {
                prev.km = Math.max(3, Math.round(prev.km * 0.75 * 10) / 10);
                prev.goal = `${prev.goal} (Mini-descarga previa a ${cm.name})`;
              }
            }
          }
          // Make session right after a light recovery run
          if (idx >= 0 && idx < generatedSessions.length - 1) {
            const nextS = generatedSessions[idx + 1];
            if (nextS && !nextS.specialRace && nextS.date !== raceDate) {
              nextS.type = "Carrera Suave";
              nextS.km = Math.min(nextS.km, 8);
              nextS.goal = `Rodaje suave de recuperación post-hito (${cm.name}) · Z1–Z2`;
            }
          }
          priorityBActivationDates.push(addDays(cm.date, -1));
        }
      }
      addUniqueMilestone(cm.date, `${cm.name} (${cm.distanceKm}K)`);
    }

    for (const preDate of priorityBActivationDates) {
      if (preDate < startDate || preDate === raceDate) continue;
      const existingPre = generatedSessions.find((s) => s.date === preDate);
      if (existingPre) {
        if (!existingPre.specialRace && existingPre.date !== raceDate) {
          existingPre.type = "Activación";
          existingPre.km = 3;
          existingPre.gels = 0;
          existingPre.goal = PRECOMPETITIVE_ACTIVATION_GOAL;
        }
      } else {
        generatedSessions.push({
          id: `pre-${preDate}`,
          date: preDate,
          week: currentWeek(preDate, startDate, totalWeeks),
          type: "Activación",
          km: 3,
          goal: PRECOMPETITIVE_ACTIVATION_GOAL,
          gels: 0,
        });
      }
    }

    generatedSessions.sort((a, b) => a.date.localeCompare(b.date));
  }

  const baseEndWeek = Math.max(2, Math.round(totalWeeks * 0.3));
  const baseLong = generatedSessions.find(
    (s) => s.week === baseEndWeek && (s.type === "Tirada Larga" || s.type === "Trail"),
  );
  if (baseLong) addUniqueMilestone(baseLong.date, "Fin de fase Base");

  const peakWeekEntry = Object.entries(generatedLabels).find(([, label]) => label === "Pico");
  const peakWeekNum = peakWeekEntry ? Number(peakWeekEntry[0]) : Math.max(2, totalWeeks - 6);
  const peakLong = generatedSessions.find(
    (s) => s.week === peakWeekNum && (s.type === "Tirada Larga" || s.type === "Trail"),
  );
  if (peakLong) addUniqueMilestone(peakLong.date, "La tirada más larga");

  addUniqueMilestone(
    raceDate,
    profile.raceName?.trim() ||
      (modality === "half-marathon"
        ? "Media Maratón Objetivo"
        : modality === "long-trail"
          ? "Trail Ultra Objetivo"
          : `Maratón · Objetivo ${targetShort}`),
  );
  generatedMilestones.sort((a, b) => a.date.localeCompare(b.date));

  return finalize({
    profile,
    plan: generatedSessions,
    weekLabels: generatedLabels,
    milestones: generatedMilestones,
    startDate,
    raceDate,
    totalWeeks,
    thresholdHr,
    paces,
    hrZones,
  });
}
export interface IntervalsRawInterval {
  id?: number | string;
  type?: string;
  label?: string;
  start_index?: number;
  end_index?: number;
  distance?: number;
  moving_time?: number;
  elapsed_time?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  total_elevation_gain?: number;
  total_elevation_loss?: number;
  average_speed?: number;
  zone?: number;
}
export interface Activity {
  id?: string;
  name?: string;
  description?: string;
  start_date_local: string;
  type?: string;
  distance?: number;
  moving_time?: number;
  elapsed_time?: number;
  total_elevation_gain?: number;
  total_elevation_loss?: number;
  calories?: number;
  average_heartrate?: number;
  max_heartrate?: number;
  average_cadence?: number;
  max_cadence?: number;
  average_speed?: number;
  max_speed?: number;
  icu_training_load?: number;
  icu_intensity?: number;
  trimp?: number;
  device_name?: string;
  source?: string;
  icu_hr_zone_times?: Array<number | { id?: string; secs: number }>;
  icu_intervals?: IntervalsRawInterval[];
}
export interface ActivitySplit {
  label: string;
  distanceM: number;
  seconds: number;
  pace: string;
  hr: number;
  maxHr: number;
  cadence: number;
  elevationGain: number;
  elevationLoss: number;
  type: string;
}
export interface RoutePoint {
  lat: number;
  lng: number;
}
export interface ActivityDetail {
  activityId: string;
  name: string;
  startTime: string;
  startDateLocal: string;
  elapsedSeconds: number;
  movingSeconds: number;
  distanceKm: number;
  elevationGain: number;
  elevationLoss: number;
  avgHr: number;
  maxHr: number;
  avgCadence: number;
  maxCadence: number;
  calories: number;
  trainingLoad: number;
  intensity: number;
  trimp: number;
  deviceName: string;
  description: string;
  zones: number[];
  splits: ActivitySplit[];
  intervals: ActivitySplit[];
  route?: RoutePoint[];
}
export type ActivityDetails = Record<string, ActivityDetail>;
export function matchActivities(
  activities: Activity[],
  sessions: Session[] = plan,
  thresholdHr?: number,
): Results {
  const matched: Results = {};
  const snapshotThreshold =
    typeof thresholdHr === "number" && Number.isFinite(thresholdHr)
      ? normalizeThresholdHr(thresholdHr)
      : undefined;
  for (const a of activities) {
    const date = a.start_date_local.slice(0, 10);
    const session = sessions.find((s) => s.date === date);
    if (!session || (a.type && !["Run", "VirtualRun", "TrailRun"].includes(a.type))) continue;
    const next: Result = {
      km: roundTo2Decimals((a.distance ?? 0) / 1000),
      seconds: Math.round(a.moving_time ?? 0),
      hr: Math.round(a.average_heartrate ?? 0),
      cadence: Math.round((a.average_cadence ?? 0) * 2),
      zones: (a.icu_hr_zone_times ?? []).map((z) => Math.round(typeof z === "number" ? z : z.secs)),
      completed: true,
      source: "Garmin",
      ...(snapshotThreshold !== undefined ? { thresholdHr: snapshotThreshold } : {}),
    };
    const old = matched[session.id];
    if (old) {
      const seconds = old.seconds + next.seconds;
      next.hr = seconds ? Math.round((old.hr * old.seconds + next.hr * next.seconds) / seconds) : 0;
      next.cadence = seconds
        ? Math.round((old.cadence * old.seconds + next.cadence * next.seconds) / seconds)
        : 0;
      next.km = roundTo2Decimals(old.km + next.km);
      next.seconds = seconds;
      next.zones = Array.from({ length: 5 }, (_, i) => (old.zones[i] ?? 0) + (next.zones[i] ?? 0));
    }
    matched[session.id] = next;
  }
  return matched;
}

export type ActivityAssignments = Record<string, string>;
export interface ActivityInbox {
  extras: Session[];
  assignments: ActivityAssignments;
  pending: Activity[];
}
export function activityKey(activity: Activity) {
  const id = activity.id !== undefined && activity.id !== null ? String(activity.id).trim() : "";
  return id || `${activity.start_date_local}:${activity.type ?? "Run"}`;
}
export type CrossCategory = "gym" | "bike" | "other";
export interface CrossTraining {
  id: string;
  date: string;
  category: CrossCategory;
  type: string;
  seconds: number;
  km: number;
  hr: number;
  calories: number;
  source: "manual" | "Garmin";
  notes?: string;
}
export function crossCategory(type: string | undefined): CrossCategory | null {
  if (!type || ["Run", "VirtualRun", "TrailRun"].includes(type)) return null;
  if (/ride|cycling|bik(e|ing)/i.test(type)) return "bike";
  if (/weight|workout|strength|gym|crossfit|functional|circuit/i.test(type)) return "gym";
  return "other";
}
export function mergeCrossTraining(old: CrossTraining[], activities: Activity[]): CrossTraining[] {
  const next = new Map(old.map((extra) => [extra.id, extra]));
  for (const activity of activities) {
    const category = crossCategory(activity.type);
    const date = activity.start_date_local.slice(0, 10);
    if (!category || !isDate(date)) continue;
    const id = `cross-${activityKey(activity)}`;
    const prev = next.get(id);
    if (prev?.source === "manual") continue;
    const prevNotes = sanitizeSessionNotes(prev?.notes);
    next.set(id, {
      id,
      date,
      category,
      type: activity.type ?? "Otro",
      seconds: Math.round(activity.moving_time ?? activity.elapsed_time ?? 0),
      km: category === "bike" ? roundTo2Decimals((activity.distance ?? 0) / 1000) : 0,
      hr: Math.round(activity.average_heartrate ?? 0),
      calories: Math.round(activity.calories ?? 0),
      source: "Garmin",
      ...(prevNotes ? { notes: prevNotes } : {}),
    });
  }
  return sortCrossTraining([...next.values()]);
}
export function sortCrossTraining(extras: CrossTraining[], category?: CrossCategory) {
  return extras
    .filter((extra) => !category || extra.category === category)
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}
export function crossTrainingForWeek(
  extras: CrossTraining[],
  week: number | "all",
  sessions: Session[] = plan,
) {
  if (week === "all") return extras;
  const session = sessions.find((s) => s.week === week);
  if (!session) return [];
  const days = weekDays(session.date);
  return extras.filter((extra) => days.includes(extra.date));
}
export function crossSummary(extras: CrossTraining[]) {
  return extras.reduce(
    (total, extra) => ({
      gym: total.gym + Number(extra.category === "gym"),
      bike: total.bike + Number(extra.category === "bike"),
      other: total.other + Number(extra.category === "other"),
      bikeKm: total.bikeKm + (extra.category === "bike" ? extra.km : 0),
      seconds: total.seconds + extra.seconds,
    }),
    { gym: 0, bike: 0, other: 0, bikeKm: 0, seconds: 0 },
  );
}
export function reconcileActivities(
  activities: Activity[],
  sessions: Session[],
  assignments: ActivityAssignments,
  startDate = START,
  raceDate = RACE,
  thresholdHr?: number,
) {
  const next = { ...assignments };
  const pending: Activity[] = [];
  const grouped = new Map<string, Activity[]>();
  const seen = new Set<string>();
  for (const activity of activities) {
    const key = activityKey(activity);
    const date = activity.start_date_local.slice(0, 10);
    if (
      seen.has(key) ||
      !isDate(date) ||
      date < startDate ||
      date > raceDate ||
      (activity.type && !["Run", "VirtualRun", "TrailRun"].includes(activity.type))
    )
      continue;
    seen.add(key);
    const assigned = next[key];
    if (assigned === "") continue;
    const session = assigned
      ? sessions.find((s) => s.id === assigned)
      : sessions.find((s) => !s.extra && s.date === date);
    if (!session) {
      pending.push(activity);
      continue;
    }
    next[key] = session.id;
    const group = grouped.get(session.id) ?? [];
    group.push({ ...activity, start_date_local: session.date });
    grouped.set(session.id, group);
  }
  const matched: Results = {};
  for (const session of sessions) {
    const group = grouped.get(session.id);
    if (group) Object.assign(matched, matchActivities(group, [session], thresholdHr));
  }
  return { matched, pending, assignments: next };
}
export function extraSession(activity: Activity, startDate = START, totalWeeks = 21): Session {
  const date = activity.start_date_local.slice(0, 10);
  return {
    id: `extra-${activityKey(activity)}`,
    date,
    week: currentWeek(date, startDate, totalWeeks),
    type: "Carrera Suave",
    km: 0,
    goal: activity.name?.trim().slice(0, 120) || "Carrera adicional",
    gels: 0,
    extra: true,
  };
}
export function replacementCandidates(activity: Activity, sessions: Session[]) {
  const days = weekDays(activity.start_date_local.slice(0, 10));
  return sessions.filter((s) => !s.extra && days.includes(s.date));
}
export function acceptActivity(
  inbox: ActivityInbox,
  activity: Activity,
  target: Session | null,
  startDate = START,
  totalWeeks = 21,
  thresholdHr?: number,
) {
  const session = target ?? extraSession(activity, startDate, totalWeeks);
  const assignments = { ...inbox.assignments };
  if (target) {
    for (const [key, id] of Object.entries(assignments)) {
      if (id === target.id) assignments[key] = "";
    }
  }
  assignments[activityKey(activity)] = session.id;
  return {
    session,
    results: matchActivities(
      [{ ...activity, start_date_local: session.date }],
      [session],
      thresholdHr,
    ),
    inbox: {
      extras: target ? inbox.extras : [...inbox.extras, session],
      assignments,
      pending: inbox.pending.filter((a) => activityKey(a) !== activityKey(activity)),
    },
  };
}
export function mergeSynced(old: Results, synced: Results): Results {
  const next = { ...old };
  for (const [id, r] of Object.entries(synced)) {
    const existing = old[id];
    if (existing?.source === "manual" && existing.completed) continue;
    if (
      existing?.completed &&
      existing.thresholdHr !== undefined &&
      r.thresholdHr !== undefined &&
      existing.thresholdHr !== r.thresholdHr
    ) {
      continue;
    }
    const prevNotes = sanitizeSessionNotes(existing?.notes);
    next[id] = {
      ...r,
      ...(prevNotes && !r.notes ? { notes: prevNotes } : {}),
      ...(r.thresholdHr === undefined && existing?.thresholdHr !== undefined
        ? { thresholdHr: existing.thresholdHr }
        : {}),
    };
  }
  return next;
}
export function isRunningType(type: string | undefined): boolean {
  return !type || ["Run", "VirtualRun", "TrailRun"].includes(type);
}
export function formatStartTime(startDateLocal: string): string {
  const match = /T(\d{2}:\d{2})/.exec(startDateLocal);
  return match?.[1] ?? "";
}
export function normalizeCadence(raw: number | undefined, isRun: boolean): number {
  if (!raw || !Number.isFinite(raw)) return 0;
  return Math.round(isRun && raw < 120 ? raw * 2 : raw);
}
export function extractIntervals(
  rawIntervals: IntervalsRawInterval[] | undefined,
  isRun = true,
): ActivitySplit[] {
  if (!Array.isArray(rawIntervals) || rawIntervals.length === 0) return [];
  return rawIntervals.slice(0, 100).map((item, idx) => {
    const distanceM = Math.round(item.distance ?? 0);
    const seconds = Math.round(item.moving_time ?? item.elapsed_time ?? 0);
    const km = distanceM / 1000;
    const avgHr = Math.round(item.average_heartrate ?? 0);
    const maxHr = Math.round(item.max_heartrate ?? 0);
    const label =
      item.label?.trim() || (item.type === "RECOVERY" ? `Recup ${idx + 1}` : `Int ${idx + 1}`);
    return {
      label: label.slice(0, 48),
      distanceM,
      seconds,
      pace: pace(km, seconds),
      hr: avgHr,
      maxHr,
      cadence: normalizeCadence(item.average_cadence, isRun),
      elevationGain: Math.round(item.total_elevation_gain ?? 0),
      elevationLoss: Math.round(item.total_elevation_loss ?? 0),
      type: (item.type ?? "WORK").slice(0, 24),
    };
  });
}
export function extractActivityDetail(
  activity: Activity,
  existing?: ActivityDetail,
): ActivityDetail {
  const isRun = isRunningType(activity.type);
  const activityId = activity.id ? String(activity.id) : (existing?.activityId ?? "");
  const sameActivity = Boolean(existing && activityId && existing.activityId === activityId);
  const zones = (activity.icu_hr_zone_times ?? [])
    .slice(0, 5)
    .map((z) => (typeof z === "number" ? z : z.secs));
  const rawIntervals = extractIntervals(activity.icu_intervals, isRun);
  return {
    activityId,
    name: (activity.name ?? existing?.name ?? "").slice(0, 160),
    startTime: formatStartTime(activity.start_date_local) || existing?.startTime || "",
    startDateLocal: activity.start_date_local || existing?.startDateLocal || "",
    elapsedSeconds: Math.round(
      activity.elapsed_time ?? activity.moving_time ?? existing?.elapsedSeconds ?? 0,
    ),
    movingSeconds: Math.round(
      activity.moving_time ?? activity.elapsed_time ?? existing?.movingSeconds ?? 0,
    ),
    distanceKm: Number(((activity.distance ?? 0) / 1000).toFixed(2)) || existing?.distanceKm || 0,
    elevationGain: Math.round(activity.total_elevation_gain ?? existing?.elevationGain ?? 0),
    elevationLoss: Math.round(activity.total_elevation_loss ?? existing?.elevationLoss ?? 0),
    avgHr: Math.round(activity.average_heartrate ?? existing?.avgHr ?? 0),
    maxHr: Math.round(activity.max_heartrate ?? existing?.maxHr ?? 0),
    avgCadence: normalizeCadence(activity.average_cadence, isRun) || existing?.avgCadence || 0,
    maxCadence: normalizeCadence(activity.max_cadence, isRun) || existing?.maxCadence || 0,
    calories: Math.round(activity.calories ?? existing?.calories ?? 0),
    trainingLoad: Math.round(activity.icu_training_load ?? existing?.trainingLoad ?? 0),
    intensity: Math.round(activity.icu_intensity ?? existing?.intensity ?? 0),
    trimp: Math.round(activity.trimp ?? existing?.trimp ?? 0),
    deviceName: (activity.device_name ?? activity.source ?? existing?.deviceName ?? "").slice(
      0,
      100,
    ),
    description: (activity.description ?? existing?.description ?? "").slice(0, 1000),
    zones: zones.length > 0 ? zones : (existing?.zones ?? []),
    splits: sameActivity && existing?.splits.length ? existing.splits : [],
    intervals:
      rawIntervals.length > 0
        ? rawIntervals
        : sameActivity && existing?.intervals.length
          ? existing.intervals
          : [],
    ...(sameActivity && Array.isArray(existing?.route) ? { route: existing.route } : {}),
  };
}
type StreamRecord = Record<string, Array<number | null>>;
function normalizeStreams(payload: unknown): StreamRecord {
  const out: StreamRecord = {};
  if (Array.isArray(payload)) {
    for (const entry of payload) {
      if (
        entry &&
        typeof entry === "object" &&
        "type" in entry &&
        "data" in entry &&
        typeof entry.type === "string" &&
        Array.isArray(entry.data)
      ) {
        out[entry.type] = entry.data as Array<number | null>;
      }
    }
  } else if (payload && typeof payload === "object") {
    for (const [k, v] of Object.entries(payload)) {
      if (Array.isArray(v)) out[k] = v as Array<number | null>;
    }
  }
  return out;
}
export function computeKmSplits(streamsPayload: unknown, isRun = true): ActivitySplit[] {
  const streams = normalizeStreams(streamsPayload);
  const dist = streams["distance"];
  const time = streams["time"];
  if (!dist || !time || dist.length < 2 || time.length < 2) return [];
  const hrArr = streams["heartrate"];
  const altArr = streams["altitude"] ?? streams["fixed_altitude"];
  const cadArr = streams["cadence"];

  const len = Math.min(dist.length, time.length);
  const splits: ActivitySplit[] = [];
  let bucketStartIdx = 0;
  let bucketStartDist = dist[0] ?? 0;
  let nextTargetDist = bucketStartDist + 1000;

  const finalizeBucket = (startIdx: number, endIdx: number, label: string) => {
    const startD = dist[startIdx] ?? 0;
    const endD = dist[endIdx] ?? startD;
    const startT = time[startIdx] ?? 0;
    const endT = time[endIdx] ?? startT;
    const distanceM = Math.max(0, Math.round(endD - startD));
    if (distanceM < 50) return;

    let movingSeconds = 0;
    let hrSum = 0;
    let hrCount = 0;
    let maxHr = 0;
    let cadSum = 0;
    let cadCount = 0;
    let gain = 0;
    let loss = 0;
    let lastAlt: number | null = altArr?.[startIdx] ?? null;

    for (let i = startIdx; i <= endIdx; i += 1) {
      if (i > startIdx) {
        const dt = (time[i] ?? 0) - (time[i - 1] ?? 0);
        const dd = (dist[i] ?? 0) - (dist[i - 1] ?? 0);
        if (dt > 0 && dt <= 15 && dd > 0.1) {
          movingSeconds += dt;
        }
      }
      const hrVal = hrArr?.[i];
      if (typeof hrVal === "number" && hrVal > 30) {
        hrSum += hrVal;
        hrCount += 1;
        if (hrVal > maxHr) maxHr = hrVal;
      }
      const cadVal = cadArr?.[i];
      if (typeof cadVal === "number" && cadVal > 10) {
        cadSum += cadVal;
        cadCount += 1;
      }
      const altVal = altArr?.[i];
      if (typeof altVal === "number" && Number.isFinite(altVal)) {
        if (lastAlt !== null) {
          const diff = altVal - lastAlt;
          if (diff >= 0.4) {
            gain += diff;
            lastAlt = altVal;
          } else if (diff <= -0.4) {
            loss += -diff;
            lastAlt = altVal;
          }
        } else {
          lastAlt = altVal;
        }
      }
    }

    const rawSeconds = Math.max(0, Math.round(endT - startT));
    const seconds = movingSeconds > 0 ? Math.round(movingSeconds) : rawSeconds;
    const avgCadRaw = cadCount ? cadSum / cadCount : 0;

    splits.push({
      label,
      distanceM,
      seconds,
      pace: pace(distanceM / 1000, seconds),
      hr: hrCount ? Math.round(hrSum / hrCount) : 0,
      maxHr: Math.round(maxHr),
      cadence: normalizeCadence(avgCadRaw, isRun),
      elevationGain: Math.round(gain),
      elevationLoss: Math.round(loss),
      type: "KM",
    });
  };

  for (let i = 1; i < len; i += 1) {
    const d = dist[i];
    if (typeof d !== "number") continue;
    while (d >= nextTargetDist && splits.length < 99) {
      finalizeBucket(bucketStartIdx, i, `Km ${splits.length + 1}`);
      bucketStartIdx = i;
      bucketStartDist = d;
      nextTargetDist = bucketStartDist + 1000;
    }
  }
  if (bucketStartIdx < len - 1 && splits.length < 100) {
    finalizeBucket(bucketStartIdx, len - 1, `Km ${splits.length + 1}`);
  }
  return splits;
}
function roundCoord(value: number): number {
  return Math.round(value * 100000) / 100000;
}
function toValidRoutePoint(latRaw: unknown, lngRaw: unknown): RoutePoint | null {
  if (typeof latRaw !== "number" || typeof lngRaw !== "number") return null;
  if (!Number.isFinite(latRaw) || !Number.isFinite(lngRaw)) return null;
  if (latRaw < -90 || latRaw > 90 || lngRaw < -180 || lngRaw > 180) return null;
  if (Math.abs(latRaw) < 0.0001 && Math.abs(lngRaw) < 0.0001) return null;
  return {
    lat: roundCoord(latRaw),
    lng: roundCoord(lngRaw),
  };
}
function parseLatLngEntry(raw: unknown): RoutePoint | null {
  if (Array.isArray(raw) && raw.length >= 2) {
    return toValidRoutePoint(raw[0], raw[1]);
  }
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    return toValidRoutePoint(
      obj["lat"] ?? obj["latitude"],
      obj["lng"] ?? obj["lon"] ?? obj["longitude"],
    );
  }
  return null;
}
function perpendicularDistance(p: RoutePoint, start: RoutePoint, end: RoutePoint): number {
  const dx = end.lng - start.lng;
  const dy = end.lat - start.lat;
  if (dx === 0 && dy === 0) {
    return Math.hypot(p.lng - start.lng, p.lat - start.lat);
  }
  const t = ((p.lng - start.lng) * dx + (p.lat - start.lat) * dy) / (dx * dx + dy * dy);
  const clampedT = Math.max(0, Math.min(1, t));
  return Math.hypot(p.lng - (start.lng + clampedT * dx), p.lat - (start.lat + clampedT * dy));
}
function simplifyDouglasPeucker(points: RoutePoint[], tolerance: number): RoutePoint[] {
  if (points.length <= 2) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const stack: Array<[number, number]> = [[0, points.length - 1]];
  while (stack.length > 0) {
    const pair = stack.pop();
    if (!pair) continue;
    const [startIdx, endIdx] = pair;
    if (endIdx - startIdx <= 1) continue;
    let maxDist = 0;
    let maxIdx = -1;
    const startPt = points[startIdx]!;
    const endPt = points[endIdx]!;
    for (let i = startIdx + 1; i < endIdx; i += 1) {
      const dist = perpendicularDistance(points[i]!, startPt, endPt);
      if (dist > maxDist) {
        maxDist = dist;
        maxIdx = i;
      }
    }
    if (maxIdx !== -1 && maxDist > tolerance) {
      keep[maxIdx] = 1;
      stack.push([startIdx, maxIdx], [maxIdx, endIdx]);
    }
  }
  const out: RoutePoint[] = [];
  for (let i = 0; i < points.length; i += 1) {
    if (keep[i]) out.push(points[i]!);
  }
  return out;
}
export function extractRoutePoints(streamsPayload: unknown, maxPoints = 250): RoutePoint[] {
  const cap = Math.max(2, Math.min(250, Math.floor(maxPoints)));
  const rawPoints: RoutePoint[] = [];

  const pushPaired = (lats: unknown[], lngs: unknown[]) => {
    const len = Math.min(lats.length, lngs.length);
    for (let i = 0; i < len; i += 1) {
      const pt = toValidRoutePoint(lats[i], lngs[i]);
      if (pt) rawPoints.push(pt);
    }
  };

  const pushArray = (items: unknown[]) => {
    for (const item of items) {
      const pt = parseLatLngEntry(item);
      if (pt) rawPoints.push(pt);
    }
  };

  if (Array.isArray(streamsPayload)) {
    const latlngStream = streamsPayload.find((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object" && "type" in entry && entry.type === "latlng"),
    );
    if (latlngStream) {
      if (Array.isArray(latlngStream["data"]) && Array.isArray(latlngStream["data2"])) {
        pushPaired(latlngStream["data"], latlngStream["data2"]);
      } else if (Array.isArray(latlngStream["data"])) {
        pushArray(latlngStream["data"]);
      }
    } else {
      const latStream = streamsPayload.find((entry): entry is Record<string, unknown> =>
        Boolean(entry && typeof entry === "object" && "type" in entry && entry.type === "lat"),
      );
      const lngStream = streamsPayload.find((entry): entry is Record<string, unknown> =>
        Boolean(
          entry &&
          typeof entry === "object" &&
          "type" in entry &&
          (entry.type === "lng" || entry.type === "lon"),
        ),
      );
      if (
        latStream &&
        lngStream &&
        Array.isArray(latStream["data"]) &&
        Array.isArray(lngStream["data"])
      ) {
        pushPaired(latStream["data"], lngStream["data"]);
      }
    }
  } else if (streamsPayload && typeof streamsPayload === "object") {
    const obj = streamsPayload as Record<string, unknown>;
    const latlng = obj["latlng"];
    if (Array.isArray(latlng)) {
      pushArray(latlng);
    } else if (latlng && typeof latlng === "object") {
      const nested = latlng as Record<string, unknown>;
      if (Array.isArray(nested["data"]) && Array.isArray(nested["data2"])) {
        pushPaired(nested["data"], nested["data2"]);
      } else if (Array.isArray(nested["data"])) {
        pushArray(nested["data"]);
      }
    } else if (Array.isArray(obj["lat"]) && Array.isArray(obj["lng"] ?? obj["lon"])) {
      pushPaired(obj["lat"], (obj["lng"] ?? obj["lon"]) as unknown[]);
    }
  }

  if (rawPoints.length < 2) return [];
  const deduped: RoutePoint[] = [];
  for (const pt of rawPoints) {
    const prev = deduped[deduped.length - 1];
    if (!prev || prev.lat !== pt.lat || prev.lng !== pt.lng) {
      deduped.push(pt);
    }
  }
  if (deduped.length < 2) return [];
  if (deduped.length <= cap) return deduped;

  let simplified = deduped;
  let tolerance = 0.00004;
  for (let attempt = 0; attempt < 10 && simplified.length > cap; attempt += 1) {
    simplified = simplifyDouglasPeucker(deduped, tolerance);
    tolerance *= 2;
  }
  if (simplified.length <= cap)
    return simplified.length >= 2 ? simplified : [deduped[0]!, deduped[deduped.length - 1]!];

  const sampled: RoutePoint[] = [];
  const lastIdx = simplified.length - 1;
  for (let i = 0; i < cap; i += 1) {
    const idx = i === cap - 1 ? lastIdx : Math.round((i * lastIdx) / (cap - 1));
    sampled.push(simplified[idx]!);
  }
  return sampled;
}
export function mergeActivityDetails(old: ActivityDetails, next: ActivityDetails): ActivityDetails {
  const merged: ActivityDetails = { ...old };
  for (const [key, detail] of Object.entries(next)) {
    const prev = old[key];
    const sameActivity = Boolean(prev && prev.activityId && prev.activityId === detail.activityId);
    const nextRoute = Array.isArray(detail.route)
      ? detail.route.length > 0
        ? detail.route
        : sameActivity && Array.isArray(prev?.route) && prev.route.length > 0
          ? prev.route
          : []
      : sameActivity && Array.isArray(prev?.route)
        ? prev.route
        : undefined;
    merged[key] = {
      ...detail,
      splits: detail.splits.length > 0 ? detail.splits : sameActivity ? (prev?.splits ?? []) : [],
      intervals:
        detail.intervals.length > 0
          ? detail.intervals
          : sameActivity
            ? (prev?.intervals ?? [])
            : [],
      ...(nextRoute !== undefined ? { route: nextRoute } : {}),
    };
  }
  return merged;
}
export function detectGarminRunType(name?: string, activityType?: string): GarminRunType {
  const text = `${name ?? ""} ${activityType ?? ""}`;
  if (/ultra/i.test(text)) return "Ultra trail";
  if (activityType === "TrailRun" || /trail|monta[ñn]a|sendero|sierra/i.test(text)) {
    return "Trail running";
  }
  if (/cinta|treadmill/i.test(text)) return "Carrera en cinta";
  if (/pista|track/i.test(text)) return "Carrera en pista";
  if (activityType === "VirtualRun" || /virtual|zwift/i.test(text)) return "Carrera virtual";
  if (/obst[aá]culos|ocr|spartan/i.test(text)) return "Carrera de obstáculos";
  return "Carrera";
}
export function runTypeHeadline(garminType: GarminRunType): string {
  return garminType === "Trail running" ? "Trail" : garminType;
}
export interface SessionNutrition {
  estimatedMinutes: number;
  needsGels: boolean;
  gels: number;
  carbsPerGel: number;
  carbsPerHourTarget: number;
  totalCarbsG: number;
  intervalMinutes: number | null;
  summary: string;
}

export interface SessionBreakdown {
  phase: string;
  targetZone: string;
  targetPace: string;
  estimatedTime: string;
  structure: string;
  hydration: string;
  nutrition: SessionNutrition;
  milestoneName: string | null;
}

function estimateDurationBoundsMinutes(
  km: number,
  minSecPerKm: number,
  maxSecPerKm: number,
): { minMins: number; maxMins: number; label: string } {
  if (!km) return { minMins: 0, maxMins: 0, label: "Según sensaciones" };
  const minMins = Math.round((km * minSecPerKm) / 60);
  const maxMins = Math.round((km * maxSecPerKm) / 60);
  const fmt = (m: number) =>
    m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`;
  return {
    minMins,
    maxMins,
    label: minMins === maxMins ? `~${fmt(minMins)}` : `~${fmt(minMins)}–${fmt(maxMins)}`,
  };
}

export function computeSessionNutrition(params: {
  estimatedMinMinutes: number;
  estimatedMaxMinutes: number;
  carbsPerGel?: number;
  carbsPerHourTarget?: number;
  manualGels?: number;
  thresholdMinutes?: number;
}): SessionNutrition {
  const carbsPerGel = normalizeCarbsPerGel(params.carbsPerGel);
  const carbsPerHourTarget = normalizeCarbsPerHour(params.carbsPerHourTarget);
  const threshold = params.thresholdMinutes ?? GEL_DURATION_THRESHOLD_MIN;
  const avgMinutes = Math.max(
    0,
    Math.round((params.estimatedMinMinutes + params.estimatedMaxMinutes) / 2),
  );
  const autoNeedsGels = avgMinutes >= threshold;
  const autoGels = autoNeedsGels
    ? Math.max(1, Math.round(((avgMinutes / 60) * carbsPerHourTarget) / carbsPerGel))
    : 0;
  const gels =
    typeof params.manualGels === "number" && Number.isFinite(params.manualGels)
      ? Math.max(0, Math.round(params.manualGels))
      : autoGels;
  const needsGels = gels > 0;
  const totalCarbsG = gels * carbsPerGel;
  const intervalMinutes =
    gels > 0 && avgMinutes > 0 ? Math.max(15, Math.round(avgMinutes / (gels + 0.5))) : null;
  const summary =
    gels > 0
      ? intervalMinutes !== null
        ? `${gels} ${gels === 1 ? "gel" : "geles"} · ${totalCarbsG} g HC (cada ~${intervalMinutes} min con agua)`
        : `${gels} ${gels === 1 ? "gel" : "geles"} · ${totalCarbsG} g HC`
      : "Hidratación general: agua o isotónico a demanda (sin geles necesarios)";

  return {
    estimatedMinutes: avgMinutes,
    needsGels,
    gels,
    carbsPerGel,
    carbsPerHourTarget,
    totalCarbsG,
    intervalMinutes,
    summary,
  };
}

export interface RaceDayIntakeItem {
  id: string;
  code: string;
  isPreRace: boolean;
  minute: number;
  elapsedSeconds: number;
  timeStr: string;
  km: number;
  kmLabel: string;
  carbsG: number;
  cumulativeCarbsG: number;
  recommendation: string;
}

export interface RaceDayNutritionSchedule {
  totalSeconds: number;
  totalKm: number;
  carbsPerGel: number;
  carbsPerHourTarget: number;
  totalCarbsTargetG: number;
  recommendedGels: number;
  plannedGels: number;
  totalPlannedCarbsG: number;
  hasPreRaceIntake: boolean;
  items: RaceDayIntakeItem[];
}

function formatClockTime(totalSec: number): string {
  const safe = Math.max(0, Math.round(totalSec));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function computeRaceDaySchedule(params: {
  targetSeconds: number;
  modality?: TargetModality;
  strategy: RacePacingStrategy;
  carbsPerGel?: number;
  carbsPerHourTarget?: number;
  gelCount?: number;
}): RaceDayNutritionSchedule {
  const isHalf = params.modality === "half-marathon";
  const totalKm = isHalf ? 21.0975 : 42.195;
  const totalSeconds = Math.max(1800, Math.round(params.targetSeconds || (isHalf ? 6300 : 14400)));
  const carbsPerGel = normalizeCarbsPerGel(params.carbsPerGel);
  const carbsPerHourTarget = normalizeCarbsPerHour(params.carbsPerHourTarget);

  const totalCarbsTargetG = Math.round((totalSeconds / 3600) * carbsPerHourTarget);
  const recommendedGels = Math.max(
    1,
    Math.min(20, Math.round(totalCarbsTargetG / carbsPerGel) || 1),
  );
  const plannedGels =
    typeof params.gelCount === "number" && Number.isFinite(params.gelCount)
      ? Math.max(1, Math.min(20, Math.round(params.gelCount)))
      : recommendedGels;
  const totalPlannedCarbsG = plannedGels * carbsPerGel;

  const basePaceSec = totalSeconds / totalKm;
  const halfSplitKm = isHalf ? 10.5 : 21.097;
  const firstHalfPaceSec = basePaceSec * 1.01;
  const firstHalfSec = halfSplitKm * firstHalfPaceSec;
  const secondHalfPaceSec = (totalSeconds - firstHalfSec) / (totalKm - halfSplitKm);

  const kmAtElapsedSeconds = (elapsedSec: number): number => {
    if (params.strategy === "negative") {
      if (elapsedSec <= firstHalfSec) {
        return Math.max(0, Math.min(totalKm, elapsedSec / firstHalfPaceSec));
      }
      return Math.max(
        0,
        Math.min(totalKm, halfSplitKm + (elapsedSec - firstHalfSec) / secondHalfPaceSec),
      );
    }
    return Math.max(0, Math.min(totalKm, elapsedSec / basePaceSec));
  };

  const hasPreRaceIntake = totalSeconds >= GEL_DURATION_THRESHOLD_MIN * 60;
  const items: RaceDayIntakeItem[] = [];

  if (hasPreRaceIntake) {
    items.push({
      id: "pre-race",
      code: "PRE",
      isPreRace: true,
      minute: -15,
      elapsedSeconds: -900,
      timeStr: "Pre-salida (-15 min)",
      km: 0,
      kmLabel: "Salida (km 0)",
      carbsG: carbsPerGel,
      cumulativeCarbsG: 0,
      recommendation: "Toma previa con sorbos de agua antes del cajón de salida",
    });
  }

  for (let i = 0; i < plannedGels; i += 1) {
    const elapsedSeconds = Math.round(((i + 1) * totalSeconds) / (plannedGels + 1));
    const minute = Math.round(elapsedSeconds / 60);
    const km = Math.round(kmAtElapsedSeconds(elapsedSeconds) * 10) / 10;
    const cumulativeCarbsG = (i + 1) * carbsPerGel;
    items.push({
      id: `gel-${i + 1}`,
      code: `G${i + 1}`,
      isPreRace: false,
      minute,
      elapsedSeconds,
      timeStr: formatClockTime(elapsedSeconds),
      km,
      kmLabel: `km ${km.toLocaleString("es", { maximumFractionDigits: 1 })}`,
      carbsG: carbsPerGel,
      cumulativeCarbsG,
      recommendation: "Acompañar con ingesta de agua o líquido en avituallamiento",
    });
  }

  return {
    totalSeconds,
    totalKm,
    carbsPerGel,
    carbsPerHourTarget,
    totalCarbsTargetG,
    recommendedGels,
    plannedGels,
    totalPlannedCarbsG,
    hasPreRaceIntake,
    items,
  };
}

export function sessionBreakdown(
  session: Session,
  options?: {
    totalWeeks?: number;
    weekLabels?: Record<number, string>;
    thresholdHr?: number;
    targetSeconds?: number;
    milestones?: readonly MilestoneSpec[];
    modality?: TargetModality;
    elevationGain?: number;
    carbsPerGel?: number;
    carbsPerHourTarget?: number;
    respectSessionGels?: boolean;
  },
): SessionBreakdown {
  const totalWeeks = options?.totalWeeks ?? 21;
  const labelsMap = options?.weekLabels ?? weekLabels;
  const thresholdHr = options?.thresholdHr ?? THRESHOLD;
  const targetSeconds = options?.targetSeconds ?? 14400;
  const milestonesList = options?.milestones ?? milestones;

  const bounds = computeHrZoneBounds(thresholdHr);
  const paces = computeTrainingPaces(targetSeconds, options?.modality, options?.elevationGain);
  const targetShort = formatShortDuration(targetSeconds);

  const label = labelsMap[session.week];
  const phase = label
    ? `Semana ${session.week} de ${totalWeeks} · ${label}`
    : `Semana ${session.week} de ${totalWeeks}`;
  const g = session.goal;
  const gLower = g.toLowerCase();

  let targetZone = `Z2 · ${bounds.z2Min}–${bounds.z2Max} ppm`;
  let targetPace = `${paces.z2Range} min/km`;
  let durationEst = estimateDurationBoundsMinutes(session.km, paces.z2LowSec, paces.z2HighSec);
  let structure = `Rodaje continuo de ${session.km} km manteniendo el pulso controlado en Zona 2 para consolidar base aeróbica.`;

  if (session.type === "Maratón") {
    targetZone = `Z2–Z3 · ${bounds.z2Min + 4}–${bounds.z3Max - 2} ppm`;
    targetPace = `${paces.rmRange} min/km (${targetSeconds === 14400 ? "Sub-4h" : targetShort})`;
    durationEst = estimateDurationBoundsMinutes(session.km, paces.rmLowSec, paces.rmHighSec + 1);
    structure = `Día de carrera: salida conservadora a ${formatPaceSeconds(paces.rmHighSec)} min/km los primeros kilómetros, ritmo crucero constante a ${paces.rmRange} min/km hasta el km 32 y gestión mental y de energía hasta meta.`;
  } else if (session.type === "Trail") {
    targetZone = `Z2–Z3 · ${bounds.z2Min}–${bounds.z3Max} ppm`;
    targetPace = "Por esfuerzo y desnivel";
    durationEst = estimateDurationBoundsMinutes(
      session.km,
      paces.longLowSec,
      paces.longHighSec + 45,
    );
    structure = `${g}: salida de trail de ${session.km} km gestionando el esfuerzo en subidas y cuidando la técnica en bajadas sin cebarte en los primeros kilómetros.`;
  } else if (session.type === "10K") {
    targetZone = `Z4 · ${bounds.z4Min}–${bounds.z4Max} ppm`;
    targetPace = `${paces.z4Range} min/km (ritmo 10K)`;
    durationEst = estimateDurationBoundsMinutes(session.km, paces.z4LowSec, paces.z4HighSec);
    structure = `${g}: esfuerzo vivo de ${session.km} km con calentamiento progresivo previo y control del pulso en Zona 4 de principio a fin.`;
  } else if (session.type === "Media") {
    targetZone = `Z3 · ${bounds.z3Min}–${bounds.z3Max} ppm`;
    targetPace = `${paces.rmRange} min/km (ritmo media)`;
    durationEst = estimateDurationBoundsMinutes(session.km, paces.rmLowSec - 15, paces.rmHighSec);
    structure = `${g}: carrera de media distancia (${session.km} km) a ritmo sostenido en Zona 3, entrando progresivamente en ritmo objetivo desde el km 3.`;
  } else if (/series|cambios de ritmo/i.test(gLower)) {
    targetZone = `Z4 · ${bounds.z4Min}–${bounds.z4Max} ppm (umbral)`;
    targetPace = `${paces.z4Range} min/km en intervalos (Z4)`;
    durationEst = estimateDurationBoundsMinutes(
      session.km,
      paces.z4LowSec + 5,
      paces.rmHighSec + 5,
    );
    structure = `${g}: 15 min de calentamiento suave en Z1–Z2, bloque principal en Zona 4 con recuperaciones al trote y 10 min de vuelta a la calma hasta completar ${session.km} km.`;
  } else if (/tempo|ritmo marat[oó]n/i.test(gLower) && !/\+/.test(gLower)) {
    targetZone = `Z3 · ${bounds.z3Min}–${bounds.z3Max} ppm`;
    targetPace = `${paces.rmRange} min/km en bloque tempo`;
    durationEst = estimateDurationBoundsMinutes(session.km, paces.rmLowSec + 3, paces.z2LowSec + 5);
    structure = `${g}: 2–3 km de calentamiento progresivo, tramo sostenido a ritmo objetivo de maratón (${paces.rmRange} min/km) y 1–2 km suaves de enfriamiento hasta ${session.km} km.`;
  } else if (/\+/.test(gLower) && /ritmo|\d:\d{2}/i.test(gLower)) {
    targetZone = `Z2 (${bounds.z2Min}–${bounds.z2Max}) → Z3 (${bounds.z3Min}–${bounds.z3Max} ppm)`;
    targetPace = `Z2 suave + cierre a ${paces.rmRange} min/km`;
    durationEst = estimateDurationBoundsMinutes(
      session.km,
      paces.rmHighSec + 5,
      paces.z2HighSec - 10,
    );
    structure = `${g}: primera parte cómoda sin pasar de Zona 2 y cambio progresivo al ritmo objetivo de maratón en el tramo final para acostumbrar las piernas a correr rápido con fatiga.`;
  } else if (/activaci[oó]n precompetitiva/i.test(gLower)) {
    targetZone = `Z1 · < ${bounds.z2Min} ppm`;
    targetPace = `${paces.z1Range} min/km + 5x60m`;
    durationEst = { minMins: 25, maxMins: 30, label: "25–30 min" };
    structure = `${PRECOMPETITIVE_ACTIVATION_TITLE}: ${PRECOMPETITIVE_ACTIVATION_DETAIL} (sesión de activación ligera para llegar con piernas frescas).`;
  } else if (/rectas|progresivos/i.test(gLower) || session.type === "Activación") {
    targetZone = `Z1–Z2 · < ${bounds.z2Min + 8} ppm`;
    targetPace = "Trote cómodo + progresivos";
    durationEst = estimateDurationBoundsMinutes(session.km, paces.z2LowSec, paces.z1HighSec - 10);
    structure = `${g}: rodaje muy suave de activación de ${session.km} km con aceleraciones cortas y fluidas al final para dejar las piernas frescas sin generar fatiga.`;
  } else if (/z1|suaves|regenerativo/i.test(gLower)) {
    const capMatch = /<\s*(\d+)/.exec(g);
    targetZone = capMatch ? `Z1–Z2 · < ${capMatch[1]} ppm` : `Z1–Z2 · < ${bounds.z2Min + 6} ppm`;
    targetPace = `${paces.z1Range} min/km`;
    durationEst = estimateDurationBoundsMinutes(session.km, paces.z1LowSec, paces.z1HighSec);
    structure = `${g}: salida regenerativa y suave de ${session.km} km priorizando mantener las pulsaciones bajas por debajo del límite aeróbico.`;
  } else if (session.type === "Tirada Larga") {
    targetZone = `Z2 · ${bounds.z2Min}–${bounds.z2Max} ppm`;
    targetPace = `${paces.longRange} min/km`;
    durationEst = estimateDurationBoundsMinutes(session.km, paces.longLowSec, paces.longHighSec);
    structure = `${g}: tirada larga continua de ${session.km} km a ritmo cómodo y constante en Zona 2 para adaptar tendones, articulaciones y metabolismo de grasas.`;
  }

  const nutrition = computeSessionNutrition({
    estimatedMinMinutes: durationEst.minMins,
    estimatedMaxMinutes: durationEst.maxMins,
    carbsPerGel: options?.carbsPerGel,
    carbsPerHourTarget: options?.carbsPerHourTarget,
    ...(options?.respectSessionGels ? { manualGels: session.gels } : {}),
  });

  const weekDates = weekDays(session.date);
  const matchedMilestone =
    milestonesList.find((m) => m.date === session.date) ??
    milestonesList.find((m) => weekDates.includes(m.date)) ??
    null;

  return {
    phase,
    targetZone,
    targetPace,
    estimatedTime: durationEst.label,
    structure,
    hydration: nutrition.summary,
    nutrition,
    milestoneName: matchedMilestone ? matchedMilestone.name : null,
  };
}

export type WeeklyShareStatus = "Completada" | "En marcha" | "Planificada";

export interface WeeklyShareSummary {
  week: number;
  totalWeeks: number;
  runnerName: string;
  raceTitle: string;
  phaseLabel: string;
  statusLabel: WeeklyShareStatus;
  headerLabel: string;
  dateRangeLabel: string;
  runKm: number;
  plannedKm: number;
  weekProgressPct: number;
  runSeconds: number;
  crossSeconds: number;
  totalTrainingSeconds: number;
  crossCount: number;
  completedRunsCount: number;
  plannedRunsCount: number;
  avgPace: string;
  avgHr: number;
  totalPlanRunKm: number;
  totalPlanPlannedKm: number;
  globalProgressPct: number;
  daysRemaining: number;
}

export function computeWeeklyShareSummary(params: {
  week: number;
  totalWeeks: number;
  sessions: Session[];
  results: Results;
  crossTraining: CrossTraining[];
  weekLabels?: Record<number, string>;
  startDate: string;
  raceDate: string;
  today: string;
  runnerName: string;
  raceTitle: string;
}): WeeklyShareSummary {
  const totalWeeks = Math.max(1, Math.round(params.totalWeeks || 21));
  const week = Math.max(1, Math.min(totalWeeks, Math.round(params.week || 1)));
  const runnerName = params.runnerName.trim() || "Corredor";
  const raceTitle = params.raceTitle.trim() || "Maratón Objetivo";
  const phaseLabel = params.weekLabels?.[week] ?? "";

  const weekRefDate = addDays(params.startDate, (week - 1) * 7);
  const days = weekDays(weekRefDate);
  const firstDay = days[0];
  const lastDay = days[6];
  const dateRangeLabel =
    firstDay && lastDay
      ? `${new Date(`${firstDay}T12:00:00`).toLocaleDateString("es", {
          day: "numeric",
          month: "short",
        })} — ${new Date(`${lastDay}T12:00:00`).toLocaleDateString("es", {
          day: "numeric",
          month: "short",
        })}`
      : "";

  const weekSessions = params.sessions.filter((s) => s.week === week);
  const plannedRuns = weekSessions.filter((s) => !s.extra);
  const completedPlannedRuns = plannedRuns.filter((s) => params.results[s.id]?.completed);
  const completedWeekRuns = weekSessions.filter((s) => params.results[s.id]?.completed);

  const runKm = Number(
    completedWeekRuns.reduce((sum, s) => sum + (params.results[s.id]?.km ?? 0), 0).toFixed(1),
  );
  const plannedKm = Number(weekSessions.reduce((sum, s) => sum + s.km, 0).toFixed(1));
  const weekProgressPct =
    plannedKm > 0 ? Math.round((runKm / plannedKm) * 100) : completedWeekRuns.length > 0 ? 100 : 0;

  const runSeconds = completedWeekRuns.reduce(
    (sum, s) => sum + (params.results[s.id]?.seconds ?? 0),
    0,
  );
  const weekCross = params.crossTraining.filter((c) => days.includes(c.date));
  const crossSeconds = weekCross.reduce((sum, c) => sum + c.seconds, 0);
  const totalTrainingSeconds = runSeconds + crossSeconds;

  const hrs = completedWeekRuns.map((s) => params.results[s.id]?.hr ?? 0).filter((hr) => hr > 0);
  const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : 0;
  const avgPace = runKm > 0 && runSeconds > 0 ? pace(runKm, runSeconds) : "—";

  let statusLabel: WeeklyShareStatus = "Planificada";
  if (
    (plannedRuns.length > 0 && completedPlannedRuns.length === plannedRuns.length) ||
    (plannedKm > 0 && runKm >= plannedKm)
  ) {
    statusLabel = "Completada";
  } else if (completedWeekRuns.length > 0 || weekCross.length > 0) {
    statusLabel = "En marcha";
  }

  const allCompletedRuns = params.sessions.filter((s) => params.results[s.id]?.completed);
  const totalPlanRunKm = Number(
    allCompletedRuns.reduce((sum, s) => sum + (params.results[s.id]?.km ?? 0), 0).toFixed(1),
  );
  const totalPlanPlannedKm = Number(params.sessions.reduce((sum, s) => sum + s.km, 0).toFixed(1));
  const globalProgressPct =
    totalPlanPlannedKm > 0 ? Number(((totalPlanRunKm / totalPlanPlannedKm) * 100).toFixed(1)) : 0;

  return {
    week,
    totalWeeks,
    runnerName,
    raceTitle,
    phaseLabel,
    statusLabel,
    headerLabel: `Semana ${week} de ${totalWeeks} — ${statusLabel}`,
    dateRangeLabel,
    runKm,
    plannedKm,
    weekProgressPct,
    runSeconds,
    crossSeconds,
    totalTrainingSeconds,
    crossCount: weekCross.length,
    completedRunsCount: completedPlannedRuns.length,
    plannedRunsCount: plannedRuns.length,
    avgPace,
    avgHr,
    totalPlanRunKm,
    totalPlanPlannedKm,
    globalProgressPct,
    daysRemaining: daysToRace(params.today, params.raceDate),
  };
}

export interface ShoeWrappedMetric {
  id: string;
  name: string;
  planKm: number;
  totalKm: number;
}

export interface PreparationWrappedSummary {
  runnerName: string;
  raceTitle: string;
  raceDate: string;
  targetShort: string;
  isRaceDayOrAfter: boolean;
  daysRemaining: number;
  totalWeeks: number;
  completedWeeks: number;
  activeWeeks: number;
  planCompliancePct: number;
  sessionCompliancePct: number;
  totalRunKm: number;
  totalPlannedKm: number;
  totalRunSeconds: number;
  totalCrossSeconds: number;
  totalTrainingSeconds: number;
  totalRunSessions: number;
  totalCrossSessions: number;
  totalSessions: number;
  gymSessions: number;
  bikeSessions: number;
  bikeKm: number;
  otherCrossSessions: number;
  initialEf: number | null;
  currentEf: number | null;
  efChangePct: number | null;
  efSampleCount: number;
  overallAvgHr: number;
  overallAvgPace: string;
  longestRun: { km: number; date: string; goal: string; seconds: number } | null;
  peakVolumeWeek: { week: number; km: number; totalSeconds: number; sessionsCount: number } | null;
  bestStreakDays: number;
  totalGelsConsumed: number;
  totalCarbsConsumedG: number;
  totalCalories: number;
  hasEstimatedCalories: boolean;
  favoriteDay: { dayName: string; count: number } | null;
  topShoe: ShoeWrappedMetric | null;
}

export const WEEKDAY_NAMES_ES = [
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
  "Domingo",
] as const;

export function computePreparationWrappedSummary(params: {
  runnerName: string;
  raceTitle: string;
  raceDate: string;
  targetTime: string;
  today: string;
  startDate: string;
  totalWeeks: number;
  sessions: Session[];
  results: Results;
  crossTraining: CrossTraining[];
  activityDetails?: ActivityDetails;
  shoeTotals?: ShoeWrappedMetric[];
  carbsPerGel?: number;
  carbsPerHourTarget?: number;
  planOverrides?: SessionPlanOverrides;
}): PreparationWrappedSummary {
  const totalWeeks = Math.max(1, Math.round(params.totalWeeks || 21));
  const runnerName = params.runnerName.trim() || "Corredor";
  const raceTitle = params.raceTitle.trim() || "Maratón Objetivo";
  const activityDetails = params.activityDetails ?? {};
  const planOverrides = params.planOverrides ?? {};
  const carbsPerGel = normalizeCarbsPerGel(params.carbsPerGel);
  const carbsPerHourTarget = normalizeCarbsPerHour(params.carbsPerHourTarget);

  let targetSeconds = 14400;
  try {
    targetSeconds = parseDuration(params.targetTime);
  } catch {
    targetSeconds = 14400;
  }
  const targetShort = formatShortDuration(targetSeconds);

  const completedRuns = params.sessions.filter((s) => params.results[s.id]?.completed);
  const plannedNonExtra = params.sessions.filter((s) => !s.extra);
  const completedNonExtra = plannedNonExtra.filter((s) => params.results[s.id]?.completed);

  const totalRunKm = Number(
    completedRuns.reduce((sum, s) => sum + (params.results[s.id]?.km ?? 0), 0).toFixed(1),
  );
  const totalPlannedKm = Number(params.sessions.reduce((sum, s) => sum + s.km, 0).toFixed(1));
  const planCompliancePct =
    totalPlannedKm > 0 ? Math.round((totalRunKm / totalPlannedKm) * 100) : 0;
  const sessionCompliancePct =
    plannedNonExtra.length > 0
      ? Math.round((completedNonExtra.length / plannedNonExtra.length) * 100)
      : 0;

  let completedWeeks = 0;
  let activeWeeks = 0;
  let peakVolumeWeek: PreparationWrappedSummary["peakVolumeWeek"] = null;

  for (let w = 1; w <= totalWeeks; w += 1) {
    const wSessions = params.sessions.filter((s) => s.week === w);
    const wPlanned = wSessions.filter((s) => !s.extra);
    const wCompleted = wSessions.filter((s) => params.results[s.id]?.completed);
    const wDays = weekDays(addDays(params.startDate, (w - 1) * 7));
    const wCross = params.crossTraining.filter((c) => wDays.includes(c.date));

    if (wCompleted.length > 0 || wCross.length > 0) {
      activeWeeks += 1;
    }
    if (wPlanned.length > 0 && wPlanned.every((s) => params.results[s.id]?.completed)) {
      completedWeeks += 1;
    } else if (wPlanned.length === 0 && wCompleted.length > 0) {
      completedWeeks += 1;
    }

    const wKm = Number(
      wCompleted.reduce((sum, s) => sum + (params.results[s.id]?.km ?? 0), 0).toFixed(1),
    );
    const wSec =
      wCompleted.reduce((sum, s) => sum + (params.results[s.id]?.seconds ?? 0), 0) +
      wCross.reduce((sum, c) => sum + c.seconds, 0);
    if (
      wKm > 0 &&
      (!peakVolumeWeek ||
        wKm > peakVolumeWeek.km ||
        (wKm === peakVolumeWeek.km && wSec > peakVolumeWeek.totalSeconds))
    ) {
      peakVolumeWeek = {
        week: w,
        km: wKm,
        totalSeconds: wSec,
        sessionsCount: wCompleted.length + wCross.length,
      };
    }
  }

  const totalRunSeconds = completedRuns.reduce(
    (sum, s) => sum + (params.results[s.id]?.seconds ?? 0),
    0,
  );
  const totalCrossSeconds = params.crossTraining.reduce((sum, c) => sum + c.seconds, 0);
  const totalTrainingSeconds = totalRunSeconds + totalCrossSeconds;
  const crossSum = crossSummary(params.crossTraining);

  // Aerobic Efficiency (EF) calculation matching AerobicEfficiencyCard
  const efPoints: Array<{ date: string; ef: number }> = [];
  for (const session of params.sessions) {
    const res = params.results[session.id];
    if (!res || !res.completed || res.hr <= 30 || res.seconds <= 60 || res.km < 5) {
      continue;
    }
    const secPerKm = res.seconds / res.km;
    if (secPerKm > 345 && res.hr > 155) {
      continue;
    }
    const detail = activityDetails[session.id];
    const name = detail?.name ?? session.goal;
    const description = detail?.description ?? "";
    const lower = `${name} ${description}`.toLowerCase();
    if (/trail|ride|cycling|bike|gym|strength|weight|cinta|treadmill/i.test(lower)) {
      continue;
    }
    if (detail?.intensity && detail.intensity > 82) {
      continue;
    }
    if (/series|intervalos|test|competición|carrera 10k/i.test(lower) && !detail?.intensity) {
      continue;
    }
    const speedMPerMin = ((res.km * 1000) / res.seconds) * 60;
    const ef = Number((speedMPerMin / res.hr).toFixed(2));
    efPoints.push({ date: session.date, ef });
  }
  efPoints.sort((a, b) => a.date.localeCompare(b.date));

  let initialEf: number | null = null;
  let currentEf: number | null = null;
  let efChangePct: number | null = null;

  if (efPoints.length >= 4) {
    const first3 = efPoints.slice(0, 3);
    const last3 = efPoints.slice(-3);
    initialEf = Number((first3.reduce((a, p) => a + p.ef, 0) / first3.length).toFixed(2));
    currentEf = Number((last3.reduce((a, p) => a + p.ef, 0) / last3.length).toFixed(2));
    efChangePct =
      initialEf > 0 ? Number((((currentEf - initialEf) / initialEf) * 100).toFixed(1)) : null;
  } else if (efPoints.length >= 2) {
    initialEf = efPoints[0]!.ef;
    currentEf = efPoints[efPoints.length - 1]!.ef;
    efChangePct =
      initialEf > 0 ? Number((((currentEf - initialEf) / initialEf) * 100).toFixed(1)) : null;
  } else if (efPoints.length === 1) {
    initialEf = efPoints[0]!.ef;
    currentEf = efPoints[0]!.ef;
  }

  const hrs = completedRuns.map((s) => params.results[s.id]?.hr ?? 0).filter((hr) => hr > 0);
  const overallAvgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : 0;
  const overallAvgPace =
    totalRunKm > 0 && totalRunSeconds > 0 ? pace(totalRunKm, totalRunSeconds) : "—";

  // Longest run completed
  let longestRun: PreparationWrappedSummary["longestRun"] = null;
  for (const s of completedRuns) {
    const r = params.results[s.id];
    if (!r || r.km <= 0) continue;
    if (
      !longestRun ||
      r.km > longestRun.km ||
      (r.km === longestRun.km && s.date > longestRun.date)
    ) {
      longestRun = {
        km: Number(r.km.toFixed(1)),
        date: s.date,
        goal: s.goal,
        seconds: r.seconds,
      };
    }
  }

  // Best consecutive-days training streak
  const activeDateSet = new Set<string>();
  for (const s of completedRuns) {
    if (isDate(s.date)) activeDateSet.add(s.date);
  }
  for (const c of params.crossTraining) {
    if (isDate(c.date)) activeDateSet.add(c.date);
  }
  const sortedDates = Array.from(activeDateSet).sort();
  let bestStreakDays = 0;
  let currentStreak = 0;
  let prevDate = "";
  for (const d of sortedDates) {
    if (prevDate && Math.round((Date.parse(d) - Date.parse(prevDate)) / 86400000) === 1) {
      currentStreak += 1;
    } else {
      currentStreak = 1;
    }
    if (currentStreak > bestStreakDays) bestStreakDays = currentStreak;
    prevDate = d;
  }

  // Fueling (gels on long runs/races) & calories
  let totalGelsConsumed = 0;
  let totalCalories = 0;
  let hasEstimatedCalories = false;

  for (const s of completedRuns) {
    const r = params.results[s.id];
    if (!r) continue;
    const detail = activityDetails[s.id];
    if (detail?.calories && detail.calories > 0) {
      totalCalories += detail.calories;
    } else if (r.km > 0) {
      totalCalories += Math.round(r.km * 62);
      hasEstimatedCalories = true;
    }

    const bd = sessionBreakdown(s, {
      totalWeeks,
      targetSeconds,
      carbsPerGel,
      carbsPerHourTarget,
      respectSessionGels: Boolean(planOverrides[s.id]),
    });
    const actualMins = r.seconds > 0 ? Math.round(r.seconds / 60) : bd.nutrition.estimatedMinutes;
    const isLongType =
      s.type === "Tirada Larga" || s.type === "Maratón" || s.type === "Media" || s.type === "Trail";
    if (isLongType || actualMins >= GEL_DURATION_THRESHOLD_MIN || bd.nutrition.needsGels) {
      const nut = computeSessionNutrition({
        estimatedMinMinutes: actualMins,
        estimatedMaxMinutes: actualMins,
        carbsPerGel,
        carbsPerHourTarget,
        ...(planOverrides[s.id] ? { manualGels: s.gels } : {}),
      });
      totalGelsConsumed += nut.gels;
    }
  }

  for (const c of params.crossTraining) {
    if (c.calories > 0) {
      totalCalories += c.calories;
    } else if (c.seconds > 0) {
      totalCalories += Math.round((c.seconds / 60) * 7);
      hasEstimatedCalories = true;
    }
  }

  // Favorite training weekday
  const weekdayCounts = new Array<number>(7).fill(0);
  const weekdayMinutes = new Array<number>(7).fill(0);
  for (const s of completedRuns) {
    if (!isDate(s.date)) continue;
    const idx = weekdayOfDate(s.date);
    weekdayCounts[idx] = (weekdayCounts[idx] ?? 0) + 1;
    weekdayMinutes[idx] = (weekdayMinutes[idx] ?? 0) + (params.results[s.id]?.seconds ?? 0) / 60;
  }
  for (const c of params.crossTraining) {
    if (!isDate(c.date)) continue;
    const idx = weekdayOfDate(c.date);
    weekdayCounts[idx] = (weekdayCounts[idx] ?? 0) + 1;
    weekdayMinutes[idx] = (weekdayMinutes[idx] ?? 0) + c.seconds / 60;
  }
  let favIdx = -1;
  for (let i = 0; i < 7; i += 1) {
    if ((weekdayCounts[i] ?? 0) === 0) continue;
    if (
      favIdx === -1 ||
      (weekdayCounts[i] ?? 0) > (weekdayCounts[favIdx] ?? 0) ||
      ((weekdayCounts[i] ?? 0) === (weekdayCounts[favIdx] ?? 0) &&
        (weekdayMinutes[i] ?? 0) > (weekdayMinutes[favIdx] ?? 0))
    ) {
      favIdx = i;
    }
  }
  const favoriteDay =
    favIdx >= 0
      ? { dayName: WEEKDAY_NAMES_ES[favIdx] ?? "Sábado", count: weekdayCounts[favIdx] ?? 0 }
      : null;

  // Top shoe
  let topShoe: ShoeWrappedMetric | null = null;
  if (params.shoeTotals && params.shoeTotals.length > 0) {
    const sortedShoes = [...params.shoeTotals].sort(
      (a, b) => b.planKm - a.planKm || b.totalKm - a.totalKm,
    );
    const best = sortedShoes[0];
    if (best && (best.planKm > 0 || best.totalKm > 0 || sortedShoes.length > 0)) {
      topShoe = {
        id: best.id,
        name: best.name,
        planKm: Number(best.planKm.toFixed(1)),
        totalKm: Number(best.totalKm.toFixed(1)),
      };
    }
  }

  return {
    runnerName,
    raceTitle,
    raceDate: params.raceDate,
    targetShort,
    isRaceDayOrAfter: params.today >= params.raceDate,
    daysRemaining: daysToRace(params.today, params.raceDate),
    totalWeeks,
    completedWeeks,
    activeWeeks,
    planCompliancePct,
    sessionCompliancePct,
    totalRunKm,
    totalPlannedKm,
    totalRunSeconds,
    totalCrossSeconds,
    totalTrainingSeconds,
    totalRunSessions: completedRuns.length,
    totalCrossSessions: params.crossTraining.length,
    totalSessions: completedRuns.length + params.crossTraining.length,
    gymSessions: crossSum.gym,
    bikeSessions: crossSum.bike,
    bikeKm: Number(crossSum.bikeKm.toFixed(1)),
    otherCrossSessions: crossSum.other,
    initialEf,
    currentEf,
    efChangePct,
    efSampleCount: efPoints.length,
    overallAvgHr,
    overallAvgPace,
    longestRun,
    peakVolumeWeek,
    bestStreakDays,
    totalGelsConsumed,
    totalCarbsConsumedG: totalGelsConsumed * carbsPerGel,
    totalCalories: Math.round(totalCalories),
    hasEstimatedCalories,
    favoriteDay,
    topShoe,
  };
}

export type SeasonThemeKey = "christmas" | "winter" | "spring" | "summer" | "autumn";

export interface SeasonalThemeInfo {
  key: SeasonThemeKey;
  label: string;
  alt: string;
  ambientNote: string;
}

export function resolveSeasonalTheme(dateStr: string): SeasonalThemeInfo {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  const month = match ? Number(match[2]) : new Date().getMonth() + 1;
  const day = match ? Number(match[3]) : new Date().getDate();

  if ((month === 12 && day >= 20) || (month === 1 && day <= 6)) {
    return {
      key: "christmas",
      label: "Navidad",
      alt: "Corredor entrenando al anochecer en una avenida iluminada por Navidad",
      ambientNote: "Luces navideñas en ruta",
    };
  }
  if ((month === 1 && day >= 7) || month === 2 || (month === 3 && day <= 19)) {
    return {
      key: "winter",
      label: "Invierno",
      alt: "Corredor entrenando al amanecer en una carretera de montaña invernal",
      ambientNote: "Maňanas frías de invierno".replace("ň", "ñ"),
    };
  }
  if ((month === 3 && day >= 20) || month === 4 || month === 5 || (month === 6 && day <= 20)) {
    return {
      key: "spring",
      label: "Primavera",
      alt: "Corredor entrenando al amanecer junto al río entre árboles en flor de primavera",
      ambientNote: "Amanecer fresco de primavera",
    };
  }
  if ((month === 6 && day >= 21) || month === 7 || month === 8 || (month === 9 && day <= 21)) {
    return {
      key: "summer",
      label: "Verano",
      alt: "Corredor entrenando al amanecer en una carretera costera de verano",
      ambientNote: "Salida temprana de verano",
    };
  }
  return {
    key: "autumn",
    label: "Otoño",
    alt: "Corredor entrenando al amanecer por una carretera de bosque en otoño",
    ambientNote: "Luz dorada de otoño",
  };
}
