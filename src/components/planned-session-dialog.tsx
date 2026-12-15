import { useMemo, useState, type FormEvent } from "react";
import { CalendarDays, Check, Footprints, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  isDate,
  SESSION_TYPES,
  sessionBreakdown,
  weekDays,
  type MilestoneSpec,
  type Session,
  type SessionType,
  type TargetModality,
} from "@/lib/training";

const num = (n: number) => n.toLocaleString("es", { maximumFractionDigits: 2 });

const dayLabel = (d: string) =>
  new Date(`${d}T12:00:00`).toLocaleDateString("es", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });

export interface PlannedSessionPatch {
  type: SessionType;
  km: number;
  goal: string;
  gels: number;
  date: string;
}

export function PlannedSessionDialog({
  session,
  originalSession,
  totalWeeks,
  weekLabelsMap,
  thresholdHr,
  targetSeconds,
  milestonesList,
  modality,
  elevationGain,
  carbsPerGel,
  carbsPerHourTarget,
  hasManualGelsOverride = false,
  onClose,
  onSave,
  onRestoreOriginal,
  onSwitchToRegister,
}: {
  session: Session | null;
  originalSession: Session | null;
  totalWeeks: number;
  weekLabelsMap: Record<number, string>;
  thresholdHr: number;
  targetSeconds: number;
  milestonesList: readonly MilestoneSpec[];
  modality?: TargetModality;
  elevationGain?: number;
  carbsPerGel?: number;
  carbsPerHourTarget?: number;
  hasManualGelsOverride?: boolean;
  onClose: () => void;
  onSave: (patch: PlannedSessionPatch) => void;
  onRestoreOriginal: () => void;
  onSwitchToRegister: () => void;
}) {
  return (
    <Dialog
      open={session !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto border-border bg-card text-foreground">
        {session && (
          <PlannedSessionForm
            key={session.id}
            session={session}
            originalSession={originalSession ?? session}
            totalWeeks={totalWeeks}
            weekLabelsMap={weekLabelsMap}
            thresholdHr={thresholdHr}
            targetSeconds={targetSeconds}
            milestonesList={milestonesList}
            modality={modality}
            elevationGain={elevationGain}
            carbsPerGel={carbsPerGel}
            carbsPerHourTarget={carbsPerHourTarget}
            hasManualGelsOverride={hasManualGelsOverride}
            onSave={onSave}
            onRestoreOriginal={onRestoreOriginal}
            onSwitchToRegister={onSwitchToRegister}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function PlannedSessionForm({
  session,
  originalSession,
  totalWeeks,
  weekLabelsMap,
  thresholdHr,
  targetSeconds,
  milestonesList,
  modality,
  elevationGain,
  carbsPerGel,
  carbsPerHourTarget,
  hasManualGelsOverride,
  onSave,
  onRestoreOriginal,
  onSwitchToRegister,
}: {
  session: Session;
  originalSession: Session;
  totalWeeks: number;
  weekLabelsMap: Record<number, string>;
  thresholdHr: number;
  targetSeconds: number;
  milestonesList: readonly MilestoneSpec[];
  modality?: TargetModality;
  elevationGain?: number;
  carbsPerGel?: number;
  carbsPerHourTarget?: number;
  hasManualGelsOverride: boolean;
  onSave: (patch: PlannedSessionPatch) => void;
  onRestoreOriginal: () => void;
  onSwitchToRegister: () => void;
}) {
  const days = useMemo(() => weekDays(session.date), [session.date]);
  const initialAutoBreakdown = useMemo(
    () =>
      sessionBreakdown(session, {
        totalWeeks,
        weekLabels: weekLabelsMap,
        thresholdHr,
        targetSeconds,
        milestones: milestonesList,
        modality,
        elevationGain,
        carbsPerGel,
        carbsPerHourTarget,
      }),
    [
      session,
      totalWeeks,
      weekLabelsMap,
      thresholdHr,
      targetSeconds,
      milestonesList,
      modality,
      elevationGain,
      carbsPerGel,
      carbsPerHourTarget,
    ],
  );
  const [type, setType] = useState<SessionType>(session.type);
  const [kmStr, setKmStr] = useState(String(session.km));
  const [gelsEdited, setGelsEdited] = useState(hasManualGelsOverride);
  const [gelsStr, setGelsStr] = useState(
    hasManualGelsOverride ? String(session.gels) : String(initialAutoBreakdown.nutrition.gels),
  );
  const [goal, setGoal] = useState(session.goal);
  const [date, setDate] = useState(session.date);
  const [error, setError] = useState("");

  const parsedKm = Number(kmStr.replace(",", "."));
  const previewKm =
    Number.isFinite(parsedKm) && parsedKm >= 0 ? Math.min(300, parsedKm) : session.km;
  const parsedGels = Number(gelsStr);
  const previewGels =
    Number.isFinite(parsedGels) && parsedGels >= 0 ? Math.min(30, Math.round(parsedGels)) : 0;

  const draftSession: Session = useMemo(
    () => ({
      ...session,
      type,
      km: previewKm,
      gels: previewGels,
      goal: goal.trim() || session.goal,
      date: isDate(date) ? date : session.date,
    }),
    [session, type, previewKm, previewGels, goal, date],
  );

  const breakdown = useMemo(
    () =>
      sessionBreakdown(draftSession, {
        totalWeeks,
        weekLabels: weekLabelsMap,
        thresholdHr,
        targetSeconds,
        milestones: milestonesList,
        modality,
        elevationGain,
        carbsPerGel,
        carbsPerHourTarget,
        respectSessionGels: gelsEdited,
      }),
    [
      draftSession,
      totalWeeks,
      weekLabelsMap,
      thresholdHr,
      targetSeconds,
      milestonesList,
      modality,
      elevationGain,
      carbsPerGel,
      carbsPerHourTarget,
      gelsEdited,
    ],
  );

  const originalAutoGels = useMemo(
    () =>
      sessionBreakdown(originalSession, {
        totalWeeks,
        weekLabels: weekLabelsMap,
        thresholdHr,
        targetSeconds,
        milestones: milestonesList,
        modality,
        elevationGain,
        carbsPerGel,
        carbsPerHourTarget,
      }).nutrition.gels,
    [
      originalSession,
      totalWeeks,
      weekLabelsMap,
      thresholdHr,
      targetSeconds,
      milestonesList,
      modality,
      elevationGain,
      carbsPerGel,
      carbsPerHourTarget,
    ],
  );

  const displayedGels = gelsEdited ? previewGels : breakdown.nutrition.gels;
  const hasChangesVsOriginal =
    type !== originalSession.type ||
    Math.abs(previewKm - originalSession.km) > 0.001 ||
    (gelsEdited && previewGels !== originalAutoGels) ||
    hasManualGelsOverride ||
    (goal.trim() || originalSession.goal) !== originalSession.goal ||
    date !== originalSession.date;

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const kmValue = Number(kmStr.replace(",", "."));
    if (!Number.isFinite(kmValue) || kmValue < 0 || kmValue > 300) {
      setError("Introduce una distancia objetivo entre 0 y 300 km.");
      return;
    }
    const gelsValue = gelsEdited ? Number(gelsStr) : breakdown.nutrition.gels;
    if (!Number.isFinite(gelsValue) || gelsValue < 0 || gelsValue > 30) {
      setError("Introduce un número de geles entre 0 y 30.");
      return;
    }
    const trimmedGoal = goal.trim().slice(0, 200);
    if (!trimmedGoal) {
      setError("Escribe el objetivo o descripción del entrenamiento.");
      return;
    }
    const minDay = days[0] ?? session.date;
    const maxDay = days[6] ?? session.date;
    if (!isDate(date) || date < minDay || date > maxDay) {
      setError("El día debe estar dentro de esta semana del plan.");
      return;
    }
    setError("");
    onSave({
      type,
      km: Math.round(kmValue * 100) / 100,
      gels: Math.round(gelsValue),
      goal: trimmedGoal,
      date,
    });
  }

  return (
    <>
      <DialogHeader className="text-left">
        <DialogTitle>Editar sesión planificada</DialogTitle>
        <DialogDescription>
          Semana {session.week} · {dayLabel(date)} · {type} · {num(previewKm)} km objetivo
        </DialogDescription>
      </DialogHeader>

      {session.specialRace ? (
        <div
          className="rounded-md border border-border/80 bg-background/60 p-3 text-xs"
          data-testid="planned-session-live-preview"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-primary">
            <span>Carrera especial</span>
            {typeof session.elevationGain === "number" && session.elevationGain > 0 && (
              <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[10px] text-primary">
                Desnivel: +{session.elevationGain} m
              </span>
            )}
          </div>
          <p className="mt-1.5 text-xs font-medium text-foreground">{draftSession.goal}</p>
        </div>
      ) : (
        <div
          className="rounded-md border border-border/80 bg-background/60 p-3 text-xs"
          data-testid="planned-session-live-preview"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wider text-primary">
            <span>{breakdown.phase}</span>
            {breakdown.milestoneName && (
              <span className="rounded bg-primary/15 px-1.5 py-0.5 text-[9px] text-primary">
                {breakdown.milestoneName}
              </span>
            )}
          </div>
          <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
            {breakdown.structure}
          </p>
          <div className="mt-2.5 grid grid-cols-2 gap-2 border-t border-border/60 pt-2.5 text-[10px] sm:grid-cols-4">
            <div>
              <div className="text-[8px] uppercase tracking-wider text-muted-foreground">
                Zona objetivo
              </div>
              <div className="mt-0.5 font-semibold text-foreground">{breakdown.targetZone}</div>
            </div>
            <div>
              <div className="text-[8px] uppercase tracking-wider text-muted-foreground">
                Ritmo previsto
              </div>
              <div className="mt-0.5 font-semibold text-foreground">{breakdown.targetPace}</div>
            </div>
            <div>
              <div className="text-[8px] uppercase tracking-wider text-muted-foreground">
                Duración aprox.
              </div>
              <div className="mt-0.5 font-semibold text-foreground">{breakdown.estimatedTime}</div>
            </div>
            <div>
              <div className="text-[8px] uppercase tracking-wider text-muted-foreground">
                Hidratación
              </div>
              <div className="mt-0.5 font-semibold text-foreground">{breakdown.hydration}</div>
            </div>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} className="dialog-form">
        <fieldset>
          <legend>Tipo de carrera</legend>
          <div className="quick-days" role="group" aria-label="Tipo de carrera">
            {SESSION_TYPES.map((t) => (
              <Button
                key={t}
                type="button"
                size="sm"
                variant={type === t ? "secondary" : "outline"}
                aria-pressed={type === t}
                onClick={() => setType(t)}
              >
                {t}
              </Button>
            ))}
          </div>
        </fieldset>

        <div className="form-grid">
          <label>
            Km objetivo
            <input
              name="plannedKm"
              type="number"
              min="0"
              max="300"
              step="0.1"
              value={kmStr}
              onChange={(e) => setKmStr(e.target.value)}
              required
            />
          </label>
          <label>
            Geles previstos
            <input
              name="plannedGels"
              type="number"
              min="0"
              max="30"
              step="1"
              value={gelsEdited ? gelsStr : String(displayedGels)}
              onChange={(e) => {
                setGelsEdited(true);
                setGelsStr(e.target.value);
              }}
              required
            />
          </label>
        </div>

        <label>
          Objetivo / descripción del entrenamiento
          <textarea
            name="plannedGoal"
            rows={2}
            maxLength={200}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            className="w-full resize-none rounded-[4px] border border-border bg-secondary px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            placeholder="Ej. 18 km Z2 + 4 km a ritmo maratón"
            required
          />
        </label>

        <div className="space-y-2">
          <label>
            Día dentro de la semana {session.week}
            <input
              name="plannedDate"
              type="date"
              value={date}
              min={days[0] ?? session.date}
              max={days[6] ?? session.date}
              onChange={(e) => setDate(e.target.value)}
              required
            />
          </label>
          <div className="quick-days" aria-label="Días de esta semana">
            {days.map((d) => (
              <Button
                key={d}
                type="button"
                size="sm"
                variant={d === date ? "secondary" : "outline"}
                aria-pressed={d === date}
                onClick={() => setDate(d)}
              >
                <CalendarDays className="size-3" />
                {dayLabel(d)}
              </Button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {hasChangesVsOriginal && (
              <Button type="button" variant="outline" size="sm" onClick={onRestoreOriginal}>
                <RotateCcw />
                Restaurar original
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={onSwitchToRegister}>
              <Footprints />
              Registrar entreno hecho
            </Button>
          </div>
          <Button type="submit">
            <Check />
            Guardar cambios
          </Button>
        </div>
      </form>
    </>
  );
}
