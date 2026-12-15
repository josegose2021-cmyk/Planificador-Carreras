import { useMemo, useState, type ChangeEvent } from "react";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Flag,
  Footprints,
  Heart,
  Link2,
  Mountain,
  Plus,
  Sparkles,
  Target,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  CARBS_PER_GEL_OPTIONS,
  CARBS_PER_HOUR_OPTIONS,
  computeHrZones,
  computePlanStartDate,
  computeTrainingPaces,
  DEFAULT_CARBS_PER_GEL,
  defaultCarbsPerHourForExperience,
  DEFAULT_SUB4_PROFILE,
  DEFAULT_TRAINING_DAYS,
  duration,
  estimateLthr,
  generateTrainingPlan,
  isDate,
  normalizeCarbsPerGel,
  normalizeCarbsPerHour,
  normalizeTrainingDays,
  parseDuration,
  parseFlexibleDuration,
  predictMarathonRiegel,
  predictTargetTimeRiegel,
  THRESHOLD,
  type CustomMilestone,
  type ExperienceLevel,
  type MilestonePriority,
  type RecentRaceDistance,
  type RunnerProfile,
  type SessionsPerWeek,
  type TargetModality,
  type WeekdayIndex,
} from "@/lib/training";

const WEEKDAY_OPTIONS: readonly { index: WeekdayIndex; short: string; label: string }[] = [
  { index: 0, short: "Lun", label: "Lunes" },
  { index: 1, short: "Mar", label: "Martes" },
  { index: 2, short: "Mié", label: "Miércoles" },
  { index: 3, short: "Jue", label: "Jueves" },
  { index: 4, short: "Vie", label: "Viernes" },
  { index: 5, short: "Sáb", label: "Sábado" },
  { index: 6, short: "Dom", label: "Domingo" },
];

const EXPERIENCE_OPTIONS: readonly {
  id: ExperienceLevel;
  title: string;
  subtitle: string;
  detail: string;
}[] = [
  {
    id: "beginner",
    title: "Principiante / Primera vez",
    subtitle: "Enfoque protector y progresivo",
    detail: "Pico máximo limitado y -10% de volumen inicial para evitar lesiones.",
  },
  {
    id: "intermediate",
    title: "Intermedio",
    subtitle: "Equilibrio volumen y ritmo",
    detail: "Progresión equilibrada hacia el objetivo y bloques de calidad.",
  },
  {
    id: "experienced",
    title: "Experimentado",
    subtitle: "Carga completa del plan",
    detail: "Máxima exigencia de bloques, series y tiradas largas.",
  },
];

const MODALITY_OPTIONS: readonly {
  id: TargetModality;
  title: string;
  distance: string;
  recommendation: string;
  defaultWeeks: number;
  defaultSessions: SessionsPerWeek;
}[] = [
  {
    id: "half-marathon",
    title: "Media Maratón",
    distance: "21.1K",
    recommendation:
      "Recomendado: 3 o 4 días/semana (8-16 semanas). Enfoque en umbral y ritmo específico.",
    defaultWeeks: 12,
    defaultSessions: 4,
  },
  {
    id: "marathon",
    title: "Maratón",
    distance: "42.2K",
    recommendation:
      "Recomendado: 4 días/semana (16-21 semanas). Base aeróbica y tiradas de 28-32 km.",
    defaultWeeks: 21,
    defaultSessions: 4,
  },
  {
    id: "long-trail",
    title: "Trail Largo / Ultra",
    distance: "+42K con desnivel",
    recommendation:
      "Recomendado: 4 o 5 días/semana + fuerza/desnivel (16-24 semanas). Ritmo por Z2 y desnivel.",
    defaultWeeks: 20,
    defaultSessions: 4,
  },
];

const TARGET_PRESETS = ["1:40:00", "1:55:00", "3:45:00", "4:00:00"] as const;
const WEEK_PRESETS = [12, 16, 18, 21] as const;

const STEPS = [
  { id: 1, title: "Modalidad y fecha" },
  { id: 2, title: "Nivel y marca" },
  { id: 3, title: "Objetivo y pulso" },
  { id: 4, title: "Duración" },
  { id: 5, title: "Días e Hitos" },
  { id: 6, title: "Intervals.icu" },
] as const;

function defaultRaceDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 16 * 7);
  const day = d.getDay();
  if (day !== 0) d.setDate(d.getDate() + (7 - day));
  return d.toISOString().slice(0, 10);
}

