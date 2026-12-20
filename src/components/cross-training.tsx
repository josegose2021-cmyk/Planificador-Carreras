import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Activity,
  Bike,
  Check,
  ChevronLeft,
  ChevronRight,
  Dumbbell,
  Flame,
  Heart,
  Pencil,
  Plus,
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
import {
  crossSummary,
  crossTrainingForWeek,
  currentWeek,
  duration,
  getWeekStrengthTransferRecommendation,
  isDate,
  MAX_SESSION_NOTES_LENGTH,
  parseDuration,
  plan,
  roundTo2Decimals,
  sanitizeSessionNotes,
  sortCrossTraining,
  START,
  weekDays,
  weekLabels,
  type ActivityDetails,
  type CrossCategory,
  type CrossTraining,
  type Session,
  type TargetModality,
} from "@/lib/training";

const labels = { gym: "Gimnasio", bike: "Bici", other: "Otro" };
const icons = { gym: Dumbbell, bike: Bike, other: Activity };
const types: Record<string, string> = {
  WeightTraining: "Fuerza",
  Strength: "Fuerza",
  Workout: "Gimnasio",
  Ride: "Ciclismo",
  VirtualRide: "Bici indoor",
  MountainBikeRide: "Bici de montaña",
  Swim: "Natación",
};
const num = (value: number) => value.toLocaleString("es", { maximumFractionDigits: 1 });

function findWeekForCrossDate(date: string, sessions: Session[]): number | null {
  const seenWeeks = new Set<number>();
  for (const session of sessions) {
    if (seenWeeks.has(session.week)) continue;
    seenWeeks.add(session.week);
    if (weekDays(session.date).includes(date)) {
      return session.week;
    }
  }
  return null;
}

