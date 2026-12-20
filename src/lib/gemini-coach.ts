import {
  computeHrZones,
  computePreparationWrappedSummary,
  computeTrainingPaces,
  duration,
  getWeekStrengthTransferRecommendation,
  pace,
  parseDuration,
  sessionBreakdown,
  weekDays,
  addDays,
  daysToRace,
  type ActivityDetail,
  type ActivityDetails,
  type CrossTraining,
  type MilestoneSpec,
  type Results,
  type RunnerProfile,
  type Session,
  type SessionPlanOverrides,
} from "@/lib/training";

export const GEMINI_ANALYZE_ENDPOINT = "/api/gemini/analyze";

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

function formatHrZonesCatalog(thresholdHr: number): string {
  return computeHrZones(thresholdHr)
    .map((z) => `${z.zone} (${z.name}): ${z.range}`)
    .join(" | ");
}

function formatSessionZonesBreakdown(zones: number[]): string {
  const total = zones.reduce((acc, v) => acc + v, 0);
  if (total <= 0) return "Sin datos de tiempo en zonas cardíacas";
  return zones
    .slice(0, 5)
    .map((sec, i) => {
      const pct = Math.round((sec / total) * 100);
      return `Z${i + 1}: ${pct}% (${duration(sec)})`;
    })
    .join(", ");
}

function formatDriftSummary(detail: ActivityDetail | undefined): string {
  if (!detail || detail.splits.length < 4) return "";
  const valid = detail.splits.filter((s) => s.seconds > 0 && s.distanceM >= 400);
  if (valid.length < 4) return "";
  const mid = Math.floor(valid.length / 2);
  const firstHalf = valid.slice(0, mid);
  const secondHalf = valid.slice(mid);
  const avgPace = (arr: typeof valid) => {
    const totalSec = arr.reduce((a, s) => a + s.seconds, 0);
    const totalKm = arr.reduce((a, s) => a + s.distanceM, 0) / 1000;
    return totalKm > 0 && totalSec > 0 ? pace(totalKm, totalSec) : "—";
  };
  const avgHr = (arr: typeof valid) => {
    const hrs = arr.map((s) => s.hr).filter((h) => h > 0);
    return hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : 0;
  };
  const hr1 = avgHr(firstHalf);
  const hr2 = avgHr(secondHalf);
  return `Primera mitad: ${avgPace(firstHalf)}/km${hr1 ? ` (${hr1} ppm)` : ""} · Segunda mitad: ${avgPace(secondHalf)}/km${hr2 ? ` (${hr2} ppm)` : ""}`;
}

export interface SessionCoachPromptInput {
  sessionType: string;
  sessionTitle: string;
  date: string;
  isRun: boolean;
  plannedGoal?: string;
  plannedKm?: number;
  plannedPace?: string;
  plannedZone?: string;
  actualKm: number;
  actualSeconds: number;
  avgHr: number;
  maxHr?: number;
  cadence?: number;
  elevationGain?: number;
  elevationLoss?: number;
  zones: number[];
  thresholdHr: number;
  notes?: string;
  detail?: ActivityDetail;
}

