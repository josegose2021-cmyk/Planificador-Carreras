import { computeCoachShoeWear, formatCoachShoeWearLines } from "@/lib/coach-shoes";
import { requestGeminiCoachAnalysis } from "@/lib/gemini-coach";
import type { Shoe } from "@/lib/shoes";
import {
  SESSION_TYPES,
  WEEKDAY_NAMES_ES,
  addDays,
  applyMoves,
  computePreparationWrappedSummary,
  computeTrainingPaces,
  currentWeek,
  daysToRace,
  duration,
  isDate,
  pace,
  parseDuration,
  weekDays,
  weekdayOfDate,
  type ActivityDetails,
  type CrossTraining,
  type GarminRunTypeOverrides,
  type MilestoneSpec,
  type Moves,
  type Results,
  type RunnerProfile,
  type Session,
  type SessionPlanOverride,
  type SessionPlanOverrides,
  type SessionType,
  type TypeOverrides,
} from "@/lib/training";

export type CoachAdjustmentAction = "move" | "soften" | "substitute";

export interface CoachPlanAdjustmentProposal {
  sessionId: string;
  action: CoachAdjustmentAction;
  reason: string;
  /** Solo en "move": nuevo día (YYYY-MM-DD) dentro de la misma semana y libre. */
  date?: string;
  /** En "soften" es opcional (si no viene se conserva el tipo); en "substitute" es obligatorio. */
  type?: SessionType;
  /** Obligatorio en "soften" y "substitute". */
  km?: number;
  /** En "soften" es opcional; en "substitute" es obligatorio. */
  goal?: string;
}

export interface ParsedCoachPlanAdjustments {
  summary: string;
  proposals: CoachPlanAdjustmentProposal[];
  rejectedCount: number;
}

export interface CoachAdjustmentsPromptInput {
  profile: RunnerProfile;
  raceTitle: string;
  today: string;
  startDate: string;
  totalWeeks: number;
  sessions: Session[];
  results: Results;
  crossTraining: CrossTraining[];
  activityDetails: ActivityDetails;
  milestones: readonly MilestoneSpec[];
  planOverrides: SessionPlanOverrides;
  shoes?: readonly Shoe[];
  shoeAssignments?: Readonly<Record<string, string>>;
  garminRunTypes?: GarminRunTypeOverrides;
  joseMode?: boolean;
}

export interface CoachPlanAdjustmentsContext {
  today: string;
  raceDate: string;
  sessions: readonly Session[];
  results: Results;
}

export const MAX_COACH_ADJUSTMENT_PROPOSALS = 4;
export const COACH_ADJUSTMENT_HORIZON_DAYS = 14;

function combineNotes(...parts: Array<string | undefined>): string {
  const unique: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    const clean = part?.trim();
    if (!clean) continue;
    const normalized = clean.toLowerCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    unique.push(clean);
  }
  return unique.join(" | ");
}

