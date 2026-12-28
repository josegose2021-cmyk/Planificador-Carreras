import {
  Activity,
  Bike,
  CalendarDays,
  CheckCircle2,
  Clock,
  Dumbbell,
  Footprints,
  Heart,
  Mountain,
  Pencil,
  Timer,
  TrendingUp,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  currentWeek,
  duration,
  getWeekStrengthTransferRecommendation,
  milestones,
  pace,
  sessionBreakdown,
  START,
  THRESHOLD,
  weekDays,
  weekLabels,
  zone,
  type ActivityDetails,
  type CrossTraining,
  type MilestoneSpec,
  type Result,
  type Results,
  type Session,
  type SessionPlanOverrides,
  type TargetModality,
} from "@/lib/training";

const num = (value: number, digits = 1) =>
  value.toLocaleString("es", { maximumFractionDigits: digits });

function weekReferenceDate(week: number, startDate = START): string {
  const base = new Date(`${startDate}T12:00:00Z`);
  base.setUTCDate(base.getUTCDate() + (week - 1) * 7);
  return base.toISOString().slice(0, 10);
}

export function CurrentWeekDialog({
  open,
  onOpenChange,
  today,
  actualWeek,
  sessions,
  results,
  crossTrainings,
  activityDetails = {},
  onInspectSession,
  onInspectPlanSession,
  onEditSession,
  onGoToWeek,
  startDate = START,
  totalWeeks = 21,
  thresholdHr = THRESHOLD,
  targetSeconds = 14400,
  weekLabelsMap = weekLabels,
  milestonesList = milestones,
  modality,
  elevationGain,
  carbsPerGel,
  carbsPerHourTarget,
  planOverrides = {},
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  actualWeek: number;
  sessions: Session[];
  results: Results;
  crossTrainings: CrossTraining[];
  activityDetails?: ActivityDetails;
  onInspectSession: (session: Session, result: Result) => void;
  onInspectPlanSession?: (session: Session) => void;
  onEditSession: (session: Session) => void;
  onGoToWeek: (week: number) => void;
  startDate?: string;
  totalWeeks?: number;
  thresholdHr?: number;
  targetSeconds?: number;
  weekLabelsMap?: Record<number, string>;
  milestonesList?: readonly MilestoneSpec[];
  modality?: TargetModality;
  elevationGain?: number;
  carbsPerGel?: number;
  carbsPerHourTarget?: number;
  planOverrides?: SessionPlanOverrides;
}) {
  const weekSessions = sessions
    .filter((s) => s.week === actualWeek)
    .sort((a, b) => a.date.localeCompare(b.date));
  const weekDaysList = weekDays(weekReferenceDate(actualWeek, startDate));
  const weekLabel = weekLabelsMap[actualWeek] ?? "Carga progresiva";
  const strengthTransfer = getWeekStrengthTransferRecommendation({
    week: actualWeek,
    totalWeeks,
    weekLabels: weekLabelsMap,
    sessions,
    modality,
  });

  const weekGoal = weekSessions.reduce((acc, s) => acc + s.km, 0);
  const completedWeek = weekSessions.filter((s) => results[s.id]?.completed);
  const weekKm = completedWeek.reduce((acc, s) => acc + (results[s.id]?.km ?? 0), 0);
  const remainingKm = Math.max(0, weekGoal - weekKm);
  const weekPct = weekGoal > 0 ? Math.round((weekKm / weekGoal) * 100) : 0;

  const weekSeconds = completedWeek.reduce((acc, s) => acc + (results[s.id]?.seconds ?? 0), 0);
  const weekHrs = completedWeek.map((s) => results[s.id]?.hr ?? 0).filter((hr) => hr > 0);
  const weekAvgHr = weekHrs.length
    ? Math.round(weekHrs.reduce((a, b) => a + b, 0) / weekHrs.length)
    : 0;

  const weekCross = crossTrainings
    .filter((c) => currentWeek(c.date, startDate, totalWeeks) === actualWeek)
    .sort((a, b) => a.date.localeCompare(b.date));
  const weekCrossSeconds = weekCross.reduce((acc, c) => acc + c.seconds, 0);

  const firstDay = weekDaysList[0];
  const lastDay = weekDaysList[6];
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto border-border bg-card p-6 text-foreground">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[1.2px]">
            <span className="inline-flex items-center gap-1.5 rounded bg-primary/15 px-2 py-0.5 text-primary">
              <TrendingUp className="size-3" />
              SEMANA {actualWeek} DE {totalWeeks}
            </span>
            <span className="rounded border border-border bg-secondary/50 px-2 py-0.5 text-muted-foreground">
              {weekLabel}
            </span>
            {dateRangeLabel && (
              <span className="rounded border border-border bg-background/60 px-2 py-0.5 text-muted-foreground">
                {dateRangeLabel}
              </span>
            )}
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
            Resumen y sesiones de esta semana
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {weekGoal > 0
              ? remainingKm > 0
                ? `${num(weekKm)} km completados de ${num(weekGoal)} km objetivo (${weekPct}%). Te quedan ${num(remainingKm)} km por sumar.`
                : `Has completado los ${num(weekKm)} km de esta semana (${weekPct}% del objetivo).`
              : "Distribución semanal de carrera y entrenamiento cruzado."}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Volumen semanal</span>
              <Footprints className="size-3.5 text-primary" />
            </div>
            <div className="mt-1 text-xl font-bold text-foreground">
              {num(weekKm)}{" "}
              <small className="text-xs font-normal text-muted-foreground">
                / {num(weekGoal)} km
              </small>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
              <div
                className={`h-full rounded-full transition-all ${
                  weekPct >= 100 ? "bg-[var(--success)]" : "bg-primary"
                }`}
                style={{ width: `${Math.min(100, weekPct)}%` }}
              />
            </div>
            <div className="mt-1.5 text-[10px] text-muted-foreground">
              {completedWeek.length} / {weekSessions.length} carreras completadas
            </div>
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Tiempo y ritmo</span>
              <Timer className="size-3.5 text-primary" />
            </div>
            <div className="mt-1 text-xl font-bold text-foreground">
              {weekSeconds > 0 ? duration(weekSeconds) : "—:—:—"}
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {weekKm > 0 && weekSeconds > 0
                ? `Ritmo medio ${pace(weekKm, weekSeconds)} /km`
                : "Sin entrenamientos registrados aún"}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Pulso medio y extra</span>
              <Heart className="size-3.5 !text-red-500" />
            </div>
            <div
              className={`mt-1 text-xl font-bold ${
                weekAvgHr > 0 ? `zone-text-${zone(weekAvgHr, thresholdHr)}` : "text-foreground"
              }`}
            >
              {weekAvgHr > 0 ? `${weekAvgHr}` : "—"}{" "}
              <small className="text-xs font-normal text-muted-foreground">ppm</small>
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {weekCross.length > 0
                ? `+${weekCross.length} ${weekCross.length === 1 ? "sesión extra" : "sesiones extra"} (${duration(weekCrossSeconds)})`
                : "Sin entrenamiento cruzado"}
            </div>
          </div>
        </div>

        {strengthTransfer.recommended && strengthTransfer.recommendation && (
          <div
            className="mt-3 flex items-start gap-2 rounded-md border border-border/80 bg-background/55 px-3 py-2 text-xs"
            data-testid="current-week-strength-transfer-note"
          >
            <Dumbbell className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <div>
              <span className="font-semibold text-foreground">{strengthTransfer.title}: </span>
              <span className="text-muted-foreground">
                {strengthTransfer.recommendation}. {strengthTransfer.detail}
              </span>
            </div>
          </div>
        )}

        <section
          className="mt-4 rounded-md border border-border bg-background/50 p-3.5"
          aria-label="Calendario de lunes a domingo de esta semana"
        >
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Semana día a día
            </h3>
            <span className="text-[10px] text-muted-foreground">Lunes a domingo</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {weekDaysList.map((day) => {
              const d = new Date(`${day}T12:00:00`);
              const dayRuns = weekSessions.filter((s) => s.date === day);
              const dayExtras = weekCross.filter((c) => c.date === day);
              const isToday = day === today;
              const allRunsDone =
                dayRuns.length > 0 && dayRuns.every((s) => results[s.id]?.completed);

              return (
                <div
                  key={day}
                  className={`flex flex-col items-center rounded-md border p-2 text-center ${
                    isToday
                      ? "border-primary bg-primary/10"
                      : allRunsDone
                        ? "border-[var(--success)]/45 bg-background/70"
                        : "border-border/70 bg-background/40"
                  }`}
                >
                  <span className="text-[9px] uppercase text-muted-foreground">
                    {d.toLocaleDateString("es", { weekday: "short" })}
                  </span>
                  <span
                    className={`mt-0.5 text-xs font-bold ${
                      isToday ? "text-primary" : "text-foreground"
                    }`}
                  >
                    {d.getDate()}
                  </span>
                  <div className="mt-1.5 flex min-h-4 items-center gap-1">
                    {dayRuns.map((run) => {
                      const done = Boolean(results[run.id]?.completed);
                      return (
                        <span
                          key={run.id}
                          title={`${run.type} · ${num(run.km)} km`}
                          className={`inline-block size-2 rounded-full ${
                            done
                              ? "bg-[var(--success)]"
                              : day < today
                                ? "bg-muted-foreground/50"
                                : "bg-primary"
                          }`}
                        />
                      );
                    })}
                    {dayExtras.map((extra) => (
                      <span
                        key={extra.id}
                        title={extra.type}
                        className="inline-block size-2 rounded-xs bg-[var(--cross-bike)]"
                      />
                    ))}
                    {dayRuns.length === 0 && dayExtras.length === 0 && (
                      <span className="text-[9px] text-muted-foreground/60">—</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mt-4 space-y-2.5" aria-label="Entrenamientos de esta semana">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Sesiones de carrera
            </h3>
            <span className="text-[11px] text-muted-foreground">
              {weekSessions.length} {weekSessions.length === 1 ? "sesión" : "sesiones"}
            </span>
          </div>

          <div className="space-y-2">
            {weekSessions.map((s) => {
              const r = results[s.id];
              const complete = Boolean(r?.completed);
              const breakdown = sessionBreakdown(s, {
                totalWeeks,
                weekLabels: weekLabelsMap,
                thresholdHr,
                targetSeconds,
                milestones: milestonesList,
                modality,
                elevationGain,
                carbsPerGel,
                carbsPerHourTarget,
                respectSessionGels: Boolean(planOverrides[s.id]),
              });
              const dateLabel = new Date(`${s.date}T12:00:00`).toLocaleDateString("es", {
                weekday: "long",
                day: "numeric",
                month: "short",
              });

              return (
                <div
                  key={s.id}
                  className={`rounded-md border p-3.5 ${
                    complete
                      ? "border-[var(--success)]/45 bg-background/70"
                      : s.date === today
                        ? "border-primary/60 bg-background/75"
                        : "border-border bg-background/45"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-[10px]">
                        <span className="font-semibold capitalize text-muted-foreground">
                          {dateLabel}
                        </span>
                        {complete && activityDetails[s.id]?.startTime && (
                          <span className="inline-flex items-center gap-1 font-medium text-muted-foreground">
                            <Clock className="size-3 text-primary" />
                            {activityDetails[s.id]?.startTime}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 font-semibold text-foreground">
                          {s.type === "Carrera Grupo" || s.type === "10K" ? (
                            <Zap className="size-2.5 text-[var(--zone-1)]" />
                          ) : s.type === "Tirada Larga" ||
                            s.type === "Maratón" ||
                            s.type === "Trail" ||
                            s.type === "Media" ? (
                            <Mountain className="size-2.5 text-[var(--zone-3)]" />
                          ) : (
                            <Footprints className="size-2.5 text-[var(--zone-2)]" />
                          )}
                          {s.type}
                        </span>
                        {complete ? (
                          <span className="inline-flex items-center gap-1 font-semibold text-[var(--success)]">
                            <CheckCircle2 className="size-3" />
                            Completada
                          </span>
                        ) : s.date === today ? (
                          <span className="font-bold text-primary">HOY</span>
                        ) : (
                          <span className="text-muted-foreground">
                            {s.date < today ? "Sin registrar" : "Pendiente"}
                          </span>
                        )}
                      </div>
                      <div className="text-sm font-semibold text-foreground">{s.goal}</div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {complete && r && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => {
                            onOpenChange(false);
                            onInspectSession(s, r);
                          }}
                        >
                          Detalle
                        </Button>
                      )}
                      {!complete && !s.extra && onInspectPlanSession && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 px-2.5 text-[11px]"
                          onClick={() => {
                            onOpenChange(false);
                            onInspectPlanSession(s);
                          }}
                        >
                          Ver / editar plan
                        </Button>
                      )}
                      <Button
                        variant={complete ? "ghost" : "outline"}
                        size="sm"
                        className="h-7 px-2.5 text-[11px]"
                        onClick={() => {
                          onOpenChange(false);
                          onEditSession(s);
                        }}
                      >
                        <Pencil className="size-3" />
                        {complete ? "Editar" : "Registrar"}
                      </Button>
                    </div>
                  </div>

                  {complete && r ? (
                    <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border/60 pt-2.5 text-xs sm:grid-cols-4">
                      <div>
                        <span className="text-[9px] text-muted-foreground">Distancia</span>
                        <div className="font-bold text-foreground">
                          {num(r.km, 2)} km{" "}
                          {!s.extra && (
                            <small className="font-normal text-muted-foreground">
                              / {num(s.km)}
                            </small>
                          )}
                        </div>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground">Tiempo</span>
                        <div className="font-bold text-foreground">
                          {r.seconds ? duration(r.seconds) : "—"}
                        </div>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground">Ritmo</span>
                        <div className="font-bold text-foreground">{pace(r.km, r.seconds)} /km</div>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground">Pulsaciones</span>
                        <div
                          className={`font-bold ${
                            r.hr
                              ? `zone-text-${zone(r.hr, r.thresholdHr ?? thresholdHr)}`
                              : "text-foreground"
                          }`}
                        >
                          {r.hr ? `${r.hr} ppm` : "—"}
                        </div>
                      </div>
                    </div>
                  ) : s.specialRace ? (
                    typeof s.elevationGain === "number" &&
                    s.elevationGain > 0 && (
                      <div className="mt-2.5 flex items-center gap-1.5 border-t border-border/60 pt-2.5 text-xs font-semibold text-foreground">
                        <Mountain className="size-3.5 text-primary" />
                        <span>Desnivel: +{s.elevationGain} m</span>
                      </div>
                    )
                  ) : (
                    <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border/60 pt-2.5 text-[11px] sm:grid-cols-4">
                      <div>
                        <span className="text-[9px] text-muted-foreground">Distancia</span>
                        <div className="font-semibold text-foreground">{num(s.km)} km</div>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground">Zona</span>
                        <div className="font-semibold text-foreground">{breakdown.targetZone}</div>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground">Ritmo previsto</span>
                        <div className="font-semibold text-foreground">{breakdown.targetPace}</div>
                      </div>
                      <div>
                        <span className="text-[9px] text-muted-foreground">Duración aprox.</span>
                        <div className="font-semibold text-foreground">
                          {breakdown.estimatedTime}
                        </div>
                      </div>
                      <div className="col-span-2 sm:col-span-4 border-t border-border/40 pt-1.5 text-[10px] text-muted-foreground">
                        <span className="font-semibold text-foreground">
                          {breakdown.nutrition.needsGels ? "Nutrición: " : "Hidratación: "}
                        </span>
                        <span>{breakdown.hydration}</span>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {weekCross.length > 0 && (
          <section className="mt-4 space-y-2" aria-label="Entrenamiento cruzado esta semana">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Entrenamiento cruzado y extras
            </h3>
            <div className="space-y-1.5">
              {weekCross.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background/45 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    {entry.category === "gym" ? (
                      <Dumbbell className="size-3.5 text-[var(--cross-gym)]" />
                    ) : entry.category === "bike" ? (
                      <Bike className="size-3.5 text-[var(--cross-bike)]" />
                    ) : (
                      <Activity className="size-3.5 text-[var(--zone-3)]" />
                    )}
                    <span className="font-semibold text-foreground">{entry.type}</span>
                    <span className="text-[11px] capitalize text-muted-foreground">
                      {new Date(`${entry.date}T12:00:00`).toLocaleDateString("es", {
                        weekday: "short",
                        day: "numeric",
                        month: "short",
                      })}
                      {activityDetails[entry.id]?.startTime
                        ? ` · ${activityDetails[entry.id]?.startTime}`
                        : ""}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
                    <span>{duration(entry.seconds)}</span>
                    {entry.km > 0 && <span>{num(entry.km)} km</span>}
                    {entry.hr > 0 && <span>{entry.hr} ppm</span>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <div className="mt-4 flex justify-end">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onOpenChange(false);
              onGoToWeek(actualWeek);
            }}
          >
            <CalendarDays />
            Ir a la semana {actualWeek} en el plan
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