export function buildSessionCoachPrompt(input: SessionCoachPromptInput): string {
  const actualPace =
    input.isRun && input.actualKm > 0 && input.actualSeconds > 0
      ? `${pace(input.actualKm, input.actualSeconds)} min/km`
      : !input.isRun && input.actualKm > 0 && input.actualSeconds > 0
        ? `${((input.actualKm * 3600) / input.actualSeconds).toFixed(1)} km/h`
        : "No disponible";

  const driftLine = formatDriftSummary(input.detail);
  const combinedNotes = combineNotes(input.notes, input.detail?.description);

  const lines = [
    "Actúa como un entrenador profesional de deportes de resistencia (running/maratón/trail).",
    "Analiza esta sesión completada y responde en español de forma muy concisa (MÁXIMO 120 palabras en total).",
    "Estructura tu respuesta exactamente en 3 puntos con viñetas y títulos en negrita:",
    "- **1. Cumplimiento del objetivo:** ...",
    "- **2. Lectura fisiológica:** ... (analiza relación ritmo/pulso y deriva cardíaca si hay datos)",
    "- **3. Recuperación para mañana:** ... (consejo práctico y breve)",
    "",
    "DATOS DE LA SESIÓN:",
    `- Tipo: ${input.sessionType} (${input.sessionTitle})`,
    `- Fecha: ${input.date}`,
    `- Planificado: ${
      input.plannedGoal || input.plannedKm
        ? `${input.plannedGoal ?? "Sesión"} · ${input.plannedKm ? `${input.plannedKm} km` : ""}${input.plannedPace ? ` · Ritmo obj: ${input.plannedPace}` : ""}${input.plannedZone ? ` · Zona obj: ${input.plannedZone}` : ""}`
        : "Sesión libre / extra sin objetivo previo fijo"
    }`,
    `- Realizado: ${input.actualKm > 0 ? `${input.actualKm.toFixed(2)} km` : "Sin distancia"} · Tiempo: ${input.actualSeconds > 0 ? duration(input.actualSeconds) : "—"} · ${input.isRun ? "Ritmo medio" : "Velocidad media"}: ${actualPace}`,
    `- Frecuencia cardíaca: media ${input.avgHr > 0 ? `${input.avgHr} ppm` : "—"}${input.maxHr && input.maxHr > 0 ? `, máxima ${input.maxHr} ppm` : ""}`,
    `- Cadencia: ${input.cadence && input.cadence > 0 ? `${input.cadence} ppm` : "—"} · Desnivel: ${input.elevationGain !== undefined ? `+${input.elevationGain} m / -${input.elevationLoss ?? 0} m` : "—"}`,
    `- Zonas cardíacas del usuario (LTHR ${input.thresholdHr} ppm): ${formatHrZonesCatalog(input.thresholdHr)}`,
    `- Distribución en zonas de esta sesión: ${formatSessionZonesBreakdown(input.zones)}`,
    ...(driftLine ? [`- Comparativa mitades (deriva): ${driftLine}`] : []),
    `- Sensaciones / observaciones del corredor: ${combinedNotes || "Sin notas registradas"}`,
  ];

  return lines.join("\n");
}

export interface WeeklyCoachPromptInput {
  week: number;
  totalWeeks: number;
  phaseLabel: string;
  startDate: string;
  sessions: Session[];
  results: Results;
  crossTraining: CrossTraining[];
  activityDetails: ActivityDetails;
  thresholdHr: number;
}

