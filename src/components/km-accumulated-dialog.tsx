import { useState } from "react";
import { CalendarDays, Footprints, Mountain, Timer, TrendingUp, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  duration,
  pace,
  SESSION_TYPES,
  weekLabels,
  type Results,
  type Session,
  type SessionType,
} from "@/lib/training";

const num = (value: number, digits = 1) =>
  value.toLocaleString("es", { maximumFractionDigits: digits });

interface PhaseSpec {
  id: string;
  label: string;
  rangeLabel: string;
  startWeek: number;
  endWeek: number;
}

function buildPlanPhases(totalWeeks: number): PhaseSpec[] {
  if (totalWeeks === 21) {
    return [
      { id: "base", label: "Base aeróbica", rangeLabel: "S1–S6", startWeek: 1, endWeek: 6 },
      {
        id: "build",
        label: "Construcción y Pico",
        rangeLabel: "S7–S14",
        startWeek: 7,
        endWeek: 14,
      },
      { id: "peak", label: "Consolidación", rangeLabel: "S15–S17", startWeek: 15, endWeek: 17 },
      {
        id: "taper",
        label: "Tapering y Maratón",
        rangeLabel: "S18–S21",
        startWeek: 18,
        endWeek: 21,
      },
    ];
  }
  const taperStart = Math.max(2, totalWeeks - 3);
  const baseEnd = Math.max(1, Math.round(totalWeeks * 0.3));
  const buildEnd = Math.max(baseEnd + 1, taperStart - 2);
  const consStart = Math.min(taperStart - 1, buildEnd + 1);
  return [
    {
      id: "base",
      label: "Base aeróbica",
      rangeLabel: `S1–S${baseEnd}`,
      startWeek: 1,
      endWeek: baseEnd,
    },
    {
      id: "build",
      label: "Construcción y Pico",
      rangeLabel: `S${baseEnd + 1}–S${buildEnd}`,
      startWeek: baseEnd + 1,
      endWeek: buildEnd,
    },
    {
      id: "peak",
      label: "Consolidación",
      rangeLabel: `S${consStart}–S${taperStart - 1}`,
      startWeek: consStart,
      endWeek: Math.max(consStart, taperStart - 1),
    },
    {
      id: "taper",
      label: "Tapering y Maratón",
      rangeLabel: `S${taperStart}–S${totalWeeks}`,
      startWeek: taperStart,
      endWeek: totalWeeks,
    },
  ];
}

const TYPE_META: Record<SessionType, { colorVar: string }> = {
  "Carrera Grupo": { colorVar: "var(--zone-1)" },
  "Carrera Suave": { colorVar: "var(--zone-2)" },
  "Tirada Larga": { colorVar: "var(--zone-3)" },
  Activación: { colorVar: "var(--primary)" },
  Maratón: { colorVar: "var(--zone-4)" },
  Trail: { colorVar: "var(--zone-3)" },
  "10K": { colorVar: "var(--zone-5)" },
  Media: { colorVar: "var(--zone-4)" },
};

