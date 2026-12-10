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
  Sparkles,
  Target,
  Upload,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  computeHrZones,
  computePlanStartDate,
  computeTrainingPaces,
  DEFAULT_SUB4_PROFILE,
  DEFAULT_TRAINING_DAYS,
  duration,
  generateTrainingPlan,
  isDate,
  normalizeTrainingDays,
  parseDuration,
  parseFlexibleDuration,
  predictMarathonRiegel,
  THRESHOLD,
  type ExperienceLevel,
  type RecentRaceDistance,
  type RunnerProfile,
  type SessionsPerWeek,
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
    title: "Primer Maratón",
    subtitle: "Enfoque protector y progresivo",
    detail: "Pico máximo limitado a 28–30 km y −10% de volumen inicial para evitar lesiones.",
  },
  {
    id: "intermediate",
    title: "Intermedio (1-3 maratones)",
    subtitle: "Equilibrio volumen y ritmo",
    detail: "Mantiene el pico máximo en 32 km y progresión completa hasta el tapering.",
  },
  {
    id: "experienced",
    title: "Experimentado (+3 maratones)",
    subtitle: "Carga completa del plan",
    detail: "Mantiene el pico máximo en 32 km y toda la exigencia de bloques a ritmo maratón.",
  },
];

const TARGET_PRESETS = ["3:30:00", "3:45:00", "4:00:00", "4:15:00"] as const;
const WEEK_PRESETS = [12, 16, 18, 21] as const;

const STEPS = [
  { id: 1, title: "Corredor y fecha" },
  { id: 2, title: "Nivel y marca" },
  { id: 3, title: "Objetivo y pulso" },
  { id: 4, title: "Duración" },
  { id: 5, title: "Días semanales" },
  { id: 6, title: "Intervals.icu" },
] as const;

