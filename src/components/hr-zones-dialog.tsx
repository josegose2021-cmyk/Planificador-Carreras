import { Heart } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  computeHrZoneBounds,
  computeHrZones,
  duration,
  THRESHOLD,
  zone,
  type Results,
  type Session,
} from "@/lib/training";

export interface HrZoneMeta {
  zone: 1 | 2 | 3 | 4 | 5;
  code: string;
  name: string;
  range: string;
  colorVar: string;
}

export const HR_ZONES: readonly HrZoneMeta[] = computeHrZones(THRESHOLD);

export function hrPositionInZonesBar(hr: number, thresholdHr = THRESHOLD): number {
  if (!Number.isFinite(hr) || hr <= 0) return 0;
  const b = computeHrZoneBounds(thresholdHr);
  if (hr < b.z2Min) {
    const min = Math.min(110, hr - 5);
    const ratio = (hr - min) / Math.max(1, b.z2Min - min);
    return Math.max(2, Math.min(19, 2 + ratio * 17));
  }
  if (hr <= b.z2Max) {
    const ratio = (hr - b.z2Min) / Math.max(1, b.z2Max - b.z2Min);
    return 21 + ratio * 18;
  }
  if (hr <= b.z3Max) {
    const ratio = (hr - b.z3Min) / Math.max(1, b.z3Max - b.z3Min);
    return 41 + ratio * 18;
  }
  if (hr <= b.z4Max) {
    const ratio = (hr - b.z4Min) / Math.max(1, b.z4Max - b.z4Min);
    return 61 + ratio * 18;
  }
  const max = Math.max(b.z4Max + 19, hr + 5);
  const ratio = (hr - (b.z4Max + 1)) / Math.max(1, max - (b.z4Max + 1));
  return Math.max(81, Math.min(98, 81 + ratio * 17));
}

