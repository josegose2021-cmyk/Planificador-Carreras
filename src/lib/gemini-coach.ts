import { getCoachIdToken } from "@/lib/coach-auth";
import {
  computeCoachShoeWear,
  formatCoachShoeWearLines,
  sessionShoeLabel,
  type CoachSessionShoeInfo,
} from "@/lib/coach-shoes";
import type { Shoe } from "@/lib/shoes";
import {
  WEEKDAY_NAMES_ES,
  addDays,
  computeHrZones,
  computePreparationWrappedSummary,
  computeTrainingPaces,
  currentWeek,
  daysToRace,
  duration,
  getWeekStrengthTransferRecommendation,
  isDate,
  pace,
  parseDuration,
  sessionBreakdown,
  weekDays,
  weekdayOfDate,
  type ActivityDetail,
  type ActivityDetails,
  type CrossTraining,
  type GarminRunTypeOverrides,
  type MilestoneSpec,
  type Results,
  type RunnerProfile,
  type Session,
  type SessionPlanOverrides,
} from "@/lib/training";

// El Coach IA necesita un servidor que guarde la clave de Gemini y llame al modelo.
// En la versión estática de GitHub Pages no hay servidor, así que queda desactivado
// por defecto. Para volver a activarlo (por ejemplo con una función en la nube) hay
// que construir con VITE_COACH_AI_ENABLED=true y, si la función vive en otro dominio,
// indicar su URL en VITE_GEMINI_ANALYZE_URL.
const COACH_AI_ENABLED_FLAG = import.meta.env["VITE_COACH_AI_ENABLED"];
export const COACH_AI_ENABLED = COACH_AI_ENABLED_FLAG === "true" || COACH_AI_ENABLED_FLAG === "1";

export const COACH_AI_DISABLED_MESSAGE =
  "El Coach IA no está disponible en esta versión publicada en GitHub Pages porque necesita un servidor. El plan, las sesiones, la nube y la sincronización con Garmin siguen funcionando con normalidad.";

export const COACH_AI_DISABLED_SHORT = "Coach IA no disponible en esta versión (necesita servidor)";

const COACH_AI_ENDPOINT_OVERRIDE = (
  import.meta.env["VITE_GEMINI_ANALYZE_URL"] as string | undefined
)?.trim();

export const GEMINI_ANALYZE_ENDPOINT = COACH_AI_ENDPOINT_OVERRIDE || "/api/gemini/analyze";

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
  shoe?: CoachSessionShoeInfo;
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
    "- Si hay datos de zapatillas, ten en cuenta el par usado y su desgaste; menciónalo solo si es relevante.",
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
    ...(input.shoe
      ? [
          `- Zapatillas usadas: ${input.shoe.name} (${input.shoe.usageLabel}) · ${input.shoe.totalKm.toFixed(1)} / ${input.shoe.limitKm} km acumulados (${input.shoe.statusLabel})`,
        ]
      : []),
    `- Sensaciones / observaciones del corredor: ${combinedNotes || "Sin notas registradas"}`,
  ];

  return lines.join("\n");
}

function localTodayIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export interface WeeklyCoachPromptInput {
  week: number;
  totalWeeks: number;
  phaseLabel: string;
  startDate: string;
  today?: string;
  sessions: Session[];
  results: Results;
  crossTraining: CrossTraining[];
  activityDetails: ActivityDetails;
  thresholdHr: number;
  shoes?: readonly Shoe[];
  shoeAssignments?: Readonly<Record<string, string>>;
  garminRunTypes?: GarminRunTypeOverrides;
  joseMode?: boolean;
}