function defaultMarathonDate(): string {
  const d = new Date();
  d.setDate(d.getDate() + 16 * 7);
  // Move to upcoming Sunday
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
  const [raceDate, setRaceDate] = useState(initialProfile?.raceDate ?? defaultMarathonDate());
  const [experience, setExperience] = useState<ExperienceLevel>(
    initialProfile?.experience ?? "intermediate",
  );
  const [recentDistance, setRecentDistance] = useState<RecentRaceDistance>(
    initialProfile?.recentDistance ?? "10k",
  );
  const [recentTime, setRecentTime] = useState(initialProfile?.recentTime ?? "");
  const [appliedRiegel, setAppliedRiegel] = useState(false);

  const [targetTime, setTargetTime] = useState(initialProfile?.targetTime ?? "04:00:00");
  const [thresholdHr, setThresholdHr] = useState(String(initialProfile?.thresholdHr ?? THRESHOLD));
  const [totalWeeks, setTotalWeeks] = useState(initialProfile?.totalWeeks ?? 16);
  const [sessionsPerWeek, setSessionsPerWeek] = useState<SessionsPerWeek>(
    initialProfile?.sessionsPerWeek ?? 4,
  );
  const [trainingDays, setTrainingDays] = useState<WeekdayIndex[]>(
    initialProfile?.trainingDays ?? DEFAULT_TRAINING_DAYS[4],
  );
  const [athleteId, setAthleteId] = useState(initialAthleteId);
  const [intervalsKey, setIntervalsKey] = useState(initialIntervalsKey);
  const [resetResults, setResetResults] = useState(false);
  const [error, setError] = useState("");

  const riegelPrediction = useMemo(() => {
    if (!recentTime.trim()) return null;
    try {
      const secs = parseFlexibleDuration(recentTime);
      const distKm = recentDistance === "10k" ? 10 : 21.0975;
      const predictedSec = predictMarathonRiegel(secs, distKm);
      if (!predictedSec) return null;
      return {
        seconds: predictedSec,
        formatted: duration(predictedSec),
        paceRange: computeTrainingPaces(predictedSec).rmRange,
      };
    } catch {
      return null;
    }
  }, [recentTime, recentDistance]);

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

  const livePaces = useMemo(
    () => computeTrainingPaces(parsedTargetSeconds ?? 14400),
    [parsedTargetSeconds],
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
      experience,
      ...(recentTime.trim() ? { recentDistance, recentTime: recentTime.trim() } : {}),
      targetTime: parsedTargetSeconds ? duration(parsedTargetSeconds) : "04:00:00",
      thresholdHr: numericThreshold ?? THRESHOLD,
      totalWeeks,
      sessionsPerWeek,
      trainingDays: normalizeTrainingDays(sessionsPerWeek, trainingDays),
      isExamplePlan: false,
      createdAt: initialProfile?.createdAt ?? new Date().toISOString(),
    }),
    [
      name,
      raceName,
      raceDate,
      experience,
      recentDistance,
      recentTime,
      parsedTargetSeconds,
      numericThreshold,
      totalWeeks,
      sessionsPerWeek,
      trainingDays,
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

  function validateStep(currentStep: number): string {
    if (currentStep === 1) {
      if (!name.trim()) return "Introduce tu nombre para personalizar tu plan.";
      if (!isDate(raceDate)) return "Selecciona una fecha válida para el maratón.";
    }
    if (currentStep === 2 && recentTime.trim() && !riegelPrediction) {
      return "Introduce tu marca en formato MM:SS (ej. 45:00) o H:MM:SS (ej. 1:42:00), o déjalo vacío.";
    }
    if (currentStep === 3) {
      if (!parsedTargetSeconds || parsedTargetSeconds < 7200 || parsedTargetSeconds > 28800) {
        return "Introduce un tiempo objetivo realista en formato H:MM:SS (entre 2:00:00 y 8:00:00).";
      }
      if (numericThreshold === null) {
        return "El umbral anaeróbico (LTHR) debe estar entre 100 y 230 ppm (o déjalo vacío para usar 166).";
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
            MARATÓN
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
            Diseña tu plan de <span className="text-primary">Maratón</span> a medida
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
            <div className="dialog-form">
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
                  Fecha del Maratón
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
                  placeholder="Ej. Maratón de Madrid, Valencia, Sevilla..."
                  value={raceName}
                  onChange={(e) => setRaceName(e.target.value)}
                />
              </label>
              <p className="security-note">
                Cada corredor guarda su propio perfil, calendario y sesiones en este dispositivo sin
                mezclarse con el de otros amigos.
              </p>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-6">
              <div className="space-y-2.5">
                <span className="text-xs font-medium text-muted-foreground">
                  Experiencia en maratón
                </span>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {EXPERIENCE_OPTIONS.map((opt) => {
                    const selected = experience === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setExperience(opt.id)}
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
                      Calculamos tu tiempo objetivo realista en maratón con la fórmula de Riegel.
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
                        Tiempo objetivo sugerido (Riegel):{" "}
                        <span className="tabular-nums text-foreground">
                          {riegelPrediction.formatted}
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Ritmo maratón estimado: {riegelPrediction.paceRange} min/km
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
            <div className="dialog-form">
              <div className="space-y-2">
                <span className="text-xs text-muted-foreground">Presets rápidos de Maratón</span>
                <div className="flex flex-wrap gap-2">
                  {TARGET_PRESETS.map((preset) => {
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
                  Tiempo objetivo en Maratón (HH:MM:SS)
                  <input
                    name="targetTime"
                    type="text"
                    placeholder="04:00:00"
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

              <div className="grid grid-cols-1 gap-3 rounded-md border border-border bg-background/50 p-3.5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                    <Clock className="size-3.5" />
                    Ritmos automáticos calculados
                  </div>
                  <div className="space-y-1 text-xs tabular-nums">
                    <div className="flex justify-between">
                      <span className="text-muted-foreground">Ritmo Maratón (RM):</span>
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
                    Día del Maratón
                  </div>
                  <div className="mt-1 flex items-center gap-2 text-base font-bold text-primary">
                    <Flag className="size-4" />
                    {formatDateLong(raceDate)}
                  </div>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground sm:col-span-2">
                  {totalWeeks < 21
                    ? `Al elegir ${totalWeeks} semanas comprimimos proporcionalmente la fase inicial de base y mantenemos intactas las semanas clave de pico (${experience === "beginner" ? "28–30 km" : "32 km"}), descarga y las 3 semanas finales de tapering.`
                    : "Plan completo con fase de base, construcción con bloques a ritmo maratón, descargas cada 3–4 semanas, pico de volumen y 3 semanas de tapering."}
                </p>
              </div>
            </div>
          )}

          {step === 5 && (
            <div className="space-y-5">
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
                            ? "Calidad/RM, rodaje Z2 y tirada larga."
                            : count === 4
                              ? "Series, bloque RM, rodaje Z2 y tirada larga."
                              : "Estructura completa + rodaje regenerativo Z1–Z2."}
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