export function buildCoachPlanAdjustmentPrompt(input: CoachAdjustmentsPromptInput): string {
  const shoes = input.shoes ?? [];
  const shoeWear = computeCoachShoeWear(
    shoes,
    input.sessions,
    input.results,
    input.shoeAssignments ?? {},
    {
      ...(input.joseMode ? { joseMode: true } : {}),
      activityDetails: input.activityDetails,
      ...(input.garminRunTypes ? { garminRunTypes: input.garminRunTypes } : {}),
    },
  );
  const wrapped = computePreparationWrappedSummary({
    runnerName: input.profile.name,
    raceTitle: input.raceTitle,
    raceDate: input.profile.raceDate,
    targetTime: input.profile.targetTime,
    today: input.today,
    startDate: input.startDate,
    totalWeeks: input.totalWeeks,
    sessions: input.sessions,
    results: input.results,
    crossTraining: input.crossTraining,
    activityDetails: input.activityDetails,
    ...(input.profile.carbsPerGel !== undefined ? { carbsPerGel: input.profile.carbsPerGel } : {}),
    ...(input.profile.carbsPerHourTarget !== undefined
      ? { carbsPerHourTarget: input.profile.carbsPerHourTarget }
      : {}),
    planOverrides: input.planOverrides,
  });

  const plannedToDate = input.sessions.filter((s) => !s.extra && s.date <= input.today);
  const completedPlannedToDate = plannedToDate.filter((s) => input.results[s.id]?.completed);
  const plannedKmToDate = Number(plannedToDate.reduce((sum, s) => sum + s.km, 0).toFixed(1));
  const completedKmToDate = Number(
    input.sessions
      .filter((s) => s.date <= input.today && input.results[s.id]?.completed)
      .reduce((sum, s) => sum + (input.results[s.id]?.km ?? 0), 0)
      .toFixed(1),
  );
  const complianceToDatePct =
    plannedKmToDate > 0
      ? Math.round((completedKmToDate / plannedKmToDate) * 100)
      : wrapped.planCompliancePct;
  const sessionComplianceToDatePct =
    plannedToDate.length > 0
      ? Math.round((completedPlannedToDate.length / plannedToDate.length) * 100)
      : 0;

  let targetSeconds = 14400;
  try {
    targetSeconds = parseDuration(input.profile.targetTime);
  } catch {
    targetSeconds = 14400;
  }
  const paces = computeTrainingPaces(
    targetSeconds,
    input.profile.modality,
    input.profile.elevationGain,
  );
  const remainingDays = daysToRace(input.today, input.profile.raceDate);
  const horizonEnd = addDays(input.today, COACH_ADJUSTMENT_HORIZON_DAYS - 1);

  const recentCompleted = input.sessions
    .filter((s) => input.results[s.id]?.completed && s.date <= input.today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  const recentLines =
    recentCompleted.length > 0
      ? recentCompleted.map((s) => {
          const r = input.results[s.id]!;
          const p = r.km > 0 && r.seconds > 0 ? `${pace(r.km, r.seconds)}/km` : "—";
          const notes = combineNotes(r.notes, input.activityDetails[s.id]?.description);
          return `  * ${s.date} · ${s.type} ("${s.goal}"): ${r.km.toFixed(1)} km en ${duration(r.seconds)} (${p}, ${r.hr > 0 ? `${r.hr} ppm` : "sin pulso"})${notes ? ` | Observaciones: ${notes.slice(0, 160)}` : ""}`;
        })
      : ["  * Todavía no hay sesiones completadas hasta hoy."];

  const recentCross = input.crossTraining
    .filter((c) => c.date <= input.today && c.date >= addDays(input.today, -6))
    .sort((a, b) => b.date.localeCompare(a.date));
  const crossLines =
    recentCross.length > 0
      ? recentCross.slice(0, 8).map((c) => {
          const label =
            c.category === "bike" ? "Bicicleta" : c.category === "gym" ? "Gimnasio" : "Otro";
          return `  * ${c.date} · ${label} (${c.type}) ${duration(c.seconds)}${c.hr > 0 ? `, ${c.hr} ppm` : ""}`;
        })
      : ["  * Ninguno registrado en los últimos 7 días."];

  const upcomingMilestones = input.milestones
    .filter((m) => m.date >= input.today)
    .slice(0, 5)
    .map((m) => `${m.date}: ${m.name}`);
  const milestonesText =
    upcomingMilestones.length > 0
      ? upcomingMilestones.join(" | ")
      : "Sin hitos próximos registrados";

  const firstWeek = currentWeek(input.today, input.startDate, input.totalWeeks);
  const lastWeek = currentWeek(horizonEnd, input.startDate, input.totalWeeks);
  const gridLines: string[] = [];
  for (let week = firstWeek; week <= lastWeek; week += 1) {
    const monday = addDays(input.startDate, (week - 1) * 7);
    const days = weekDays(monday);
    gridLines.push(`  Semana ${week} (del ${days[0]} al ${days[6]}):`);
    for (const day of days) {
      const weekday = WEEKDAY_NAMES_ES[weekdayOfDate(day)] ?? "";
      const daySessions = input.sessions.filter((s) => s.date === day);
      if (daySessions.length === 0) {
        gridLines.push(`    ${weekday} ${day}: LIBRE`);
        continue;
      }
      const parts = daySessions.map((s) => {
        const r = input.results[s.id];
        const status = r?.completed
          ? `Completada (${r.km.toFixed(1)} km${r.hr > 0 ? `, ${r.hr} ppm` : ""})`
          : s.date < input.today
            ? "No realizada"
            : s.date === input.today
              ? "Pendiente hoy"
              : "Programada";
        return `[${s.id}] ${s.type} · ${s.km} km · "${s.goal}" · ${status}${s.extra ? " · EXTRA (no ajustable)" : ""}${s.specialRace ? " · CARRERA ESPECIAL (no ajustable)" : ""}`;
      });
      gridLines.push(`    ${weekday} ${day}: ${parts.join(" + ")}`);
    }
  }

  const lines = [
    "Actúa como entrenador personal experto en running, maratón y trail.",
    "Revisa el plan real del corredor y detecta problemas (carga excesiva, sesiones mal colocadas, poca recuperación, pulso alto, fatiga, incoherencias con el objetivo...) para proponer ajustes concretos y prudentes.",
    "",
    "REGLAS DE LAS PROPUESTAS:",
    `- Propón entre 0 y ${MAX_COACH_ADJUSTMENT_PROPOSALS} ajustes. Si no hay un problema claro, devuelve "proposals": [].`,
    `- Solo puedes ajustar sesiones planificadas (no EXTRA) desde hoy ${input.today} hasta ${horizonEnd} (próximos ${COACH_ADJUSTMENT_HORIZON_DAYS} días), que no estén completadas, no sean pasadas y no sean carreras especiales.`,
    "- Usa EXACTAMENTE el sessionId que aparece entre corchetes en el calendario.",
    "- Como máximo una propuesta por sesión.",
    "- Acciones permitidas:",
    '  * "move": mover la sesión a otro día LIBRE de su misma semana (campo date YYYY-MM-DD; nunca al pasado, ni a un día ocupado, ni a otro día de carrera).',
    '  * "soften": reducir la carga de una sesión (campo km obligatorio, al menos 0,5 km menos que el actual; type opcional solo si conviene cambiar el tipo; goal opcional solo si conviene ajustar la descripción).',
    '  * "substitute": cambiar la sesión por otra distinta (campos type, km y goal obligatorios). type debe ser uno de: ' +
      SESSION_TYPES.join(", ") +
      ".",
    "- No propongas cambios triviales ni por una sola sesión aislada sin motivo. Prioriza lo importante.",
    "- Respeta las semanas de descarga, el tapering y la semana de carrera: no aumentes la carga total sin una justificación clara.",
    "- El motivo (reason) debe ser breve (máximo 25 palabras) y basarse solo en datos reales del corredor; si falta algún dato, no lo inventes.",
    "- No des consejos médicos ni diagnosticos; ante dolor o síntomas, recomienda consultar con un profesional.",
    "",
    "FORMATO DE SALIDA OBLIGATORIO:",
    "Responde SOLO con un objeto JSON válido, sin texto adicional ni bloques de código, con esta forma exacta:",
    '{"summary":"valoración breve en español (máximo 60 palabras)","proposals":[{"sessionId":"w6-s2","action":"soften","reason":"motivo breve","type":"Carrera Suave","km":7,"goal":"Rodaje suave de 7 km en Z2"},{"sessionId":"w6-s3","action":"move","reason":"motivo breve","date":"2027-01-08"},{"sessionId":"w6-s4","action":"substitute","reason":"motivo breve","type":"Carrera Suave","km":12,"goal":"Rodaje suave de 12 km en Z2"}]}',
    "Incluye en cada propuesta solo los campos que corresponden a su acción.",
    "",
    "PERFIL Y OBJETIVO:",
    `- Corredor: ${wrapped.runnerName}${input.profile.age ? `, ${input.profile.age} años` : ""} · Experiencia: ${input.profile.experience}`,
    `- Prueba objetivo: ${input.raceTitle} · Fecha: ${input.profile.raceDate} (faltan ${remainingDays} días desde hoy ${input.today})`,
    `- Tiempo objetivo: ${input.profile.targetTime} (ritmo objetivo ~${paces.rmRange} min/km) · Umbral LTHR: ${input.profile.thresholdHr} ppm`,
    `- Hitos próximos: ${milestonesText}`,
    "",
    "CUMPLIMIENTO HASTA HOY:",
    `- Kilómetros: ${completedKmToDate} km reales / ${plannedKmToDate} km planificados hasta hoy (${complianceToDatePct}%)`,
    `- Sesiones hasta hoy: ${completedPlannedToDate.length} / ${plannedToDate.length} completadas (${sessionComplianceToDatePct}%)`,
    `- Plan completo: ${wrapped.totalRunKm} / ${wrapped.totalPlannedKm} km`,
    `- Entrenamiento cruzado acumulado: ${wrapped.totalCrossSessions} sesiones (${wrapped.bikeSessions} bici, ${wrapped.gymSessions} gimnasio, ${wrapped.otherCrossSessions} otros)`,
    `- Factor de Eficiencia Aeróbica (EF): ${
      wrapped.efSampleCount >= 2 && wrapped.initialEf !== null && wrapped.currentEf !== null
        ? `Inicial ${wrapped.initialEf} -> Actual ${wrapped.currentEf} (${wrapped.efChangePct !== null && wrapped.efChangePct > 0 ? "+" : ""}${wrapped.efChangePct ?? 0}% en ${wrapped.efSampleCount} rodajes aeróbicos)`
        : wrapped.efSampleCount === 1 && wrapped.initialEf !== null
          ? `1 muestra registrada (${wrapped.initialEf})`
          : "Sin suficientes rodajes aeróbicos con pulso para calcular tendencia EF"
    }`,
    `- Pulso medio general: ${wrapped.overallAvgHr > 0 ? `${wrapped.overallAvgHr} ppm` : "—"} · Ritmo medio general: ${wrapped.overallAvgPace}/km`,
    "",
    "ÚLTIMAS SESIONES COMPLETADAS:",
    ...recentLines,
    "",
    "ZAPATILLAS DEL CORREDOR (km acumulados y desgaste):",
    ...formatCoachShoeWearLines(shoeWear),
    "",
    "ENTRENAMIENTO CRUZADO (ÚLTIMOS 7 DÍAS):",
    ...crossLines,
    "",
    `CALENDARIO DE SESIONES (desde la semana actual hasta ${horizonEnd}; los días LIBRE son los únicos destinos válidos para "move"):`,
    ...gridLines,
  ];

  return lines.join("\n");
}

function tryParseJsonObject(candidate: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(candidate);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  const direct = tryParseJsonObject(trimmed);
  if (direct) return direct;

  const fenceRe = /```(?:json)?\s*([\s\S]*?)```/gi;
  let match: RegExpExecArray | null = fenceRe.exec(trimmed);
  while (match !== null) {
    const parsed = tryParseJsonObject((match[1] ?? "").trim());
    if (parsed) return parsed;
    match = fenceRe.exec(trimmed);
  }

  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    return tryParseJsonObject(trimmed.slice(start, end + 1));
  }
  return null;
}

