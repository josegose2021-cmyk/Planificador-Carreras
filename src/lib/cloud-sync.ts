import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType, type User } from "@/lib/firebase";
import { isLegacyDefaultShoes, type Shoe, type ShoeUsageType } from "@/lib/shoes";
import {
  DEFAULT_SUB4_PROFILE,
  GARMIN_RUN_TYPES as TRAINING_GARMIN_RUN_TYPES,
  isDate,
  roundTo2Decimals,
  sanitizeSessionNotes,
  SESSION_TYPES as TRAINING_SESSION_TYPES,
  type ActivityAssignments,
  type ActivityDetail,
  type ActivityDetails,
  type ActivitySplit,
  type CrossCategory,
  type CrossTraining,
  type CustomMilestone,
  type ExperienceLevel,
  type GarminRunType,
  type GarminRunTypeOverrides,
  type Moves,
  type RaceDayStrategy,
  type RacePacingStrategy,
  type RecentRaceDistance,
  type Result,
  type Results,
  type RoutePoint,
  type RunnerProfile,
  type Session,
  type SessionPlanOverride,
  type SessionPlanOverrides,
  type SessionsPerWeek,
  type SessionType,
  type TargetModality,
  type TypeOverrides,
  type WeekdayIndex,
} from "@/lib/training";
import {
  sanitizeCoachAnalysisText,
  type CoachAnalysesMap,
  type SavedCoachAnalysis,
} from "@/lib/gemini-coach";

const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const SESSION_TYPES: ReadonlySet<SessionType> = new Set(TRAINING_SESSION_TYPES);
const GARMIN_RUN_TYPES: ReadonlySet<GarminRunType> = new Set(TRAINING_GARMIN_RUN_TYPES);
const CROSS_CATEGORIES: ReadonlySet<CrossCategory> = new Set(["gym", "bike", "other"]);

export interface CloudSettings {
  athleteId: string;
  intervalsKey: string;
  lastSync: string;
}

export interface CloudState {
  runnerProfile: RunnerProfile | null;
  results: Results;
  moves: Moves;
  typeOverrides: TypeOverrides;
  planOverrides: SessionPlanOverrides;
  garminRunTypes: GarminRunTypeOverrides;
  crossTrainings: CrossTraining[];
  extras: Session[];
  assignments: ActivityAssignments;
  activityDetails: ActivityDetails;
  settings: CloudSettings | null;
  shoes: Shoe[];
  shoeAssignments: Record<string, string>;
  raceDayStrategy: RaceDayStrategy | null;
  coachAnalyses?: CoachAnalysesMap;
}