export function buildWeeklyCoachPrompt(input: WeeklyCoachPromptInput): string {
  const weekSessions = input.sessions.filter((s) => s.week === input.week);
  const nextWeek = input.week < input.totalWeeks ? input.week + 1 : null;
  const nextWeekSessions = nextWeek ? input.sessions.filter((s) => s.week === nextWeek) : [];

  const days = weekDays(addDays(input.startDate, (input.week - 1) * 7));
  const weekCross = input.crossTraining.filter((c) => days.includes(c.date));

  const plannedKm = Number(weekSessions.reduce((acc, s) => acc + s.km, 0).toFixed(1));
  const actualKm = Number(
    weekSessions
      .filter((s) => input.results[s.id]?.completed)
      .reduce((acc, s) => acc + (input.results[s.id]?.km ?? 0), 0)
      .toFixed(1),
  );
  const totalRunSec = weekSessions
    .filter((s) => input.results[s.id]?.completed)
    .reduce((acc, s) => acc + (input.results[s.id]?.seconds ?? 0), 0);
  const totalCrossSec = weekCross.reduce((acc, c) => acc + c.seconds, 0);

  const runLines =
    weekSessions.length > 0
      ? weekSessions.map((s) => {
          const r = input.results[s.id];
          const detail = input.activityDetails[s.id];
          if (r?.completed) {
            const p = r.km > 0 && r.seconds > 0 ? `${pace(r.km, r.seconds)}/km` : "—";
            const obs = combineNotes(r.notes, detail?.description);
            return `  * [Completada] ${s.date} · ${s.type}: "${s.goal}" | Plan ${s.km} km -> Real ${r.km.toFixed(1)} km en ${duration(r.seconds)} (${p}, ${r.hr > 0 ? `${r.hr} ppm` : "sin pulso"})${obs ? ` | Observaciones: ${obs.slice(0, 300)}` : ""}`;
          }
          return `  * [Pendiente/No realizada] ${s.date} · ${s.type}: "${s.goal}" | Plan ${s.km} km`;
        })
      : ["  * Sin carreras planificadas esta semana"];

  const crossLines =
    weekCross.length > 0
      ? weekCross.map((c) => {
          const obs = combineNotes(c.notes, input.activityDetails[c.id]?.description);
          return `  * ${c.date} · ${c.category === "bike" ? "Bicicleta" : c.category === "gym" ? "Gimnasio" : "Otro"} (${c.type}): ${duration(c.seconds)}${c.km > 0 ? `, ${c.km.toFixed(1)} km` : ""}${c.hr > 0 ? `, ${c.hr} ppm` : ""}${obs ? ` | Observaciones: ${obs.slice(0, 300)}` : ""}`;
        })
      : ["  * Ninguno registrado esta semana"];

  const nextWeekKm = Number(nextWeekSessions.reduce((acc, s) => acc + s.km, 0).toFixed(1));
  const nextWeekHighlights = nextWeekSessions
    .map((s) => `${s.type} (${s.km} km: ${s.goal})`)
    .join(" | ");

  const lines = [
    "Actúa como entrenador experto de resistencia.",
    "Haz un resumen ejecutivo de esta semana de entrenamiento en español (MÁXIMO 150 palabras en total), usando viñetas y negritas limpias:",
    "- **Balance de carga:** comparación entre lo planificado y lo realizado",
    "- **Impacto del entrenamiento cruzado:** efecto de bici, fuerza u otros en la fatiga/base",
    "- **Enfoque semana siguiente:** recomendaciones o precauciones clave",
    "",
    `SEMANA ${input.week} DE ${input.totalWeeks} (${input.phaseLabel || "Base"}):`,
    `- Kilómetros carrera: ${actualKm} km reales / ${plannedKm} km planificados`,
    `- Tiempo total: ${duration(totalRunSec)} corriendo + ${duration(totalCrossSec)} entrenamiento cruzado (${duration(totalRunSec + totalCrossSec)} total)`,
    `- Umbral LTHR del corredor: ${input.thresholdHr} ppm`,
    `- Sesiones de carrera de la semana:`,
    ...runLines,
    `- Entrenamientos cruzados de la semana:`,
    ...crossLines,
    ...(getWeekStrengthTransferRecommendation({
      week: input.week,
      totalWeeks: input.totalWeeks,
      weekLabels: input.phaseLabel ? { [input.week]: input.phaseLabel } : undefined,
      sessions: input.sessions,
    }).recommended
      ? [
          `- Pauta técnica post-fuerza en semana de carga: 6 x 80m progresivos suaves al terminar la sesión de fuerza/gimnasio.`,
        ]
      : []),
    nextWeek
      ? `- Carga planificada SEMANA ${nextWeek}: ${nextWeekSessions.length} sesiones de carrera · ${nextWeekKm} km totales (${nextWeekHighlights || "Descanso"})`
      : "- Semana final del plan (semana de meta).",
  ];

  return lines.join("\n");
}

export interface GlobalPlanCoachPromptInput {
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
}