const INVALID_RESPONSE_MESSAGE =
  "El Coach no devolvió una propuesta de ajustes válida. Inténtalo de nuevo.";

function validateProposal(
  item: unknown,
  context: CoachPlanAdjustmentsContext,
  sessionsById: ReadonlyMap<string, Session>,
  occupiedByDate: ReadonlyMap<string, string>,
  reservedMoveDates: Set<string>,
): CoachPlanAdjustmentProposal | null {
  if (!item || typeof item !== "object") return null;
  const obj = item as Record<string, unknown>;
  const sessionId = typeof obj["sessionId"] === "string" ? obj["sessionId"].trim() : "";
  const session = sessionsById.get(sessionId);
  if (!session || session.extra || session.specialRace) return null;
  if (session.date < context.today) return null;
  if (session.date > addDays(context.today, COACH_ADJUSTMENT_HORIZON_DAYS - 1)) return null;
  if (session.date > context.raceDate) return null;
  if (context.results[session.id]?.completed) return null;

  const rawAction = obj["action"];
  const action: CoachAdjustmentAction | null =
    rawAction === "move" || rawAction === "soften" || rawAction === "substitute" ? rawAction : null;
  if (!action) return null;

  const reason = typeof obj["reason"] === "string" ? obj["reason"].trim().slice(0, 240) : "";
  if (!reason) return null;

  if (action === "move") {
    const date = typeof obj["date"] === "string" ? obj["date"].trim() : "";
    if (!isDate(date)) return null;
    if (date === session.date) return null;
    if (date < context.today || date > context.raceDate) return null;
    if (!weekDays(session.date).includes(date)) return null;
    const occupant = occupiedByDate.get(date);
    if (occupant && occupant !== session.id) return null;
    if (reservedMoveDates.has(date)) return null;
    reservedMoveDates.add(date);
    return { sessionId: session.id, action, reason, date };
  }

  const rawKm = typeof obj["km"] === "number" ? obj["km"] : Number(obj["km"]);
  if (!Number.isFinite(rawKm)) return null;
  const km = Math.round(rawKm * 100) / 100;
  if (km < 1 || km > 300) return null;

  const rawType = typeof obj["type"] === "string" ? obj["type"].trim() : "";
  let type: SessionType | undefined;
  if (rawType) {
    if (!(SESSION_TYPES as readonly string[]).includes(rawType)) return null;
    type = rawType as SessionType;
  }

  if (action === "soften") {
    if (km > session.km - 0.5) return null;
    const finalType = type ?? session.type;
    const rawGoal = typeof obj["goal"] === "string" ? obj["goal"].trim().slice(0, 200) : "";
    const goal = rawGoal || session.goal;
    return { sessionId: session.id, action, reason, type: finalType, km, goal };
  }

  if (!type) return null;
  const goal = typeof obj["goal"] === "string" ? obj["goal"].trim().slice(0, 200) : "";
  if (!goal) return null;
  const sameType = type === session.type;
  const sameKm = Math.abs(km - session.km) < 0.01;
  const sameGoal = goal === session.goal;
  if (sameType && sameKm && sameGoal) return null;
  return { sessionId: session.id, action, reason, type, km, goal };
}

