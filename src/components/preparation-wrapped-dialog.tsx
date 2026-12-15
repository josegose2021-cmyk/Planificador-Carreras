import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Award,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Flame,
  Footprints,
  LoaderCircle,
  Mountain,
  Trophy,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { downloadNodeAsPng } from "@/lib/share-image";
import { computeShoeKilometers, type Shoe } from "@/lib/shoes";
import {
  computePreparationWrappedSummary,
  type ActivityDetails,
  type CrossTraining,
  type GarminRunTypeOverrides,
  type Results,
  type Session,
  type SessionPlanOverrides,
} from "@/lib/training";

const SLIDE_TITLES = ["Portada y Volumen", "Tus Hitos Máximos", "Poster Finisher"] as const;

const num = (value: number, digits = 1) =>
  value.toLocaleString("es", { maximumFractionDigits: digits });

function formatHoursMinutes(totalSeconds: number): string {
  if (totalSeconds <= 0) return "0h 00m";
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (hours === 0) return `${mins} min`;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

function formatDateEs(dateStr: string): string {
  if (!dateStr) return "";
  return new Date(`${dateStr}T12:00:00`).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function PreparationWrappedDialog({
  open,
  onOpenChange,
  runnerName,
  raceTitle,
  raceDate,
  targetTime,
  today,
  startDate,
  totalWeeks,
  sessions,
  results,
  crossTraining,
  activityDetails,
  shoes,
  shoeAssignments,
  garminRunTypes,
  joseMode,
  carbsPerGel,
  carbsPerHourTarget,
  planOverrides,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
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
  activityDetails: ActivityDetails;
  shoes: Shoe[];
  shoeAssignments: Record<string, string>;
  garminRunTypes: GarminRunTypeOverrides;
  joseMode: boolean;
  carbsPerGel: number;
  carbsPerHourTarget: number;
  planOverrides: SessionPlanOverrides;
}) {
  const [slide, setSlide] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const posterRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setSlide(0);
      setDownloadError("");
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        setSlide((s) => Math.min(SLIDE_TITLES.length - 1, s + 1));
      } else if (e.key === "ArrowLeft") {
        setSlide((s) => Math.max(0, s - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const shoeTotals = useMemo(() => {
    if (shoes.length === 0) return [];
    const kmMap = computeShoeKilometers(shoes, sessions, results, shoeAssignments, {
      joseMode,
      activityDetails,
      garminRunTypes,
    });
    return shoes.map((shoe) => {
      const planKm = kmMap.get(shoe.id) ?? 0;
      return {
        id: shoe.id,
        name: shoe.name,
        planKm,
        totalKm: shoe.initialKm + planKm,
      };
    });
  }, [shoes, sessions, results, shoeAssignments, joseMode, activityDetails, garminRunTypes]);

  const summary = useMemo(
    () =>
      computePreparationWrappedSummary({
        runnerName,
        raceTitle,
        raceDate,
        targetTime,
        today,
        startDate,
        totalWeeks,
        sessions,
        results,
        crossTraining,
        activityDetails,
        shoeTotals,
        carbsPerGel,
        carbsPerHourTarget,
        planOverrides,
      }),
    [
      runnerName,
      raceTitle,
      raceDate,
      targetTime,
      today,
      startDate,
      totalWeeks,
      sessions,
      results,
      crossTraining,
      activityDetails,
      shoeTotals,
      carbsPerGel,
      carbsPerHourTarget,
      planOverrides,
    ],
  );

  async function handleDownloadPoster() {
    if (!posterRef.current || downloading) return;
    setDownloading(true);
    setDownloadError("");
    try {
      const slug = summary.runnerName
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "");
      await downloadNodeAsPng(posterRef.current, `poster-finisher-${slug || "corredor"}.png`);
    } catch {
      setDownloadError("No se pudo generar la imagen PNG en este navegador.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="fixed left-0 top-0 flex h-[100dvh] w-screen max-w-none translate-x-0 translate-y-0 flex-col items-center justify-between overflow-y-auto rounded-none border-0 bg-[#080a0f]/95 p-4 text-foreground sm:p-6">
        <DialogTitle className="sr-only">
          Mi Wrapped de preparación · {summary.raceTitle}
        </DialogTitle>
        <DialogDescription className="sr-only">
          Presentación de 3 diapositivas con las estadísticas acumuladas de tu preparación.
        </DialogDescription>

        {/* Top Stories Progress Bars */}
        <div className="mx-auto mt-1 w-full max-w-[380px] shrink-0 pr-8">
          <div
            className="grid grid-cols-3 gap-1.5"
            role="tablist"
            aria-label="Diapositivas del Wrapped"
          >
            {SLIDE_TITLES.map((title, idx) => (
              <button
                key={title}
                type="button"
                role="tab"
                aria-selected={slide === idx}
                aria-label={`Slide ${idx + 1}: ${title}`}
                onClick={() => setSlide(idx)}
                className="group py-1.5 focus:outline-none"
              >
                <div
                  className="h-1 w-full rounded-full transition-colors"
                  style={{
                    backgroundColor: idx <= slide ? "#b9f227" : "rgba(255, 255, 255, 0.18)",
                  }}
                />
              </button>
            ))}
          </div>
          <div className="mt-1 flex items-center justify-between text-[10px] font-medium text-muted-foreground">
            <span>
              {slide + 1} / {SLIDE_TITLES.length} · {SLIDE_TITLES[slide]}
            </span>
            <span>{summary.raceTitle}</span>
          </div>
        </div>

        {/* Center Slide Stage */}
        <div className="my-3 flex w-full flex-1 items-center justify-center">
          {slide === 0 && (
            <section
              data-testid="wrapped-slide-1"
              className="relative flex min-h-[540px] w-full max-w-[360px] flex-col justify-between overflow-hidden rounded-lg border p-5"
              style={{
                backgroundColor: "#0e1015",
                borderColor: "#262b38",
                backgroundImage:
                  "radial-gradient(circle at 85% 12%, rgba(185, 242, 39, 0.18) 0%, rgba(14, 16, 21, 0) 52%)",
              }}
            >
              <div>
                <div className="flex items-center gap-2 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                  <Trophy className="size-3.5 text-primary" />
                  <span>
                    {summary.isRaceDayOrAfter
                      ? "Resumen Final de Preparación"
                      : `Resumen Acumulado · ${summary.totalWeeks} Semanas`}
                  </span>
                </div>

                <h2 className="mt-3 font-display text-[34px] leading-[1.05] font-bold tracking-tight text-foreground">
                  {summary.runnerName}
                </h2>
                <p className="mt-1 text-sm font-semibold text-primary">{summary.raceTitle}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {formatDateEs(summary.raceDate)} · Objetivo &lt; {summary.targetShort}
                </p>

                <div className="mt-4">
                  <div className="font-display text-[52px] leading-none font-bold tabular-nums text-primary">
                    {num(summary.totalRunKm)}
                    <span className="ml-1.5 text-xl font-semibold text-foreground">km</span>
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Kilómetros corriendo acumulados · Plan de {num(summary.totalPlannedKm)} km
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-2.5">
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-md border border-border bg-card/80 p-3">
                    <div className="text-[10px] text-muted-foreground">Semanas completadas</div>
                    <div className="mt-1 font-display text-2xl font-bold tabular-nums text-foreground">
                      {summary.completedWeeks}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">
                        / {summary.totalWeeks}
                      </span>
                    </div>
                  </div>
                  <div className="rounded-md border border-border bg-card/80 p-3">
                    <div className="text-[10px] text-muted-foreground">Cumplimiento del plan</div>
                    <div className="mt-1 flex items-baseline justify-between gap-1">
                      <span className="font-display text-2xl font-bold tabular-nums text-primary">
                        {summary.planCompliancePct}%
                      </span>
                      <span className="text-[10px] text-muted-foreground tabular-nums">
                        {summary.sessionCompliancePct}% ses.
                      </span>
                    </div>
                    <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{
                          width: `${Math.min(100, Math.max(0, summary.planCompliancePct))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-md border border-border bg-card/80 p-3">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="size-3.5 text-primary" />
                      Horas totales entrenando
                    </span>
                    <span className="tabular-nums">Carrera + Bici + Fuerza</span>
                  </div>
                  <div className="mt-1 font-display text-3xl font-bold tabular-nums text-foreground">
                    {formatHoursMinutes(summary.totalTrainingSeconds)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-muted-foreground tabular-nums">
                    {formatHoursMinutes(summary.totalRunSeconds)} corriendo ·{" "}
                    {formatHoursMinutes(summary.totalCrossSeconds)} cruzado
                  </div>
                </div>

                <div className="rounded-md border border-border bg-card/80 p-3">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Footprints className="size-3.5 text-primary" />
                      Total de sesiones realizadas
                    </span>
                  </div>
                  <div className="mt-1 font-display text-3xl font-bold tabular-nums text-foreground">
                    {summary.totalSessions}{" "}
                    <span className="text-sm font-normal text-muted-foreground">sesiones</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-muted-foreground tabular-nums">
                    <span>{summary.totalRunSessions} carreras</span>
                    <span>·</span>
                    <span>{summary.gymSessions} gimnasio</span>
                    <span>·</span>
                    <span>
                      {summary.bikeSessions} bici ({num(summary.bikeKm)} km)
                    </span>
                    {summary.otherCrossSessions > 0 && (
                      <>
                        <span>·</span>
                        <span>{summary.otherCrossSessions} otros</span>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {slide === 1 && (
            <section
              data-testid="wrapped-slide-2"
              className="relative flex min-h-[540px] w-full max-w-[360px] flex-col justify-between overflow-hidden rounded-lg border p-6"
              style={{
                backgroundColor: "#0e1015",
                borderColor: "#262b38",
                backgroundImage:
                  "radial-gradient(circle at 20% 18%, rgba(185, 242, 39, 0.14) 0%, rgba(14, 16, 21, 0) 50%)",
              }}
            >
              <div>
                <div className="flex items-center gap-2 text-[10px] font-semibold tracking-wider uppercase text-muted-foreground">
                  <Award className="size-3.5 text-primary" />
                  <span>Tus Hitos Máximos</span>
                </div>
                <h2 className="mt-3 font-display text-3xl font-bold text-foreground">
                  Los picos de tu preparación
                </h2>
              </div>

              <div className="space-y-3">
                <div className="rounded-md border border-border bg-card/80 p-4">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Mountain className="size-3.5 text-primary" />
                      Tirada más larga completada
                    </span>
                    {summary.longestRun && (
                      <span className="tabular-nums">{formatDateEs(summary.longestRun.date)}</span>
                    )}
                  </div>
                  <div className="mt-1.5 font-display text-4xl font-bold tabular-nums text-primary">
                    {summary.longestRun ? `${num(summary.longestRun.km)} km` : "—"}
                  </div>
                  <div className="mt-0.5 truncate text-[11px] text-muted-foreground">
                    {summary.longestRun?.goal ?? "Completa tu primera tirada para registrarla"}
                  </div>
                </div>

                <div className="rounded-md border border-border bg-card/80 p-4">
                  <div className="text-[11px] text-muted-foreground">Semana récord de volumen</div>
                  <div className="mt-1 flex items-baseline justify-between gap-2">
                    <span className="font-display text-4xl font-bold tabular-nums text-foreground">
                      {summary.peakVolumeWeek ? `${num(summary.peakVolumeWeek.km)} km` : "—"}
                    </span>
                    {summary.peakVolumeWeek && (
                      <span className="text-xs font-semibold text-primary tabular-nums">
                        Semana {summary.peakVolumeWeek.week} ·{" "}
                        {summary.peakVolumeWeek.sessionsCount} sesiones
                      </span>
                    )}
                  </div>
                </div>

                <div className="rounded-md border border-border bg-card/80 p-4">
                  <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1.5">
                      <Zap className="size-3.5 text-primary" />
                      Mejor racha de días seguidos entrenando
                    </span>
                  </div>
                  <div className="mt-1 font-display text-4xl font-bold tabular-nums text-foreground">
                    {summary.bestStreakDays}{" "}
                    <span className="text-base font-normal text-muted-foreground">
                      {summary.bestStreakDays === 1 ? "día" : "días"}
                    </span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {slide === 2 && (
            <div className="flex flex-col items-center gap-3">
              <div
                ref={posterRef}
                data-testid="finisher-poster"
                className="relative flex h-[640px] w-[360px] max-w-full flex-col justify-between overflow-hidden rounded-lg border p-6"
                style={{
                  backgroundColor: "#0e1015",
                  borderColor: "#262b38",
                  color: "#f2f4f7",
                  backgroundImage:
                    "radial-gradient(circle at 88% 10%, rgba(185, 242, 39, 0.16) 0%, rgba(14, 16, 21, 0) 50%)",
                }}
              >
                {/* Header */}
                <div>
                  <div
                    className="flex items-center justify-between text-[10px] font-semibold tracking-wider uppercase"
                    style={{ color: "#959cab" }}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Trophy className="size-3.5" style={{ color: "#b9f227" }} />
                      POSTER FINISHER
                    </span>
                    <span className="tabular-nums">{formatDateEs(summary.raceDate)}</span>
                  </div>

                  <div
                    className="mt-4 font-display text-[36px] leading-none font-bold tracking-tight"
                    style={{ color: "#f5f7fa" }}
                  >
                    {summary.runnerName}
                  </div>
                  <div className="mt-1.5 text-xs font-semibold" style={{ color: "#b9f227" }}>
                    {summary.raceTitle} · Objetivo &lt; {summary.targetShort}
                  </div>
                </div>

                {/* Big Total Volume Hero */}
                <div
                  className="rounded-md border p-4"
                  style={{ backgroundColor: "#151821", borderColor: "#262b38" }}
                >
                  <div
                    className="flex items-center justify-between text-[10px]"
                    style={{ color: "#959cab" }}
                  >
                    <span>VOLUMEN TOTAL CORRIENDO</span>
                    <span className="font-semibold tabular-nums" style={{ color: "#b9f227" }}>
                      {summary.completedWeeks}/{summary.totalWeeks} semanas ·{" "}
                      {summary.planCompliancePct}% plan
                    </span>
                  </div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span
                      className="font-display text-[56px] leading-none font-bold tabular-nums"
                      style={{ color: "#b9f227" }}
                    >
                      {num(summary.totalRunKm)}
                    </span>
                    <span className="text-sm font-medium" style={{ color: "#959cab" }}>
                      km acumulados
                    </span>
                  </div>
                </div>

                {/* 6 Key Figures Grid */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div
                    className="rounded-md border p-3"
                    style={{ backgroundColor: "#151821", borderColor: "#262b38" }}
                  >
                    <div className="text-[10px]" style={{ color: "#959cab" }}>
                      Tiempo total
                    </div>
                    <div
                      className="mt-1 text-base font-bold tabular-nums"
                      style={{ color: "#f5f7fa" }}
                    >
                      {formatHoursMinutes(summary.totalTrainingSeconds)}
                    </div>
                    <div className="text-[10px] tabular-nums" style={{ color: "#808796" }}>
                      {summary.totalSessions} sesiones totales
                    </div>
                  </div>

                  <div
                    className="rounded-md border p-3"
                    style={{ backgroundColor: "#151821", borderColor: "#262b38" }}
                  >
                    <div className="text-[10px]" style={{ color: "#959cab" }}>
                      Ritmo y pulso medio
                    </div>
                    <div
                      className="mt-1 text-base font-bold tabular-nums"
                      style={{ color: "#f5f7fa" }}
                    >
                      {summary.overallAvgPace !== "—" ? `${summary.overallAvgPace}/km` : "—"}
                    </div>
                    <div className="text-[10px] tabular-nums" style={{ color: "#808796" }}>
                      Pulso medio {summary.overallAvgHr > 0 ? `${summary.overallAvgHr} ppm` : "—"}
                    </div>
                  </div>

                  <div
                    className="rounded-md border p-3"
                    style={{ backgroundColor: "#151821", borderColor: "#262b38" }}
                  >
                    <div className="text-[10px]" style={{ color: "#959cab" }}>
                      Tirada más larga
                    </div>
                    <div
                      className="mt-1 text-base font-bold tabular-nums"
                      style={{ color: "#f5f7fa" }}
                    >
                      {summary.longestRun ? `${num(summary.longestRun.km)} km` : "—"}
                    </div>
                    <div className="truncate text-[10px] tabular-nums" style={{ color: "#808796" }}>
                      {summary.longestRun ? formatDateEs(summary.longestRun.date) : "Sin registro"}
                    </div>
                  </div>

                  <div
                    className="rounded-md border p-3"
                    style={{ backgroundColor: "#151821", borderColor: "#262b38" }}
                  >
                    <div className="text-[10px]" style={{ color: "#959cab" }}>
                      Semana récord / Racha
                    </div>
                    <div
                      className="mt-1 text-base font-bold tabular-nums"
                      style={{ color: "#f5f7fa" }}
                    >
                      {summary.peakVolumeWeek
                        ? `S${summary.peakVolumeWeek.week} · ${num(summary.peakVolumeWeek.km)} km`
                        : "—"}
                    </div>
                    <div className="text-[10px] tabular-nums" style={{ color: "#808796" }}>
                      Mejor racha: {summary.bestStreakDays} días
                    </div>
                  </div>

                  <div
                    className="rounded-md border p-3"
                    style={{ backgroundColor: "#151821", borderColor: "#262b38" }}
                  >
                    <div
                      className="flex items-center gap-1 text-[10px]"
                      style={{ color: "#959cab" }}
                    >
                      <Flame className="size-3" style={{ color: "#b9f227" }} />
                      <span>Calorías quemadas</span>
                    </div>
                    <div
                      className="mt-1 text-base font-bold tabular-nums"
                      style={{ color: "#b9f227" }}
                    >
                      {summary.hasEstimatedCalories && summary.totalCalories > 0 ? "~" : ""}
                      {summary.totalCalories.toLocaleString("es")} kcal
                    </div>
                    <div className="text-[10px] tabular-nums" style={{ color: "#808796" }}>
                      {summary.totalGelsConsumed} geles ·{" "}
                      {summary.totalCarbsConsumedG.toLocaleString("es")} g HC
                    </div>
                  </div>

                  <div
                    className="rounded-md border p-3"
                    style={{ backgroundColor: "#151821", borderColor: "#262b38" }}
                  >
                    <div className="text-[10px]" style={{ color: "#959cab" }}>
                      Zapatilla principal
                    </div>
                    <div className="mt-1 truncate text-sm font-bold" style={{ color: "#f5f7fa" }}>
                      {summary.topShoe?.name ?? "—"}
                    </div>
                    <div className="text-[10px] tabular-nums" style={{ color: "#808796" }}>
                      {summary.topShoe
                        ? `${num(summary.topShoe.planKm)} km · Día fav: ${summary.favoriteDay?.dayName ?? "—"}`
                        : `Día fav: ${summary.favoriteDay?.dayName ?? "—"}`}
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div
                  className="flex items-center justify-between border-t pt-3 text-[10px]"
                  style={{ borderColor: "#242936", color: "#959cab" }}
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Activity className="size-3" style={{ color: "#b9f227" }} />
                    Preparación {summary.totalWeeks} semanas
                  </span>
                  <span>Hecho de kilómetros y constancia</span>
                </div>
              </div>

              {downloadError && (
                <p role="alert" className="text-center text-xs text-destructive">
                  {downloadError}
                </p>
              )}

              <Button
                type="button"
                onClick={() => void handleDownloadPoster()}
                disabled={downloading}
                className="w-full max-w-[360px] gap-2 font-semibold"
              >
                {downloading ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Download className="size-4" />
                )}
                {downloading ? "Generando Poster Finisher…" : "Descargar Poster Finisher (PNG)"}
              </Button>
            </div>
          )}
        </div>

        {/* Bottom Prev / Next Controls */}
        <div className="mx-auto flex w-full max-w-[380px] shrink-0 items-center justify-between gap-3 pb-1">
          <Button
            type="button"
            variant="outline"
            onClick={() => setSlide((s) => Math.max(0, s - 1))}
            disabled={slide === 0}
            className="gap-1.5"
          >
            <ChevronLeft className="size-4" />
            Anterior
          </Button>
          <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
            {slide + 1} / {SLIDE_TITLES.length}
          </span>
          <Button
            type="button"
            variant={slide === SLIDE_TITLES.length - 1 ? "outline" : "default"}
            onClick={() => setSlide((s) => Math.min(SLIDE_TITLES.length - 1, s + 1))}
            disabled={slide === SLIDE_TITLES.length - 1}
            className="gap-1.5 font-semibold"
          >
            Siguiente
            <ChevronRight className="size-4" />
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