function formatDateLong(date: string): string {
  if (!isDate(date)) return "—";
  return new Date(`${date}T12:00:00`).toLocaleDateString("es", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export interface OnboardingWizardProps {
  initialProfile?: RunnerProfile | null;
  initialAthleteId?: string;
  initialIntervalsKey?: string;
  isReconfiguring?: boolean;
  onCloudSignIn?: () => void;
  cloudBusy?: boolean;
  cloudUserEmail?: string | null;
  onComplete: (payload: {
    profile: RunnerProfile;
    athleteId: string;
    intervalsKey: string;
    resetResults?: boolean;
  }) => void;
  onLoadExample: () => void;
  onImportBackup?: (rawJson: string) => void;
  onCancel?: () => void;
}

export function OnboardingWizard({
  initialProfile,
  initialAthleteId = "",
  initialIntervalsKey = "",
  isReconfiguring = false,
  onCloudSignIn,
  cloudBusy = false,
  cloudUserEmail = null,
  onComplete,
  onLoadExample,
  onImportBackup,
  onCancel,
}: OnboardingWizardProps) {
  const [step, setStep] = useState(1);
  const [name, setName] = useState(initialProfile?.name ?? "");
  const [raceName, setRaceName] = useState(initialProfile?.raceName ?? "");
  const [raceDate, setRaceDate] = useState(initialProfile?.raceDate ?? defaultRaceDate());
  const [modality, setModality] = useState<TargetModality>(initialProfile?.modality ?? "marathon");
  const [elevationGain, setElevationGain] = useState(initialProfile?.elevationGain ?? 1500);
  const [age, setAge] = useState(initialProfile?.age ?? 40);
  const [experience, setExperience] = useState<ExperienceLevel>(
    initialProfile?.experience ?? "intermediate",
  );
  const [recentDistance, setRecentDistance] = useState<RecentRaceDistance>(
    initialProfile?.recentDistance ?? "10k",
  );
  const [recentTime, setRecentTime] = useState(initialProfile?.recentTime ?? "");
  const [appliedRiegel, setAppliedRiegel] = useState(false);

  const [targetTime, setTargetTime] = useState(
    initialProfile?.targetTime ??
      (initialProfile?.modality === "half-marathon"
        ? "01:45:00"
        : initialProfile?.modality === "long-trail"
          ? "05:00:00"
          : "04:00:00"),
  );
  const [thresholdHr, setThresholdHr] = useState(String(initialProfile?.thresholdHr ?? THRESHOLD));
  const [carbsPerGel, setCarbsPerGel] = useState<number>(
    normalizeCarbsPerGel(initialProfile?.carbsPerGel ?? DEFAULT_CARBS_PER_GEL),
  );
  const [carbsPerHourTarget, setCarbsPerHourTarget] = useState<number>(
    normalizeCarbsPerHour(
      initialProfile?.carbsPerHourTarget ??
        defaultCarbsPerHourForExperience(initialProfile?.experience ?? "intermediate"),
    ),
  );
  const [carbsPerHourTouched, setCarbsPerHourTouched] = useState(
    Boolean(initialProfile?.carbsPerHourTarget),
  );
  const [totalWeeks, setTotalWeeks] = useState(initialProfile?.totalWeeks ?? 21);
  const [sessionsPerWeek, setSessionsPerWeek] = useState<SessionsPerWeek>(
    initialProfile?.sessionsPerWeek ?? 4,
  );
  const [trainingDays, setTrainingDays] = useState<WeekdayIndex[]>(
    initialProfile?.trainingDays ?? DEFAULT_TRAINING_DAYS[4],
  );
  const [customMilestones, setCustomMilestones] = useState<CustomMilestone[]>(
    initialProfile?.customMilestones ?? [],
  );

  // New milestone draft state
  const [newMilestoneName, setNewMilestoneName] = useState("");
  const [newMilestoneDate, setNewMilestoneDate] = useState("");
  const [newMilestoneDistance, setNewMilestoneDistance] = useState("21.1");
  const [newMilestonePriority, setNewMilestonePriority] = useState<MilestonePriority>("B");

  const [athleteId, setAthleteId] = useState(initialAthleteId);
  const [intervalsKey, setIntervalsKey] = useState(initialIntervalsKey);
  const [resetResults, setResetResults] = useState(false);
  const [error, setError] = useState("");

  const riegelPrediction = useMemo(() => {
    if (!recentTime.trim()) return null;
    try {
      const secs = parseFlexibleDuration(recentTime);
      const distKm = recentDistance === "10k" ? 10 : 21.0975;
      const predictedSec = predictTargetTimeRiegel(secs, distKm, modality, elevationGain);
      if (!predictedSec || predictedSec <= 0) return null;
      return {
        seconds: predictedSec,
        formatted: duration(predictedSec),
        paceRange: computeTrainingPaces(predictedSec, modality, elevationGain).rmRange,
      };
    } catch {
      return null;
    }
  }, [recentTime, recentDistance, modality, elevationGain]);

  const parsedTargetSeconds = useMemo(() => {
    try {
      return parseDuration(targetTime);
    } catch {
      return null;
    }
  }, [targetTime]);

  const numericThreshold = useMemo(() => {
    const val = Number(thresholdHr);
    if (!thresholdHr.trim()) return THRESHOLD;
    if (!Number.isFinite(val) || val < 100 || val > 230) return null;
    return Math.round(val);
  }, [thresholdHr]);

  const defaultTargetSeconds = useMemo(
    () => (modality === "half-marathon" ? 6300 : modality === "long-trail" ? 18000 : 14400),
    [modality],
  );

  const livePaces = useMemo(
    () =>
      computeTrainingPaces(parsedTargetSeconds ?? defaultTargetSeconds, modality, elevationGain),
    [parsedTargetSeconds, defaultTargetSeconds, modality, elevationGain],
  );
  const liveZones = useMemo(
    () => computeHrZones(numericThreshold ?? THRESHOLD),
    [numericThreshold],
  );
  const computedStartDate = useMemo(
    () => computePlanStartDate(raceDate, totalWeeks),
    [raceDate, totalWeeks],
  );

  const draftProfile: RunnerProfile = useMemo(
    () => ({
      name: name.trim() || "Corredor",
      ...(raceName.trim() ? { raceName: raceName.trim() } : {}),
      raceDate: isDate(raceDate) ? raceDate : DEFAULT_SUB4_PROFILE.raceDate,
      modality,
      ...(modality === "long-trail" ? { elevationGain } : {}),
      age,
      experience,
      ...(recentTime.trim() ? { recentDistance, recentTime: recentTime.trim() } : {}),
      targetTime: parsedTargetSeconds
        ? duration(parsedTargetSeconds)
        : modality === "half-marathon"
          ? "01:45:00"
          : modality === "long-trail"
            ? "05:00:00"
            : "04:00:00",
      thresholdHr: numericThreshold ?? THRESHOLD,
      totalWeeks,
      sessionsPerWeek,
      trainingDays: normalizeTrainingDays(sessionsPerWeek, trainingDays),
      customMilestones,
      carbsPerGel,
      carbsPerHourTarget,
      isExamplePlan: false,
      createdAt: initialProfile?.createdAt ?? new Date().toISOString(),
    }),
    [
      name,
      raceName,
      raceDate,
      modality,
      elevationGain,
      age,
      experience,
      recentDistance,
      recentTime,
      parsedTargetSeconds,
      numericThreshold,
      totalWeeks,
      sessionsPerWeek,
      trainingDays,
      customMilestones,
      carbsPerGel,
      carbsPerHourTarget,
      initialProfile?.createdAt,
    ],
  );

  const previewPlan = useMemo(() => generateTrainingPlan(draftProfile), [draftProfile]);
  const previewTotalKm = useMemo(
    () => previewPlan.plan.reduce((acc, s) => acc + s.km, 0),
    [previewPlan.plan],
  );

  function selectSessionsCount(count: SessionsPerWeek) {
    setSessionsPerWeek(count);
    setTrainingDays(DEFAULT_TRAINING_DAYS[count]);
    setError("");
  }

  function toggleDay(dayIdx: WeekdayIndex) {
    setError("");
    setTrainingDays((prev) => {
      if (prev.includes(dayIdx)) {
        return prev.filter((d) => d !== dayIdx);
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
  }

  function handleAddMilestone() {
    if (!newMilestoneName.trim() || !isDate(newMilestoneDate)) {
      setError("Introduce un nombre y una fecha válida para el hito.");
      return;
    }
    const dist = Number(newMilestoneDistance);
    const nextMilestone: CustomMilestone = {
      id: `m-${Date.now()}`,
      name: newMilestoneName.trim(),
      date: newMilestoneDate,
      distanceKm: Number.isFinite(dist) && dist > 0 ? dist : 21.1,
      priority: newMilestonePriority,
    };
    setCustomMilestones((prev) =>
      [...prev, nextMilestone].sort((a, b) => a.date.localeCompare(b.date)),
    );
    setNewMilestoneName("");
    setNewMilestoneDate("");
    setError("");
  }

  function handleRemoveMilestone(id: string) {
    setCustomMilestones((prev) => prev.filter((m) => m.id !== id));
  }

  function validateStep(currentStep: number): string {
    if (currentStep === 1) {
      if (!name.trim()) return "Introduce tu nombre para personalizar tu plan.";
      if (!isDate(raceDate)) return "Selecciona una fecha válida para la carrera.";
    }
    if (currentStep === 2 && recentTime.trim() && !riegelPrediction) {
      return "Introduce tu marca en formato MM:SS (ej. 45:00) o H:MM:SS (ej. 1:42:00), o déjalo vacío.";
    }
    if (currentStep === 3) {
      if (!parsedTargetSeconds || parsedTargetSeconds < 3600 || parsedTargetSeconds > 36000) {
        return "Introduce un tiempo objetivo realista en formato H:MM:SS.";
      }
      if (numericThreshold === null) {
        return "El umbral anaeróbico (LTHR) debe estar entre 100 y 230 ppm.";
      }
    }
    if (currentStep === 5 && trainingDays.length !== sessionsPerWeek) {
      return `Selecciona exactamente ${sessionsPerWeek} días de entrenamiento (tienes ${trainingDays.length}).`;
    }
    return "";
  }

  function handleNext() {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setError("");
    setStep((s) => Math.min(6, s + 1));
  }

  function finish(skipIntervals: boolean) {
    for (let s = 1; s <= 5; s += 1) {
      const err = validateStep(s);
      if (err) {
        setStep(s);
        setError(err);
        return;
      }
    }
    onComplete({
      profile: draftProfile,
      athleteId: skipIntervals ? "" : athleteId.trim(),
      intervalsKey: skipIntervals ? "" : intervalsKey.trim(),
      resetResults: isReconfiguring ? resetResults : false,
    });
  }

  function handleBackupUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !onImportBackup) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        try {
          onImportBackup(reader.result);
        } catch (err) {
          setError(err instanceof Error ? err.message : "No se pudo importar la copia.");
        }
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="mx-auto flex h-[82px] max-w-[1440px] items-center justify-between gap-4 border-b border-border px-5 md:px-12">
        <div className="brand">
          <span className="brand-mark">
            <Activity />
          </span>
          <span>
            {modality === "half-marathon"
              ? "MEDIA MARATÓN"
              : modality === "long-trail"
                ? "TRAIL LARGO"
                : "MARATÓN"}
            <b>PLAN PERSONAL</b>
            <small>CONFIGURACIÓN INICIAL</small>
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isReconfiguring && !cloudUserEmail && onCloudSignIn && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onCloudSignIn}
              disabled={cloudBusy}
            >
              <Cloud className="size-3.5 text-primary" />
              <span className="hidden sm:inline">
                {cloudBusy ? "Conectando…" : "Recuperar de la nube"}
              </span>
              <span className="sm:hidden">{cloudBusy ? "…" : "Nube"}</span>
            </Button>
          )}
          {onImportBackup && (
            <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-border bg-card px-3 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/50 hover:text-foreground">
              <Upload className="size-3.5" />
              <span className="hidden sm:inline">Restaurar copia (.json)</span>
              <span className="sm:hidden">Importar</span>
              <input
                type="file"
                accept=".json,application/json"
                className="sr-only"
                onChange={handleBackupUpload}
              />
            </label>
          )}
          {onCancel && (
            <Button type="button" variant="outline" size="sm" onClick={onCancel}>
              Volver al plan
            </Button>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-5 py-8 md:px-8 md:py-12">
        <div className="mb-6 space-y-2">
          <div className="eyebrow text-primary">
            <span className="live-dot" />
            {isReconfiguring ? "RECONFIGURAR PREPARACIÓN" : "BIENVENIDO AL PLANIFICADOR"}
          </div>
          <h1
            className="text-3xl font-semibold tracking-tight text-foreground md:text-4xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Diseña tu plan de{" "}
            <span className="text-primary">
              {modality === "half-marathon"
                ? "Media Maratón"
                : modality === "long-trail"
                  ? "Trail Largo"
                  : "Maratón"}
            </span>{" "}
            a medida
          </h1>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Adaptamos ritmos, zonas cardíacas, pico de kilómetros y tapering según tu nivel,
            objetivo y días disponibles. Todo se guarda en tu navegador y puedes sincronizar con
            Intervals.icu.
          </p>
        </div>

        <div className="mb-6 grid grid-cols-6 gap-1.5" aria-label="Progreso del asistente">
          {STEPS.map((item) => {
            const active = item.id === step;
            const completed = item.id < step;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id <= step) {
                    setError("");
                    setStep(item.id);
                  }
                }}
                disabled={item.id > step}
                className={`flex flex-col items-start gap-1 rounded border p-2 text-left transition-colors ${
                  active
                    ? "border-primary bg-primary/10 text-foreground"
                    : completed
                      ? "border-primary/35 bg-card text-foreground hover:border-primary/60"
                      : "cursor-default border-border bg-card/50 text-muted-foreground"
                }`}
              >
                <span className="flex items-center gap-1 text-[10px] font-bold tabular-nums">
                  {completed ? (
                    <CheckCircle2 className="size-3 text-primary" />
                  ) : (
                    <span className={active ? "text-primary" : ""}>{item.id}.</span>
                  )}
                  <span className="hidden truncate sm:inline">{item.title}</span>
                </span>
              </button>
            );
          })}
        </div>

        <section className="rounded-md border border-border bg-card p-6 md:p-8">
          <div className="mb-5 flex items-center justify-between border-b border-border pb-4">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-primary">
                Paso {step} de 6
              </div>
              <h2 className="mt-1 text-lg font-semibold text-foreground">
                {STEPS[step - 1]?.title}
              </h2>
            </div>
            <span className="text-xs tabular-nums text-muted-foreground">
              {totalWeeks} semanas · {sessionsPerWeek} días/sem
            </span>
          </div>

          {step === 1 && (
            <div className="space-y-6">
              <div className="space-y-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Modalidad de objetivo
                </span>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {MODALITY_OPTIONS.map((opt) => {
                    const selected = modality === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setModality(opt.id);
                          setTotalWeeks(opt.defaultWeeks);
                          setSessionsPerWeek(opt.defaultSessions);
                          setTrainingDays(DEFAULT_TRAINING_DAYS[opt.defaultSessions]);
                          if (
                            !initialProfile ||
                            targetTime === "04:00:00" ||
                            targetTime === "01:45:00" ||
                            targetTime === "05:00:00"
                          ) {
                            setTargetTime(
                              opt.id === "half-marathon"
                                ? "01:45:00"
                                : opt.id === "long-trail"
                                  ? "05:00:00"
                                  : "04:00:00",
                            );
                          }
                        }}
                        className={`flex flex-col items-start justify-between rounded-md border p-3.5 text-left transition-colors ${
                          selected
                            ? "border-primary bg-primary/10"
                            : "border-border bg-background/50 hover:border-primary/45"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold text-foreground">{opt.title}</div>
                          <div className="mt-0.5 text-[10px] font-bold text-primary">
                            {opt.distance}
                          </div>
                        </div>
                        <p className="mt-2 text-[10px] leading-relaxed text-muted-foreground">
                          {opt.recommendation}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {modality === "long-trail" && (
                <div className="rounded-md border border-border bg-background/50 p-3.5">
                  <label className="text-xs font-medium text-foreground">
                    Desnivel positivo acumulado estimado (m D+)
                    <input
                      type="number"
                      min={200}
                      max={10000}
                      step={100}
                      value={elevationGain}
                      onChange={(e) => setElevationGain(Number(e.target.value) || 1500)}
                      className="mt-1 w-full rounded border border-border bg-card px-3 py-1.5 text-xs text-foreground"
                    />
                  </label>
                </div>
              )}

              <div className="dialog-form space-y-4 border-t border-border pt-4">
                <div className="form-grid">
                  <label>
                    Nombre del corredor
                    <input
                      name="runnerName"
                      type="text"
                      placeholder="Ej. Carlos"
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value);
                        setError("");
                      }}
                      autoFocus
                    />
                  </label>
                  <label>
                    Fecha de la carrera objetivo
                    <input
                      name="raceDate"
                      type="date"
                      value={raceDate}
                      onChange={(e) => {
                        setRaceDate(e.target.value);
                        setError("");
                      }}
                    />
                  </label>
                </div>
                <label>
                  Nombre de la carrera (opcional)
                  <input
                    name="raceName"
                    type="text"
                    placeholder="Ej. Maratón de Madrid, Trail Quiroga, Media Mérida..."
                    value={raceName}
                    onChange={(e) => setRaceName(e.target.value)}
                  />
                </label>
                <p className="security-note">
                  Cada corredor guarda su propio perfil y sesiones en este dispositivo de forma
                  privada.
                </p>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Experiencia en{" "}
                  {modality === "half-marathon"
                    ? "Media Maratón"
                    : modality === "long-trail"
                      ? "Trail / Ultra"
                      : "Maratón"}
                </span>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {EXPERIENCE_OPTIONS.map((opt) => {
                    const selected = experience === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          setExperience(opt.id);
                          if (!carbsPerHourTouched) {
                            setCarbsPerHourTarget(defaultCarbsPerHourForExperience(opt.id));
                          }
                        }}
                        className={`flex flex-col items-start justify-between rounded-md border p-3.5 text-left transition-colors ${
                          selected
                            ? "border-primary bg-primary/10"
                            : "border-border bg-background/50 hover:border-primary/45"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold text-foreground">{opt.title}</div>
                          <div className="mt-0.5 text-[10px] font-medium text-primary">
                            {opt.subtitle}
                          </div>
                        </div>
                        <p className="mt-2.5 text-[11px] leading-relaxed text-muted-foreground">
                          {opt.detail}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3 border-t border-border pt-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-foreground">
                      Mejor marca reciente (opcional)
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Calculamos tu tiempo objetivo estimado para{" "}
                      {modality === "half-marathon"
                        ? "Media Maratón"
                        : modality === "long-trail"
                          ? "Trail Largo"
                          : "Maratón"}{" "}
                      con la fórmula de Riegel.
                    </p>
                  </div>
                  <div className="flex items-center gap-1 rounded-md border border-border bg-background/60 p-1">
                    <button
                      type="button"
                      onClick={() => setRecentDistance("10k")}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        recentDistance === "10k"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      10K
                    </button>
                    <button
                      type="button"
                      onClick={() => setRecentDistance("hm")}
                      className={`rounded px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        recentDistance === "hm"
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      Media Maratón
                    </button>
                  </div>
                </div>

                <div className="dialog-form">
                  <label>
                    {recentDistance === "10k"
                      ? "Marca en 10K (MM:SS)"
                      : "Marca en Media Maratón (H:MM:SS)"}
                    <input
                      name="recentTime"
                      type="text"
                      placeholder={recentDistance === "10k" ? "45:00" : "1:42:00"}
                      value={recentTime}
                      onChange={(e) => {
                        setRecentTime(e.target.value);
                        setAppliedRiegel(false);
                        setError("");
                      }}
                    />
                  </label>
                </div>

                {riegelPrediction && (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-primary/45 bg-primary/10 p-3.5"
                    data-testid="riegel-suggestion-badge"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-primary">
                        <Sparkles className="size-3.5" />
                        Tiempo objetivo sugerido:{" "}
                        <span className="tabular-nums text-foreground">
                          {riegelPrediction.formatted}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Ritmo estimado (
                        {modality === "half-marathon"
                          ? "Media"
                          : modality === "long-trail"
                            ? "Trail/Z2"
                            : "Maratón"}
                        ): {riegelPrediction.paceRange} min/km
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant={appliedRiegel ? "secondary" : "default"}
                      onClick={() => {
                        setTargetTime(riegelPrediction.formatted);
                        setAppliedRiegel(true);
                        setError("");
                      }}
                    >
                      <Check />
                      {appliedRiegel ? "Tiempo aplicado" : "Aplicar tiempo sugerido"}
                    </Button>
                  </div>
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="dialog-form space-y-5">
              <div className="space-y-2">
                <span className="text-xs text-muted-foreground">
                  Presets rápidos de{" "}
                  {modality === "half-marathon"
                    ? "Media Maratón"
                    : modality === "long-trail"
                      ? "Trail / Ultra"
                      : "Maratón"}
                </span>
                <div className="flex flex-wrap gap-2">
                  {(modality === "half-marathon"
                    ? ["1:35:00", "1:45:00", "1:55:00", "2:05:00"]
                    : modality === "long-trail"
                      ? ["4:30:00", "5:00:00", "5:30:00", "6:00:00"]
                      : ["3:30:00", "3:45:00", "4:00:00", "4:15:00"]
                  ).map((preset) => {
                    const active = targetTime === preset || targetTime === `0${preset}`;
                    return (
                      <Button
                        key={preset}
                        type="button"
                        size="sm"
                        variant={active ? "secondary" : "outline"}
                        onClick={() => {
                          setTargetTime(`0${preset}`);
                          setError("");
                        }}
                      >
                        {preset}
                      </Button>
                    );
                  })}
                </div>
              </div>

              <div className="form-grid">
                <label>
                  Tiempo objetivo en{" "}
                  {modality === "half-marathon"
                    ? "Media Maratón"
                    : modality === "long-trail"
                      ? "Trail / Ultra"
                      : "Maratón"}{" "}
                  (HH:MM:SS)
                  <input
                    name="targetTime"
                    type="text"
                    placeholder={modality === "half-marathon" ? "01:45:00" : "04:00:00"}
                    value={targetTime}
                    onChange={(e) => {
                      setTargetTime(e.target.value);
                      setError("");
                    }}
                  />
                </label>
                <label>
                  Umbral Anaeróbico / LTHR (ppm)
                  <input
                    name="thresholdHr"
                    type="number"
                    min="100"
                    max="230"
                    placeholder="166"
                    value={thresholdHr}
                    onChange={(e) => {
                      setThresholdHr(e.target.value);
                      setError("");
                    }}
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-background/50 p-3.5">
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    ¿No sabes tu umbral? Estimar con tu edad
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Calculamos FC Máx (208 - 0.7 * edad) y LTHR realista.
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="15"
                    max="90"
                    value={age}
                    onChange={(e) => setAge(Number(e.target.value) || 40)}
                    className="w-16 rounded border border-border bg-card px-2 py-1 text-xs text-foreground"
                    aria-label="Edad del corredor"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const estimated = estimateLthr(age, experience);
                      setThresholdHr(String(estimated));
                    }}
                  >
                    Estimar LTHR
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-background/50 p-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                    <Clock className="size-3.5" />
                    Ritmos automáticos calculados
                  </div>
                  <div className="space-y-1 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">
                        Ritmo Objetivo (
                        {modality === "half-marathon"
                          ? "RMP"
                          : modality === "long-trail"
                            ? "Z2 / Trail"
                            : "RM"}
                        ):
                      </span>
                      <strong className="text-foreground">{livePaces.rmRange} min/km</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Rodaje base (Z2):</span>
                      <strong className="text-foreground">{livePaces.z2Range} min/km</strong>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Series umbral (Z4):</span>
                      <strong className="text-foreground">{livePaces.z4Range} min/km</strong>
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-border pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-3.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-foreground">
                    <Heart className="size-3.5 !text-red-500" />
                    Zonas desde tu LTHR ({numericThreshold ?? THRESHOLD} ppm)
                  </div>
                  <div className="grid grid-cols-5 gap-1 pt-1 text-center text-[10px] tabular-nums">
                    {liveZones.map((z) => (
                      <div
                        key={z.code}
                        className="rounded border border-border bg-card/70 px-1 py-1.5"
                      >
                        <div className="font-bold" style={{ color: z.colorVar }}>
                          {z.code}
                        </div>
                        <div className="mt-0.5 text-[9px] text-muted-foreground">
                          {z.range.replace(" ppm", "")}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-md border border-border bg-background/50 p-3.5 space-y-2.5">
                <div>
                  <div className="text-xs font-semibold text-foreground">
                    Nutrición en tiradas largas y carrera
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    Usaremos estos valores para calcular automáticamente los geles y carbohidratos
                    de tus sesiones largas y la Estrategia Día D.
                  </p>
                </div>
                <div className="form-grid">
                  <label>
                    Carbohidratos por gel (g)
                    <select
                      name="carbsPerGel"
                      value={carbsPerGel}
                      onChange={(e) => setCarbsPerGel(normalizeCarbsPerGel(Number(e.target.value)))}
                      className="mt-1 w-full rounded-[4px] border border-border bg-secondary px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                    >
                      {CARBS_PER_GEL_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g} g por gel
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Objetivo de ingesta (g/hora)
                    <select
                      name="carbsPerHourTarget"
                      value={carbsPerHourTarget}
                      onChange={(e) => {
                        setCarbsPerHourTouched(true);
                        setCarbsPerHourTarget(normalizeCarbsPerHour(Number(e.target.value)));
                      }}
                      className="mt-1 w-full rounded-[4px] border border-border bg-secondary px-2.5 py-2 text-xs text-foreground focus:border-primary focus:outline-none"
                    >
                      {CARBS_PER_HOUR_OPTIONS.map((rate) => (
                        <option key={rate} value={rate}>
                          {rate} g/hora
                          {rate === 45
                            ? " (Principiante)"
                            : rate === 60
                              ? " (Intermedio)"
                              : rate === 75
                                ? " (Experimentado)"
                                : rate === 90
                                  ? " (Alto rendimiento)"
                                  : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="dialog-form">
              <div className="space-y-2">
                <span className="text-xs text-muted-foreground">
                  Duración de la preparación (semanas)
                </span>
                <div className="flex flex-wrap gap-2">
                  {WEEK_PRESETS.map((w) => (
                    <Button
                      key={w}
                      type="button"
                      size="sm"
                      variant={totalWeeks === w ? "secondary" : "outline"}
                      onClick={() => setTotalWeeks(w)}
                    >
                      {w} semanas
                    </Button>
                  ))}
                </div>
              </div>

              <label>
                Semanas personalizadas (8–24)
                <input
                  name="totalWeeks"
                  type="number"
                  min={8}
                  max={24}
                  value={totalWeeks}
                  onChange={(e) => {
                    const n = Math.round(Number(e.target.value));
                    if (Number.isFinite(n)) {
                      setTotalWeeks(Math.max(8, Math.min(24, n)));
                    }
                  }}
                />
              </label>

              <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-background/50 p-4 sm:grid-cols-2">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Inicio calculado del plan
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-base font-bold text-foreground">
                    <CalendarDays className="size-4 text-primary" />
                    {formatDateLong(computedStartDate)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    {modality === "half-marathon"
                      ? "Día de la Media Maratón"
                      : modality === "long-trail"
                        ? "Día del Trail / Ultra"
                        : "Día del Maratón"}
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-base font-bold text-primary">
                    <Flag className="size-4" />
                    {formatDateLong(raceDate)}
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground sm:col-span-2">
                  {modality === "half-marathon"
                    ? `Plan específico de ${totalWeeks} semanas para 21.1K con progresión hacia tu ritmo objetivo, series de umbral, pico de ${experience === "beginner" ? "16–17 km" : "18–19 km"} y tapering final.`
                    : modality === "long-trail"
                      ? `Plan de ${totalWeeks} semanas para Trail / Ultra con tiradas progresivas por duración y Z2, trabajo específico de cuesta/desnivel (+${elevationGain} m D+) y descarga final.`
                      : totalWeeks < 21
                        ? `Al elegir ${totalWeeks} semanas comprimimos proporcionalmente la fase inicial de base y mantenemos intactas las semanas clave de pico (${experience === "beginner" ? "28–30 km" : "32 km"}), descarga y las 3 semanas finales de tapering.`
                        : "Plan completo con fase de base, construcción con bloques a ritmo maratón, descargas cada 3–4 semanas, pico de volumen y 3 semanas de tapering."}
                </p>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-6">
              <div className="space-y-2.5">
                <span className="text-xs text-muted-foreground">
                  ¿Cuántos días corres a la semana?
                </span>
                <div className="grid grid-cols-3 gap-2.5">
                  {([3, 4, 5] as const).map((count) => {
                    const active = sessionsPerWeek === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        aria-pressed={active}
                        onClick={() => selectSessionsCount(count)}
                        className={`rounded-md border p-3 text-left transition-colors ${
                          active
                            ? "border-primary bg-primary/10"
                            : "border-border bg-background/50 hover:border-primary/45"
                        }`}
                      >
                        <div className="text-sm font-bold text-foreground">{count} días</div>
                        <div className="mt-1 text-[11px] text-muted-foreground">
                          {count === 3
                            ? "Calidad, rodaje Z2 y tirada larga."
                            : count === 4
                              ? "Series, bloque ritmo, rodaje Z2 y tirada larga."
                              : "Estructura completa + regenerativo Z1–Z2."}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5 border-t border-border pt-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">Elige tus días de entrenamiento</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      trainingDays.length === sessionsPerWeek ? "text-primary" : "text-destructive"
                    }`}
                  >
                    {trainingDays.length} / {sessionsPerWeek} seleccionados
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {WEEKDAY_OPTIONS.map((day) => {
                    const selected = trainingDays.includes(day.index);
                    return (
                      <button
                        key={day.index}
                        type="button"
                        aria-pressed={selected}
                        aria-label={day.label}
                        onClick={() => toggleDay(day.index)}
                        className={`flex flex-col items-center justify-center rounded-md border py-2.5 text-xs font-semibold transition-colors ${
                          selected
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-background/50 text-muted-foreground hover:border-primary/45 hover:text-foreground"
                        }`}
                      >
                        <span>{day.short}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Hitos / Carreras Preparatorias */}
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold text-foreground">
                      Hitos o Carreras Preparatorias (Opcional)
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      El plan adapta la semana de cada hito (mini-descarga si es Prioridad B).
                    </p>
                  </div>
                </div>

                <div className="space-y-2 rounded-md border border-border bg-background/50 p-3">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
                    <input
                      type="text"
                      placeholder="Nombre (ej. Trail Cercedilla)"
                      value={newMilestoneName}
                      onChange={(e) => setNewMilestoneName(e.target.value)}
                      className="rounded border border-border bg-card px-2 py-1.5 text-xs text-foreground"
                    />
                    <input
                      type="date"
                      value={newMilestoneDate}
                      onChange={(e) => setNewMilestoneDate(e.target.value)}
                      className="rounded border border-border bg-card px-2 py-1.5 text-xs text-foreground"
                    />
                    <input
                      type="number"
                      placeholder="Km (ej. 21.1)"
                      value={newMilestoneDistance}
                      onChange={(e) => setNewMilestoneDistance(e.target.value)}
                      className="rounded border border-border bg-card px-2 py-1.5 text-xs text-foreground"
                    />
                    <div className="flex gap-1">
                      <select
                        value={newMilestonePriority}
                        onChange={(e) =>
                          setNewMilestonePriority(e.target.value as MilestonePriority)
                        }
                        className="flex-1 rounded border border-border bg-card px-2 py-1.5 text-xs text-foreground"
                      >
                        <option value="B">Prioridad B (Test)</option>
                        <option value="C">Prioridad C (Entreno)</option>
                      </select>
                      <Button type="button" size="sm" onClick={handleAddMilestone}>
                        <Plus />
                      </Button>
                    </div>
                  </div>

                  {customMilestones.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {customMilestones.map((m) => (
                        <div
                          key={m.id}
                          className="flex items-center justify-between rounded border border-border bg-card px-2.5 py-1.5 text-xs"
                        >
                          <div>
                            <span className="font-semibold text-foreground">{m.name}</span>
                            <span className="ml-2 text-muted-foreground">
                              {m.date} · {m.distanceKm} km (
                              {m.priority === "B" ? "Test B" : "Entreno C"})
                            </span>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 text-destructive hover:text-destructive"
                            onClick={() => handleRemoveMilestone(m.id)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {step === 6 && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2.5 rounded-md border border-border bg-background/50 p-3.5 text-xs sm:grid-cols-4">
                <div>
                  <span className="text-[10px] text-muted-foreground">Corredor</span>
                  <div className="mt-0.5 truncate font-semibold text-foreground">
                    {draftProfile.name}
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground">Objetivo</span>
                  <div className="mt-0.5 font-semibold tabular-nums text-primary">
                    {draftProfile.targetTime} ({livePaces.rmRange}/km)
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground">Volumen del plan</span>
                  <div className="mt-0.5 font-semibold tabular-nums text-foreground">
                    {Math.round(previewTotalKm).toLocaleString("es")} km · {previewPlan.plan.length}{" "}
                    ses.
                  </div>
                </div>
                <div>
                  <span className="text-[10px] text-muted-foreground">Calendario</span>
                  <div className="mt-0.5 font-semibold text-foreground">
                    {totalWeeks} sem · {sessionsPerWeek} días/sem
                  </div>
                </div>
              </div>

              <div className="dialog-form">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Link2 className="size-4 text-primary" />
                  Conexión opcional con Garmin / Intervals.icu
                </div>
                <div className="form-grid">
                  <label>
                    Athlete ID (opcional)
                    <input
                      name="athleteId"
                      type="text"
                      placeholder="Ej. i123456"
                      value={athleteId}
                      onChange={(e) => setAthleteId(e.target.value)}
                    />
                  </label>
                  <label>
                    API Key (opcional)
                    <input
                      name="intervalsKey"
                      type="password"
                      autoComplete="off"
                      placeholder="Tu clave de Intervals.icu"
                      value={intervalsKey}
                      onChange={(e) => setIntervalsKey(e.target.value)}
                    />
                  </label>
                </div>
                <p className="security-note">
                  Puedes encontrar ambos datos en Intervals.icu → Settings → Developer Settings, o
                  configurarlo más tarde desde el botón Configuración.
                </p>
                {isReconfiguring && (
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={resetResults}
                      onChange={(e) => setResetResults(e.target.checked)}
                    />
                    Borrar registros anteriores y empezar calendario desde cero
                  </label>
                )}
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="form-error mt-4">
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            {step > 1 ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setError("");
                  setStep((s) => Math.max(1, s - 1));
                }}
              >
                <ArrowLeft />
                Anterior
              </Button>
            ) : (
              <span />
            )}

            <div className="flex flex-wrap items-center gap-2">
              {step < 6 ? (
                <Button type="button" onClick={handleNext}>
                  Siguiente
                  <ArrowRight />
                </Button>
              ) : (
                <>
                  <Button type="button" variant="outline" onClick={() => finish(true)}>
                    Configurar más tarde
                  </Button>
                  <Button type="button" onClick={() => finish(false)}>
                    <Target />
                    Crear mi plan
                  </Button>
                </>
              )}
            </div>
          </div>
        </section>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Footprints className="size-3.5 text-primary" />
            ¿Solo quieres probar o ver la plantilla clásica?
          </span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-8 text-xs text-muted-foreground hover:text-primary"
            onClick={onLoadExample}
          >
            Cargar plan de ejemplo (21 semanas Sub-4h)
          </Button>
        </div>
      </main>
    </div>
  );
}