export function parseCoachPlanAdjustments(
  raw: unknown,
  context: CoachPlanAdjustmentsContext,
): ParsedCoachPlanAdjustments {
  if (typeof raw !== "string" || !raw.trim()) {
    throw new Error(INVALID_RESPONSE_MESSAGE);
  }
  const obj = extractJsonObject(raw);
  if (!obj) throw new Error(INVALID_RESPONSE_MESSAGE);

  const summary = typeof obj["summary"] === "string" ? obj["summary"].trim().slice(0, 800) : "";
  const rawProposals = Array.isArray(obj["proposals"]) ? obj["proposals"] : [];

  const sessionsById = new Map(context.sessions.map((s) => [s.id, s]));
  const occupiedByDate = new Map<string, string>();
  for (const session of context.sessions) {
    if (!occupiedByDate.has(session.date)) occupiedByDate.set(session.date, session.id);
  }

  const proposals: CoachPlanAdjustmentProposal[] = [];
  const seenSessions = new Set<string>();
  const reservedMoveDates = new Set<string>();
  let rejectedCount = 0;

  for (const item of rawProposals) {
    if (proposals.length >= MAX_COACH_ADJUSTMENT_PROPOSALS) {
      rejectedCount += 1;
      continue;
    }
    const candidate = validateProposal(
      item,
      context,
      sessionsById,
      occupiedByDate,
      reservedMoveDates,
    );
    if (!candidate || seenSessions.has(candidate.sessionId)) {
      rejectedCount += 1;
      continue;
    }
    seenSessions.add(candidate.sessionId);
    proposals.push(candidate);
  }

  return { summary, proposals, rejectedCount };
}