export function buildWeeklyCoachPrompt(input: WeeklyCoachPromptInput): string {
  const shoes = input.shoes ?? [];
  const shoeAssignments = input.shoeAssignments ?? {};
  const shoeOptions = {
    ...(input.joseMode ? { joseMode: true } : {}),
    activityDetails: input.activityDetails,
    ...(input.garminRunTypes ? { garminRunTypes: input.garminRunTypes } : {}),
  };
  const shoeWear = computeCoachShoeWear(
    shoes,
    input.sessions,
    input.results,
    shoeAssignments,
    shoeOptions,
  );
  const weekSessions = input.sessions.filter((s) => s.week === input.week);
  const nextWeek = input.week < input.totalWeeks ? input.week + 1 : null;
  const nextWeekSessions = nextWeek ? input.sessions.filter((s) => s.week === nextWeek) : [];

  const days = weekDays(addDays(input.startDate, (input.week - 1) * 7));
  const weekStart = days[0] ?? input.startDate;
  const weekEnd = days[6] ?? addDays(weekStart, 6);
  const today = input.today && isDate(input.today) ? input.today : localTodayIso();
  const todayWeekday = WEEKDAY_NAMES_ES[weekdayOfDate(today)] ?? "";
  const weekStatus: "futura" | "en_curso" | "finalizada" =
    today < weekStart ? "futura" : today > weekEnd ? "finalizada" : "en_curso";
  const dayOfWeekNumber = weekdayOfDate(today) + 1;

  const weekCross = input.crossTraining.filter((c) => days.includes(c.date));

  const plannedKm = Number(weekSessions.reduce((acc, s) => acc + s.km, 0).toFixed(1));
  const completedSessions = weekSessions.filter((s) => input.results[s.id]?.completed);
  const upcomingSessions = weekSessions.filter(
    (s) => !input.results[s.id]?.completed && (weekStatus === "futura" || s.date >= today),
  );
  const missedSessions = weekSessions.filter(
    (s) => !input.results[s.id]?.completed && weekStatus !== "futura" && s.date < today,
  );
  const dueOrCompletedSessions = weekSessions.filter(
    (s) => input.results[s.id]?.completed || (weekStatus !== "futura" && s.date < today),
  );
  const plannedDueKm = Number(dueOrCompletedSessions.reduce((acc, s) => acc + s.km, 0).toFixed(1));
  const upcomingKm = Number(upcomingSessions.reduce((acc, s) => acc + s.km, 0).toFixed(1));

  const actualKm = Number(
    completedSessions.reduce((acc, s) => acc + (input.results[s.id]?.km ?? 0), 0).toFixed(1),
  );
  const totalRunSec = completedSessions.reduce(
    (acc, s) => acc + (input.results[s.id]?.seconds ?? 0),
    0,
  );
  const totalCrossSec = weekCross.reduce((acc, c) => acc + c.seconds, 0);

  const runLines =
    weekSessions.length > 0
      ? weekSessions.map((s) => {
          const r = input.results[s.id];
          const detail = input.activityDetails[s.id];
          const dayName = WEEKDAY_NAMES_ES[weekdayOfDate(s.date)] ?? "";
          const shoeName = sessionShoeLabel(
            s,
            shoes,
            shoeAssignments,
            input.results,
            shoeWear,
            shoeOptions,
          );
          const shoeNote = shoeName ? ` | Zapatillas: ${shoeName}` : "";
          if (r?.completed) {
            const p = r.km > 0 && r.seconds > 0 ? `${pace(r.km, r.seconds)}/km` : "—";
            const obs = combineNotes(r.notes, detail?.description);
            return `  * [Completada] ${dayName} ${s.date} · ${s.type}: "${s.goal}" | Plan ${s.km} km -> Real ${r.km.toFixed(1)} km en ${duration(r.seconds)} (${p}, ${r.hr > 0 ? `${r.hr} ppm` : "sin pulso"})${shoeNote}${obs ? ` | Observaciones: ${obs.slice(0, 300)}` : ""}`;
          }
          if (weekStatus === "futura" || s.date > today) {
            return `  * [Programada próximamente] ${dayName} ${s.date} · ${s.type}: "${s.goal}" | Plan ${s.km} km${shoeNote} (pendiente para los próximos días)`;
          }
          if (s.date === today) {
            return `  * [Pendiente hoy] ${dayName} ${s.date} · ${s.type}: "${s.goal}" | Plan ${s.km} km${shoeNote} (toca hoy, aún sin registrar)`;
          }
          return `  * [No realizada] ${dayName} ${s.date} · ${s.type}: "${s.goal}" | Plan ${s.km} km${shoeNote}`;
        })
      : ["  * Sin carreras planificadas esta semana"];

  const crossLines =
    weekCross.length > 0
      ? weekCross.map((c) => {
          const obs = combineNotes(c.notes, input.activityDetails[c.id]?.description);
          const dayName = WEEKDAY_NAMES_ES[weekdayOfDate(c.date)] ?? "";
          return `  * ${dayName} ${c.date} · ${c.category === "bike" ? "Bicicleta" : c.category === "gym" ? "Gimnasio" : "Otro"} (${c.type}): ${duration(c.seconds)}${c.km > 0 ? `, ${c.km.toFixed(1)} km` : ""}${c.hr > 0 ? `, ${c.hr} ppm` : ""}${obs ? ` | Observaciones: ${obs.slice(0, 300)}` : ""}`;
        })
      : ["  * Ninguno registrado esta semana"];

  const nextWeekKm = Number(nextWeekSessions.reduce((acc, s) => acc + s.km, 0).toFixed(1));
  const nextWeekHighlights = nextWeekSessions
    .map((s) => `${s.type} (${s.km} km: ${s.goal})`)
    .join(" | ");

  const instructionLines =
    weekStatus === "en_curso"
      ? [
          "Actúa como entrenador experto de resistencia.",
          `Fecha actual: hoy es ${todayWeekday} ${today} (día ${dayOfWeekNumber} de 7 de esta semana, que AÚN ESTÁ EN CURSO).`,
          `IMPORTANTE: La semana no ha terminado todavía; NO des por perdidas ni penalices las sesiones programadas para hoy (${todayWeekday}) ni para los próximos días de la semana. Valora únicamente el cumplimiento real hasta este punto de la semana y orienta el consejo a completar bien lo que queda de semana y preparar la siguiente.`,
          "Haz un resumen ejecutivo de la semana hasta hoy en español (MÁXIMO 150 palabras en total), usando viñetas y negritas limpias:",
          `- **Balance hasta hoy (${todayWeekday}):** comparación entre lo completado hasta este día y lo previsto hasta ahora (sin penalizar lo que aún falta por correr)`,
          "- **Impacto del entrenamiento cruzado:** efecto de bici, fuerza u otros en la fatiga/base",
          "- **Resto de semana y semana siguiente:** recomendaciones o precauciones clave para las sesiones pendientes y la próxima semana",
        ]
      : weekStatus === "futura"
        ? [
            "Actúa como entrenador experto de resistencia.",
            `Fecha actual: hoy es ${todayWeekday} ${today}. Esta semana (${weekStart} al ${weekEnd}) es FUTURA y aún no ha comenzado.`,
            "Haz un resumen ejecutivo previo de esta semana planificada en español (MÁXIMO 150 palabras en total), usando viñetas y negritas limpias:",
            "- **Balance de carga prevista:** valoración del volumen e intensidad programados",
            "- **Impacto del entrenamiento cruzado:** cómo encajar bici, fuerza u otros sin sobrecargar",
            "- **Enfoque y preparación:** recomendaciones clave para afrontar esta semana y la siguiente",
          ]
        : [
            "Actúa como entrenador experto de resistencia.",
            `Fecha actual: hoy es ${todayWeekday} ${today}. Esta semana (${weekStart} al ${weekEnd}) ya está FINALIZADA.`,
            "Haz un resumen ejecutivo de esta semana de entrenamiento en español (MÁXIMO 150 palabras en total), usando viñetas y negritas limpias:",
            "- **Balance de carga:** comparación entre lo planificado y lo realizado",
            "- **Impacto del entrenamiento cruzado:** efecto de bici, fuerza u otros en la fatiga/base",
            "- **Enfoque semana siguiente:** recomendaciones o precauciones clave",
          ];

  const statusSummaryLines =
    weekStatus === "en_curso"
      ? [
          `- Estado de la semana: EN CURSO (hoy es ${todayWeekday} ${today}, día ${dayOfWeekNumber}/7)`,
          `- Sesiones de carrera hasta hoy: ${completedSessions.length} de ${weekSessions.length} completadas (${missedSessions.length} sin hacer de días anteriores · ${upcomingSessions.length} programadas entre hoy y el domingo ${weekEnd})`,
          `- Kilómetros carrera: ${actualKm} km reales hasta hoy (${plannedDueKm} km previstos en sesiones anteriores/completadas · ${upcomingKm} km pendientes esta semana · ${plannedKm} km objetivo semanal completo)`,
        ]
      : weekStatus === "futura"
        ? [
            `- Estado de la semana: FUTURA (aún no iniciada; hoy es ${todayWeekday} ${today})`,
            `- Sesiones de carrera: ${completedSessions.length} de ${weekSessions.length} completadas · ${upcomingSessions.length} programadas`,
            `- Kilómetros carrera: ${actualKm} km reales / ${plannedKm} km planificados`,
          ]
        : [
            `- Estado de la semana: FINALIZADA (analizada el ${todayWeekday} ${today})`,
            `- Sesiones de carrera: ${completedSessions.length} de ${weekSessions.length} completadas`,
            `- Kilómetros carrera: ${actualKm} km reales / ${plannedKm} km planificados`,
          ];

  const lines = [
    ...instructionLines,
    "",
    `SEMANA ${input.week} DE ${input.totalWeeks} (${input.phaseLabel || "Base"}) · DEL ${weekStart} AL ${weekEnd}:`,
    ...statusSummaryLines,
    `- Tiempo total: ${duration(totalRunSec)} corriendo + ${duration(totalCrossSec)} entrenamiento cruzado (${duration(totalRunSec + totalCrossSec)} total)`,
    `- Umbral LTHR del corredor: ${input.thresholdHr} ppm`,
    "- Zapatillas del corredor (km acumulados y desgaste; si no se indica otra cosa, cada sesión muestra el par asignado o previsto):",
    ...formatCoachShoeWearLines(shoeWear).map((line) => `  ${line}`),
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
  shoes?: readonly Shoe[];
  shoeAssignments?: Readonly<Record<string, string>>;
  garminRunTypes?: GarminRunTypeOverrides;
  joseMode?: boolean;
}

export function buildGlobalPlanCoachPrompt(input: GlobalPlanCoachPromptInput): string {
  const shoes = input.shoes ?? [];
  const shoeAssignments = input.shoeAssignments ?? {};
  const shoeOptions = {
    ...(input.joseMode ? { joseMode: true } : {}),
    activityDetails: input.activityDetails,
    ...(input.garminRunTypes ? { garminRunTypes: input.garminRunTypes } : {}),
  };
  const shoeWear = computeCoachShoeWear(
    shoes,
    input.sessions,
    input.results,
    shoeAssignments,
    shoeOptions,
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
          const shoeName = sessionShoeLabel(
            s,
            shoes,
            shoeAssignments,
            input.results,
            shoeWear,
            shoeOptions,
          );
          const shoeNote = shoeName ? ` | Zapatillas: ${shoeName}` : "";
          return `  * ${s.date} · ${s.type} ("${s.goal}"): ${r.km.toFixed(1)} km en ${duration(r.seconds)} (${p}, ${r.hr > 0 ? `${r.hr} ppm` : "sin pulso"} | Obj: ${bd.targetPace})${shoeNote}${obs ? ` | Observaciones: ${obs.slice(0, 180)}` : ""}`;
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
    "",
    "ZAPATILLAS DEL CORREDOR (km acumulados, límite y estado de desgaste):",
    ...formatCoachShoeWearLines(shoeWear),
  ];

  return lines.join("\n");
}

export interface CoachChatMessage {
  role: "user" | "assistant";
  text: string;
}

export const MAX_COACH_CHAT_QUESTION_LENGTH = 500;
export const MAX_COACH_CHAT_MESSAGE_LENGTH = 6000;
export const MAX_COACH_CHAT_STORED_MESSAGES = 40;
export const MAX_COACH_CHAT_HISTORY_SENT = 10;
export const MAX_COACH_CHAT_HISTORY_TEXT = 2000;

export const COACH_CHAT_SUGGESTIONS: readonly string[] = [
  "¿Cómo voy hacia el objetivo?",
  "¿Por qué voy alto de pulso?",
  "¿Ajusto la tirada larga de esta semana?",
  "¿Qué hago las últimas 48 h antes de la carrera?",
];

export function coachChatStorageKey(userId?: string | null): string {
  const clean = typeof userId === "string" ? userId.trim().slice(0, 128) : "";
  return clean ? `sub4-coach-chat:${clean}` : "sub4-coach-chat:anon";
}

export function sanitizeCoachChatHistory(raw: unknown): CoachChatMessage[] {
  if (!Array.isArray(raw)) return [];
  const out: CoachChatMessage[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const rawRole = obj["role"];
    const role: "user" | "assistant" | null =
      rawRole === "user" ? "user" : rawRole === "assistant" ? "assistant" : null;
    const text = typeof obj["text"] === "string" ? obj["text"].trim() : "";
    if (!role || !text) continue;
    out.push({
      role,
      text: text.slice(
        0,
        role === "user" ? MAX_COACH_CHAT_QUESTION_LENGTH : MAX_COACH_CHAT_MESSAGE_LENGTH,
      ),
    });
  }
  return out.slice(-MAX_COACH_CHAT_STORED_MESSAGES);
}

export function parseStoredCoachChat(raw: string | null): CoachChatMessage[] {
  if (!raw) return [];
  try {
    return sanitizeCoachChatHistory(JSON.parse(raw));
  } catch {
    return [];
  }
}

export function appendCoachChatMessage(
  messages: readonly CoachChatMessage[],
  message: CoachChatMessage,
): CoachChatMessage[] {
  return sanitizeCoachChatHistory([...messages, { role: message.role, text: message.text }]);
}

export function buildCoachChatHistoryPayload(
  messages: readonly CoachChatMessage[],
): CoachChatMessage[] {
  return sanitizeCoachChatHistory(messages)
    .slice(-MAX_COACH_CHAT_HISTORY_SENT)
    .map((message) => ({
      role: message.role,
      text: message.text.slice(0, MAX_COACH_CHAT_HISTORY_TEXT),
    }));
}

export function sanitizeCoachChatQuestion(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, MAX_COACH_CHAT_QUESTION_LENGTH);
}