export function buildGlobalPlanCoachPrompt(input: GlobalPlanCoachPromptInput): string {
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
    carbsPerGel: input.profile.carbsPerGel,
    carbsPerHourTarget: input.profile.carbsPerHourTarget,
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

  const recentCompletedRuns = input.sessions
    .filter((s) => input.results[s.id]?.completed && s.date <= input.today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 6);

  const recentLines =
    recentCompletedRuns.length > 0
      ? recentCompletedRuns.map((s) => {
          const r = input.results[s.id]!;
          const p = r.km > 0 && r.seconds > 0 ? `${pace(r.km, r.seconds)}/km` : "—";
          const bd = sessionBreakdown(s, {
            totalWeeks: input.totalWeeks,
            thresholdHr: input.profile.thresholdHr,
            targetSeconds,
            modality: input.profile.modality,
            elevationGain: input.profile.elevationGain,
          });
          const obs = combineNotes(r.notes, input.activityDetails[s.id]?.description);
          return `  * ${s.date} · ${s.type} ("${s.goal}"): ${r.km.toFixed(1)} km en ${duration(r.seconds)} (${p}, ${r.hr > 0 ? `${r.hr} ppm` : "sin pulso"} | Obj: ${bd.targetPace})${obs ? ` | Observaciones: ${obs.slice(0, 180)}` : ""}`;
        })
      : ["  * Todavía no hay sesiones completadas hasta la fecha actual."];

  const milestonesText =
    input.milestones.length > 0
      ? input.milestones
          .map(
            (m) =>
              `${m.date}: ${m.name} (${m.distanceKm} km, prioridad ${m.priority}${m.date <= input.today ? " · pasado" : ""})`,
          )
          .join(" | ")
      : "Sin hitos intermedios registrados";

  const remainingDays = daysToRace(input.today, input.profile.raceDate);

  const lines = [
    "Actúa como entrenador jefe de resistencia y analista de rendimiento.",
    "Realiza una valoración estratégica global del plan hasta hoy en español (MÁXIMO 200 palabras en total), usando viñetas y títulos en negrita:",
    "- **1. Estado de forma y tendencia aeróbica:** valoración del volumen, consistencia y evolución del EF",
    "- **2. Viabilidad real del tiempo objetivo:** análisis realista según ritmos, pulso y cumplimiento actual",
    "- **3. Focos y ajustes clave hasta la meta:** 2-3 prioridades concretas para las semanas restantes",
    "",
    "PERFIL DEL CORREDOR Y OBJETIVO:",
    `- Corredor: ${wrapped.runnerName}${input.profile.age ? `, ${input.profile.age} años` : ""} · Experiencia: ${input.profile.experience}`,
    `- Prueba objetivo: ${input.raceTitle} · Fecha: ${input.profile.raceDate} (Faltan ${remainingDays} días desde hoy ${input.today})`,
    `- Tiempo objetivo: ${input.profile.targetTime} (ritmo carrera objetivo ~${paces.rmRange} min/km) · Umbral LTHR: ${input.profile.thresholdHr} ppm`,
    `- Hitos intermedios: ${milestonesText}`,
    "",
    "CUMPLIMIENTO GLOBAL HASTA HOY:",
    `- Kilómetros hasta hoy: ${completedKmToDate} km reales / ${plannedKmToDate} km planificados hasta hoy (${complianceToDatePct}% de cumplimiento de km a fecha de hoy; ${wrapped.totalRunKm} / ${wrapped.totalPlannedKm} km del plan completo)`,
    `- Sesiones del plan hasta hoy: ${completedPlannedToDate.length} / ${plannedToDate.length} completadas (${sessionComplianceToDatePct}%)`,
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
    "ÚLTIMAS 6 SESIONES REALIZADAS:",
    ...recentLines,
  ];

  return lines.join("\n");
}

interface ServerGeminiResponse {
  text?: string;
  error?: string;
}

export async function requestGeminiCoachAnalysis(params: {
  prompt: string;
  signal?: AbortSignal;
}): Promise<string> {
  let response: Response;
  try {
    response = await fetch(GEMINI_ANALYZE_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        prompt: params.prompt,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      throw err;
    }
    throw new Error(
      "No se pudo conectar con el servidor del Coach IA. Revisa tu conexión e inténtalo de nuevo.",
    );
  }

  const data = (await response.json().catch(() => null)) as ServerGeminiResponse | null;

  if (!response.ok) {
    throw new Error(data?.error || `No se pudo generar el análisis de IA (${response.status}).`);
  }

  const text = data?.text?.trim() ?? "";
  if (!text) {
    throw new Error("El servidor no devolvió texto en la respuesta. Inténtalo de nuevo.");
  }

  return text;
}