export async function requestCoachPlanAdjustments(params: {
  prompt: string;
  context: CoachPlanAdjustmentsContext;
  signal?: AbortSignal;
}): Promise<ParsedCoachPlanAdjustments> {
  const raw = await requestGeminiCoachAnalysis({
    prompt: params.prompt,
    ...(params.signal ? { signal: params.signal } : {}),
  });
  return parseCoachPlanAdjustments(raw, params.context);
}

export interface CoachAdjustmentCloudChange {
  sessionId: string;
  /** `null` significa borrar el cambio de día en la nube. */
  moveDate?: string | null;
  /** `null` significa borrar el cambio de tipo en la nube. */
  type?: SessionType | null;
  /** `null` significa borrar el ajuste de km/objetivo/geles en la nube. */
  planOverride?: SessionPlanOverride | null;
}

export interface CoachAdjustmentApplyInput {
  activePlan: readonly Session[];
  /** Sesiones efectivas actuales (ya con cambios de día, tipo y ajustes aplicados). */
  sessions: readonly Session[];
  moves: Moves;
  typeOverrides: TypeOverrides;
  planOverrides: SessionPlanOverrides;
  proposals: readonly CoachPlanAdjustmentProposal[];
  /** Calcula los geles recomendados para una sesión ya ajustada. */
  gelsForSession: (session: Session) => number;
}

export interface CoachAdjustmentApplyResult {
  moves: Moves;
  typeOverrides: TypeOverrides;
  planOverrides: SessionPlanOverrides;
  cloudChanges: CoachAdjustmentCloudChange[];
  appliedCount: number;
}

