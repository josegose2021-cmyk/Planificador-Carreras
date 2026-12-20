import { useState } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Clock,
  Footprints,
  Heart,
  Mountain,
  Plus,
  Replace,
  Timer,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import {
  duration,
  formatStartTime,
  MAX_SESSION_NOTES_LENGTH,
  replacementCandidates,
  sanitizeSessionNotes,
  type Activity,
  type Results,
  type Session,
} from "@/lib/training";

export function ActivityInboxReview({
  activity,
  count,
  sessions,
  results,
  onResolve,
}: {
  activity: Activity;
  count: number;
  sessions: Session[];
  results: Results;
  onResolve: (session: Session | null, notes?: string) => void;
}) {
  const candidates = replacementCandidates(activity, sessions);
  const [mode, setMode] = useState<"ask" | "replace">("ask");
  const [notes, setNotes] = useState("");
  const [targetId, setTargetId] = useState(() => {
    const firstPending = candidates.find((s) => !results[s.id]?.completed);
    return firstPending?.id ?? candidates[0]?.id ?? "";
  });
  const [confirmed, setConfirmed] = useState(false);
  const target = candidates.find((s) => s.id === targetId);
  const overwrites = target ? Boolean(results[target.id]?.completed) : false;
  const date = new Date(`${activity.start_date_local.slice(0, 10)}T12:00:00`);
  const startTime = formatStartTime(activity.start_date_local);
  const elevGain = Math.round(activity.total_elevation_gain ?? 0);
  const avgHr = Math.round(activity.average_heartrate ?? 0);
  const sortedCandidates = [...candidates].sort(
    (a, b) => Number(Boolean(results[a.id]?.completed)) - Number(Boolean(results[b.id]?.completed)),
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>Entrenamiento fuera de fecha del plan</DialogTitle>
        <DialogDescription>
          {activity.name?.trim() ? `${activity.name.trim()} · ` : ""}
          {date.toLocaleDateString("es", { weekday: "long", day: "numeric", month: "long" })}
          {startTime ? ` · ${startTime}` : ""} · {count}{" "}
          {count === 1 ? "pendiente de decidir" : "pendientes de decidir"}
        </DialogDescription>
      </DialogHeader>
      <div className="dialog-form">
        <div className="flex flex-wrap gap-4 rounded-md border border-border bg-background/50 px-3 py-2.5 text-xs text-foreground">
          <span className="flex items-center gap-1.5 font-semibold">
            <Footprints className="size-3.5 text-primary" />
            {((activity.distance ?? 0) / 1000).toLocaleString("es", {
              maximumFractionDigits: 2,
            })}{" "}
            km
          </span>
          <span className="flex items-center gap-1.5">
            <Timer className="size-3.5 text-muted-foreground" />
            {duration(activity.moving_time ?? 0)}
          </span>
          {startTime && (
            <span className="flex items-center gap-1.5">
              <Clock className="size-3.5 text-muted-foreground" />
              {startTime}
            </span>
          )}
          {elevGain > 0 && (
            <span className="flex items-center gap-1.5">
              <Mountain className="size-3.5 text-muted-foreground" />+{elevGain} m
            </span>
          )}
          {avgHr > 0 && (
            <span className="flex items-center gap-1.5">
              <Heart className="size-3.5 !text-red-500" />
              {avgHr} ppm
            </span>
          )}
        </div>

        {mode === "ask" ? (
          <div className="space-y-3">
            <div className="rounded-md border border-border bg-secondary/40 p-3.5">
              <p className="text-sm font-semibold text-foreground">
                ¿Este entrenamiento sustituye a alguno de los planeados?
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Este día no tiene ninguna sesión programada en tu plan. Elige si reemplaza a una
                sesión planificada de la semana o si se añade conservando todas las demás.
              </p>
            </div>

            <div className="grid gap-2.5">
              <Button
                type="button"
                variant="outline"
                className="h-auto justify-start gap-3 px-4 py-3 text-left"
                disabled={candidates.length === 0}
                onClick={() => setMode("replace")}
              >
                <Replace className="size-4 shrink-0 text-primary" />
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-xs font-semibold text-foreground">
                    Sí, sustituye a un entrenamiento planeado
                  </span>
                  <span className="text-[11px] font-normal text-muted-foreground">
                    {candidates.length > 0
                      ? "Se añade este entrenamiento y se quita el planificado que elijas."
                      : "No hay sesiones planificadas en esta semana para sustituir."}
                  </span>
                </div>
              </Button>

              <Button
                type="button"
                className="h-auto justify-start gap-3 px-4 py-3 text-left"
                onClick={() => onResolve(null, sanitizeSessionNotes(notes))}
              >
                <Plus className="size-4 shrink-0" />
                <div className="flex flex-col items-start gap-0.5">
                  <span className="text-xs font-semibold">
                    No, añadir y conservar el resto del plan
                  </span>
                  <span className="text-[11px] font-normal opacity-85">
                    Se añade en su fecha sin quitar ni modificar ninguna sesión planeada.
                  </span>
                </div>
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-semibold text-foreground">
                Elige la sesión planificada que quieres sustituir y quitar:
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 gap-1 px-2 text-[11px]"
                onClick={() => {
                  setMode("ask");
                  setConfirmed(false);
                }}
              >
                <ArrowLeft className="size-3" />
                Volver
              </Button>
            </div>

            <div className="grid max-h-60 gap-2 overflow-y-auto pr-1">
              {sortedCandidates.map((s) => {
                const isSelected = s.id === targetId;
                const done = Boolean(results[s.id]?.completed);
                const sDate = new Date(`${s.date}T12:00:00`).toLocaleDateString("es", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                });
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setTargetId(s.id);
                      setConfirmed(false);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-md border px-3 py-2.5 text-left transition-colors ${
                      isSelected
                        ? "border-primary bg-primary/10"
                        : "border-border bg-background/60 hover:border-muted-foreground"
                    }`}
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-foreground">
                        <span className="inline-flex items-center gap-1 capitalize">
                          <CalendarDays className="size-3 text-primary" />
                          {sDate}
                        </span>
                        <span>· {s.type}</span>
                        <span>· {s.km} km</span>
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">{s.goal}</div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                          done
                            ? "bg-amber-500/15 text-amber-400"
                            : "bg-secondary text-muted-foreground"
                        }`}
                      >
                        {done ? "Ya completada" : "Sin hacer"}
                      </span>
                      {isSelected && <Check className="size-4 text-primary" />}
                    </div>
                  </button>
                );
              })}
            </div>

            {overwrites && (
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                Esta sesión ya tenía datos guardados. Confirmar que quieres reemplazarlos.
              </label>
            )}

            <div className="dialog-actions">
              <Button
                type="button"
                variant="outline"
                onClick={() => onResolve(null, sanitizeSessionNotes(notes))}
              >
                <Plus />
                Mejor conservar el resto
              </Button>
              <Button
                type="button"
                disabled={!target || (overwrites && !confirmed)}
                onClick={() => {
                  if (target) onResolve(target, sanitizeSessionNotes(notes));
                }}
              >
                <Replace />
                Sustituir y quitar planificada
              </Button>
            </div>
          </div>
        )}

        <label>
          Observaciones (opcional, para Coach IA)
          <textarea
            name="notes"
            rows={2}
            maxLength={MAX_SESSION_NOTES_LENGTH}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ej. Sensaciones, terreno, viento, molestias..."
            className="min-h-[60px] w-full resize-y rounded-[4px] border border-border bg-secondary px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </label>
      </div>
    </>
  );
}