export function toSafeDocId(rawId: string): string {
  const trimmed = rawId.trim();
  if (VALID_ID_RE.test(trimmed)) return trimmed;
  let hash = 2166136261;
  for (let i = 0; i < trimmed.length; i += 1) {
    hash ^= trimmed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const suffix = (hash >>> 0).toString(36);
  const clean = trimmed.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "");
  const prefix = clean ? clean.slice(0, 110) : "id";
  return `${prefix}_${suffix}`.slice(0, 128);
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function sanitizeZones(zones: number[]): number[] {
  return zones.slice(0, 5).map((z) => clamp(Math.round(z), 0, 200000));
}

export function toSessionResultFields(uid: string, sessionId: string, result: Result) {
  const cleanNotes = sanitizeSessionNotes(result.notes);
  const cleanThresholdHr =
    typeof result.thresholdHr === "number" && Number.isFinite(result.thresholdHr)
      ? clamp(Math.round(result.thresholdHr), 100, 230)
      : undefined;
  return {
    ownerId: uid,
    sessionId: sessionId.slice(0, 128),
    km: clamp(roundTo2Decimals(Number(result.km) || 0), 0, 300),
    seconds: clamp(Math.round(Number(result.seconds) || 0), 0, 200000),
    hr: clamp(Math.round(Number(result.hr) || 0), 0, 260),
    cadence: clamp(Math.round(Number(result.cadence) || 0), 0, 350),
    zones: sanitizeZones(Array.isArray(result.zones) ? result.zones : []),
    completed: Boolean(result.completed),
    source: result.source === "Garmin" ? "Garmin" : "manual",
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    ...(cleanThresholdHr !== undefined ? { thresholdHr: cleanThresholdHr } : {}),
  };
}

export function parseSessionResultDoc(data: Record<string, unknown>): Result {
  const notes = sanitizeSessionNotes(data["notes"]);
  const rawThreshold = Number(data["thresholdHr"]);
  const thresholdHr =
    data["thresholdHr"] !== undefined && Number.isFinite(rawThreshold) && rawThreshold > 0
      ? clamp(Math.round(rawThreshold), 100, 230)
      : undefined;
  return {
    km: roundTo2Decimals(Number(data["km"] ?? 0)),
    seconds: Math.round(Number(data["seconds"] ?? 0)),
    hr: Math.round(Number(data["hr"] ?? 0)),
    cadence: Math.round(Number(data["cadence"] ?? 0)),
    zones: Array.isArray(data["zones"]) ? data["zones"].map((z) => Math.round(Number(z) || 0)) : [],
    completed: Boolean(data["completed"]),
    source: data["source"] === "Garmin" ? "Garmin" : "manual",
    ...(notes ? { notes } : {}),
    ...(thresholdHr !== undefined ? { thresholdHr } : {}),
  };
}

function sanitizeSessionResult(uid: string, sessionId: string, result: Result) {
  return {
    ...toSessionResultFields(uid, sessionId, result),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeSessionMove(uid: string, sessionId: string, date: string) {
  if (!isDate(date)) return null;
  return {
    ownerId: uid,
    sessionId: sessionId.slice(0, 128),
    date,
    updatedAt: serverTimestamp(),
  };
}

function sanitizeSessionTypeOverride(uid: string, sessionId: string, type: SessionType) {
  if (!SESSION_TYPES.has(type)) return null;
  return {
    ownerId: uid,
    sessionId: sessionId.slice(0, 128),
    type,
    updatedAt: serverTimestamp(),
  };
}

function sanitizeSessionPlanOverride(
  uid: string,
  sessionId: string,
  override: SessionPlanOverride,
) {
  return {
    ownerId: uid,
    sessionId: sessionId.slice(0, 128),
    km: clamp(Math.round((Number(override.km) || 0) * 100) / 100, 0, 300),
    goal: String(override.goal ?? "")
      .trim()
      .slice(0, 200),
    gels: clamp(Math.round(Number(override.gels) || 0), 0, 30),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeSessionGarminTypeOverride(
  uid: string,
  sessionId: string,
  garminType: GarminRunType,
) {
  if (!GARMIN_RUN_TYPES.has(garminType)) return null;
  return {
    ownerId: uid,
    sessionId: sessionId.slice(0, 128),
    garminType,
    updatedAt: serverTimestamp(),
  };
}

export function toCrossTrainingFields(uid: string, extra: CrossTraining) {
  if (!isDate(extra.date)) return null;
  const category: CrossCategory = CROSS_CATEGORIES.has(extra.category) ? extra.category : "other";
  const cleanNotes = sanitizeSessionNotes(extra.notes);
  return {
    ownerId: uid,
    entryId: extra.id.slice(0, 128),
    date: extra.date,
    category,
    type: (extra.type || "Otro").slice(0, 64),
    seconds: clamp(Math.round(Number(extra.seconds) || 0), 0, 200000),
    km: clamp(roundTo2Decimals(Number(extra.km) || 0), 0, 1000),
    hr: clamp(Math.round(Number(extra.hr) || 0), 0, 260),
    calories: clamp(Math.round(Number(extra.calories) || 0), 0, 20000),
    source: extra.source === "Garmin" ? "Garmin" : "manual",
    ...(cleanNotes ? { notes: cleanNotes } : {}),
  };
}

export function parseCrossTrainingDoc(id: string, data: Record<string, unknown>): CrossTraining {
  const notes = sanitizeSessionNotes(data["notes"]);
  return {
    id: String(data["entryId"] ?? id),
    date: String(data["date"] ?? ""),
    category: (data["category"] as CrossCategory) ?? "other",
    type: String(data["type"] ?? "Otro"),
    seconds: Math.round(Number(data["seconds"] ?? 0)),
    km: roundTo2Decimals(Number(data["km"] ?? 0)),
    hr: Math.round(Number(data["hr"] ?? 0)),
    calories: Math.round(Number(data["calories"] ?? 0)),
    source: data["source"] === "Garmin" ? "Garmin" : "manual",
    ...(notes ? { notes } : {}),
  };
}

function sanitizeCrossTraining(uid: string, extra: CrossTraining) {
  const fields = toCrossTrainingFields(uid, extra);
  if (!fields) return null;
  return {
    ...fields,
    updatedAt: serverTimestamp(),
  };
}

function sanitizeExtraSession(uid: string, session: Session) {
  if (!isDate(session.date)) return null;
  const type: SessionType = SESSION_TYPES.has(session.type) ? session.type : "Carrera Suave";
  return {
    ownerId: uid,
    sessionId: session.id.slice(0, 128),
    date: session.date,
    week: clamp(Math.round(Number(session.week) || 1), 1, 21),
    type,
    km: clamp(Number(session.km) || 0, 0, 300),
    goal: (session.goal || "Carrera adicional").slice(0, 200),
    gels: clamp(Math.round(Number(session.gels) || 0), 0, 30),
    extra: Boolean(session.extra),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeAssignment(uid: string, key: string, targetSessionId: string) {
  const safeKey = key.slice(0, 200);
  if (!safeKey) return null;
  return {
    ownerId: uid,
    activityKey: safeKey,
    targetSessionId: targetSessionId.slice(0, 128),
    updatedAt: serverTimestamp(),
  };
}

function sanitizeSettings(uid: string, settings: CloudSettings) {
  return {
    ownerId: uid,
    athleteId: settings.athleteId.trim().slice(0, 64),
    intervalsKey: settings.intervalsKey.trim().slice(0, 256),
    lastSync: settings.lastSync.slice(0, 64),
    updatedAt: serverTimestamp(),
  };
}

export function toRaceDayStrategyFields(uid: string, strategy: RaceDayStrategy) {
  const pacing: RacePacingStrategy = strategy.strategy === "negative" ? "negative" : "constant";
  const carbsPerGel =
    typeof strategy.carbsPerGel === "number" && Number.isFinite(strategy.carbsPerGel)
      ? clamp(Math.round(strategy.carbsPerGel), 10, 80)
      : undefined;
  const carbsPerHourTarget =
    typeof strategy.carbsPerHourTarget === "number" && Number.isFinite(strategy.carbsPerHourTarget)
      ? clamp(Math.round(strategy.carbsPerHourTarget), 15, 120)
      : undefined;
  return {
    ownerId: uid,
    strategyId: "current",
    targetTime:
      String(strategy.targetTime ?? "04:00:00")
        .trim()
        .slice(0, 16) || "04:00:00",
    strategy: pacing,
    gels: clamp(Math.round(Number(strategy.gels) || 1), 1, 20),
    ...(carbsPerGel !== undefined ? { carbsPerGel } : {}),
    ...(carbsPerHourTarget !== undefined ? { carbsPerHourTarget } : {}),
  };
}

function sanitizeRaceDayStrategy(uid: string, strategy: RaceDayStrategy) {
  return {
    ...toRaceDayStrategyFields(uid, strategy),
    updatedAt: serverTimestamp(),
  };
}

export function parseRaceDayStrategyDoc(data: Record<string, unknown>): RaceDayStrategy | null {
  const targetTime = String(data["targetTime"] ?? "").trim();
  if (!targetTime) return null;
  const strategy: RacePacingStrategy = data["strategy"] === "negative" ? "negative" : "constant";
  const gelsRaw = Number(data["gels"]);
  const gels = Number.isFinite(gelsRaw) ? clamp(Math.round(gelsRaw), 1, 20) : 1;
  const carbsPerGelRaw = Number(data["carbsPerGel"]);
  const carbsPerGel =
    data["carbsPerGel"] !== undefined && Number.isFinite(carbsPerGelRaw)
      ? clamp(Math.round(carbsPerGelRaw), 10, 80)
      : undefined;
  const carbsPerHourRaw = Number(data["carbsPerHourTarget"]);
  const carbsPerHourTarget =
    data["carbsPerHourTarget"] !== undefined && Number.isFinite(carbsPerHourRaw)
      ? clamp(Math.round(carbsPerHourRaw), 15, 120)
      : undefined;
  return {
    targetTime: targetTime.slice(0, 16),
    strategy,
    gels,
    ...(carbsPerGel !== undefined ? { carbsPerGel } : {}),
    ...(carbsPerHourTarget !== undefined ? { carbsPerHourTarget } : {}),
  };
}

function sanitizeTrainingDays(days: unknown): WeekdayIndex[] {
  const valid = Array.isArray(days)
    ? Array.from(
        new Set(
          days
            .map((d) => Math.round(Number(d)))
            .filter((d): d is WeekdayIndex => Number.isFinite(d) && d >= 0 && d <= 6),
        ),
      )
        .sort((a, b) => a - b)
        .slice(0, 7)
    : [];
  return valid.length > 0 ? valid : [...DEFAULT_SUB4_PROFILE.trainingDays];
}

function sanitizeCustomMilestones(items: unknown): CustomMilestone[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((m): m is Record<string, unknown> => Boolean(m) && typeof m === "object")
    .map((m) => ({
      id: String(m["id"] ?? "")
        .trim()
        .slice(0, 128),
      name: String(m["name"] ?? "")
        .trim()
        .slice(0, 120),
      date: String(m["date"] ?? ""),
      distanceKm: clamp(Math.round((Number(m["distanceKm"]) || 0) * 100) / 100, 0.1, 500),
      priority: (m["priority"] === "C" ? "C" : "B") as "B" | "C",
    }))
    .filter((m) => m.id.length > 0 && m.name.length > 0 && isDate(m.date) && m.distanceKm > 0)
    .slice(0, 20);
}

export function toRunnerProfileFields(uid: string, profile: RunnerProfile) {
  const experience: ExperienceLevel =
    profile.experience === "beginner" || profile.experience === "experienced"
      ? profile.experience
      : "intermediate";
  const recentDistance: "" | RecentRaceDistance =
    profile.recentDistance === "10k" || profile.recentDistance === "hm"
      ? profile.recentDistance
      : "";
  const sessionsPerWeek: SessionsPerWeek =
    profile.sessionsPerWeek === 3 || profile.sessionsPerWeek === 5 ? profile.sessionsPerWeek : 4;
  const modality: TargetModality | undefined =
    profile.modality === "half-marathon" ||
    profile.modality === "marathon" ||
    profile.modality === "long-trail"
      ? profile.modality
      : undefined;
  const elevationGain =
    typeof profile.elevationGain === "number" && Number.isFinite(profile.elevationGain)
      ? clamp(Math.round(profile.elevationGain), 0, 20000)
      : undefined;
  const age =
    typeof profile.age === "number" && Number.isFinite(profile.age)
      ? clamp(Math.round(profile.age), 15, 90)
      : undefined;
  const customMilestones = sanitizeCustomMilestones(profile.customMilestones);
  const carbsPerGel =
    typeof profile.carbsPerGel === "number" && Number.isFinite(profile.carbsPerGel)
      ? clamp(Math.round(profile.carbsPerGel), 10, 80)
      : undefined;
  const carbsPerHourTarget =
    typeof profile.carbsPerHourTarget === "number" && Number.isFinite(profile.carbsPerHourTarget)
      ? clamp(Math.round(profile.carbsPerHourTarget), 15, 120)
      : undefined;
  return {
    ownerId: uid,
    profileId: "current",
    name: String(profile.name ?? "")
      .trim()
      .slice(0, 80),
    raceName: String(profile.raceName ?? "")
      .trim()
      .slice(0, 120),
    raceDate: isDate(profile.raceDate) ? profile.raceDate : DEFAULT_SUB4_PROFILE.raceDate,
    ...(modality ? { modality } : {}),
    ...(elevationGain !== undefined ? { elevationGain } : {}),
    ...(age !== undefined ? { age } : {}),
    ...(customMilestones.length > 0 ? { customMilestones } : {}),
    ...(carbsPerGel !== undefined ? { carbsPerGel } : {}),
    ...(carbsPerHourTarget !== undefined ? { carbsPerHourTarget } : {}),
    experience,
    recentDistance,
    recentTime: String(profile.recentTime ?? "")
      .trim()
      .slice(0, 16),
    targetTime:
      String(profile.targetTime ?? "04:00:00")
        .trim()
        .slice(0, 16) || "04:00:00",
    thresholdHr: clamp(Math.round(Number(profile.thresholdHr) || 166), 100, 230),
    totalWeeks: clamp(Math.round(Number(profile.totalWeeks) || 21), 8, 24),
    sessionsPerWeek,
    trainingDays: sanitizeTrainingDays(profile.trainingDays),
    isExamplePlan: Boolean(profile.isExamplePlan),
    profileCreatedAt: String(profile.createdAt ?? "").slice(0, 40),
  };
}

function sanitizeRunnerProfile(uid: string, profile: RunnerProfile) {
  return {
    ...toRunnerProfileFields(uid, profile),
    updatedAt: serverTimestamp(),
  };
}

export function parseRunnerProfileDoc(data: Record<string, unknown>): RunnerProfile | null {
  const raceDate = String(data["raceDate"] ?? "");
  if (!isDate(raceDate)) return null;
  const expRaw = String(data["experience"] ?? "intermediate");
  const experience: ExperienceLevel =
    expRaw === "beginner" || expRaw === "experienced" ? expRaw : "intermediate";
  const recentDistRaw = String(data["recentDistance"] ?? "");
  const recentDistance: RecentRaceDistance | undefined =
    recentDistRaw === "10k" || recentDistRaw === "hm" ? recentDistRaw : undefined;
  const recentTime = String(data["recentTime"] ?? "").trim();
  const raceName = String(data["raceName"] ?? "").trim();
  const profileCreatedAt = String(data["profileCreatedAt"] ?? "").trim();
  const sessionsRaw = Number(data["sessionsPerWeek"] ?? 4);
  const sessionsPerWeek: SessionsPerWeek = sessionsRaw === 3 || sessionsRaw === 5 ? sessionsRaw : 4;
  const modRaw = data["modality"];
  const modality: TargetModality | undefined =
    modRaw === "half-marathon" || modRaw === "marathon" || modRaw === "long-trail"
      ? modRaw
      : undefined;
  const elevationGainRaw = Number(data["elevationGain"]);
  const elevationGain =
    data["elevationGain"] !== undefined && Number.isFinite(elevationGainRaw)
      ? clamp(Math.round(elevationGainRaw), 0, 20000)
      : undefined;
  const ageRaw = Number(data["age"]);
  const age =
    data["age"] !== undefined && Number.isFinite(ageRaw) && ageRaw >= 15 && ageRaw <= 90
      ? Math.round(ageRaw)
      : undefined;
  const customMilestones = sanitizeCustomMilestones(data["customMilestones"]);
  const carbsPerGelRaw = Number(data["carbsPerGel"]);
  const carbsPerGel =
    data["carbsPerGel"] !== undefined && Number.isFinite(carbsPerGelRaw)
      ? clamp(Math.round(carbsPerGelRaw), 10, 80)
      : undefined;
  const carbsPerHourRaw = Number(data["carbsPerHourTarget"]);
  const carbsPerHourTarget =
    data["carbsPerHourTarget"] !== undefined && Number.isFinite(carbsPerHourRaw)
      ? clamp(Math.round(carbsPerHourRaw), 15, 120)
      : undefined;
  return {
    name: String(data["name"] ?? "")
      .trim()
      .slice(0, 80),
    ...(raceName ? { raceName: raceName.slice(0, 120) } : {}),
    raceDate,
    ...(modality ? { modality } : {}),
    ...(elevationGain !== undefined ? { elevationGain } : {}),
    ...(age !== undefined ? { age } : {}),
    experience,
    ...(recentDistance ? { recentDistance } : {}),
    ...(recentTime ? { recentTime: recentTime.slice(0, 16) } : {}),
    targetTime:
      String(data["targetTime"] ?? "04:00:00")
        .trim()
        .slice(0, 16) || "04:00:00",
    thresholdHr: clamp(Math.round(Number(data["thresholdHr"] ?? 166) || 166), 100, 230),
    totalWeeks: clamp(Math.round(Number(data["totalWeeks"] ?? 21) || 21), 8, 24),
    sessionsPerWeek,
    trainingDays: sanitizeTrainingDays(data["trainingDays"]),
    ...(customMilestones.length > 0 ? { customMilestones } : {}),
    ...(carbsPerGel !== undefined ? { carbsPerGel } : {}),
    ...(carbsPerHourTarget !== undefined ? { carbsPerHourTarget } : {}),
    ...(typeof data["isExamplePlan"] === "boolean" ? { isExamplePlan: data["isExamplePlan"] } : {}),
    ...(profileCreatedAt ? { createdAt: profileCreatedAt.slice(0, 40) } : {}),
  };
}

function sanitizeSplitList(splits: ActivitySplit[]) {
  return (Array.isArray(splits) ? splits : []).slice(0, 100).map((s) => ({
    label: String(s.label ?? "").slice(0, 48),
    distanceM: clamp(Math.round(Number(s.distanceM) || 0), 0, 1000000),
    seconds: clamp(Math.round(Number(s.seconds) || 0), 0, 200000),
    pace: String(s.pace ?? "—").slice(0, 16),
    hr: clamp(Math.round(Number(s.hr) || 0), 0, 260),
    maxHr: clamp(Math.round(Number(s.maxHr) || 0), 0, 260),
    cadence: clamp(Math.round(Number(s.cadence) || 0), 0, 350),
    elevationGain: clamp(Math.round(Number(s.elevationGain) || 0), 0, 30000),
    elevationLoss: clamp(Math.round(Number(s.elevationLoss) || 0), 0, 30000),
    type: String(s.type ?? "").slice(0, 24),
  }));
}

function sanitizeRoute(route: RoutePoint[] | undefined): RoutePoint[] {
  if (!Array.isArray(route)) return [];
  return route
    .filter(
      (p): p is RoutePoint =>
        Boolean(p) &&
        Number.isFinite(Number(p.lat)) &&
        Number.isFinite(Number(p.lng)) &&
        Math.abs(Number(p.lat)) <= 90 &&
        Math.abs(Number(p.lng)) <= 180,
    )
    .slice(0, 250)
    .map((p) => ({
      lat: clamp(Math.round(Number(p.lat) * 100000) / 100000, -90, 90),
      lng: clamp(Math.round(Number(p.lng) * 100000) / 100000, -180, 180),
    }));
}

function sanitizeActivityDetail(uid: string, detailKey: string, detail: ActivityDetail) {
  return {
    ownerId: uid,
    detailKey: detailKey.slice(0, 128),
    activityId: String(detail.activityId ?? "").slice(0, 128),
    name: String(detail.name ?? "").slice(0, 160),
    startTime: String(detail.startTime ?? "").slice(0, 16),
    startDateLocal: String(detail.startDateLocal ?? "").slice(0, 40),
    elapsedSeconds: clamp(Math.round(Number(detail.elapsedSeconds) || 0), 0, 200000),
    movingSeconds: clamp(Math.round(Number(detail.movingSeconds) || 0), 0, 200000),
    distanceKm: clamp(Number(detail.distanceKm) || 0, 0, 1000),
    elevationGain: clamp(Math.round(Number(detail.elevationGain) || 0), 0, 30000),
    elevationLoss: clamp(Math.round(Number(detail.elevationLoss) || 0), 0, 30000),
    avgHr: clamp(Math.round(Number(detail.avgHr) || 0), 0, 260),
    maxHr: clamp(Math.round(Number(detail.maxHr) || 0), 0, 260),
    avgCadence: clamp(Math.round(Number(detail.avgCadence) || 0), 0, 350),
    maxCadence: clamp(Math.round(Number(detail.maxCadence) || 0), 0, 350),
    calories: clamp(Math.round(Number(detail.calories) || 0), 0, 20000),
    trainingLoad: clamp(Math.round(Number(detail.trainingLoad) || 0), 0, 5000),
    intensity: clamp(Math.round(Number(detail.intensity) || 0), 0, 500),
    trimp: clamp(Math.round(Number(detail.trimp) || 0), 0, 5000),
    deviceName: String(detail.deviceName ?? "").slice(0, 100),
    description: String(detail.description ?? "").slice(0, 1000),
    zones: sanitizeZones(Array.isArray(detail.zones) ? detail.zones : []),
    splits: sanitizeSplitList(detail.splits),
    intervals: sanitizeSplitList(detail.intervals),
    route: sanitizeRoute(detail.route),
    updatedAt: serverTimestamp(),
  };
}

function parseSplitArray(raw: unknown): ActivitySplit[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((s) => ({
      label: String(s["label"] ?? ""),
      distanceM: Number(s["distanceM"] ?? 0),
      seconds: Number(s["seconds"] ?? 0),
      pace: String(s["pace"] ?? "—"),
      hr: Number(s["hr"] ?? 0),
      maxHr: Number(s["maxHr"] ?? 0),
      cadence: Number(s["cadence"] ?? 0),
      elevationGain: Number(s["elevationGain"] ?? 0),
      elevationLoss: Number(s["elevationLoss"] ?? 0),
      type: String(s["type"] ?? ""),
    }));
}

function parseRouteArray(raw: unknown): RoutePoint[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((p) => ({
      lat: Number(p["lat"] ?? 0),
      lng: Number(p["lng"] ?? 0),
    }))
    .filter(
      (p) =>
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lng) &&
        p.lat >= -90 &&
        p.lat <= 90 &&
        p.lng >= -180 &&
        p.lng <= 180,
    )
    .slice(0, 250);
}

function parseActivityDetailDoc(data: Record<string, unknown>): ActivityDetail {
  const hasRoute = Array.isArray(data["route"]);
  return {
    activityId: String(data["activityId"] ?? ""),
    name: String(data["name"] ?? ""),
    startTime: String(data["startTime"] ?? ""),
    startDateLocal: String(data["startDateLocal"] ?? ""),
    elapsedSeconds: Number(data["elapsedSeconds"] ?? 0),
    movingSeconds: Number(data["movingSeconds"] ?? 0),
    distanceKm: Number(data["distanceKm"] ?? 0),
    elevationGain: Number(data["elevationGain"] ?? 0),
    elevationLoss: Number(data["elevationLoss"] ?? 0),
    avgHr: Number(data["avgHr"] ?? 0),
    maxHr: Number(data["maxHr"] ?? 0),
    avgCadence: Number(data["avgCadence"] ?? 0),
    maxCadence: Number(data["maxCadence"] ?? 0),
    calories: Number(data["calories"] ?? 0),
    trainingLoad: Number(data["trainingLoad"] ?? 0),
    intensity: Number(data["intensity"] ?? 0),
    trimp: Number(data["trimp"] ?? 0),
    deviceName: String(data["deviceName"] ?? ""),
    description: String(data["description"] ?? ""),
    zones: Array.isArray(data["zones"]) ? data["zones"].map(Number) : [],
    splits: parseSplitArray(data["splits"]),
    intervals: parseSplitArray(data["intervals"]),
    ...(hasRoute ? { route: parseRouteArray(data["route"]) } : {}),
  };
}

function sanitizeCoachAnalysis(uid: string, entry: SavedCoachAnalysis) {
  const cacheKey = entry.cacheKey.trim().slice(0, 160);
  const targetId = entry.targetId.trim().slice(0, 128);
  const text = sanitizeCoachAnalysisText(entry.text);
  if (
    !cacheKey ||
    !targetId ||
    !text ||
    !isDate(entry.referenceDate) ||
    !isDate(entry.expiresAt) ||
    (entry.scope !== "session" && entry.scope !== "week")
  ) {
    return null;
  }
  const cleanWeek =
    entry.scope === "week" &&
    typeof entry.weekNumber === "number" &&
    Number.isFinite(entry.weekNumber)
      ? Math.max(1, Math.min(24, Math.round(entry.weekNumber)))
      : undefined;
  return {
    ownerId: uid,
    cacheKey,
    scope: entry.scope,
    targetId,
    ...(cleanWeek !== undefined ? { weekNumber: cleanWeek } : {}),
    referenceDate: entry.referenceDate,
    generatedAt: (entry.generatedAt?.trim() || new Date().toISOString()).slice(0, 40),
    expiresAt: entry.expiresAt,
    text,
    updatedAt: serverTimestamp(),
  };
}

function parseCoachAnalysisDoc(data: Record<string, unknown>): SavedCoachAnalysis | null {
  const cacheKey = typeof data["cacheKey"] === "string" ? data["cacheKey"].trim() : "";
  const scope = data["scope"] === "week" || data["scope"] === "session" ? data["scope"] : null;
  const targetId = typeof data["targetId"] === "string" ? data["targetId"].trim() : "";
  const referenceDate =
    typeof data["referenceDate"] === "string" && isDate(data["referenceDate"])
      ? data["referenceDate"]
      : "";
  const expiresAt =
    typeof data["expiresAt"] === "string" && isDate(data["expiresAt"]) ? data["expiresAt"] : "";
  const generatedAt = typeof data["generatedAt"] === "string" ? data["generatedAt"].trim() : "";
  const text = sanitizeCoachAnalysisText(data["text"]);
  if (!cacheKey || !scope || !targetId || !referenceDate || !expiresAt || !text) {
    return null;
  }
  const weekNumber =
    scope === "week" &&
    typeof data["weekNumber"] === "number" &&
    Number.isFinite(data["weekNumber"])
      ? Math.max(1, Math.min(24, Math.round(data["weekNumber"])))
      : undefined;
  return {
    cacheKey,
    scope,
    targetId,
    ...(weekNumber !== undefined ? { weekNumber } : {}),
    referenceDate,
    generatedAt: generatedAt || new Date().toISOString(),
    expiresAt,
    text,
  };
}

export async function ensureUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, "users", user.uid);
  const displayName = (user.displayName ?? "Corredor").slice(0, 120);
  const email = (user.email ?? "").slice(0, 200);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return;
    }
    const existing = snap.data();
    if (existing["displayName"] !== displayName || existing["email"] !== email) {
      await setDoc(
        ref,
        {
          uid: user.uid,
          displayName,
          email,
          createdAt: existing["createdAt"] ?? serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true },
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadCloudState(uid: string): Promise<CloudState> {
  const runnerProfilePath = `users/${uid}/runnerProfiles/current`;
  const resultsPath = `users/${uid}/sessionResults`;
  const movesPath = `users/${uid}/sessionMoves`;
  const typesPath = `users/${uid}/sessionTypes`;
  const planOverridesPath = `users/${uid}/sessionPlanOverrides`;
  const garminTypesPath = `users/${uid}/sessionGarminTypes`;
  const crossPath = `users/${uid}/crossTrainings`;
  const extrasPath = `users/${uid}/extraSessions`;
  const assignPath = `users/${uid}/activityAssignments`;
  const detailsPath = `users/${uid}/activityDetails`;
  const settingsPath = `users/${uid}/privateSettings/intervals`;
  const shoesPath = `users/${uid}/shoes`;
  const shoeAssignmentsPath = `users/${uid}/shoeAssignments`;
  const raceDayStrategyPath = `users/${uid}/raceDayStrategies/current`;
  const coachAnalysesPath = `users/${uid}/coachAnalyses`;

  const [
    runnerProfileSnap,
    resultsSnap,
    movesSnap,
    typesSnap,
    planOverridesSnap,
    garminTypesSnap,
    crossSnap,
    extrasSnap,
    assignSnap,
    detailsSnap,
    settingsSnap,
    shoesSnap,
    shoeAssignmentsSnap,
    raceDayStrategySnap,
    coachAnalysesSnap,
  ] = await Promise.all([
    getDoc(doc(db, runnerProfilePath)).catch((err) =>
      handleFirestoreError(err, OperationType.GET, runnerProfilePath),
    ),
    getDocs(query(collection(db, resultsPath), where("ownerId", "==", uid), limit(250))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, resultsPath),
    ),
    getDocs(query(collection(db, movesPath), where("ownerId", "==", uid), limit(250))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, movesPath),
    ),
    getDocs(query(collection(db, typesPath), where("ownerId", "==", uid), limit(250))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, typesPath),
    ),
    getDocs(
      query(collection(db, planOverridesPath), where("ownerId", "==", uid), limit(250)),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, planOverridesPath)),
    getDocs(query(collection(db, garminTypesPath), where("ownerId", "==", uid), limit(250))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, garminTypesPath),
    ),
    getDocs(query(collection(db, crossPath), where("ownerId", "==", uid), limit(250))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, crossPath),
    ),
    getDocs(query(collection(db, extrasPath), where("ownerId", "==", uid), limit(250))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, extrasPath),
    ),
    getDocs(query(collection(db, assignPath), where("ownerId", "==", uid), limit(250))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, assignPath),
    ),
    getDocs(query(collection(db, detailsPath), where("ownerId", "==", uid), limit(250))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, detailsPath),
    ),
    getDoc(doc(db, settingsPath)).catch((err) =>
      handleFirestoreError(err, OperationType.GET, settingsPath),
    ),
    getDocs(query(collection(db, shoesPath), where("ownerId", "==", uid), limit(250))).catch(
      (err) => handleFirestoreError(err, OperationType.LIST, shoesPath),
    ),
    getDocs(
      query(collection(db, shoeAssignmentsPath), where("ownerId", "==", uid), limit(250)),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, shoeAssignmentsPath)),
    getDoc(doc(db, raceDayStrategyPath)).catch((err) =>
      handleFirestoreError(err, OperationType.GET, raceDayStrategyPath),
    ),
    getDocs(
      query(collection(db, coachAnalysesPath), where("ownerId", "==", uid), limit(250)),
    ).catch((err) => handleFirestoreError(err, OperationType.LIST, coachAnalysesPath)),
  ]);

  const results: Results = {};
  for (const d of resultsSnap.docs) {
    const data = d.data();
    const id = String(data["sessionId"] ?? d.id);
    results[id] = parseSessionResultDoc(data);
  }

  const moves: Moves = {};
  for (const d of movesSnap.docs) {
    const data = d.data();
    const id = String(data["sessionId"] ?? d.id);
    const date = String(data["date"] ?? "");
    if (isDate(date)) moves[id] = date;
  }

  const typeOverrides: TypeOverrides = {};
  for (const d of typesSnap.docs) {
    const data = d.data();
    const id = String(data["sessionId"] ?? d.id);
    const t = String(data["type"] ?? "") as SessionType;
    if (SESSION_TYPES.has(t)) typeOverrides[id] = t;
  }

  const planOverrides: SessionPlanOverrides = {};
  for (const d of planOverridesSnap.docs) {
    const data = d.data();
    const id = String(data["sessionId"] ?? d.id);
    planOverrides[id] = {
      km: Number(data["km"] ?? 0),
      goal: String(data["goal"] ?? ""),
      gels: Number(data["gels"] ?? 0),
    };
  }

  const garminRunTypes: GarminRunTypeOverrides = {};
  for (const d of garminTypesSnap.docs) {
    const data = d.data();
    const id = String(data["sessionId"] ?? d.id);
    const gt = String(data["garminType"] ?? "") as GarminRunType;
    if (GARMIN_RUN_TYPES.has(gt)) garminRunTypes[id] = gt;
  }

  const crossTrainings: CrossTraining[] = crossSnap.docs.map((d) =>
    parseCrossTrainingDoc(d.id, d.data()),
  );

  const extras: Session[] = extrasSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: String(data["sessionId"] ?? d.id),
      date: String(data["date"] ?? ""),
      week: Number(data["week"] ?? 1),
      type: (data["type"] as SessionType) ?? "Carrera Suave",
      km: Number(data["km"] ?? 0),
      goal: String(data["goal"] ?? "Carrera adicional"),
      gels: Number(data["gels"] ?? 0),
      extra: Boolean(data["extra"] ?? true),
    };
  });

  const assignments: ActivityAssignments = {};
  for (const d of assignSnap.docs) {
    const data = d.data();
    const key = String(data["activityKey"] ?? "");
    if (key) assignments[key] = String(data["targetSessionId"] ?? "");
  }

  const activityDetails: ActivityDetails = {};
  for (const d of detailsSnap.docs) {
    const data = d.data();
    const key = String(data["detailKey"] ?? d.id);
    if (key) activityDetails[key] = parseActivityDetailDoc(data);
  }

  const shoes: Shoe[] = shoesSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: String(data["shoeId"] ?? d.id),
      name: String(data["name"] ?? "Zapatilla"),
      initialKm: Number(data["initialKm"] ?? 0),
      limitKm: Number(data["limitKm"] ?? 750),
      usageType: (data["usageType"] as ShoeUsageType) ?? "daily",
    };
  });

  const shoeAssignments: Record<string, string> = {};
  for (const d of shoeAssignmentsSnap.docs) {
    const data = d.data();
    const sessionId = String(data["sessionId"] ?? d.id);
    const shoeId = String(data["shoeId"] ?? "");
    if (sessionId && shoeId) shoeAssignments[sessionId] = shoeId;
  }

  let settings: CloudSettings | null = null;
  if (settingsSnap.exists()) {
    const data = settingsSnap.data();
    settings = {
      athleteId: String(data["athleteId"] ?? "i828682"),
      intervalsKey: String(data["intervalsKey"] ?? ""),
      lastSync: String(data["lastSync"] ?? ""),
    };
  }

  const runnerProfile = runnerProfileSnap.exists()
    ? parseRunnerProfileDoc(runnerProfileSnap.data())
    : null;
  const raceDayStrategy = raceDayStrategySnap.exists()
    ? parseRaceDayStrategyDoc(raceDayStrategySnap.data())
    : null;

  const coachAnalyses: CoachAnalysesMap = {};
  for (const d of coachAnalysesSnap.docs) {
    const parsed = parseCoachAnalysisDoc(d.data());
    if (parsed) coachAnalyses[parsed.cacheKey] = parsed;
  }

  return {
    runnerProfile,
    results,
    moves,
    typeOverrides,
    planOverrides,
    garminRunTypes,
    crossTrainings,
    extras,
    assignments,
    activityDetails,
    settings,
    shoes,
    shoeAssignments,
    raceDayStrategy,
    coachAnalyses,
  };
}