export function AccumulatedKmDialog({
  open,
  onOpenChange,
  actualWeek,
  sessions,
  results,
  onGoToWeek,
  totalWeeks = 21,
  weekLabelsMap = weekLabels,
  raceTitle = "el Maratón de Madrid",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  actualWeek: number;
  sessions: Session[];
  results: Results;
  onGoToWeek: (week: number) => void;
  totalWeeks?: number;
  weekLabelsMap?: Record<number, string>;
  raceTitle?: string;
}) {
  const completed = sessions.filter((s) => results[s.id]?.completed);
  const totalKm = completed.reduce((acc, s) => acc + (results[s.id]?.km ?? 0), 0);
  const totalPlannedKm = sessions.reduce((acc, s) => acc + s.km, 0);
  const extraKm = completed
    .filter((s) => s.extra)
    .reduce((acc, s) => acc + (results[s.id]?.km ?? 0), 0);
  const remainingKm = Math.max(0, totalPlannedKm - totalKm);
  const globalPct = totalPlannedKm > 0 ? (totalKm / totalPlannedKm) * 100 : 0;

  const totalSeconds = completed.reduce((acc, s) => acc + (results[s.id]?.seconds ?? 0), 0);
  const avgPace = totalKm > 0 && totalSeconds > 0 ? pace(totalKm, totalSeconds) : "—";

  const [hoveredWeek, setHoveredWeek] = useState<number | null>(null);

  const weeklyBars = Array.from({ length: totalWeeks }, (_, idx) => {
    const week = idx + 1;
    const weekSessions = sessions.filter((s) => s.week === week);
    const plannedKm = weekSessions.reduce((acc, s) => acc + s.km, 0);
    const doneSessions = weekSessions.filter((s) => results[s.id]?.completed);
    const doneKm = doneSessions.reduce((acc, s) => acc + (results[s.id]?.km ?? 0), 0);
    const pct = plannedKm > 0 ? Math.round((doneKm / plannedKm) * 100) : 0;
    return {
      week,
      plannedKm,
      doneKm,
      doneCount: doneSessions.length,
      totalCount: weekSessions.length,
      pct,
      label: weekLabelsMap[week] ?? "",
    };
  });
  const hoveredBar = hoveredWeek ? (weeklyBars.find((b) => b.week === hoveredWeek) ?? null) : null;
  const maxWeekKm = Math.max(1, ...weeklyBars.map((b) => Math.max(b.plannedKm, b.doneKm)));
  const peakWeekBar =
    weeklyBars.find((b) => b.label === "Pico") ??
    weeklyBars
      .slice(0, Math.max(1, totalWeeks - 1))
      .reduce((best, b) => (b.plannedKm > best.plannedKm ? b : best), weeklyBars[0]!);
  const PLAN_PHASES = buildPlanPhases(totalWeeks);

  const phaseBreakdown = PLAN_PHASES.map((phase) => {
    const phaseSessions = sessions.filter(
      (s) => s.week >= phase.startWeek && s.week <= phase.endWeek,
    );
    const phaseCompleted = phaseSessions.filter((s) => results[s.id]?.completed);
    const plannedKm = phaseSessions.reduce((acc, s) => acc + s.km, 0);
    const doneKm = phaseCompleted.reduce((acc, s) => acc + (results[s.id]?.km ?? 0), 0);
    const doneSeconds = phaseCompleted.reduce((acc, s) => acc + (results[s.id]?.seconds ?? 0), 0);
    const pct = plannedKm > 0 ? Math.min(100, Math.round((doneKm / plannedKm) * 100)) : 0;
    return {
      ...phase,
      plannedKm,
      doneKm,
      doneCount: phaseCompleted.length,
      totalCount: phaseSessions.length,
      pct,
      avgPace: doneKm > 0 && doneSeconds > 0 ? pace(doneKm, doneSeconds) : "",
    };
  });

  const typeBreakdown = SESSION_TYPES.map((type) => {
    const typeSessions = sessions.filter((s) => s.type === type);
    const typeCompleted = typeSessions.filter((s) => results[s.id]?.completed);
    const plannedKm = typeSessions.reduce((acc, s) => acc + s.km, 0);
    const doneKm = typeCompleted.reduce((acc, s) => acc + (results[s.id]?.km ?? 0), 0);
    return {
      type,
      colorVar: TYPE_META[type].colorVar,
      plannedKm,
      doneKm,
      doneCount: typeCompleted.length,
      totalCount: typeSessions.length,
      pct: plannedKm > 0 ? Math.min(100, Math.round((doneKm / plannedKm) * 100)) : 0,
    };
  }).filter((item) => item.totalCount > 0 || item.doneCount > 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto border-border bg-card p-6 text-foreground">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold uppercase tracking-[1.2px]">
            <span className="inline-flex items-center gap-1.5 rounded bg-primary/15 px-2 py-0.5 text-primary">
              <Footprints className="size-3" />
              KILÓMETROS ACUMULADOS
            </span>
            <span className="rounded border border-border bg-secondary/50 px-2 py-0.5 text-muted-foreground">
              {completed.length} / {sessions.length} SESIONES
            </span>
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
            Progreso total de la preparación
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {totalKm > 0
              ? `Llevas ${num(totalKm)} km de los ${num(totalPlannedKm)} km planificados (${num(globalPct)}%). Pulsa cualquier semana del gráfico para abrirla en el plan.`
              : `Tienes ${num(totalPlannedKm)} km repartidos en ${totalWeeks} semanas hasta ${raceTitle}.`}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Kilómetros completados</span>
              <Footprints className="size-3.5 text-primary" />
            </div>
            <div className="mt-1 text-xl font-bold text-foreground">
              {num(totalKm)}{" "}
              <small className="text-xs font-normal text-muted-foreground">
                / {num(totalPlannedKm)} km
              </small>
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {extraKm > 0
                ? `Incluye +${num(extraKm)} km fuera del plan`
                : remainingKm > 0
                  ? `Faltan ${num(remainingKm)} km hasta meta`
                  : "Objetivo total completado"}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Tiempo acumulado</span>
              <Timer className="size-3.5 text-primary" />
            </div>
            <div className="mt-1 text-xl font-bold text-foreground">
              {totalSeconds > 0 ? duration(totalSeconds) : "—:—:—"}
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {avgPace !== "—" ? `Ritmo medio global: ${avgPace} /km` : "Sin tiempo registrado"}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Progreso global del plan</span>
              <TrendingUp className="size-3.5 text-primary" />
            </div>
            <div
              className={`mt-1 text-xl font-bold ${
                globalPct >= 100 ? "text-[var(--success)]" : "text-primary"
              }`}
            >
              {num(globalPct)}%
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {num(totalKm)} de {num(totalPlannedKm)} km totales
            </div>
          </div>
        </div>

        <section
          className="mt-4 rounded-md border border-border bg-background/50 p-4"
          aria-label={`Volumen semanal de las ${totalWeeks} semanas`}
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Mapa de las {totalWeeks} semanas
            </h3>
            <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <i className="inline-block size-2 rounded-xs bg-secondary" />
                Planificado
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="inline-block size-2 rounded-xs bg-primary" />
                Realizado
              </span>
              <span className="inline-flex items-center gap-1">
                <i className="inline-block size-2 rounded-xs bg-[var(--success)]" />
                Completado
              </span>
            </div>
          </div>

          <div
            className="mb-2 flex min-h-8 flex-wrap items-center justify-between gap-2 rounded border border-border/70 bg-card/80 px-2.5 py-1.5 text-[11px]"
            data-testid="week-bar-readout"
          >
            {hoveredBar ? (
              <>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-foreground">Semana {hoveredBar.week}</span>
                  {hoveredBar.label && (
                    <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary">
                      {hoveredBar.label}
                    </span>
                  )}
                  <span className="text-muted-foreground">
                    · {hoveredBar.doneCount}/{hoveredBar.totalCount} sesiones
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-3 tabular-nums">
                  <span>
                    Conseguidos:{" "}
                    <strong className="text-primary">{num(hoveredBar.doneKm)} km</strong>
                  </span>
                  <span>
                    Objetivo:{" "}
                    <strong className="text-foreground">{num(hoveredBar.plannedKm)} km</strong>
                  </span>
                  <span className="text-muted-foreground">({hoveredBar.pct}%)</span>
                </div>
              </>
            ) : (
              <>
                <span className="text-muted-foreground">
                  Pasa el ratón por una semana para ver sus km objetivo y conseguidos
                </span>
                <span className="text-[10px] text-muted-foreground">Pincha para abrirla</span>
              </>
            )}
          </div>

          <div
            className="relative grid h-28 items-end gap-1 pt-6"
            style={{ gridTemplateColumns: `repeat(${totalWeeks}, minmax(0, 1fr))` }}
            onMouseLeave={() => setHoveredWeek(null)}
          >
            {weeklyBars.map((b) => {
              const plannedHeight = Math.max(8, Math.round((b.plannedKm / maxWeekKm) * 100));
              const doneHeight =
                b.doneKm > 0
                  ? Math.max(6, Math.min(100, Math.round((b.doneKm / maxWeekKm) * 100)))
                  : 0;
              const goalMet = b.plannedKm > 0 && b.doneKm >= b.plannedKm - 0.1;
              const isCurrent = b.week === actualWeek;
              const isHovered = hoveredWeek === b.week;
              const tooltipAlign =
                b.week <= 3
                  ? "left-0"
                  : b.week >= totalWeeks - 2
                    ? "right-0"
                    : "left-1/2 -translate-x-1/2";

              return (
                <button
                  key={b.week}
                  type="button"
                  onMouseEnter={() => setHoveredWeek(b.week)}
                  onFocus={() => setHoveredWeek(b.week)}
                  onBlur={() => setHoveredWeek((prev) => (prev === b.week ? null : prev))}
                  onClick={() => {
                    onOpenChange(false);
                    onGoToWeek(b.week);
                  }}
                  title={`Semana ${b.week}: ${num(b.doneKm)} / ${num(b.plannedKm)} km`}
                  aria-label={`Semana ${b.week}: ${num(b.doneKm)} de ${num(b.plannedKm)} km`}
                  className={`group relative flex h-full cursor-pointer flex-col items-center justify-end rounded-xs px-0.5 transition-colors hover:bg-accent/40 ${
                    isCurrent ? "ring-1 ring-primary/70 ring-offset-1 ring-offset-background" : ""
                  }`}
                >
                  {isHovered && (
                    <span
                      className={`pointer-events-none absolute -top-6 z-20 whitespace-nowrap rounded border border-primary/50 bg-card px-1.5 py-0.5 text-[10px] font-semibold text-foreground shadow-md ${tooltipAlign}`}
                    >
                      S{b.week}: <b className="text-primary">{num(b.doneKm)}</b> /{" "}
                      {num(b.plannedKm)} km
                    </span>
                  )}
                  <div className="relative flex h-full w-full items-end justify-center">
                    <div
                      className="w-full rounded-t-xs bg-secondary/90"
                      style={{ height: `${plannedHeight}%` }}
                    />
                    {doneHeight > 0 && (
                      <div
                        className={`absolute inset-x-0 bottom-0 rounded-t-xs transition-all ${
                          goalMet ? "bg-[var(--success)]" : "bg-primary"
                        }`}
                        style={{ height: `${doneHeight}%` }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[9px] text-muted-foreground">
            <span>S1</span>
            <span>S{Math.max(2, Math.round(totalWeeks / 3))}</span>
            <span>
              S{peakWeekBar?.week ?? totalWeeks - 4} · Pico {num(peakWeekBar?.plannedKm ?? 0)} km
            </span>
            <span>S{totalWeeks} · Maratón</span>
          </div>
        </section>

        <section className="mt-4 space-y-2" aria-label="Desglose por bloques de preparación">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Bloques de la temporada
            </h3>
            <span className="text-[11px] text-muted-foreground">4 fases</span>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {phaseBreakdown.map((phase) => (
              <div
                key={phase.id}
                className="rounded-md border border-border bg-background/45 p-3 transition-colors hover:border-primary/45"
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary">
                      {phase.rangeLabel}
                    </span>
                    <div className="text-xs font-semibold text-foreground">{phase.label}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-xs font-bold tabular-nums text-foreground">
                      {num(phase.doneKm)}{" "}
                      <span className="font-normal text-muted-foreground">
                        / {num(phase.plannedKm)} km
                      </span>
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      {phase.doneCount}/{phase.totalCount} sesiones
                      {phase.avgPace ? ` · ${phase.avgPace}/km` : ""}
                    </div>
                  </div>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${phase.pct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-4 space-y-2" aria-label="Kilómetros por tipo de entrenamiento">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
            Por tipo de entrenamiento
          </h3>
          <div className="space-y-1.5 rounded-md border border-border bg-background/45 p-3">
            {typeBreakdown.map((item) => (
              <div key={item.type} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                    {item.type === "Carrera Grupo" || item.type === "10K" ? (
                      <Zap className="size-3" style={{ color: item.colorVar }} />
                    ) : item.type === "Tirada Larga" ||
                      item.type === "Maratón" ||
                      item.type === "Trail" ||
                      item.type === "Media" ? (
                      <Mountain className="size-3" style={{ color: item.colorVar }} />
                    ) : (
                      <Footprints className="size-3" style={{ color: item.colorVar }} />
                    )}
                    {item.type}
                  </span>
                  <span className="tabular-nums text-muted-foreground">
                    <b className="font-semibold text-foreground">{num(item.doneKm)}</b> /{" "}
                    {num(item.plannedKm)} km · {item.doneCount}/{item.totalCount}
                  </span>
                </div>
                <div className="h-1 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${item.pct}%`, backgroundColor: item.colorVar }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>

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
            Ver semana {actualWeek} en el plan
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
