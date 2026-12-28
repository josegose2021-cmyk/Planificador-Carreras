import { useEffect, useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  Flag,
  Footprints,
  Heart,
  Mountain,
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
  currentMilestone,
  currentWeek,
  duration,
  milestones,
  pace,
  START,
  THRESHOLD,
  zone,
  type ActivityDetails,
  type MilestoneSpec,
  type Result,
  type Results,
  type Session,
} from "@/lib/training";

const num = (value: number, digits = 1) =>
  value.toLocaleString("es", { maximumFractionDigits: digits });

export interface MilestoneEntry {
  date: string;
  name: string;
  week: number;
  daysDiff: number;
  isCurrent: boolean;
  isPast: boolean;
  session: Session | null;
  result: Result | undefined;
}

export function resolveMilestoneEntries(
  today: string,
  sessions: Session[],
  results: Results,
  list: readonly MilestoneSpec[] = milestones,
  startDate = START,
  totalWeeks = 21,
): MilestoneEntry[] {
  const active = currentMilestone(today, list);
  return list.map((m) => {
    const week = currentWeek(m.date, startDate, totalWeeks);
    const exact = sessions.find((s) => s.date === m.date);
    const fallback =
      exact ??
      sessions.find(
        (s) =>
          s.week === week &&
          (s.type === "Maratón" ||
            s.type === "Media" ||
            s.type === "Trail" ||
            s.type === "10K" ||
            s.type === "Tirada Larga"),
      ) ??
      null;
    const result = fallback ? results[fallback.id] : undefined;
    const daysDiff = Math.round((Date.parse(m.date) - Date.parse(today)) / 86400000);
    return {
      date: m.date,
      name: m.name,
      week,
      daysDiff,
      isCurrent: active?.date === m.date,
      isPast: daysDiff < 0,
      session: fallback,
      result,
    };
  });
}

function countdownLabel(daysDiff: number, completed: boolean) {
  if (completed) return "Completado";
  if (daysDiff > 1) return `Faltan ${daysDiff} días`;
  if (daysDiff === 1) return "Mañana";
  if (daysDiff === 0) return "Hoy";
  if (daysDiff === -1) return "Ayer";
  return "Pasado";
}