export function HrZonesDialog({
  open,
  onOpenChange,
  sessions,
  results,
  avgHr,
  zones,
  thresholdHr = THRESHOLD,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  sessions: Session[];
  results: Results;
  avgHr: number;
  zones: number[];
  thresholdHr?: number;
}) {
  const hrZonesList = computeHrZones(thresholdHr);
  const bounds = computeHrZoneBounds(thresholdHr);
  const sessionHrEntries = sessions
    .map((s) => {
      const r = results[s.id];
      return r?.completed && r.hr > 0
        ? { hr: r.hr, thresholdHr: r.thresholdHr ?? bounds.lthr }
        : null;
    })
    .filter((entry): entry is { hr: number; thresholdHr: number } => entry !== null);
  const hrsWithSession = sessionHrEntries.map((entry) => entry.hr);

  const minHr = hrsWithSession.length ? Math.min(...hrsWithSession) : 0;
  const maxHr = hrsWithSession.length ? Math.max(...hrsWithSession) : 0;
  const zoneTotal = zones.reduce((acc, v) => acc + v, 0);
  const avgZone = avgHr > 0 ? zone(avgHr, bounds.lthr) : 0;
  const avgZoneMeta = hrZonesList.find((z) => z.zone === avgZone) ?? null;
  const markerPos = hrPositionInZonesBar(avgHr, bounds.lthr);

  const sessionStatsByZone = hrZonesList.map((meta) => {
    const matchingHrs = sessionHrEntries
      .filter((entry) => zone(entry.hr, entry.thresholdHr) === meta.zone)
      .map((entry) => entry.hr);
    const zoneSecs = zones[meta.zone - 1] ?? 0;
    const pct = zoneTotal > 0 ? Math.round((zoneSecs / zoneTotal) * 100) : 0;
    const sessionPct = hrsWithSession.length
      ? Math.round((matchingHrs.length / hrsWithSession.length) * 100)
      : 0;
    const zoneAvgHr = matchingHrs.length
      ? Math.round(matchingHrs.reduce((a, b) => a + b, 0) / matchingHrs.length)
      : 0;
    return {
      ...meta,
      secs: zoneSecs,
      pct,
      sessionCount: matchingHrs.length,
      sessionPct,
      zoneAvgHr,
    };
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto border-border bg-card p-6 text-foreground">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold tracking-[1.2px] uppercase">
            <span className="inline-flex items-center gap-1.5 rounded bg-red-500/15 px-2 py-0.5 text-red-400">
              <Heart className="size-3 !text-red-500" />
              MEDIA DE PULSACIONES
            </span>
            <span className="rounded border border-border bg-secondary/50 px-2 py-0.5 text-muted-foreground">
              UMBRAL {bounds.lthr} PPM
            </span>
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
            Pulsaciones por zona cardíaca
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            {avgHr > 0 && avgZoneMeta
              ? `Tu media acumulada es de ${avgHr} ppm (${avgZoneMeta.code} · ${avgZoneMeta.name}) en ${hrsWithSession.length} ${hrsWithSession.length === 1 ? "sesión" : "sesiones"}.`
              : "Cuando registres sesiones con pulso verás tu media situada en la escala de zonas."}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Media de pulsaciones</span>
              <Heart className="size-3.5 !text-red-500" />
            </div>
            <div className={`mt-1 text-xl font-bold ${avgZone ? `zone-text-${avgZone}` : ""}`}>
              {avgHr || "—"}{" "}
              <small className="text-xs font-normal text-muted-foreground">ppm</small>
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {avgZoneMeta ? `${avgZoneMeta.code} · ${avgZoneMeta.name}` : "Sin datos"}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="text-[10px] text-muted-foreground">Rango entre sesiones</div>
            <div className="mt-1 text-xl font-bold">
              {minHr > 0 ? `${minHr}–${maxHr}` : "—"}{" "}
              <small className="text-xs font-normal text-muted-foreground">ppm</small>
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {hrsWithSession.length}{" "}
              {hrsWithSession.length === 1 ? "sesión con pulso" : "sesiones con pulso"}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="text-[10px] text-muted-foreground">Tiempo en zonas</div>
            <div className="mt-1 text-xl font-bold">
              {zoneTotal > 0 ? duration(zoneTotal) : "—"}
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {zoneTotal > 0
                ? `${sessionStatsByZone[1]?.pct ?? 0}% en Z2 aeróbica`
                : "Sin desglose de tiempo"}
            </div>
          </div>
        </div>

        <section
          className="mt-4 rounded-md border border-border bg-background/50 p-4"
          aria-label="Barra visual de Z1 a Z5 con la media de pulsaciones"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Barra Z1 a Z5 y posición de tu media
            </h3>
            {avgHr > 0 && avgZoneMeta && (
              <span
                className="rounded px-2 py-0.5 text-[11px] font-semibold"
                style={{
                  color: avgZoneMeta.colorVar,
                  backgroundColor: `color-mix(in oklch, ${avgZoneMeta.colorVar} 14%, transparent)`,
                }}
              >
                Media: {avgHr} ppm · {avgZoneMeta.code}
              </span>
            )}
          </div>

          <div className="relative pt-9 pb-1">
            {avgHr > 0 && avgZoneMeta && (
              <div
                className="pointer-events-none absolute top-0 z-10 flex -translate-x-1/2 flex-col items-center"
                style={{ left: `${markerPos}%` }}
                data-testid="hr-average-marker"
              >
                <span
                  className="whitespace-nowrap rounded border px-2 py-0.5 text-[11px] font-bold shadow-sm"
                  style={{
                    borderColor: avgZoneMeta.colorVar,
                    backgroundColor: "var(--card)",
                    color: avgZoneMeta.colorVar,
                  }}
                >
                  {avgHr} ppm
                </span>
                <span className="h-2.5 w-0.5" style={{ backgroundColor: avgZoneMeta.colorVar }} />
              </div>
            )}

            <div className="relative grid h-5 grid-cols-5 gap-1 overflow-hidden rounded">
              {hrZonesList.map((z) => {
                const isActive = z.zone === avgZone;
                return (
                  <div
                    key={z.code}
                    className="relative flex items-center justify-center text-[10px] font-bold text-black/85 transition-opacity"
                    style={{
                      backgroundColor: z.colorVar,
                      opacity: avgZone === 0 || isActive ? 1 : 0.42,
                      boxShadow: isActive ? "inset 0 0 0 1.5px var(--foreground)" : undefined,
                    }}
                  >
                    {z.code}
                  </div>
                );
              })}

              {avgHr > 0 && (
                <div
                  className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-foreground shadow-[0_0_6px_rgba(0,0,0,0.85)]"
                  style={{ left: `${markerPos}%` }}
                />
              )}
            </div>

            <div className="mt-2 grid grid-cols-5 gap-1 text-center">
              {hrZonesList.map((z) => {
                const isActive = z.zone === avgZone;
                return (
                  <div key={z.code} className="min-w-0">
                    <div
                      className={`text-[10px] font-semibold ${isActive ? "text-foreground" : "text-muted-foreground"}`}
                    >
                      {z.range.replace(" ppm", "")}
                    </div>
                    <div className="truncate text-[9px] text-muted-foreground">{z.name}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="mt-4 space-y-2" aria-label="Desglose detallado por zona cardíaca">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-foreground">
              Detalle por zona
            </h3>
            {zoneTotal > 0 && (
              <span className="text-[11px] text-muted-foreground">
                Total: {duration(zoneTotal)}
              </span>
            )}
          </div>

          <div className="space-y-2">
            {sessionStatsByZone.map((z) => {
              const isAvgZone = z.zone === avgZone;
              const barWidth = zoneTotal > 0 ? z.pct : z.sessionPct;
              return (
                <div
                  key={z.code}
                  className={`rounded-md border p-3 ${
                    isAvgZone
                      ? "border-foreground/30 bg-background/80"
                      : "border-border bg-background/45"
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="inline-flex min-w-8 items-center justify-center rounded px-1.5 py-0.5 text-[11px] font-bold"
                        style={{
                          color: z.colorVar,
                          backgroundColor: `color-mix(in oklch, ${z.colorVar} 14%, transparent)`,
                        }}
                      >
                        {z.code}
                      </span>
                      <span className="text-xs font-semibold text-foreground">{z.name}</span>
                      <span className="text-[11px] text-muted-foreground">{z.range}</span>
                      {isAvgZone && (
                        <span
                          className="rounded border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wider"
                          style={{
                            borderColor: z.colorVar,
                            color: z.colorVar,
                          }}
                        >
                          Media actual
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-right text-xs">
                      {z.sessionCount > 0 && (
                        <span className="text-[11px] text-muted-foreground">
                          {z.sessionCount} {z.sessionCount === 1 ? "sesión" : "sesiones"} ·{" "}
                          {z.zoneAvgHr} ppm
                        </span>
                      )}
                      {zoneTotal > 0 ? (
                        <span className="min-w-20 font-semibold tabular-nums text-foreground">
                          {z.pct}%{" "}
                          <small className="font-normal text-muted-foreground">
                            ({duration(z.secs)})
                          </small>
                        </span>
                      ) : (
                        <span className="min-w-12 font-semibold tabular-nums text-foreground">
                          {z.sessionPct}%
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${barWidth}%`,
                        backgroundColor: z.colorVar,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