export interface CoachChatPromptInput {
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
  question: string;
  shoes?: readonly Shoe[];
  shoeAssignments?: Readonly<Record<string, string>>;
  garminRunTypes?: GarminRunTypeOverrides;
  joseMode?: boolean;
}

export function buildCoachChatPrompt(input: CoachChatPromptInput): string {
  const shoes = input.shoes ?? [];
  const shoeAssignments = input.shoeAssignments ?? {};
  const shoeOptions = {
    ...(input.joseMode ? { joseMode: true } : {}),
    activityDetails: input.activityDetails,
    ...(input.garminRunTypes ? { garminRunTypes: input.garminRunTypes } : {}),
  };
  const shoeWear = computeCoachShoeWear(
    shoes,
    input.sessions,
    input.results,
    shoeAssignments,
    shoeOptions,
  );
  const shoeNameFor = (s: Session): string =>
    sessionShoeLabel(s, shoes, shoeAssignments, input.results, shoeWear, shoeOptions);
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

  const week = currentWeek(input.today, input.startDate, input.totalWeeks);
  const weekDates = weekDays(addDays(input.startDate, (week - 1) * 7));
  const weekStart = weekDates[0] ?? input.startDate;
  const weekEnd = weekDates[6] ?? addDays(weekStart, 6);
  const weekSessions = input.sessions.filter((s) => s.week === week);
  const weekCross = input.crossTraining.filter((c) => weekDates.includes(c.date));

  const weekRunLines =
    weekSessions.length > 0
      ? weekSessions.map((s) => {
          const r = input.results[s.id];
          const dayName = WEEKDAY_NAMES_ES[weekdayOfDate(s.date)] ?? "";
          const planLabel = `${dayName} ${s.date} · ${s.type} "${s.goal}" (${s.km} km)`;
          const shoeName = shoeNameFor(s);
          const shoeNote = shoeName ? ` · Zapatillas: ${shoeName}` : "";
          if (r?.completed) {
            const p = r.km > 0 && r.seconds > 0 ? `${pace(r.km, r.seconds)}/km` : "—";
            return `  * [Completada] ${planLabel} -> ${r.km.toFixed(1)} km en ${duration(r.seconds)} (${p}, ${r.hr > 0 ? `${r.hr} ppm` : "sin pulso"})${shoeNote}`;
          }
          if (s.date < input.today) return `  * [No realizada] ${planLabel}${shoeNote}`;
          if (s.date === input.today) return `  * [Pendiente hoy] ${planLabel}${shoeNote}`;
          return `  * [Programada] ${planLabel}${shoeNote}`;
        })
      : ["  * Sin sesiones de carrera esta semana"];

  const weekCrossSummary =
    weekCross.length > 0
      ? weekCross
          .map((c) => {
            const dayName = WEEKDAY_NAMES_ES[weekdayOfDate(c.date)] ?? "";
            const label =
              c.category === "bike" ? "Bicicleta" : c.category === "gym" ? "Gimnasio" : "Otro";
            return `${dayName} ${c.date}: ${label} (${c.type}) ${duration(c.seconds)}${c.hr > 0 ? `, ${c.hr} ppm` : ""}`;
          })
          .join(" | ")
      : "Ninguno registrado esta semana";

  const nextWeek = week < input.totalWeeks ? week + 1 : null;
  const nextWeekSessions = nextWeek ? input.sessions.filter((s) => s.week === nextWeek) : [];
  const nextWeekKm = Number(nextWeekSessions.reduce((sum, s) => sum + s.km, 0).toFixed(1));
  const nextWeekSummary =
    nextWeek !== null
      ? `Semana ${nextWeek}: ${nextWeekSessions.length} sesiones · ${nextWeekKm} km (${
          nextWeekSessions
            .map((s) => {
              const shoeName = shoeNameFor(s);
              return `${s.type} ${s.km} km${shoeName ? ` · Zapatillas: ${shoeName}` : ""}`;
            })
            .join(" | ") || "Descanso"
        })`
      : "Semana final del plan (semana de meta)";

  const recentCompletedRuns = input.sessions
    .filter((s) => input.results[s.id]?.completed && s.date <= input.today)
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 5);

  const recentLines =
    recentCompletedRuns.length > 0
      ? recentCompletedRuns.map((s) => {
          const r = input.results[s.id]!;
          const p = r.km > 0 && r.seconds > 0 ? `${pace(r.km, r.seconds)}/km` : "—";
          const obs = combineNotes(r.notes, input.activityDetails[s.id]?.description);
          const shoeName = shoeNameFor(s);
          const shoeNote = shoeName ? ` | Zapatillas: ${shoeName}` : "";
          return `  * ${s.date} · ${s.type} ("${s.goal}"): ${r.km.toFixed(1)} km en ${duration(r.seconds)} (${p}, ${r.hr > 0 ? `${r.hr} ppm` : "sin pulso"})${shoeNote}${obs ? ` | Observaciones: ${obs.slice(0, 180)}` : ""}`;
        })
      : ["  * Todavía no hay sesiones completadas hasta la fecha actual."];

  const upcomingMilestones = input.milestones
    .filter((m) => m.date >= input.today)
    .slice(0, 5)
    .map((m) => `${m.date}: ${m.name}`);
  const milestonesText =
    upcomingMilestones.length > 0
      ? upcomingMilestones.join(" | ")
      : "Sin hitos próximos registrados";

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
  const question = sanitizeCoachChatQuestion(input.question);

  const lines = [
    "Actúa como entrenador personal experto en running, maratón y trail.",
    "Mantienes una conversación con el corredor sobre su plan de entrenamiento. Responde en español, de forma directa, cercana y práctica.",
    "Reglas de respuesta:",
    "- Usa MÁXIMO 180 palabras salvo que el corredor pida expresamente más detalle.",
    "- Básate solo en los datos reales del corredor que aparecen abajo; no inventes sesiones, marcas ni síntomas.",
    "- Tienes integrados los datos de zapatillas (pares, km acumulados, desgaste y par asignado/previsto a cada sesión); úsalos sin pedírselos al corredor.",
    "- Si falta algún dato para responder con seguridad, dilo y pide lo que falte.",
    "- Puedes usar guiones y **negritas**; no uses tablas.",
    "- No sustituyes a un médico: ante dolor agudo, lesión o síntoma preocupante, recomienda consultar con un profesional.",
    "- Si la conversación previa ya contiene la respuesta o datos ya comentados, sé coherente con ella y no te repitas innecesariamente.",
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
    `SEMANA ACTUAL (semana ${week} de ${input.totalWeeks}, del ${weekStart} al ${weekEnd}):`,
    `- Sesiones de carrera:`,
    ...weekRunLines,
    `- Entrenamiento cruzado de esta semana: ${weekCrossSummary}`,
    `- Carga planificada de la semana siguiente: ${nextWeekSummary}`,
    "",
    "ÚLTIMAS SESIONES COMPLETADAS:",
    ...recentLines,
    "",
    "ZAPATILLAS DEL CORREDOR (pares, km acumulados, límite y estado de desgaste):",
    ...formatCoachShoeWearLines(shoeWear),
    "",
    "PREGUNTA ACTUAL DEL CORREDOR:",
    question,
  ];

  return lines.join("\n");
}