export function applyCoachAdjustmentProposals(
  input: CoachAdjustmentApplyInput,
): CoachAdjustmentApplyResult {
  const activeById = new Map(input.activePlan.map((s) => [s.id, s]));
  const effectiveById = new Map(input.sessions.map((s) => [s.id, s]));

  const desiredDates = new Map<string, string>();
  for (const base of input.activePlan) {
    const effective = effectiveById.get(base.id);
    desiredDates.set(base.id, effective?.date ?? base.date);
  }

  const nextPlanOverrides: SessionPlanOverrides = { ...input.planOverrides };
  const nextTypeOverrides: TypeOverrides = { ...input.typeOverrides };
  const changeMap = new Map<string, CoachAdjustmentCloudChange>();
  const getChange = (sessionId: string): CoachAdjustmentCloudChange => {
    const existing = changeMap.get(sessionId);
    if (existing) return existing;
    const created: CoachAdjustmentCloudChange = { sessionId };
    changeMap.set(sessionId, created);
    return created;
  };

  const appliedIds = new Set<string>();
  const appliedMoveProposals: Array<{ sessionId: string; date: string }> = [];

  for (const proposal of input.proposals) {
    const base = activeById.get(proposal.sessionId);
    const effective = effectiveById.get(proposal.sessionId);
    if (!base || !effective) continue;

    if (proposal.action === "move") {
      if (!proposal.date) continue;
      desiredDates.set(proposal.sessionId, proposal.date);
      appliedMoveProposals.push({ sessionId: proposal.sessionId, date: proposal.date });
      appliedIds.add(proposal.sessionId);
      continue;
    }

    if (typeof proposal.km !== "number" || !proposal.goal) continue;
    const targetType = proposal.type ?? effective.type;
    const tentative: Session = {
      ...effective,
      type: targetType,
      km: proposal.km,
      goal: proposal.goal,
    };
    const rawGels = input.gelsForSession(tentative);
    const gels = Number.isFinite(rawGels) ? Math.max(0, Math.min(30, Math.round(rawGels))) : 0;
    const override: SessionPlanOverride = {
      km: proposal.km,
      goal: proposal.goal,
      gels,
    };
    nextPlanOverrides[proposal.sessionId] = override;
    if (targetType === base.type) {
      delete nextTypeOverrides[proposal.sessionId];
    } else {
      nextTypeOverrides[proposal.sessionId] = targetType;
    }
    const change = getChange(proposal.sessionId);
    change.planOverride = override;
    change.type = targetType === base.type ? null : targetType;
    appliedIds.add(proposal.sessionId);
  }

  let nextMoves: Moves = { ...input.moves };
  if (appliedMoveProposals.length > 0) {
    const candidate: Moves = { ...input.moves };
    for (const move of appliedMoveProposals) {
      const base = activeById.get(move.sessionId);
      if (base && move.date === base.date) {
        delete candidate[move.sessionId];
      } else {
        candidate[move.sessionId] = move.date;
      }
    }
    for (const [id, date] of Object.entries(candidate)) {
      const base = activeById.get(id);
      if (!base || base.date === date) delete candidate[id];
    }
    const matchesDesired = applyMoves([...input.activePlan], candidate).every(
      (session) => session.date === desiredDates.get(session.id),
    );
    if (matchesDesired) {
      nextMoves = candidate;
    } else {
      const rebuilt: Moves = {};
      for (const base of input.activePlan) {
        const desired = desiredDates.get(base.id) ?? base.date;
        if (desired !== base.date) rebuilt[base.id] = desired;
      }
      nextMoves = rebuilt;
    }
    const oldKeys = new Set(Object.keys(input.moves));
    const newKeys = new Set(Object.keys(nextMoves));
    for (const key of oldKeys) {
      if (!newKeys.has(key)) {
        getChange(key).moveDate = null;
      }
    }
    for (const [key, value] of Object.entries(nextMoves)) {
      if (input.moves[key] !== value) {
        getChange(key).moveDate = value;
      }
    }
  }

  const cloudChanges = Array.from(changeMap.values()).filter(
    (change) =>
      change.moveDate !== undefined ||
      change.type !== undefined ||
      change.planOverride !== undefined,
  );

  return {
    moves: nextMoves,
    typeOverrides: nextTypeOverrides,
    planOverrides: nextPlanOverrides,
    cloudChanges,
    appliedCount: appliedIds.size,
  };
}