export function subscribeCloudState(
  uid: string,
  callbacks: {
    onRunnerProfile: (profile: RunnerProfile) => void;
    onResults: (results: Results) => void;
    onMoves: (moves: Moves) => void;
    onTypeOverrides: (typeOverrides: TypeOverrides) => void;
    onPlanOverrides: (planOverrides: SessionPlanOverrides) => void;
    onGarminRunTypes: (garminRunTypes: GarminRunTypeOverrides) => void;
    onCrossTrainings: (items: CrossTraining[]) => void;
    onExtras: (extras: Session[]) => void;
    onAssignments: (assignments: ActivityAssignments) => void;
    onActivityDetails: (details: ActivityDetails) => void;
    onSettings: (settings: CloudSettings) => void;
    onShoes: (shoes: Shoe[]) => void;
    onShoeAssignments: (assignments: Record<string, string>) => void;
    onRaceDayStrategy?: (strategy: RaceDayStrategy) => void;
    onCoachAnalyses?: (analyses: CoachAnalysesMap) => void;
  },
  onError: (err: unknown) => void,
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];

  const runnerProfilePath = `users/${uid}/runnerProfiles/current`;
  unsubs.push(
    onSnapshot(
      doc(db, runnerProfilePath),
      (snap) => {
        if (!snap.exists()) return;
        const parsed = parseRunnerProfileDoc(snap.data());
        if (parsed) callbacks.onRunnerProfile(parsed);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, runnerProfilePath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const resultsPath = `users/${uid}/sessionResults`;
  unsubs.push(
    onSnapshot(
      query(collection(db, resultsPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const next: Results = {};
        for (const d of snap.docs) {
          const data = d.data();
          const id = String(data["sessionId"] ?? d.id);
          next[id] = parseSessionResultDoc(data);
        }
        callbacks.onResults(next);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, resultsPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const movesPath = `users/${uid}/sessionMoves`;
  unsubs.push(
    onSnapshot(
      query(collection(db, movesPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const next: Moves = {};
        for (const d of snap.docs) {
          const data = d.data();
          const id = String(data["sessionId"] ?? d.id);
          const date = String(data["date"] ?? "");
          if (isDate(date)) next[id] = date;
        }
        callbacks.onMoves(next);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, movesPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const typesPath = `users/${uid}/sessionTypes`;
  unsubs.push(
    onSnapshot(
      query(collection(db, typesPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const next: TypeOverrides = {};
        for (const d of snap.docs) {
          const data = d.data();
          const id = String(data["sessionId"] ?? d.id);
          const t = String(data["type"] ?? "") as SessionType;
          if (SESSION_TYPES.has(t)) next[id] = t;
        }
        callbacks.onTypeOverrides(next);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, typesPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const planOverridesPath = `users/${uid}/sessionPlanOverrides`;
  unsubs.push(
    onSnapshot(
      query(collection(db, planOverridesPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const next: SessionPlanOverrides = {};
        for (const d of snap.docs) {
          const data = d.data();
          const id = String(data["sessionId"] ?? d.id);
          next[id] = {
            km: Number(data["km"] ?? 0),
            goal: String(data["goal"] ?? ""),
            gels: Number(data["gels"] ?? 0),
          };
        }
        callbacks.onPlanOverrides(next);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, planOverridesPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const garminTypesPath = `users/${uid}/sessionGarminTypes`;
  unsubs.push(
    onSnapshot(
      query(collection(db, garminTypesPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const next: GarminRunTypeOverrides = {};
        for (const d of snap.docs) {
          const data = d.data();
          const id = String(data["sessionId"] ?? d.id);
          const gt = String(data["garminType"] ?? "") as GarminRunType;
          if (GARMIN_RUN_TYPES.has(gt)) next[id] = gt;
        }
        callbacks.onGarminRunTypes(next);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, garminTypesPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const crossPath = `users/${uid}/crossTrainings`;
  unsubs.push(
    onSnapshot(
      query(collection(db, crossPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const items: CrossTraining[] = snap.docs.map((d) => parseCrossTrainingDoc(d.id, d.data()));
        callbacks.onCrossTrainings(items);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, crossPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const extrasPath = `users/${uid}/extraSessions`;
  unsubs.push(
    onSnapshot(
      query(collection(db, extrasPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const extras: Session[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data["sessionId"] ?? d.id),
            date: String(data["date"] ?? ""),
            week: Number(data["week"] ?? 1),
            type: (data["type"] as SessionType) ?? "Carrera Suave",
            km: Number(data["km"] ?? 0),
            goal: String(data["goal"] ?? "Carrera adicional"),
            gels: Number(data["gels"] ?? 0),
            extra: Boolean(data["extra"] ?? true),
          };
        });
        callbacks.onExtras(extras);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, extrasPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const assignPath = `users/${uid}/activityAssignments`;
  unsubs.push(
    onSnapshot(
      query(collection(db, assignPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const assignments: ActivityAssignments = {};
        for (const d of snap.docs) {
          const data = d.data();
          const key = String(data["activityKey"] ?? "");
          if (key) assignments[key] = String(data["targetSessionId"] ?? "");
        }
        callbacks.onAssignments(assignments);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, assignPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const settingsPath = `users/${uid}/privateSettings/intervals`;
  unsubs.push(
    onSnapshot(
      doc(db, settingsPath),
      (snap) => {
        if (!snap.exists()) return;
        const data = snap.data();
        callbacks.onSettings({
          athleteId: String(data["athleteId"] ?? "i828682"),
          intervalsKey: String(data["intervalsKey"] ?? ""),
          lastSync: String(data["lastSync"] ?? ""),
        });
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, settingsPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const detailsPath = `users/${uid}/activityDetails`;
  unsubs.push(
    onSnapshot(
      query(collection(db, detailsPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const details: ActivityDetails = {};
        for (const d of snap.docs) {
          const data = d.data();
          const key = String(data["detailKey"] ?? d.id);
          if (key) details[key] = parseActivityDetailDoc(data);
        }
        callbacks.onActivityDetails(details);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, detailsPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const shoesPath = `users/${uid}/shoes`;
  unsubs.push(
    onSnapshot(
      query(collection(db, shoesPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const shoes: Shoe[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data["shoeId"] ?? d.id),
            name: String(data["name"] ?? "Zapatilla"),
            initialKm: Number(data["initialKm"] ?? 0),
            limitKm: Number(data["limitKm"] ?? 750),
            usageType: (data["usageType"] as ShoeUsageType) ?? "daily",
          };
        });
        callbacks.onShoes(shoes);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, shoesPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const shoeAssignmentsPath = `users/${uid}/shoeAssignments`;
  unsubs.push(
    onSnapshot(
      query(collection(db, shoeAssignmentsPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const assignments: Record<string, string> = {};
        for (const d of snap.docs) {
          const data = d.data();
          const sessionId = String(data["sessionId"] ?? d.id);
          const shoeId = String(data["shoeId"] ?? "");
          if (sessionId && shoeId) assignments[sessionId] = shoeId;
        }
        callbacks.onShoeAssignments(assignments);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, shoeAssignmentsPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const raceDayStrategyPath = `users/${uid}/raceDayStrategies/current`;
  unsubs.push(
    onSnapshot(
      doc(db, raceDayStrategyPath),
      (snap) => {
        if (!snap.exists()) return;
        const parsed = parseRaceDayStrategyDoc(snap.data());
        if (parsed) callbacks.onRaceDayStrategy?.(parsed);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.GET, raceDayStrategyPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  const coachAnalysesPath = `users/${uid}/coachAnalyses`;
  unsubs.push(
    onSnapshot(
      query(collection(db, coachAnalysesPath), where("ownerId", "==", uid), limit(250)),
      (snap) => {
        const next: CoachAnalysesMap = {};
        for (const d of snap.docs) {
          const parsed = parseCoachAnalysisDoc(d.data());
          if (parsed) next[parsed.cacheKey] = parsed;
        }
        callbacks.onCoachAnalyses?.(next);
      },
      (err) => {
        try {
          handleFirestoreError(err, OperationType.LIST, coachAnalysesPath);
        } catch (wrapped) {
          onError(wrapped);
        }
      },
    ),
  );

  return () => {
    for (const unsub of unsubs) unsub();
  };
}

export async function seedMissingLocalStateToCloud(
  uid: string,
  cloud: CloudState,
  local: {
    profile: RunnerProfile | null;
    results: Results;
    moves: Moves;
    typeOverrides: TypeOverrides;
    planOverrides: SessionPlanOverrides;
    garminRunTypes: GarminRunTypeOverrides;
    crossTrainings: CrossTraining[];
    extras: Session[];
    assignments: ActivityAssignments;
    activityDetails: ActivityDetails;
    settings: CloudSettings;
    shoes: Shoe[];
    shoeAssignments: Record<string, string>;
    raceDayStrategy?: RaceDayStrategy | null;
    coachAnalyses?: CoachAnalysesMap;
  },
): Promise<number> {
  const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];

  if (!cloud.runnerProfile && local.profile) {
    ops.push({
      ref: doc(db, "users", uid, "runnerProfiles", "current"),
      data: sanitizeRunnerProfile(uid, local.profile),
    });
  }

  if (!cloud.raceDayStrategy && local.raceDayStrategy) {
    ops.push({
      ref: doc(db, "users", uid, "raceDayStrategies", "current"),
      data: sanitizeRaceDayStrategy(uid, local.raceDayStrategy),
    });
  }

  if (
    !cloud.runnerProfile &&
    cloud.shoes.length === 0 &&
    local.shoes.length > 0 &&
    !isLegacyDefaultShoes(local.shoes)
  ) {
    for (const shoe of local.shoes) {
      const cleanId = toSafeDocId(shoe.id || `shoe-${Date.now()}`);
      ops.push({
        ref: doc(db, "users", uid, "shoes", cleanId),
        data: {
          ownerId: uid,
          shoeId: cleanId,
          name: (shoe.name.trim() || "Zapatilla").slice(0, 120),
          initialKm: clamp(Number(shoe.initialKm) || 0, 0, 20000),
          limitKm: clamp(Number(shoe.limitKm) || 750, 50, 20000),
          usageType: ["daily", "long", "trail", "manual"].includes(shoe.usageType)
            ? shoe.usageType
            : "daily",
          updatedAt: serverTimestamp(),
        },
      });
    }
  }

  if (!cloud.runnerProfile) {
    for (const [sessionId, shoeId] of Object.entries(local.shoeAssignments)) {
      if (!cloud.shoeAssignments[sessionId] && shoeId && shoeId.trim() && sessionId.trim()) {
        const cleanSessionId = toSafeDocId(sessionId);
        ops.push({
          ref: doc(db, "users", uid, "shoeAssignments", cleanSessionId),
          data: {
            ownerId: uid,
            sessionId: cleanSessionId,
            shoeId: toSafeDocId(shoeId),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }
  }

  for (const [id, r] of Object.entries(local.results)) {
    if (!cloud.results[id]) {
      const safeId = toSafeDocId(id);
      ops.push({
        ref: doc(db, "users", uid, "sessionResults", safeId),
        data: sanitizeSessionResult(uid, id, r),
      });
    }
  }

  for (const [id, date] of Object.entries(local.moves)) {
    if (!cloud.moves[id]) {
      const payload = sanitizeSessionMove(uid, id, date);
      if (payload) {
        ops.push({
          ref: doc(db, "users", uid, "sessionMoves", toSafeDocId(id)),
          data: payload,
        });
      }
    }
  }

  for (const [id, type] of Object.entries(local.typeOverrides)) {
    if (!cloud.typeOverrides[id]) {
      const payload = sanitizeSessionTypeOverride(uid, id, type);
      if (payload) {
        ops.push({
          ref: doc(db, "users", uid, "sessionTypes", toSafeDocId(id)),
          data: payload,
        });
      }
    }
  }

  for (const [id, override] of Object.entries(local.planOverrides)) {
    if (!cloud.planOverrides[id]) {
      ops.push({
        ref: doc(db, "users", uid, "sessionPlanOverrides", toSafeDocId(id)),
        data: sanitizeSessionPlanOverride(uid, id, override),
      });
    }
  }

  for (const [id, garminType] of Object.entries(local.garminRunTypes)) {
    if (!cloud.garminRunTypes[id]) {
      const payload = sanitizeSessionGarminTypeOverride(uid, id, garminType);
      if (payload) {
        ops.push({
          ref: doc(db, "users", uid, "sessionGarminTypes", toSafeDocId(id)),
          data: payload,
        });
      }
    }
  }

  const cloudCrossIds = new Set(cloud.crossTrainings.map((c) => c.id));
  for (const item of local.crossTrainings) {
    if (!cloudCrossIds.has(item.id)) {
      const payload = sanitizeCrossTraining(uid, item);
      if (payload) {
        ops.push({
          ref: doc(db, "users", uid, "crossTrainings", toSafeDocId(item.id)),
          data: payload,
        });
      }
    }
  }

  const cloudExtraIds = new Set(cloud.extras.map((e) => e.id));
  for (const extra of local.extras) {
    if (!cloudExtraIds.has(extra.id)) {
      const payload = sanitizeExtraSession(uid, extra);
      if (payload) {
        ops.push({
          ref: doc(db, "users", uid, "extraSessions", toSafeDocId(extra.id)),
          data: payload,
        });
      }
    }
  }

  for (const [key, targetId] of Object.entries(local.assignments)) {
    if (cloud.assignments[key] === undefined) {
      const payload = sanitizeAssignment(uid, key, targetId);
      if (payload) {
        ops.push({
          ref: doc(db, "users", uid, "activityAssignments", toSafeDocId(key)),
          data: payload,
        });
      }
    }
  }

  for (const [detailKey, detail] of Object.entries(local.activityDetails)) {
    if (!cloud.activityDetails[detailKey]) {
      ops.push({
        ref: doc(db, "users", uid, "activityDetails", toSafeDocId(detailKey)),
        data: sanitizeActivityDetail(uid, detailKey, detail),
      });
    }
  }

  for (const [cacheKey, entry] of Object.entries(local.coachAnalyses ?? {})) {
    if (!(cloud.coachAnalyses ?? {})[cacheKey]) {
      const payload = sanitizeCoachAnalysis(uid, entry);
      if (payload) {
        ops.push({
          ref: doc(db, "users", uid, "coachAnalyses", toSafeDocId(cacheKey)),
          data: payload,
        });
      }
    }
  }

  if (
    !cloud.settings &&
    (local.settings.intervalsKey.trim() || local.settings.athleteId !== "i828682")
  ) {
    ops.push({
      ref: doc(db, "users", uid, "privateSettings", "intervals"),
      data: sanitizeSettings(uid, local.settings),
    });
  }

  if (ops.length === 0) return 0;

  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        batch.set(op.ref, op.data);
      }
      await batch.commit();
    }
    return ops.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveSessionResultToCloud(uid: string, sessionId: string, result: Result) {
  const safeId = toSafeDocId(sessionId);
  const path = `users/${uid}/sessionResults/${safeId}`;
  try {
    await setDoc(doc(db, path), sanitizeSessionResult(uid, sessionId, result));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSessionMoveToCloud(uid: string, sessionId: string, date: string) {
  const payload = sanitizeSessionMove(uid, sessionId, date);
  if (!payload) return;
  const safeId = toSafeDocId(sessionId);
  const path = `users/${uid}/sessionMoves/${safeId}`;
  try {
    await setDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSessionMoveFromCloud(uid: string, sessionId: string) {
  const safeId = toSafeDocId(sessionId);
  const path = `users/${uid}/sessionMoves/${safeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSessionTypeToCloud(uid: string, sessionId: string, type: SessionType) {
  const payload = sanitizeSessionTypeOverride(uid, sessionId, type);
  if (!payload) return;
  const safeId = toSafeDocId(sessionId);
  const path = `users/${uid}/sessionTypes/${safeId}`;
  try {
    await setDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSessionTypeFromCloud(uid: string, sessionId: string) {
  const safeId = toSafeDocId(sessionId);
  const path = `users/${uid}/sessionTypes/${safeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSessionPlanOverrideToCloud(
  uid: string,
  sessionId: string,
  override: SessionPlanOverride,
) {
  const safeId = toSafeDocId(sessionId);
  const path = `users/${uid}/sessionPlanOverrides/${safeId}`;
  try {
    await setDoc(doc(db, path), sanitizeSessionPlanOverride(uid, sessionId, override));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSessionPlanOverrideFromCloud(uid: string, sessionId: string) {
  const safeId = toSafeDocId(sessionId);
  const path = `users/${uid}/sessionPlanOverrides/${safeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveSessionGarminTypeToCloud(
  uid: string,
  sessionId: string,
  garminType: GarminRunType,
) {
  const payload = sanitizeSessionGarminTypeOverride(uid, sessionId, garminType);
  if (!payload) return;
  const safeId = toSafeDocId(sessionId);
  const path = `users/${uid}/sessionGarminTypes/${safeId}`;
  try {
    await setDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteSessionGarminTypeFromCloud(uid: string, sessionId: string) {
  const safeId = toSafeDocId(sessionId);
  const path = `users/${uid}/sessionGarminTypes/${safeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearSessionMovesInCloud(uid: string, sessionIds: string[]) {
  if (sessionIds.length === 0) return;
  const path = `users/${uid}/sessionMoves`;
  try {
    const batch = writeBatch(db);
    for (const id of sessionIds) {
      batch.delete(doc(db, path, toSafeDocId(id)));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveCrossTrainingToCloud(uid: string, extra: CrossTraining) {
  const payload = sanitizeCrossTraining(uid, extra);
  if (!payload) return;
  const safeId = toSafeDocId(extra.id);
  const path = `users/${uid}/crossTrainings/${safeId}`;
  try {
    await setDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveExtraSessionToCloud(uid: string, session: Session) {
  const payload = sanitizeExtraSession(uid, session);
  if (!payload) return;
  const safeId = toSafeDocId(session.id);
  const path = `users/${uid}/extraSessions/${safeId}`;
  try {
    await setDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveActivityAssignmentToCloud(
  uid: string,
  key: string,
  targetSessionId: string,
) {
  const payload = sanitizeAssignment(uid, key, targetSessionId);
  if (!payload) return;
  const safeId = toSafeDocId(key);
  const path = `users/${uid}/activityAssignments/${safeId}`;
  try {
    await setDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveRunnerProfileToCloud(uid: string, profile: RunnerProfile) {
  const path = `users/${uid}/runnerProfiles/current`;
  try {
    await setDoc(doc(db, path), sanitizeRunnerProfile(uid, profile));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function savePrivateSettingsToCloud(uid: string, settings: CloudSettings) {
  const path = `users/${uid}/privateSettings/intervals`;
  try {
    await setDoc(doc(db, path), sanitizeSettings(uid, settings));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveActivityDetailToCloud(
  uid: string,
  detailKey: string,
  detail: ActivityDetail,
) {
  const safeId = toSafeDocId(detailKey);
  const path = `users/${uid}/activityDetails/${safeId}`;
  try {
    await setDoc(doc(db, path), sanitizeActivityDetail(uid, detailKey, detail));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveSyncedBatchToCloud(
  uid: string,
  payload: {
    results: Results;
    crossTrainings: CrossTraining[];
    assignments: ActivityAssignments;
    activityDetails?: ActivityDetails;
    settings: CloudSettings;
  },
) {
  const ops: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = [];
  for (const [id, r] of Object.entries(payload.results)) {
    ops.push({
      ref: doc(db, "users", uid, "sessionResults", toSafeDocId(id)),
      data: sanitizeSessionResult(uid, id, r),
    });
  }
  for (const item of payload.crossTrainings) {
    const clean = sanitizeCrossTraining(uid, item);
    if (clean) {
      ops.push({
        ref: doc(db, "users", uid, "crossTrainings", toSafeDocId(item.id)),
        data: clean,
      });
    }
  }
  for (const [key, targetId] of Object.entries(payload.assignments)) {
    const clean = sanitizeAssignment(uid, key, targetId);
    if (clean) {
      ops.push({
        ref: doc(db, "users", uid, "activityAssignments", toSafeDocId(key)),
        data: clean,
      });
    }
  }
  if (payload.activityDetails) {
    for (const [detailKey, detail] of Object.entries(payload.activityDetails)) {
      ops.push({
        ref: doc(db, "users", uid, "activityDetails", toSafeDocId(detailKey)),
        data: sanitizeActivityDetail(uid, detailKey, detail),
      });
    }
  }
  ops.push({
    ref: doc(db, "users", uid, "privateSettings", "intervals"),
    data: sanitizeSettings(uid, payload.settings),
  });

  try {
    for (let i = 0; i < ops.length; i += 400) {
      const batch = writeBatch(db);
      for (const op of ops.slice(i, i + 400)) {
        batch.set(op.ref, op.data);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveShoesToCloud(uid: string, shoes: Shoe[]) {
  const path = `users/${uid}/shoes`;
  try {
    const activeIds = new Set(shoes.map((s) => toSafeDocId(s.id || "shoe-1")));
    const existingSnap = await getDocs(
      query(collection(db, path), where("ownerId", "==", uid), limit(250)),
    );
    const batch = writeBatch(db);

    for (const d of existingSnap.docs) {
      if (!activeIds.has(d.id)) {
        batch.delete(d.ref);
      }
    }

    for (const shoe of shoes) {
      const cleanId = toSafeDocId(shoe.id || `shoe-${Date.now()}`);
      const ref = doc(db, path, cleanId);
      batch.set(ref, {
        ownerId: uid,
        shoeId: cleanId,
        name: (shoe.name.trim() || "Zapatilla").slice(0, 120),
        initialKm: clamp(Number(shoe.initialKm) || 0, 0, 20000),
        limitKm: clamp(Number(shoe.limitKm) || 750, 50, 20000),
        usageType: ["daily", "long", "trail", "manual"].includes(shoe.usageType)
          ? shoe.usageType
          : "daily",
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteShoeFromCloud(uid: string, shoeId: string) {
  const safeId = toSafeDocId(shoeId);
  const path = `users/${uid}/shoes/${safeId}`;
  try {
    await deleteDoc(doc(db, path));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveShoeAssignmentToCloud(uid: string, sessionId: string, shoeId: string) {
  const safeSessionId = toSafeDocId(sessionId);
  const path = `users/${uid}/shoeAssignments/${safeSessionId}`;
  try {
    if (!shoeId || !shoeId.trim()) {
      await deleteDoc(doc(db, path));
    } else {
      await setDoc(doc(db, path), {
        ownerId: uid,
        sessionId: safeSessionId,
        shoeId: toSafeDocId(shoeId),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, shoeId ? OperationType.WRITE : OperationType.DELETE, path);
  }
}

export async function saveRaceDayStrategyToCloud(uid: string, strategy: RaceDayStrategy) {
  const path = `users/${uid}/raceDayStrategies/current`;
  try {
    await setDoc(doc(db, path), sanitizeRaceDayStrategy(uid, strategy));
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function saveCoachAnalysisToCloud(uid: string, entry: SavedCoachAnalysis) {
  const payload = sanitizeCoachAnalysis(uid, entry);
  if (!payload) return;
  const safeId = toSafeDocId(entry.cacheKey);
  const path = `users/${uid}/coachAnalyses/${safeId}`;
  try {
    await setDoc(doc(db, path), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function clearUserProgressInCloud(uid: string) {
  const subcollections = [
    "sessionResults",
    "sessionMoves",
    "sessionTypes",
    "sessionPlanOverrides",
    "sessionGarminTypes",
    "crossTrainings",
    "extraSessions",
    "activityAssignments",
    "activityDetails",
    "shoes",
    "shoeAssignments",
    "coachAnalyses",
  ] as const;

  try {
    const snaps = await Promise.all(
      subcollections.map((col) =>
        getDocs(
          query(collection(db, `users/${uid}/${col}`), where("ownerId", "==", uid), limit(250)),
        ),
      ),
    );
    const refs = snaps.flatMap((snap) => snap.docs.map((d) => d.ref));
    refs.push(doc(db, "users", uid, "raceDayStrategies", "current"));

    for (let i = 0; i < refs.length; i += 400) {
      const batch = writeBatch(db);
      for (const ref of refs.slice(i, i + 400)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
