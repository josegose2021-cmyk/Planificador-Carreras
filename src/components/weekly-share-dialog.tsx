import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Flag,
  Footprints,
  Heart,
  LoaderCircle,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { downloadNodeAsPng } from "@/lib/share-image";
import {
  computeWeeklyShareSummary,
  duration,
  type CrossTraining,
  type Results,
  type Session,
} from "@/lib/training";

const num = (value: number, digits = 1) =>
  value.toLocaleString("es", { maximumFractionDigits: digits });

function formatTotalHoursMinutes(totalSeconds: number): string {
  if (totalSeconds <= 0) return "0h 00m";
  const hours = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  if (hours === 0) return `${mins} min`;
  return `${hours}h ${String(mins).padStart(2, "0")}m`;
}

export function WeeklyShareDialog({
  open,
  onOpenChange,
  initialWeek,
  totalWeeks,
  sessions,
  results,
  crossTraining,
  weekLabels,
  startDate,
  raceDate,
  today,
  runnerName,
  raceTitle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialWeek: number;
  totalWeeks: number;
  sessions: Session[];
  results: Results;
  crossTraining: CrossTraining[];
  weekLabels: Record<number, string>;
  startDate: string;
  raceDate: string;
  today: string;
  runnerName: string;
  raceTitle: string;
}) {
  const [week, setWeek] = useState(initialWeek);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const cardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setWeek(Math.max(1, Math.min(totalWeeks, initialWeek)));
      setDownloadError("");
    }
  }, [open, initialWeek, totalWeeks]);

  const summary = useMemo(
    () =>
      computeWeeklyShareSummary({
        week,
        totalWeeks,
        sessions,
        results,
        crossTraining,
        weekLabels,
        startDate,
        raceDate,
        today,
        runnerName,
        raceTitle,
      }),
    [
      week,
      totalWeeks,
      sessions,
      results,
      crossTraining,
      weekLabels,
      startDate,
      raceDate,
      today,
      runnerName,
      raceTitle,
    ],
  );

  async function handleDownload() {
    if (!cardRef.current || downloading) return;
    setDownloading(true);
    setDownloadError("");
    try {
      const slug = summary.runnerName
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "");
      await downloadNodeAsPng(
        cardRef.current,
        `resumen-semana-${summary.week}-${slug || "corredor"}.png`,
      );
    } catch {
      setDownloadError("No se pudo generar la imagen PNG en este navegador.");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-md overflow-y-auto border-border bg-card p-5 text-foreground">
        <DialogHeader className="space-y-1.5 text-left">
          <div className="flex items-center justify-between gap-2 pr-6">
            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
              Tarjeta semanal compartible
            </DialogTitle>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label="Semana anterior en vista previa"
                disabled={week <= 1}
                onClick={() => setWeek((w) => Math.max(1, w - 1))}
              >
                <ChevronLeft className="size-4" />
              </Button>
              <span className="min-w-10 text-center text-xs font-semibold tabular-nums text-foreground">
                S{summary.week}
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7"
                aria-label="Semana siguiente en vista previa"
                disabled={week >= totalWeeks}
                onClick={() => setWeek((w) => Math.min(totalWeeks, w + 1))}
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>
          </div>
          <DialogDescription className="text-xs text-muted-foreground">
            Formato vertical 9:16 listo para descargar y compartir en WhatsApp o Stories.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 flex flex-col items-center">
          <div
            ref={cardRef}
            data-testid="weekly-share-poster"
            className="relative flex h-[640px] w-[360px] max-w-full flex-col justify-between overflow-hidden rounded-lg border p-6"
            style={{
              backgroundColor: "#0e1015",
              borderColor: "#262b38",
              color: "#f2f4f7",
              backgroundImage:
                "radial-gradient(circle at 88% 8%, rgba(185, 242, 39, 0.14) 0%, rgba(14, 16, 21, 0) 48%)",
            }}
          >
            {/* Header */}
            <div>
              <div
                className="flex items-center justify-between gap-2 text-[10px] font-semibold tracking-wider uppercase"
                style={{ color: "#959cab" }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Activity className="size-3.5" style={{ color: "#b9f227" }} />
                  {summary.raceTitle}
                </span>
                <span className="tabular-nums">{summary.dateRangeLabel}</span>
              </div>

              <div className="mt-4">
                <div
                  className="font-display text-[32px] leading-none font-bold tracking-tight"
                  style={{ color: "#f5f7fa" }}
                >
                  {summary.runnerName}
                </div>
                <div
                  className="mt-2 text-xs font-semibold"
                  style={{
                    color:
                      summary.statusLabel === "Completada"
                        ? "#b9f227"
                        : summary.statusLabel === "En marcha"
                          ? "#e5e7eb"
                          : "#959cab",
                  }}
                >
                  {summary.headerLabel}
                  {summary.phaseLabel ? ` · ${summary.phaseLabel}` : ""}
                </div>
              </div>
            </div>

            {/* Weekly Focus */}
            <div
              className="rounded-md border p-4"
              style={{
                backgroundColor: "#151821",
                borderColor: "#262b38",
              }}
            >
              <div
                className="flex items-center justify-between text-[11px] font-medium"
                style={{ color: "#959cab" }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Footprints className="size-3.5" style={{ color: "#b9f227" }} />
                  Kilómetros de la semana
                </span>
                <span className="tabular-nums" style={{ color: "#b9f227" }}>
                  {summary.weekProgressPct}%
                </span>
              </div>

              <div className="mt-2 flex items-baseline gap-2">
                <span
                  className="font-display text-[54px] leading-none font-bold tabular-nums"
                  style={{ color: "#f5f7fa" }}
                >
                  {num(summary.runKm)}
                </span>
                <span className="text-sm font-medium tabular-nums" style={{ color: "#959cab" }}>
                  / {num(summary.plannedKm)} km objetivo
                </span>
              </div>

              <div
                className="mt-3 h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: "#252a36" }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(0, summary.weekProgressPct))}%`,
                    backgroundColor: "#b9f227",
                  }}
                />
              </div>

              <div
                className="mt-4 grid grid-cols-2 gap-3 border-t pt-3.5"
                style={{ borderColor: "#242936" }}
              >
                <div>
                  <div className="flex items-center gap-1 text-[10px]" style={{ color: "#959cab" }}>
                    <Clock className="size-3" style={{ color: "#b9f227" }} />
                    Tiempo total entrenamiento
                  </div>
                  <div
                    className="mt-1 text-base font-bold tabular-nums"
                    style={{ color: "#f5f7fa" }}
                  >
                    {summary.totalTrainingSeconds > 0
                      ? formatTotalHoursMinutes(summary.totalTrainingSeconds)
                      : "0h 00m"}
                  </div>
                  <div className="text-[10px] tabular-nums" style={{ color: "#808796" }}>
                    {summary.crossCount > 0
                      ? `${duration(summary.runSeconds)} run · ${duration(summary.crossSeconds)} extra`
                      : `${summary.completedRunsCount}/${summary.plannedRunsCount} sesiones carrera`}
                  </div>
                </div>

                <div>
                  <div className="flex items-center gap-1 text-[10px]" style={{ color: "#959cab" }}>
                    <Timer className="size-3" style={{ color: "#b9f227" }} />
                    Ritmo medio
                  </div>
                  <div
                    className="mt-1 text-base font-bold tabular-nums"
                    style={{ color: "#f5f7fa" }}
                  >
                    {summary.avgPace}
                    {summary.avgPace !== "—" && (
                      <span className="ml-1 text-[11px] font-normal" style={{ color: "#959cab" }}>
                        /km
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] tabular-nums" style={{ color: "#808796" }}>
                    Carrera semanal
                  </div>
                </div>

                <div
                  className="col-span-2 flex items-center justify-between border-t pt-2.5"
                  style={{ borderColor: "#242936" }}
                >
                  <span
                    className="inline-flex items-center gap-1.5 text-[11px]"
                    style={{ color: "#959cab" }}
                  >
                    <Heart className="size-3.5" style={{ color: "#ef4444" }} />
                    Pulsaciones medias semanales
                  </span>
                  <span className="text-sm font-bold tabular-nums" style={{ color: "#f5f7fa" }}>
                    {summary.avgHr > 0 ? `${summary.avgHr} ppm` : "— ppm"}
                  </span>
                </div>
              </div>
            </div>

            {/* Global Plan Context */}
            <div
              className="rounded-md border p-4"
              style={{
                backgroundColor: "#151821",
                borderColor: "#262b38",
              }}
            >
              <div
                className="flex items-center justify-between text-[10px]"
                style={{ color: "#959cab" }}
              >
                <span className="font-semibold tracking-wider uppercase">
                  Contexto del plan total
                </span>
                <span className="font-bold tabular-nums" style={{ color: "#b9f227" }}>
                  {num(summary.globalProgressPct)}% completado
                </span>
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <div className="text-sm font-bold tabular-nums" style={{ color: "#f5f7fa" }}>
                  {num(summary.totalPlanRunKm)} / {num(summary.totalPlanPlannedKm)} km totales
                </div>
              </div>

              <div
                className="mt-2.5 h-2 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: "#252a36" }}
              >
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, Math.max(0, summary.globalProgressPct))}%`,
                    backgroundColor: "#b9f227",
                  }}
                />
              </div>

              <div
                className="mt-3 flex items-center justify-between border-t pt-2.5 text-[11px]"
                style={{ borderColor: "#242936", color: "#959cab" }}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Flag className="size-3.5" style={{ color: "#b9f227" }} />
                  Cuenta atrás a meta
                </span>
                <strong className="text-sm font-bold tabular-nums" style={{ color: "#f5f7fa" }}>
                  {summary.daysRemaining > 0
                    ? `${summary.daysRemaining} días`
                    : "¡Objetivo cumplido!"}
                </strong>
              </div>
            </div>
          </div>
        </div>

        {downloadError && (
          <p role="alert" className="text-center text-xs text-destructive">
            {downloadError}
          </p>
        )}

        <div className="mt-2 flex items-center justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cerrar
          </Button>
          <Button
            type="button"
            onClick={() => void handleDownload()}
            disabled={downloading}
            className="gap-1.5 font-semibold"
          >
            {downloading ? (
              <LoaderCircle className="size-4 animate-spin" />
            ) : (
              <Download className="size-4" />
            )}
            {downloading ? "Generando PNG…" : "Descargar imagen PNG"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
