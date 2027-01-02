import { useEffect, useRef, useState } from "react";
import {
  Activity as ActivityIcon,
  Clock,
  Flame,
  Footprints,
  Heart,
  LoaderCircle,
  Mountain,
  RefreshCw,
  Sparkles,
  Timer,
  TrendingUp,
  Watch,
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
import { ActivityRouteMap } from "@/components/activity-route-map";
import { CoachAnalysisCard } from "@/components/coach-analysis-card";
import type { CoachSessionShoeInfo } from "@/lib/coach-shoes";
import {
  COACH_AI_DISABLED_MESSAGE,
  COACH_AI_DISABLED_SHORT,
  COACH_AI_ENABLED,
  buildSessionCoachPrompt,
  createSavedCoachAnalysis,
  formatSavedCoachSubtitle,
  requestGeminiCoachAnalysis,
  type SavedCoachAnalysis,
} from "@/lib/gemini-coach";
import {
  duration,
  MAX_SESSION_NOTES_LENGTH,
  sanitizeSessionNotes,
  THRESHOLD,
  zone,
  type ActivityDetail,
  type ActivitySplit,
} from "@/lib/training";

export interface DetailTarget {
  key: string;
  title: string;
  subtitle: string;
  date: string;
  isRun: boolean;
  sessionType?: string;
  plannedGoal?: string;
  plannedKm?: number;
  plannedPace?: string;
  plannedZone?: string;
  fallbackKm: number;
  fallbackSeconds: number;
  fallbackHr: number;
  fallbackCadence?: number;
  fallbackCalories?: number;
  fallbackZones?: number[];
  source: "manual" | "Garmin";
  notes?: string;
  thresholdHr?: number;
}

const num = (n: number, digits = 1) => n.toLocaleString("es", { maximumFractionDigits: digits });

function speedKmh(km: number, seconds: number): string {
  if (!km || !seconds) return "—";
  return `${num((km * 3600) / seconds, 1)} km/h`;
}

function paceToSeconds(p: string): number {
  const parts = p.split(":").map(Number);
  if (parts.length !== 2 || parts.some((v) => !Number.isFinite(v))) return 0;
  return (parts[0] ?? 0) * 60 + (parts[1] ?? 0);
}

function splitLengthLabel(s: ActivitySplit): string {
  if (s.distanceM >= 950 && s.distanceM <= 1050) return s.label;
  if (s.distanceM >= 1000) return `${s.label} (${num(s.distanceM / 1000, 2)} km)`;
  return `${s.label} (${s.distanceM} m)`;
}

export function ActivityDetailDialog({
  target,
  detail,
  loading,
  error,
  hasApiKey,
  thresholdHr = THRESHOLD,
  onRefresh,
  onClose,
  shoes,
  assignedShoeId,
  resolvedShoe,
  shoeInfo,
  onAssignShoe,
  onSaveNotes,
  today,
  savedAnalysis,
  onSaveAnalysis,
}: {
  target: DetailTarget | null;
  detail: ActivityDetail | undefined;
  loading: boolean;
  error: string;
  hasApiKey: boolean;
  thresholdHr?: number;
  onRefresh: () => void;
  onClose: () => void;
  shoes?: Array<{ id: string; name: string }>;
  assignedShoeId?: string;
  resolvedShoe?: { id: string; name: string };
  shoeInfo?: CoachSessionShoeInfo;
  onAssignShoe?: (sessionId: string, shoeId: string) => void;
  onSaveNotes?: (key: string, notes: string | undefined) => void;
  today?: string;
  savedAnalysis?: SavedCoachAnalysis;
  onSaveAnalysis?: (entry: SavedCoachAnalysis) => void;
}) {
  const [coachLoading, setCoachLoading] = useState(false);
  const [coachText, setCoachText] = useState("");
  const [coachError, setCoachError] = useState("");
  const [coachDismissed, setCoachDismissed] = useState(false);
  const [notesDraft, setNotesDraft] = useState(target?.notes ?? "");
  const [notesSavedNotice, setNotesSavedNotice] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setCoachLoading(false);
    setCoachText("");
    setCoachError("");
    setCoachDismissed(false);
  }, [target?.key]);

  useEffect(() => {
    setNotesDraft(target?.notes ?? "");
    setNotesSavedNotice(false);
  }, [target?.key, target?.notes]);

  if (!target) return null;

  const sessionThresholdHr = target.thresholdHr ?? thresholdHr;
  const km = detail?.distanceKm || target.fallbackKm;
  const movingSec = detail?.movingSeconds || target.fallbackSeconds;
  const elapsedSec = detail?.elapsedSeconds || movingSec;
  const avgHr = detail?.avgHr || target.fallbackHr;
  const maxHr = detail?.maxHr || 0;
  const avgCadence = detail?.avgCadence || target.fallbackCadence || 0;
  const calories = detail?.calories || target.fallbackCalories || 0;
  const zones = detail?.zones?.length ? detail.zones : (target.fallbackZones ?? []);
  const zoneSum = zones.reduce((acc, v) => acc + v, 0);
  const splits = detail?.splits ?? [];
  const intervals = detail?.intervals ?? [];
  const route = detail?.route ?? [];

  const paceSecondsList = splits.map((s) => paceToSeconds(s.pace)).filter((v) => v > 0);
  const minPaceSec = paceSecondsList.length ? Math.min(...paceSecondsList) : 0;
  const maxPaceSec = paceSecondsList.length ? Math.max(...paceSecondsList) : 0;
  const maxSplitHr = splits.reduce((m, s) => Math.max(m, s.hr), 0);

  const formattedDate = new Date(`${target.date}T12:00:00`).toLocaleDateString("es", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const avgPace =
    km && movingSec
      ? `${Math.floor(movingSec / km / 60)}:${String(Math.round(movingSec / km) % 60).padStart(2, "0")}`
      : "—";

  const effectiveCoachText = coachText || savedAnalysis?.text || "";

  async function runSessionCoachAnalysis() {
    if (!target || !COACH_AI_ENABLED) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setCoachDismissed(false);
    setCoachError("");
    setCoachLoading(true);
    try {
      const combinedNotes = [sanitizeSessionNotes(notesDraft), detail?.description?.trim()]
        .filter((v): v is string => Boolean(v))
        .join(" | ");
      const prompt = buildSessionCoachPrompt({
        sessionType: target.sessionType || (target.isRun ? "Carrera" : "Entrenamiento cruzado"),
        sessionTitle: detail?.name || target.title,
        date: target.date,
        isRun: target.isRun,
        plannedGoal: target.plannedGoal,
        plannedKm: target.plannedKm,
        plannedPace: target.plannedPace,
        plannedZone: target.plannedZone,
        actualKm: km,
        actualSeconds: movingSec,
        avgHr,
        maxHr,
        cadence: avgCadence,
        elevationGain: detail?.elevationGain,
        elevationLoss: detail?.elevationLoss,
        zones,
        thresholdHr: sessionThresholdHr,
        notes: combinedNotes || undefined,
        detail,
        ...(shoeInfo ? { shoe: shoeInfo } : {}),
      });
      const reply = await requestGeminiCoachAnalysis({
        prompt,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        const entry = createSavedCoachAnalysis({
          scope: "session",
          targetId: target.key,
          referenceDate: target.date,
          text: reply,
          today: today || new Date().toISOString().slice(0, 10),
        });
        setCoachText(entry.text);
        onSaveAnalysis?.(entry);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setCoachError(
        err instanceof Error ? err.message : "No se pudo generar el análisis de esta sesión.",
      );
    } finally {
      if (abortRef.current === controller) {
        setCoachLoading(false);
      }
    }
  }

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto border-border bg-card p-6 text-foreground">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2 pr-6">
            <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold tracking-[1.2px] uppercase">
              <span className="rounded bg-primary/15 px-2 py-0.5 text-primary">
                {target.source === "Garmin" ? "INTERVALS.ICU · GARMIN" : "REGISTRO MANUAL"}
              </span>
              {detail?.deviceName && (
                <span className="inline-flex items-center gap-1 rounded border border-border bg-secondary/50 px-2 py-0.5 text-muted-foreground">
                  <Watch className="size-3" />
                  {detail.deviceName}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  if (coachDismissed && effectiveCoachText && !coachError) {
                    setCoachDismissed(false);
                    return;
                  }
                  void runSessionCoachAnalysis();
                }}
                disabled={coachLoading || !COACH_AI_ENABLED}
                title={COACH_AI_ENABLED ? undefined : COACH_AI_DISABLED_MESSAGE}
                className="h-7 gap-1.5 border border-primary/40 bg-primary/15 text-[11px] font-semibold text-primary hover:bg-primary/25"
              >
                {coachLoading ? (
                  <LoaderCircle className="size-3.5 animate-spin" />
                ) : (
                  <Sparkles className="size-3.5" />
                )}
                {coachDismissed && effectiveCoachText
                  ? "Ver análisis IA ✨"
                  : effectiveCoachText
                    ? "Regenerar IA ✨"
                    : "Analizar con IA ✨"}
              </Button>
              {hasApiKey && target.source === "Garmin" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={onRefresh}
                  disabled={loading}
                  className="h-7 gap-1.5 text-[11px]"
                >
                  {loading ? (
                    <LoaderCircle className="size-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="size-3.5" />
                  )}
                  {loading ? "Cargando…" : "Actualizar"}
                </Button>
              )}
            </div>
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
            {detail?.name || target.title}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="capitalize">{formattedDate}</span>
            {detail?.startTime && (
              <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
                <Clock className="size-3.5 text-primary" />
                Hora de inicio: {detail.startTime}
              </span>
            )}
            <span>{target.subtitle}</span>
          </DialogDescription>
        </DialogHeader>
        {!COACH_AI_ENABLED && (
          <p
            data-testid="session-coach-unavailable-note"
            className="mt-2 rounded-md border border-border/70 bg-card/60 px-3 py-1.5 text-[11px] text-muted-foreground"
          >
            {COACH_AI_DISABLED_SHORT}. El resto de datos de la sesión siguen disponibles.
          </p>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Distancia</span>
              <Footprints className="size-3.5 text-primary" />
            </div>
            <div className="mt-1 text-lg font-bold">
              {km > 0 ? num(km, 2) : "—"}{" "}
              <small className="text-xs font-normal text-muted-foreground">km</small>
            </div>
            {target.plannedKm ? (
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                Objetivo: {num(target.plannedKm, 1)} km
              </div>
            ) : null}
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Tiempo</span>
              <Timer className="size-3.5 text-primary" />
            </div>
            <div className="mt-1 text-lg font-bold">{movingSec ? duration(movingSec) : "—"}</div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {elapsedSec > movingSec + 5
                ? `Total transcurrido: ${duration(elapsedSec)}`
                : "En movimiento"}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>{target.isRun ? "Ritmo medio" : "Velocidad media"}</span>
              <TrendingUp className="size-3.5 text-primary" />
            </div>
            <div className="mt-1 text-lg font-bold">
              {target.isRun ? (
                <>
                  {avgPace} <small className="text-xs font-normal text-muted-foreground">/km</small>
                </>
              ) : (
                speedKmh(km, movingSec)
              )}
            </div>
            {avgCadence > 0 && (
              <div className="mt-0.5 text-[10px] text-muted-foreground">
                Cadencia: {avgCadence} ppm
              </div>
            )}
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Pulsaciones</span>
              <Heart className="size-3.5 !text-red-500" />
            </div>
            <div
              className={`mt-1 text-lg font-bold ${
                avgHr ? `zone-text-${zone(avgHr, sessionThresholdHr)}` : ""
              }`}
            >
              {avgHr || "—"}{" "}
              <small className="text-xs font-normal text-muted-foreground">ppm</small>
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {maxHr > 0
                ? `Máxima: ${maxHr} ppm · Zona ${zone(avgHr || maxHr, sessionThresholdHr)}`
                : "Media de sesión"}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Desnivel</span>
              <Mountain className="size-3.5 text-primary" />
            </div>
            <div className="mt-1 text-lg font-bold">
              {detail ? `+${detail.elevationGain}` : "—"}{" "}
              <small className="text-xs font-normal text-muted-foreground">m</small>
            </div>
            <div className="mt-0.5 text-[10px] text-muted-foreground">
              {detail && detail.elevationLoss > 0
                ? `Descenso: -${detail.elevationLoss} m`
                : "Desnivel positivo"}
            </div>
          </div>

          <div className="rounded-md border border-border bg-background/60 p-3">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>Carga & Energía</span>
              <Zap className="size-3.5 text-primary" />
            </div>
            <div className="mt-1 text-lg font-bold">
              {detail?.trainingLoad ? (
                <>
                  {detail.trainingLoad}{" "}
                  <small className="text-xs font-normal text-muted-foreground">load</small>
                </>
              ) : calories > 0 ? (
                <>
                  {calories}{" "}
                  <small className="text-xs font-normal text-muted-foreground">kcal</small>
                </>
              ) : (
                "—"
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
              {detail?.intensity ? <span>IF {detail.intensity}%</span> : null}
              {calories > 0 ? (
                <span className="inline-flex items-center gap-0.5">
                  <Flame className="size-3 text-amber-400" />
                  {calories} kcal
                </span>
              ) : null}
              {!detail?.intensity && !calories ? <span>Intervals.icu</span> : null}
            </div>
          </div>
        </div>

        {!coachDismissed && (coachLoading || coachError || effectiveCoachText) && (
          <div className="mt-4">
            <CoachAnalysisCard
              title="Coach IA · Análisis de la sesión"
              subtitle={
                savedAnalysis && !coachLoading && !coachError
                  ? `${detail?.name || target.title} · ${formatSavedCoachSubtitle(savedAnalysis)}`
                  : detail?.name || target.title
              }
              loading={coachLoading}
              text={effectiveCoachText}
              error={coachError}
              onRetry={() => void runSessionCoachAnalysis()}
              onClose={() => {
                abortRef.current?.abort();
                setCoachLoading(false);
                setCoachError("");
                setCoachDismissed(true);
              }}
            />
          </div>
        )}

        {target.isRun &&
          shoes &&
          shoes.length > 0 &&
          onAssignShoe &&
          (() => {
            const effectiveShoeId = assignedShoeId ?? resolvedShoe?.id ?? "";
            const effectiveShoeName = effectiveShoeId
              ? (shoes.find((s) => s.id === effectiveShoeId)?.name ??
                resolvedShoe?.name ??
                "Sin asignar")
              : "Sin asignar";
            return (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-background/50 px-3 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <Footprints className="size-3.5 text-primary" />
                  <span className="text-muted-foreground">Zapatilla:</span>
                  <strong className="text-foreground">{effectiveShoeName}</strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] text-muted-foreground">Cambiar:</span>
                  <select
                    aria-label="Zapatilla"
                    value={effectiveShoeId}
                    onChange={(e) => onAssignShoe(target.key, e.target.value)}
                    className="h-7 rounded border border-border bg-background px-2 text-xs text-foreground"
                  >
                    <option value="">Seleccionar zapatilla</option>
                    {shoes.map((sh) => (
                      <option key={sh.id} value={sh.id}>
                        {sh.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })()}

        {zoneSum > 0 && (
          <section className="mt-5 rounded-md border border-border bg-background/50 p-3.5">
            <div className="mb-2 flex items-center justify-between text-xs font-semibold">
              <span>Zonas cardíacas</span>
              <span className="text-[11px] font-normal text-muted-foreground">
                Tiempo total en zonas: {duration(zoneSum)}
              </span>
            </div>
            <div className="zone-bar">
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
            <div className="mt-2.5 grid grid-cols-5 gap-1.5 text-center">
              {Array.from({ length: 5 }, (_, i) => {
                const secs = zones[i] ?? 0;
                const pct = zoneSum ? Math.round((secs / zoneSum) * 100) : 0;
                return (
                  <div key={i} className="rounded border border-border/70 bg-card/70 px-1.5 py-1.5">
                    <div className={`text-[10px] font-bold zone-text-${i + 1}`}>Z{i + 1}</div>
                    <div className="mt-0.5 text-[11px] font-semibold text-foreground">{pct}%</div>
                    <div className="text-[9px] text-muted-foreground">
                      {secs
                        ? `${Math.floor(secs / 60)}:${String(Math.floor(secs % 60)).padStart(2, "0")}`
                        : "0:00"}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {route.length >= 2 && (
          <ActivityRouteMap route={route} activityName={detail?.name || target.title} />
        )}

        <section className="mt-5">
          <div className="mb-2.5 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase text-foreground">
              <ActivityIcon className="size-3.5 text-primary" />
              Parciales por kilómetro (ritmo, ppm y desnivel)
            </h3>
            {splits.length > 0 && (
              <span className="text-[11px] text-muted-foreground">{splits.length} tramos</span>
            )}
          </div>

          {loading && splits.length === 0 && (
            <div className="flex items-center gap-2 rounded-md border border-border bg-background/50 p-4 text-xs text-muted-foreground">
              <LoaderCircle className="size-4 animate-spin text-primary" />
              <span>
                Descargando recorrido GPS, parciales por km e intervalos desde Intervals.icu…
              </span>
            </div>
          )}

          {error && (
            <div className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-xs text-foreground">
              {error}
            </div>
          )}

          {splits.length > 0 ? (
            <div className="overflow-x-auto rounded-md border border-border bg-background/50">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-border text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-3 py-2 font-semibold">Tramo</th>
                    <th className="px-3 py-2 font-semibold">Tiempo</th>
                    <th className="px-3 py-2 font-semibold">Ritmo</th>
                    <th className="px-3 py-2 font-semibold">Pulsaciones</th>
                    <th className="px-3 py-2 font-semibold">Desnivel</th>
                    <th className="px-3 py-2 text-right font-semibold">Cadencia</th>
                  </tr>
                </thead>
                <tbody>
                  {splits.map((s, idx) => {
                    const paceSec = paceToSeconds(s.pace);
                    const paceRatio =
                      paceSec && maxPaceSec > minPaceSec
                        ? Math.max(
                            22,
                            Math.round(
                              100 - ((paceSec - minPaceSec) / (maxPaceSec - minPaceSec)) * 70,
                            ),
                          )
                        : 75;
                    const hrRatio =
                      s.hr && maxSplitHr ? Math.max(25, Math.round((s.hr / maxSplitHr) * 100)) : 0;
                    const z = s.hr ? zone(s.hr, sessionThresholdHr) : 0;
                    return (
                      <tr
                        key={`${s.label}-${idx}`}
                        className="border-b border-border/50 last:border-b-0 hover:bg-secondary/30"
                      >
                        <td className="px-3 py-2 font-medium text-foreground">
                          {splitLengthLabel(s)}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">
                          {s.seconds
                            ? `${Math.floor(s.seconds / 60)}:${String(s.seconds % 60).padStart(2, "0")}`
                            : "—"}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <span className="w-10 tabular-nums font-semibold">{s.pace}</span>
                            {paceSec > 0 && (
                              <div className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-secondary sm:block">
                                <div
                                  className="h-full rounded-full bg-primary"
                                  style={{ width: `${paceRatio}%` }}
                                />
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2">
                          {s.hr > 0 ? (
                            <div className="flex items-center gap-1.5">
                              <Heart className="size-3 !text-red-500" />
                              <span className={`w-12 tabular-nums font-semibold zone-text-${z}`}>
                                {s.hr} ppm
                              </span>
                              <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-secondary sm:block">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${hrRatio}%`,
                                    background: `var(--zone-${z})`,
                                  }}
                                />
                              </div>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="px-3 py-2 tabular-nums text-muted-foreground">
                          {s.elevationGain > 0 || s.elevationLoss > 0
                            ? `+${s.elevationGain} / -${s.elevationLoss} m`
                            : "—"}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                          {s.cadence > 0 ? `${s.cadence} ppm` : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : !loading ? (
            <div className="rounded-md border border-dashed border-border bg-background/30 p-4 text-xs text-muted-foreground">
              {target.source !== "Garmin"
                ? "Esta sesión fue registrada manualmente y no tiene parciales GPS de Intervals.icu."
                : hasApiKey
                  ? "Todavía no se han descargado los parciales km a km para esta actividad. Pulsa Actualizar para traerlos desde Intervals.icu."
                  : "Configura tu API Key de Intervals.icu en Configuración API para descargar los parciales por km, desnivel y pulsaciones tramo a tramo."}
            </div>
          ) : null}
        </section>

        {intervals.length > 0 && (
          <section className="mt-5">
            <h3 className="mb-2 text-xs font-semibold tracking-wide uppercase text-foreground">
              Intervalos y vueltas detectadas ({intervals.length})
            </h3>
            <div className="grid gap-1.5">
              {intervals.map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-border/70 bg-background/50 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                        item.type === "RECOVERY"
                          ? "bg-secondary text-muted-foreground"
                          : "bg-primary/15 text-primary"
                      }`}
                    >
                      {item.label}
                    </span>
                    <span className="text-muted-foreground">
                      {item.distanceM >= 1000
                        ? `${num(item.distanceM / 1000, 2)} km`
                        : `${item.distanceM} m`}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span>
                      {Math.floor(item.seconds / 60)}:{String(item.seconds % 60).padStart(2, "0")}
                    </span>
                    <span className="font-semibold">{item.pace} /km</span>
                    {item.hr > 0 && (
                      <span
                        className={`inline-flex items-center gap-1 zone-text-${zone(item.hr, sessionThresholdHr)}`}
                      >
                        <Heart className="size-3 !text-red-500" />
                        {item.hr} ppm
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {(onSaveNotes || target.notes) && (
          <section className="mt-4 rounded-md border border-border bg-background/40 p-3 text-xs">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-foreground">
                Observaciones del entrenamiento (para Coach IA)
              </span>
              {notesSavedNotice && (
                <span className="text-[10px] font-medium text-primary">Guardadas</span>
              )}
            </div>
            {onSaveNotes ? (
              <div className="space-y-2">
                <textarea
                  aria-label="Observaciones del entrenamiento"
                  rows={2}
                  maxLength={MAX_SESSION_NOTES_LENGTH}
                  value={notesDraft}
                  onChange={(e) => {
                    setNotesDraft(e.target.value);
                    setNotesSavedNotice(false);
                  }}
                  placeholder="Añade sensaciones, molestias, terreno, sueño o nutrición para que el Coach IA las tenga en cuenta..."
                  className="min-h-[60px] w-full resize-y rounded-[4px] border border-border bg-secondary px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
                {sanitizeSessionNotes(notesDraft) !== sanitizeSessionNotes(target.notes) && (
                  <div className="flex justify-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-7 text-[11px]"
                      onClick={() => {
                        onSaveNotes(target.key, sanitizeSessionNotes(notesDraft));
                        setNotesSavedNotice(true);
                      }}
                    >
                      Guardar observaciones
                    </Button>
                  </div>
                )}
              </div>
            ) : (
              <p className="whitespace-pre-wrap text-muted-foreground">{target.notes}</p>
            )}
          </section>
        )}

        {detail?.description && (
          <section className="mt-3 rounded-md border border-border bg-background/40 p-3 text-xs text-muted-foreground">
            <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-foreground">
              Notas de la actividad (Intervals.icu)
            </div>
            <p className="whitespace-pre-wrap">{detail.description}</p>
          </section>
        )}
      </DialogContent>
    </Dialog>
  );
}