export function CrossTrainingSection({
  extras,
  today,
  onSave,
  onInspect,
  sessions = plan,
  startDate = START,
  totalWeeks = 21,
  weekLabelsMap = weekLabels,
  modality,
  activityDetails = {},
}: {
  extras: CrossTraining[];
  today: string;
  onSave: (extra: CrossTraining) => void;
  onInspect?: (extra: CrossTraining) => void;
  sessions?: Session[];
  startDate?: string;
  totalWeeks?: number;
  weekLabelsMap?: Record<number, string>;
  modality?: TargetModality;
  activityDetails?: ActivityDetails;
}) {
  const [filter, setFilter] = useState<CrossCategory | "all">("all");
  const [editing, setEditing] = useState<CrossTraining | null>(null);
  const [adding, setAdding] = useState(false);
  const actualWeek = currentWeek(today, startDate, totalWeeks);
  const userPickedWeekRef = useRef(false);
  const [selected, setSelected] = useState<number | "all">(() => {
    const defaultWeekHasExtras = crossTrainingForWeek(extras, actualWeek, sessions).length > 0;
    const hasOutOfPlanExtras = extras.some(
      (extra) => findWeekForCrossDate(extra.date, sessions) === null,
    );
    if (today < startDate && !defaultWeekHasExtras && hasOutOfPlanExtras) {
      return "all";
    }
    return actualWeek;
  });
  useEffect(() => {
    userPickedWeekRef.current = false;
  }, [today, startDate, totalWeeks]);
  useEffect(() => {
    if (userPickedWeekRef.current) return;
    const defaultWeek = currentWeek(today, startDate, totalWeeks);
    const defaultWeekHasExtras = crossTrainingForWeek(extras, defaultWeek, sessions).length > 0;
    const hasOutOfPlanExtras = extras.some(
      (extra) => findWeekForCrossDate(extra.date, sessions) === null,
    );
    if (today < startDate && !defaultWeekHasExtras && hasOutOfPlanExtras) {
      setSelected("all");
    } else {
      setSelected(defaultWeek);
    }
  }, [today, startDate, totalWeeks, extras, sessions]);
  const selectWeek = (week: number | "all") => {
    userPickedWeekRef.current = true;
    setSelected(week);
  };
  const weekExtras = crossTrainingForWeek(extras, selected, sessions);
  const summary = crossSummary(weekExtras);
  const visible = sortCrossTraining(weekExtras, filter === "all" ? undefined : filter);
  const weekSession = sessions.find((session) => session.week === selected);
  const dates = weekSession ? weekDays(weekSession.date) : [];
  const strengthTransfer =
    typeof selected === "number"
      ? getWeekStrengthTransferRecommendation({
          week: selected,
          totalWeeks,
          weekLabels: weekLabelsMap,
          sessions,
          modality,
        })
      : null;
  const dateLabel = (date: string) =>
    new Date(`${date}T12:00:00`).toLocaleDateString("es", { day: "numeric", month: "short" });
  return (
    <section id="cross-training" className="cross-section" aria-labelledby="cross-title">
      <div className="training-heading">
        <h2 id="cross-title">Entrenamiento Cruzado y Extras</h2>
        <Button variant="outline" onClick={() => setAdding(true)}>
          <Plus />
          Añadir extra manual
        </Button>
      </div>
      <dl className="cross-summary">
        <div className="cross-gym">
          <dt>
            <Dumbbell />
            Sesiones de gimnasio / fuerza
          </dt>
          <dd>
            {summary.gym}
            <small>{summary.gym === 1 ? "sesión" : "sesiones"}</small>
          </dd>
        </div>
        <div className="cross-bike">
          <dt>
            <Bike />
            {selected === "all" ? "Bicicleta acumulada" : "Bicicleta"}
          </dt>
          <dd>
            {summary.bike}
            <small>
              {summary.bike === 1 ? "sesión" : "sesiones"} · {num(summary.bikeKm)} km
            </small>
          </dd>
        </div>
        <div className="cross-other">
          <dt>
            <Activity />
            Otros entrenamientos
          </dt>
          <dd>
            {summary.other}
            <small>{summary.other === 1 ? "sesión" : "sesiones"}</small>
          </dd>
        </div>
        <div>
          <dt>
            <Timer />
            Tiempo de entrenamiento cruzado
          </dt>
          <dd>{duration(summary.seconds)}</dd>
        </div>
      </dl>
      <div className="week-controls">
        <div className="weeks" aria-label="Seleccionar semana de entrenamiento cruzado">
          {Array.from({ length: totalWeeks }, (_, i) => (
            <Button
              key={i}
              variant="ghost"
              aria-pressed={selected === i + 1}
              className={`week-button ${selected === i + 1 ? "selected" : ""} ${actualWeek === i + 1 ? "current" : ""}`}
              onClick={() => selectWeek(i + 1)}
            >
              S{i + 1}
              {actualWeek === i + 1 && <i />}
            </Button>
          ))}
        </div>
        <Button
          variant={selected === "all" ? "secondary" : "outline"}
          onClick={() => selectWeek("all")}
        >
          Todas las semanas
        </Button>
      </div>
      <div className="week-heading">
        <div className="week-title">
          {selected !== "all" && (
            <div className="week-arrows">
              <Button
                size="icon"
                variant="ghost"
                aria-label="Semana anterior de extras"
                disabled={selected === 1}
                onClick={() => selectWeek(selected - 1)}
              >
                <ChevronLeft />
              </Button>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Semana siguiente de extras"
                disabled={selected === totalWeeks}
                onClick={() => selectWeek(selected + 1)}
              >
                <ChevronRight />
              </Button>
            </div>
          )}
          <h3>
            {selected === "all"
              ? `Las ${totalWeeks} semanas · Extras`
              : `Semana ${selected} · Extras`}
          </h3>
          {selected === actualWeek && <span className="current-tag">SEMANA ACTUAL</span>}
          {dates[0] && dates[6] && (
            <span>
              {dateLabel(dates[0])} — {dateLabel(dates[6])}
            </span>
          )}
        </div>
      </div>
      {strengthTransfer?.recommended && strengthTransfer.recommendation && (
        <div
          className="mb-3 flex items-start gap-2 rounded-md border border-border/80 bg-background/50 px-3 py-2 text-xs"
          data-testid="cross-strength-transfer-note"
        >
          <Dumbbell className="mt-0.5 size-3.5 shrink-0 text-primary" />
          <div className="min-w-0">
            <span className="font-semibold text-foreground">{strengthTransfer.title}: </span>
            <span className="text-muted-foreground">
              {strengthTransfer.recommendation}. {strengthTransfer.detail}
            </span>
          </div>
        </div>
      )}
      <div className="cross-toolbar">
        <div className="filters" aria-label="Filtrar entrenamiento cruzado">
          {(
            [
              ["all", "Todos"],
              ["gym", "Gimnasio"],
              ["bike", "Bici"],
              ["other", "Otros"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              variant="ghost"
              aria-pressed={filter === value}
              className={filter === value ? "filter-active" : ""}
              onClick={() => setFilter(value)}
            >
              {label}
            </Button>
          ))}
        </div>
        <span>
          {visible.length} {visible.length === 1 ? "sesión" : "sesiones"}
        </span>
      </div>
      <div className="cross-grid">
        {visible.map((extra) => {
          const Icon = icons[extra.category];
          const inspectable = Boolean(onInspect);
          const startTime = activityDetails[extra.id]?.startTime;
          return (
            <article
              className={`cross-card cross-${extra.category} ${inspectable ? "cursor-pointer" : ""}`}
              key={extra.id}
              onClick={inspectable ? () => onInspect?.(extra) : undefined}
            >
              <div className="cross-card-top">
                <time dateTime={extra.date}>
                  {new Date(`${extra.date}T12:00:00`).toLocaleDateString("es", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                  {startTime ? ` · ${startTime}` : ""}
                </time>
                <span className="cross-source">
                  {extra.source}
                  {extra.source === "Garmin" && inspectable ? " · Ver detalle" : ""}
                </span>
              </div>
              <div className="cross-badge">
                <Icon />
                {labels[extra.category]}
              </div>
              <h3>{types[extra.type] ?? extra.type}</h3>
              <dl className="cross-stats">
                <div>
                  <dt>
                    <Timer />
                    Duración
                  </dt>
                  <dd>{duration(extra.seconds)}</dd>
                </div>
                {extra.category === "bike" && (
                  <div>
                    <dt>
                      <Bike />
                      Distancia
                    </dt>
                    <dd>
                      {num(extra.km)} <small>km</small>
                    </dd>
                  </div>
                )}
                {extra.hr > 0 && (
                  <div>
                    <dt>
                      <Heart className="!text-red-500" />
                      Pulsaciones medias
                    </dt>
                    <dd>
                      {num(extra.hr)} <small>ppm</small>
                    </dd>
                  </div>
                )}
                {extra.calories > 0 && (
                  <div>
                    <dt>
                      <Flame />
                      Calorías
                    </dt>
                    <dd>
                      {num(extra.calories)} <small>kcal</small>
                    </dd>
                  </div>
                )}
              </dl>
              {extra.notes && (
                <p
                  className="mt-2 line-clamp-2 border-t border-border/60 pt-2 text-[11px] leading-snug text-muted-foreground"
                  data-testid={`cross-notes-${extra.id}`}
                >
                  {extra.notes}
                </p>
              )}
              <Button
                variant="ghost"
                className="cross-edit"
                onClick={(e) => {
                  e.stopPropagation();
                  setEditing(extra);
                }}
              >
                <Pencil />
                Editar extra
              </Button>
            </article>
          );
        })}
      </div>
      {!visible.length && (
        <p className="no-sessions">
          {selected === "all"
            ? "No hay entrenamientos extra en este filtro."
            : "No hay entrenamientos extra en esta semana con el filtro seleccionado."}
        </p>
      )}
      <Dialog
        open={adding || editing !== null}
        onOpenChange={(open) => {
          if (!open) {
            setAdding(false);
            setEditing(null);
          }
        }}
      >
        <DialogContent className="max-h-[90vh] overflow-y-auto">
          {(adding || editing) && (
            <ExtraForm
              key={editing?.id ?? "new"}
              extra={editing}
              today={today}
              onSave={(extra) => {
                onSave(extra);
                userPickedWeekRef.current = true;
                const targetWeek = findWeekForCrossDate(extra.date, sessions) ?? "all";
                if (selected !== "all") {
                  setSelected(targetWeek);
                }
                if (filter !== "all" && filter !== extra.category) {
                  setFilter("all");
                }
                setAdding(false);
                setEditing(null);
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function ExtraForm({
  extra,
  today,
  onSave,
}: {
  extra: CrossTraining | null;
  today: string;
  onSave: (extra: CrossTraining) => void;
}) {
  const [category, setCategory] = useState<CrossCategory>(extra?.category ?? "gym");
  const [customName, setCustomName] = useState<string>(
    extra?.category === "other"
      ? (types[extra.type] ?? (extra.type === "Otro" ? "" : extra.type))
      : "",
  );
  const [error, setError] = useState("");
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    try {
      const date = String(data.get("date"));
      const seconds = parseDuration(String(data.get("time")));
      if (!isDate(date) || seconds <= 0)
        throw new Error("Revisa la fecha e introduce una duración mayor que cero.");
      const resolvedCustomName =
        category === "other"
          ? customName.trim() || String(data.get("customName") ?? "").trim()
          : "";
      const resolvedType =
        category === "other"
          ? resolvedCustomName || "Otro"
          : category === extra?.category
            ? extra.type
            : category === "gym"
              ? "Strength"
              : category === "bike"
                ? "Ride"
                : "Otro";
      const km = category === "bike" ? roundTo2Decimals(Number(data.get("km")) || 0) : 0;
      const hr = Math.round(Number(data.get("hr")) || 0);
      const calories = Math.round(Number(data.get("calories")) || 0);
      const notes = sanitizeSessionNotes(data.get("notes"));
      const metricsChanged =
        !extra ||
        extra.source !== "Garmin" ||
        date !== extra.date ||
        category !== extra.category ||
        resolvedType !== extra.type ||
        seconds !== Math.round(extra.seconds || 0) ||
        Math.abs(km - roundTo2Decimals(extra.km)) > 0.001 ||
        hr !== Math.round(extra.hr || 0) ||
        calories !== Math.round(extra.calories || 0);
      const fallbackId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      onSave({
        id: extra?.id ?? `manual-cross-${fallbackId}`,
        date,
        category,
        type: resolvedType,
        seconds,
        km,
        hr,
        calories,
        source: metricsChanged ? "manual" : "Garmin",
        ...(notes ? { notes } : {}),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Revisa los datos.");
    }
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {extra ? "Editar entrenamiento extra" : "Añadir entrenamiento extra"}
        </DialogTitle>
        <DialogDescription>Gimnasio, bici y otras actividades.</DialogDescription>
      </DialogHeader>
      <form className="dialog-form" onSubmit={submit}>
        <div className="quick-days" role="group" aria-label="Tipo de entrenamiento extra">
          {(["gym", "bike", "other"] as const).map((value) => {
            const Icon = icons[value];
            return (
              <Button
                key={value}
                type="button"
                variant={category === value ? "secondary" : "outline"}
                aria-pressed={category === value}
                onClick={() => setCategory(value)}
              >
                <Icon />
                {labels[value]}
              </Button>
            );
          })}
        </div>
        <div className="form-grid">
          {category === "other" && (
            <label style={{ gridColumn: "1 / -1" }}>
              Nombre del entrenamiento
              <input
                type="text"
                name="customName"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Ej. Pádel, Natación, Senderismo, Yoga, Escalada..."
                required
              />
            </label>
          )}
          <label>
            Fecha
            <input type="date" name="date" defaultValue={extra?.date ?? today} required />
          </label>
          <label>
            Duración (HH:MM:SS)
            <input
              name="time"
              defaultValue={duration(Math.round(extra?.seconds ?? 0))}
              placeholder="HH:MM:SS"
              required
            />
          </label>
          {category === "bike" && (
            <label>
              Distancia (km)
              <input
                type="number"
                name="km"
                min="0"
                step="0.01"
                defaultValue={roundTo2Decimals(extra?.km ?? 0)}
                required
              />
            </label>
          )}
          <label>
            Pulsaciones medias (opcional)
            <input
              type="number"
              name="hr"
              min="0"
              max="250"
              defaultValue={extra?.hr ? Math.round(extra.hr) : ""}
            />
          </label>
          <label>
            Calorías (opcional)
            <input
              type="number"
              name="calories"
              min="0"
              step="1"
              defaultValue={extra?.calories ? Math.round(extra.calories) : ""}
            />
          </label>
        </div>
        <label>
          Observaciones (para Coach IA)
          <textarea
            name="notes"
            rows={2}
            maxLength={MAX_SESSION_NOTES_LENGTH}
            defaultValue={extra?.notes ?? ""}
            placeholder="Ej. Sensaciones, peso levantado, molestias, fatiga, zona objetivo..."
            className="min-h-[68px] w-full resize-y rounded-[4px] border border-border bg-secondary px-2.5 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
          />
        </label>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <Button type="submit">
          <Check />
          Guardar extra
        </Button>
      </form>
    </>
  );
}