export function MilestonesDialog({
  open,
  onOpenChange,
  today,
  sessions,
  results,
  activityDetails,
  onInspectSession,
  onGoToWeek,
  milestonesList = milestones,
  startDate = START,
  totalWeeks = 21,
  thresholdHr = THRESHOLD,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
  sessions: Session[];
  results: Results;
  activityDetails: ActivityDetails;
  onInspectSession: (session: Session, result: Result) => void;
  onGoToWeek: (week: number) => void;
  milestonesList?: readonly MilestoneSpec[];
  startDate?: string;
  totalWeeks?: number;
  thresholdHr?: number;
}) {
  const entries = resolveMilestoneEntries(
    today,
    sessions,
    results,
    milestonesList,
    startDate,
    totalWeeks,
  );
  const defaultDate = entries.find((e) => e.isCurrent)?.date ?? entries[0]?.date ?? null;
  const [expandedDate, setExpandedDate] = useState<string | null>(defaultDate);

  useEffect(() => {
    if (open) {
      setExpandedDate(
        currentMilestone(today, milestonesList)?.date ?? milestonesList[0]?.date ?? null,
      );
    }
  }, [open, today, milestonesList]);

  const completedCount = entries.filter((e) => e.result?.completed).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto border-border bg-card p-6 text-foreground">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold tracking-[1.2px] uppercase">
            <span className="inline-flex items-center gap-1.5 rounded bg-primary/15 px-2 py-0.5 text-primary">
              <Flag className="size-3" />
              HITOS DEL PLAN
            </span>
            <span className="rounded border border-border bg-secondary/50 px-2 py-0.5 text-muted-foreground">
              {completedCount} / {entries.length} COMPLETADOS
            </span>
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
            Todos los hitos de la preparación
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Pulsa sobre cualquier hito para desplegar el entrenamiento específico, sus objetivos y
            los registros reales si ya lo has completado.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-2.5">
          {entries.map((entry) => {
            const expanded = expandedDate === entry.date;
            const session = entry.session;
            const result = entry.result;
            const detail = session ? activityDetails[session.id] : undefined;
            const completed = Boolean(result?.completed);
            const zones = detail?.zones?.length ? detail.zones : (result?.zones ?? []);
            const zoneSum = zones.reduce((acc, v) => acc + v, 0);
            const formattedDate = new Date(`${entry.date}T12:00:00`).toLocaleDateString("es", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
            });

            return (
              <div
                key={entry.date}
                className={`overflow-hidden rounded-md border transition-colors ${
                  entry.isCurrent
                    ? "border-primary/60 bg-background/80"
                    : completed
                      ? "border-[var(--success)]/45 bg-background/60"
                      : "border-border bg-background/45"
                }`}
              >
                <button
                  type="button"
                  aria-expanded={expanded}
                  className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition-colors hover:bg-accent/35"
                  onClick={() => setExpandedDate(expanded ? null : entry.date)}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-foreground">{entry.name}</span>
                      {entry.isCurrent && (
                        <span className="rounded bg-primary/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">
                          Próximo
                        </span>
                      )}
                      {completed && (
                        <span className="rounded bg-[var(--success)]/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[var(--success)]">
                          Completado
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
                      <span className="capitalize">{formattedDate}</span>
                      <span>Semana {entry.week}</span>
                      {session &&
                        (session.specialRace && session.elevationGain ? (
                          <span>+{session.elevationGain} m desnivel</span>
                        ) : (
                          <span>{num(session.km)} km objetivo</span>
                        ))}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2.5">
                    <span
                      className={`text-[11px] font-semibold ${
                        completed
                          ? "text-[var(--success)]"
                          : entry.isCurrent
                            ? "text-primary"
                            : "text-muted-foreground"
                      }`}
                    >
                      {countdownLabel(entry.daysDiff, completed)}
                    </span>
                    <ChevronDown
                      className={`size-4 text-muted-foreground transition-transform ${
                        expanded ? "rotate-180 text-primary" : ""
                      }`}
                    />
                  </div>
                </button>

                {expanded && (
                  <div className="border-t border-border/80 bg-card/50 p-4">
                    {session ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-semibold uppercase tracking-wider text-primary">
                              {session.type} · Semana {session.week}
                            </div>
                            <div className="mt-0.5 text-sm font-medium text-foreground">
                              {session.goal}
                            </div>
                            {session.date !== entry.date && (
                              <div className="mt-1 text-[11px] text-muted-foreground">
                                Sesión en el plan el{" "}
                                {new Date(`${session.date}T12:00:00`).toLocaleDateString("es", {
                                  weekday: "long",
                                  day: "numeric",
                                  month: "short",
                                })}
                              </div>
                            )}
                          </div>
                          {session.gels > 0 && (
                            <span className="inline-flex items-center gap-1 rounded border border-border bg-background/70 px-2 py-1 text-[11px] text-muted-foreground">
                              <Zap className="size-3 text-primary" />
                              {session.gels} {session.gels === 1 ? "gel" : "geles"}
                            </span>
                          )}
                        </div>

                        {completed && result ? (
                          <div className="space-y-2.5 rounded-md border border-border bg-background/70 p-3">
                            <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                              <span>Resultado registrado ({result.source})</span>
                              {detail?.startTime && <span>Inicio: {detail.startTime}</span>}
                            </div>
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                              <div>
                                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                  <Footprints className="size-3 text-primary" />
                                  Distancia
                                </div>
                                <div className="mt-0.5 text-sm font-bold">
                                  {num(result.km, 2)} km
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                  <Timer className="size-3 text-primary" />
                                  Tiempo
                                </div>
                                <div className="mt-0.5 text-sm font-bold">
                                  {result.seconds ? duration(result.seconds) : "—"}
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                  <TrendingUp className="size-3 text-primary" />
                                  Ritmo
                                </div>
                                <div className="mt-0.5 text-sm font-bold">
                                  {pace(result.km, result.seconds)} /km
                                </div>
                              </div>
                              <div>
                                <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                                  <Heart className="size-3 !text-red-500" />
                                  Pulsaciones
                                </div>
                                <div
                                  className={`mt-0.5 text-sm font-bold ${
                                    result.hr
                                      ? `zone-text-${zone(result.hr, result.thresholdHr ?? thresholdHr)}`
                                      : ""
                                  }`}
                                >
                                  {result.hr ? `${result.hr} ppm` : "—"}
                                </div>
                              </div>
                            </div>

                            {detail && (detail.elevationGain > 0 || detail.maxHr > 0) && (
                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border/60 pt-2 text-[11px] text-muted-foreground">
                                {detail.elevationGain > 0 && (
                                  <span className="inline-flex items-center gap-1">
                                    <Mountain className="size-3 text-primary" />+
                                    {detail.elevationGain} m desnivel
                                  </span>
                                )}
                                {detail.maxHr > 0 && <span>Máxima: {detail.maxHr} ppm</span>}
                                {result.cadence > 0 && <span>Cadencia: {result.cadence} ppm</span>}
                              </div>
                            )}

                            {zoneSum > 0 && (
                              <div className="zone-bar !my-1">
                                {Array.from({ length: 5 }, (_, i) => (
                                  <progress
                                    key={i}
                                    className={`zone-segment zone-${i + 1}`}
                                    value={1}
                                    max={1}
                                    style={{ flexGrow: zones[i] ?? 0 }}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        ) : session.specialRace ? (
                          <div className="grid grid-cols-2 gap-2.5 rounded-md border border-border/70 bg-background/40 p-3 sm:grid-cols-3">
                            {typeof session.elevationGain === "number" &&
                              session.elevationGain > 0 && (
                                <div>
                                  <div className="text-[10px] text-muted-foreground">Desnivel</div>
                                  <div className="mt-0.5 text-sm font-semibold">
                                    +{session.elevationGain} m
                                  </div>
                                </div>
                              )}
                            <div>
                              <div className="text-[10px] text-muted-foreground">Tipo</div>
                              <div className="mt-0.5 text-sm font-semibold">{session.type}</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-muted-foreground">Estado</div>
                              <div className="mt-0.5 text-sm font-semibold text-muted-foreground">
                                {entry.isPast ? "Sin registro" : "Pendiente"}
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-2 gap-2.5 rounded-md border border-border/70 bg-background/40 p-3 sm:grid-cols-3">
                            <div>
                              <div className="text-[10px] text-muted-foreground">
                                Distancia prevista
                              </div>
                              <div className="mt-0.5 text-sm font-semibold">
                                {num(session.km)} km
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-muted-foreground">Tipo</div>
                              <div className="mt-0.5 text-sm font-semibold">{session.type}</div>
                            </div>
                            <div>
                              <div className="text-[10px] text-muted-foreground">Estado</div>
                              <div className="mt-0.5 text-sm font-semibold text-muted-foreground">
                                {entry.isPast ? "Sin registro" : "Pendiente"}
                              </div>
                            </div>
                          </div>
                        )}

                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              onOpenChange(false);
                              onGoToWeek(session.week);
                            }}
                          >
                            <CalendarDays />
                            Ir a la semana {session.week}
                          </Button>
                          {completed && result && (
                            <Button
                              size="sm"
                              onClick={() => {
                                onOpenChange(false);
                                onInspectSession(session, result);
                              }}
                            >
                              Detalle completo
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="text-xs text-muted-foreground">
                        Este hito no tiene una sesión vinculada en el calendario.
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
