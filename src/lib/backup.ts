import {
  isDate,
  normalizeThresholdHr,
  roundTo2Decimals,
  sanitizeSessionNotes,
  type ActivityDetails,
  type ActivityInbox,
  type CrossTraining,
  type CustomMilestone,
  type GarminRunTypeOverrides,
  type Moves,
  type Results,
  type RunnerProfile,
  type Session,
  type SessionPlanOverrides,
  type SessionsPerWeek,
  type TargetModality,
  type TypeOverrides,
  type WeekdayIndex,
} from "@/lib/training";

export interface TrainingBackupPayload {
  version: 1;
  exportedAt: string;
  profile: RunnerProfile;
  plan: Session[];
  results: Results;
  moves: Moves;
  typeOverrides: TypeOverrides;
  planOverrides?: SessionPlanOverrides;
  garminRunTypes: GarminRunTypeOverrides;
  crossTraining: CrossTraining[];
  inbox: ActivityInbox;
  activityDetails: ActivityDetails;
  athleteId: string;
  lastSync: string;
}

export function buildBackupPayload(data: {
  profile: RunnerProfile;
  plan: Session[];
  results: Results;
  moves: Moves;
  typeOverrides: TypeOverrides;
  planOverrides?: SessionPlanOverrides;
  garminRunTypes: GarminRunTypeOverrides;
  crossTraining: CrossTraining[];
  inbox: ActivityInbox;
  activityDetails: ActivityDetails;
  athleteId: string;
  lastSync: string;
}): TrainingBackupPayload {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    profile: data.profile,
    plan: data.plan,
    results: data.results,
    moves: data.moves,
    typeOverrides: data.typeOverrides,
    ...(data.planOverrides && Object.keys(data.planOverrides).length > 0
      ? { planOverrides: data.planOverrides }
      : {}),
    garminRunTypes: data.garminRunTypes,
    crossTraining: data.crossTraining,
    inbox: data.inbox,
    activityDetails: data.activityDetails,
    athleteId: data.athleteId,
    lastSync: data.lastSync,
  };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function parseBackupPayload(rawJson: string): TrainingBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error("El archivo no es un JSON válido.");
  }
  if (!isObject(parsed) || parsed["version"] !== 1 || !isObject(parsed["profile"])) {
    throw new Error("El archivo no corresponde a una copia de seguridad válida del plan.");
  }

  const rawProfile = parsed["profile"];
  const raceDate = String(rawProfile["raceDate"] ?? "");
  if (!isDate(raceDate)) {
    throw new Error("La copia de seguridad no contiene una fecha de maratón válida.");
  }

  const sessionsPerWeekRaw = Number(rawProfile["sessionsPerWeek"] ?? 4);
  const sessionsPerWeek: SessionsPerWeek =
    sessionsPerWeekRaw === 3 || sessionsPerWeekRaw === 5 ? sessionsPerWeekRaw : 4;
  const rawDays = Array.isArray(rawProfile["trainingDays"])
    ? rawProfile["trainingDays"].map(Number).filter((d): d is WeekdayIndex => d >= 0 && d <= 6)
    : ([0, 2, 3, 5] as WeekdayIndex[]);

  const expRaw = String(rawProfile["experience"] ?? "intermediate");
  const experience = expRaw === "beginner" || expRaw === "experienced" ? expRaw : "intermediate";

  const recentDistRaw = rawProfile["recentDistance"];
  const recentDistance =
    recentDistRaw === "10k" || recentDistRaw === "hm" ? recentDistRaw : undefined;
  const recentTime =
    typeof rawProfile["recentTime"] === "string" && rawProfile["recentTime"].trim()
      ? rawProfile["recentTime"].trim()
      : undefined;
  const raceName =
    typeof rawProfile["raceName"] === "string" && rawProfile["raceName"].trim()
      ? rawProfile["raceName"].trim()
      : undefined;

  const modRaw = rawProfile["modality"];
  const modality: TargetModality | undefined =
    modRaw === "half-marathon" || modRaw === "marathon" || modRaw === "long-trail"
      ? modRaw
      : undefined;
  const elevationGainRaw = Number(rawProfile["elevationGain"]);
  const elevationGain =
    Number.isFinite(elevationGainRaw) && elevationGainRaw > 0
      ? Math.max(0, Math.min(20000, Math.round(elevationGainRaw)))
      : undefined;
  const ageRaw = Number(rawProfile["age"]);
  const age =
    Number.isFinite(ageRaw) && ageRaw >= 15 && ageRaw <= 90 ? Math.round(ageRaw) : undefined;
  const customMilestones = Array.isArray(rawProfile["customMilestones"])
    ? (rawProfile["customMilestones"] as unknown[])
        .filter((m): m is CustomMilestone => {
          if (!isObject(m)) return false;
          return (
            typeof m["id"] === "string" &&
            typeof m["name"] === "string" &&
            typeof m["date"] === "string" &&
            isDate(m["date"]) &&
            typeof m["distanceKm"] === "number" &&
            Number.isFinite(m["distanceKm"]) &&
            (m["priority"] === "B" || m["priority"] === "C")
          );
        })
        .slice(0, 20)
    : undefined;

  const carbsPerGelRaw = Number(rawProfile["carbsPerGel"]);
  const carbsPerGel =
    rawProfile["carbsPerGel"] !== undefined && Number.isFinite(carbsPerGelRaw)
      ? Math.max(10, Math.min(80, Math.round(carbsPerGelRaw)))
      : undefined;
  const carbsPerHourRaw = Number(rawProfile["carbsPerHourTarget"]);
  const carbsPerHourTarget =
    rawProfile["carbsPerHourTarget"] !== undefined && Number.isFinite(carbsPerHourRaw)
      ? Math.max(15, Math.min(120, Math.round(carbsPerHourRaw)))
      : undefined;

  const profile: RunnerProfile = {
    name: String(rawProfile["name"] ?? "Corredor").slice(0, 80),
    ...(raceName ? { raceName: raceName.slice(0, 120) } : {}),
    raceDate,
    ...(modality ? { modality } : {}),
    ...(elevationGain !== undefined ? { elevationGain } : {}),
    ...(age !== undefined ? { age } : {}),
    experience,
    ...(recentDistance ? { recentDistance } : {}),
    ...(recentTime ? { recentTime: recentTime.slice(0, 16) } : {}),
    targetTime: String(rawProfile["targetTime"] ?? "04:00:00").slice(0, 16),
    thresholdHr: normalizeThresholdHr(Number(rawProfile["thresholdHr"])),
    totalWeeks: Math.max(8, Math.min(24, Math.round(Number(rawProfile["totalWeeks"] ?? 21) || 21))),
    sessionsPerWeek,
    trainingDays: rawDays.length > 0 ? rawDays : ([0, 2, 3, 5] as WeekdayIndex[]),
    ...(customMilestones && customMilestones.length > 0 ? { customMilestones } : {}),
    ...(carbsPerGel !== undefined ? { carbsPerGel } : {}),
    ...(carbsPerHourTarget !== undefined ? { carbsPerHourTarget } : {}),
    ...(typeof rawProfile["isExamplePlan"] === "boolean"
      ? { isExamplePlan: rawProfile["isExamplePlan"] }
      : {}),
    ...(typeof rawProfile["createdAt"] === "string" ? { createdAt: rawProfile["createdAt"] } : {}),
  };

  const rawInbox = isObject(parsed["inbox"]) ? parsed["inbox"] : {};
  const inbox: ActivityInbox = {
    extras: Array.isArray(rawInbox["extras"]) ? (rawInbox["extras"] as Session[]) : [],
    assignments: isObject(rawInbox["assignments"])
      ? (rawInbox["assignments"] as Record<string, string>)
      : {},
    pending: Array.isArray(rawInbox["pending"])
      ? (rawInbox["pending"] as ActivityInbox["pending"])
      : [],
  };

  const rawResults = isObject(parsed["results"]) ? (parsed["results"] as Results) : {};
  const results: Results = {};
  for (const [id, entry] of Object.entries(rawResults)) {
    if (!isObject(entry)) continue;
    const rawEntry = entry as unknown as Results[string];
    const notes = sanitizeSessionNotes(entry["notes"]);
    const rawThresholdHr = entry["thresholdHr"];
    const resultThresholdHr =
      typeof rawThresholdHr === "number" && Number.isFinite(rawThresholdHr) && rawThresholdHr > 0
        ? normalizeThresholdHr(rawThresholdHr)
        : undefined;
    results[id] = {
      ...rawEntry,
      km: roundTo2Decimals(Number(rawEntry.km) || 0),
      seconds: Math.round(Number(rawEntry.seconds) || 0),
      hr: Math.round(Number(rawEntry.hr) || 0),
      cadence: Math.round(Number(rawEntry.cadence) || 0),
      zones: Array.isArray(rawEntry.zones)
        ? rawEntry.zones.map((z) => Math.max(0, Math.round(Number(z) || 0)))
        : [],
      ...(notes ? { notes } : {}),
      ...(resultThresholdHr !== undefined ? { thresholdHr: resultThresholdHr } : {}),
    };
    if (!notes) {
      delete results[id]!.notes;
    }
    if (resultThresholdHr === undefined) {
      delete results[id]!.thresholdHr;
    }
  }

  const rawCross = Array.isArray(parsed["crossTraining"])
    ? (parsed["crossTraining"] as CrossTraining[])
    : [];
  const crossTraining: CrossTraining[] = rawCross.map((item) => {
    const notes = sanitizeSessionNotes(item?.notes);
    const { notes: _omit, ...rest } = item as CrossTraining & { notes?: unknown };
    return {
      ...rest,
      km: rest.category === "bike" ? roundTo2Decimals(Number(rest.km) || 0) : 0,
      seconds: Math.round(Number(rest.seconds) || 0),
      hr: Math.round(Number(rest.hr) || 0),
      calories: Math.round(Number(rest.calories) || 0),
      ...(notes ? { notes } : {}),
    };
  });

  return {
    version: 1,
    exportedAt: String(parsed["exportedAt"] ?? new Date().toISOString()),
    profile,
    plan: Array.isArray(parsed["plan"]) ? (parsed["plan"] as Session[]) : [],
    results,
    moves: isObject(parsed["moves"]) ? (parsed["moves"] as Moves) : {},
    typeOverrides: isObject(parsed["typeOverrides"])
      ? (parsed["typeOverrides"] as TypeOverrides)
      : {},
    ...(isObject(parsed["planOverrides"])
      ? { planOverrides: parsed["planOverrides"] as SessionPlanOverrides }
      : {}),
    garminRunTypes: isObject(parsed["garminRunTypes"])
      ? (parsed["garminRunTypes"] as GarminRunTypeOverrides)
      : {},
    crossTraining,
    inbox,
    activityDetails: isObject(parsed["activityDetails"])
      ? (parsed["activityDetails"] as ActivityDetails)
      : {},
    athleteId: String(parsed["athleteId"] ?? "").slice(0, 64),
    lastSync: String(parsed["lastSync"] ?? "").slice(0, 64),
  };
}