interface ServerGeminiResponse {
  text?: string;
  error?: string;
}

const COACH_RETRYABLE_STATUSES = new Set([502, 503, 504]);
const COACH_RETRY_BASE_DELAY_MS = 1200;
const COACH_MAX_ATTEMPTS = 2;

function waitForCoachRetry(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

function isRetryableCoachFailure(status: number, errorText: string | undefined): boolean {
  if (!COACH_RETRYABLE_STATUSES.has(status)) return false;
  // Un modelo inexistente o sin permisos no se arregla reintentando.
  if (status === 502 && errorText) {
    return !/modelo de Gemini|clave de Gemini|no es válida|no tiene permisos|no está disponible/i.test(
      errorText,
    );
  }
  return true;
}

async function postCoachAiRequest(
  payload: { prompt: string; history?: CoachChatMessage[] },
  signal?: AbortSignal,
): Promise<string> {
  if (!COACH_AI_ENABLED) {
    throw new Error(COACH_AI_DISABLED_MESSAGE);
  }

  let idToken: string | null = null;
  try {
    idToken = await getCoachIdToken();
  } catch {
    idToken = null;
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (idToken) {
    headers["Authorization"] = `Bearer ${idToken}`;
  }

  const requestBody =
    payload.history && payload.history.length > 0
      ? { prompt: payload.prompt, history: payload.history }
      : { prompt: payload.prompt };

  for (let attempt = 1; attempt <= COACH_MAX_ATTEMPTS; attempt += 1) {
    let response: Response;
    try {
      response = await fetch(GEMINI_ANALYZE_ENDPOINT, {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody),
        ...(signal ? { signal } : {}),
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
      const message = data?.error || `No se pudo generar el análisis de IA (${response.status}).`;
      if (attempt < COACH_MAX_ATTEMPTS && isRetryableCoachFailure(response.status, data?.error)) {
        await waitForCoachRetry(COACH_RETRY_BASE_DELAY_MS * attempt, signal);
        continue;
      }
      if (!data?.error && (response.status === 404 || response.status === 405)) {
        throw new Error(COACH_AI_DISABLED_MESSAGE);
      }
      throw new Error(message);
    }

    const text = data?.text?.trim() ?? "";
    if (!text) {
      throw new Error("El servidor no devolvió texto en la respuesta. Inténtalo de nuevo.");
    }

    return text;
  }

  throw new Error("No se pudo generar el análisis de IA en el servidor. Inténtalo de nuevo.");
}

export async function requestGeminiCoachAnalysis(params: {
  prompt: string;
  signal?: AbortSignal;
}): Promise<string> {
  return postCoachAiRequest({ prompt: params.prompt }, params.signal);
}

export async function requestGeminiCoachChat(params: {
  prompt: string;
  history?: CoachChatMessage[];
  signal?: AbortSignal;
}): Promise<string> {
  const history = buildCoachChatHistoryPayload(params.history ?? []);
  return postCoachAiRequest(
    history.length > 0 ? { prompt: params.prompt, history } : { prompt: params.prompt },
    params.signal,
  );
}

export const COACH_ANALYSES_STORAGE_KEY = "sub4-coach-analyses";
export const MAX_COACH_ANALYSIS_TEXT_LENGTH = 12000;

export type CoachAnalysisScope = "session" | "week";

export interface SavedCoachAnalysis {
  cacheKey: string;
  scope: CoachAnalysisScope;
  targetId: string;
  weekNumber?: number;
  referenceDate: string;
  generatedAt: string;
  expiresAt: string;
  text: string;
}

export type CoachAnalysesMap = Record<string, SavedCoachAnalysis>;

export function weeklyCoachCacheKey(week: number): string {
  const cleanWeek = Math.max(1, Math.min(24, Math.round(week) || 1));
  return `week:${cleanWeek}`;
}

export function sessionCoachCacheKey(targetKey: string): string {
  return `session:${targetKey.trim().slice(0, 140)}`;
}

export function computeCoachAnalysisExpiresAt(referenceDate: string, today: string): string {
  const cleanToday = isDate(today) ? today : new Date().toISOString().slice(0, 10);
  const cleanRef = isDate(referenceDate) ? referenceDate : cleanToday;
  const refWeekDays = weekDays(cleanRef);
  const refWeekSunday = refWeekDays[6] ?? cleanRef;
  const endOfNextWeek = addDays(refWeekSunday, 7);
  const minFourteenDays = addDays(cleanToday, 14);
  return endOfNextWeek > minFourteenDays ? endOfNextWeek : minFourteenDays;
}

export function sanitizeCoachAnalysisText(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return raw.trim().slice(0, MAX_COACH_ANALYSIS_TEXT_LENGTH);
}

export function createSavedCoachAnalysis(params: {
  scope: CoachAnalysisScope;
  targetId: string;
  weekNumber?: number;
  referenceDate: string;
  text: string;
  today: string;
  generatedAt?: string;
}): SavedCoachAnalysis {
  const cleanTargetId = params.targetId.trim().slice(0, 128);
  const cacheKey =
    params.scope === "week"
      ? weeklyCoachCacheKey(params.weekNumber ?? Number(cleanTargetId))
      : sessionCoachCacheKey(cleanTargetId);
  const cleanRef = isDate(params.referenceDate)
    ? params.referenceDate
    : isDate(params.today)
      ? params.today
      : new Date().toISOString().slice(0, 10);
  const cleanToday = isDate(params.today) ? params.today : new Date().toISOString().slice(0, 10);
  const expiresAt = computeCoachAnalysisExpiresAt(cleanRef, cleanToday);
  const cleanText = sanitizeCoachAnalysisText(params.text);
  const cleanWeek =
    params.scope === "week"
      ? Math.max(1, Math.min(24, Math.round(params.weekNumber ?? Number(cleanTargetId)) || 1))
      : undefined;

  return {
    cacheKey,
    scope: params.scope,
    targetId: cleanTargetId,
    ...(cleanWeek !== undefined ? { weekNumber: cleanWeek } : {}),
    referenceDate: cleanRef,
    generatedAt: (params.generatedAt?.trim() || new Date().toISOString()).slice(0, 40),
    expiresAt,
    text: cleanText,
  };
}

export function isCoachAnalysisActive(
  entry: SavedCoachAnalysis | undefined,
  today: string,
): entry is SavedCoachAnalysis {
  if (!entry || !entry.text.trim()) return false;
  if (!isDate(today) || !isDate(entry.expiresAt)) return true;
  return today <= entry.expiresAt;
}

export function pruneExpiredCoachAnalyses(
  entries: CoachAnalysesMap,
  today: string,
): CoachAnalysesMap {
  const next: CoachAnalysesMap = {};
  for (const [k, entry] of Object.entries(entries)) {
    if (isCoachAnalysisActive(entry, today)) {
      next[entry.cacheKey || k] = entry;
    }
  }
  return next;
}

export function parseStoredCoachAnalyses(raw: unknown, today: string): CoachAnalysesMap {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const next: CoachAnalysesMap = {};
  for (const [rawKey, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!val || typeof val !== "object" || Array.isArray(val)) continue;
    const obj = val as Record<string, unknown>;
    const scope = obj["scope"] === "week" || obj["scope"] === "session" ? obj["scope"] : null;
    const targetId = typeof obj["targetId"] === "string" ? obj["targetId"].trim() : "";
    const text = sanitizeCoachAnalysisText(obj["text"]);
    const referenceDate =
      typeof obj["referenceDate"] === "string" && isDate(obj["referenceDate"])
        ? obj["referenceDate"]
        : "";
    const expiresAt =
      typeof obj["expiresAt"] === "string" && isDate(obj["expiresAt"]) ? obj["expiresAt"] : "";
    const generatedAt = typeof obj["generatedAt"] === "string" ? obj["generatedAt"].trim() : "";
    if (!scope || !targetId || !text || !referenceDate || !expiresAt) continue;
    const cacheKey =
      typeof obj["cacheKey"] === "string" && obj["cacheKey"].trim()
        ? obj["cacheKey"].trim().slice(0, 160)
        : rawKey.slice(0, 160);
    const weekNumber =
      scope === "week" &&
      typeof obj["weekNumber"] === "number" &&
      Number.isFinite(obj["weekNumber"])
        ? Math.max(1, Math.min(24, Math.round(obj["weekNumber"])))
        : undefined;
    const entry: SavedCoachAnalysis = {
      cacheKey,
      scope,
      targetId: targetId.slice(0, 128),
      ...(weekNumber !== undefined ? { weekNumber } : {}),
      referenceDate,
      generatedAt: (generatedAt || new Date().toISOString()).slice(0, 40),
      expiresAt,
      text,
    };
    if (isCoachAnalysisActive(entry, today)) {
      next[entry.cacheKey] = entry;
    }
  }
  return next;
}

export function formatSavedCoachSubtitle(entry: SavedCoachAnalysis): string {
  const genDate = entry.generatedAt.slice(0, 10);
  const genLabel = isDate(genDate)
    ? new Date(`${genDate}T12:00:00`).toLocaleDateString("es", {
        day: "numeric",
        month: "short",
      })
    : "";
  const expLabel = isDate(entry.expiresAt)
    ? new Date(`${entry.expiresAt}T12:00:00`).toLocaleDateString("es", {
        day: "numeric",
        month: "short",
      })
    : "";
  if (genLabel && expLabel) {
    return `Guardado el ${genLabel} · vigente hasta ${expLabel}`;
  }
  return expLabel ? `Vigente hasta ${expLabel}` : "Análisis guardado";
}
