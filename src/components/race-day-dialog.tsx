import { useEffect, useState } from "react";
import { Flag, Zap, Droplet, Clock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  CARBS_PER_GEL_OPTIONS,
  CARBS_PER_HOUR_OPTIONS,
  computeRaceDaySchedule,
  DEFAULT_CARBS_PER_GEL,
  DEFAULT_CARBS_PER_HOUR,
  normalizeCarbsPerGel,
  normalizeCarbsPerHour,
  type RaceDayStrategy,
  type RacePacingStrategy,
  type TargetModality,
} from "@/lib/training";

const CARBS_HOUR_LABELS: Record<number, string> = {
  30: "30 g/hora · Base suave",
  45: "45 g/hora · Principiante",
  60: "60 g/hora · Estándar / Intermedio",
  75: "75 g/hora · Avanzado",
  90: "90 g/hora · Alto rendimiento",
};

export function RaceDayDialog({
  open,
  onOpenChange,
  defaultTargetTime = "04:00:00",
  modality = "marathon",
  defaultCarbsPerGel,
  defaultCarbsPerHourTarget,
  savedStrategy,
  onSaveStrategy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTargetTime?: string;
  modality?: TargetModality;
  defaultCarbsPerGel?: number;
  defaultCarbsPerHourTarget?: number;
  savedStrategy?: RaceDayStrategy | null;
  onSaveStrategy?: (next: RaceDayStrategy) => void;
}) {
  const isHalf = modality === "half-marathon";
  const isTrail = modality === "long-trail";

  const parseSeconds = (str: string): number => {
    const parts = str.split(":").map(Number);
    if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    if (parts.length === 2 && parts.every((n) => Number.isFinite(n))) {
      return parts[0] * 60 + parts[1];
    }
    return isHalf ? 6300 : isTrail ? 18000 : 14400;
  };

  const initialCarbsGel = normalizeCarbsPerGel(
    savedStrategy?.carbsPerGel ?? defaultCarbsPerGel ?? DEFAULT_CARBS_PER_GEL,
  );
  const initialCarbsHour = normalizeCarbsPerHour(
    savedStrategy?.carbsPerHourTarget ?? defaultCarbsPerHourTarget ?? DEFAULT_CARBS_PER_HOUR,
  );

  const [targetTimeStr, setTargetTimeStr] = useState(
    savedStrategy?.targetTime || defaultTargetTime,
  );
  const [strategy, setStrategy] = useState<RacePacingStrategy>(
    savedStrategy?.strategy ?? "constant",
  );
  const [carbsPerGel, setCarbsPerGel] = useState<number>(initialCarbsGel);
  const [carbsPerHourTarget, setCarbsPerHourTarget] = useState<number>(initialCarbsHour);

  useEffect(() => {
    if (open) {
      const nextTime = savedStrategy?.targetTime || defaultTargetTime;
      const nextStrat = savedStrategy?.strategy ?? "constant";
      const nextCarbsGel = normalizeCarbsPerGel(
        savedStrategy?.carbsPerGel ?? defaultCarbsPerGel ?? DEFAULT_CARBS_PER_GEL,
      );
      const nextCarbsHour = normalizeCarbsPerHour(
        savedStrategy?.carbsPerHourTarget ?? defaultCarbsPerHourTarget ?? DEFAULT_CARBS_PER_HOUR,
      );
      setTargetTimeStr(nextTime);
      setStrategy(nextStrat);
      setCarbsPerGel(nextCarbsGel);
      setCarbsPerHourTarget(nextCarbsHour);
    }
  }, [open, defaultTargetTime, defaultCarbsPerGel, defaultCarbsPerHourTarget, savedStrategy]);

  const commitStrategy = (patch?: Partial<RaceDayStrategy>) => {
    if (!onSaveStrategy) return;
    const nextTargetTime = (patch?.targetTime ?? targetTimeStr).trim() || defaultTargetTime;
    const nextStrategy = patch?.strategy ?? strategy;
    const nextCarbsPerGel = normalizeCarbsPerGel(patch?.carbsPerGel ?? carbsPerGel);
    const nextCarbsPerHour = normalizeCarbsPerHour(patch?.carbsPerHourTarget ?? carbsPerHourTarget);
    const nextGels = computeRaceDaySchedule({
      targetSeconds: parseSeconds(nextTargetTime),
      modality,
      strategy: nextStrategy,
      carbsPerGel: nextCarbsPerGel,
      carbsPerHourTarget: nextCarbsPerHour,
    }).recommendedGels;

    if (
      savedStrategy &&
      savedStrategy.targetTime === nextTargetTime &&
      savedStrategy.strategy === nextStrategy &&
      savedStrategy.gels === nextGels &&
      savedStrategy.carbsPerGel === nextCarbsPerGel &&
      savedStrategy.carbsPerHourTarget === nextCarbsPerHour
    ) {
      return;
    }

    onSaveStrategy({
      targetTime: nextTargetTime,
      strategy: nextStrategy,
      gels: nextGels,
      carbsPerGel: nextCarbsPerGel,
      carbsPerHourTarget: nextCarbsPerHour,
    });
  };

  const formatTime = (totalSec: number): string => {
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = Math.round(totalSec % 60);
    if (h > 0) {
      return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    }
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  const formatPace = (secPerKm: number): string => {
    const m = Math.floor(secPerKm / 60);
    const s = Math.round(secPerKm % 60);
    return `${m}:${String(s).padStart(2, "0")}`;
  };

  const totalSec = parseSeconds(targetTimeStr);
  const totalKm = isHalf ? 21.0975 : 42.195;
  const basePaceSec = totalSec / totalKm;

  const splitDistances = isHalf
    ? [5, 10, 15, 20, 21.0975]
    : [5, 10, 15, 21.097, 25, 30, 35, 40, 42.195];

  const halfSplitKm = isHalf ? 10.5 : 21.097;

  const splits = splitDistances.map((km) => {
    let splitSec = 0;
    if (strategy === "negative") {
      const firstHalfSec = halfSplitKm * basePaceSec * 1.01;
      if (km <= halfSplitKm) {
        splitSec = km * basePaceSec * 1.01;
      } else {
        const secondHalfDist = km - halfSplitKm;
        const secondHalfBasePace = (totalSec - firstHalfSec) / (totalKm - halfSplitKm);
        splitSec = firstHalfSec + secondHalfDist * secondHalfBasePace;
      }
    } else {
      splitSec = km * basePaceSec;
    }

    const currentPace =
      strategy === "negative"
        ? km <= halfSplitKm
          ? basePaceSec * 1.01
          : basePaceSec * 0.985
        : basePaceSec;

    return {
      km,
      label:
        km >= totalKm - 0.1
          ? `Meta (${isHalf ? "21.1k" : "42.2k"})`
          : km === 21.097
            ? "Media Maratón (21.1k)"
            : `${km}K`,
      timeStr: formatTime(splitSec),
      paceStr: formatPace(currentPace),
    };
  });

  const schedule = computeRaceDaySchedule({
    targetSeconds: totalSec,
    modality,
    strategy,
    carbsPerGel,
    carbsPerHourTarget,
  });

  const gelOptions = Array.from(new Set([...CARBS_PER_GEL_OPTIONS, carbsPerGel])).sort(
    (a, b) => a - b,
  );
  const hourOptions = Array.from(new Set([...CARBS_PER_HOUR_OPTIONS, carbsPerHourTarget])).sort(
    (a, b) => a - b,
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) commitStrategy();
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto border-border bg-card p-6 text-foreground">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold tracking-[1.2px] uppercase">
            <span className="inline-flex items-center gap-1.5 rounded bg-primary/15 px-2 py-0.5 text-primary">
              <Flag className="size-3" />
              ESTRATEGIA DÍA D
            </span>
            <span className="rounded border border-border bg-secondary/50 px-2 py-0.5 text-muted-foreground">
              {isHalf
                ? "PLANIFICACIÓN MEDIA MARATÓN"
                : isTrail
                  ? "PLANIFICACIÓN TRAIL / ULTRA"
                  : "PLANIFICACIÓN DE MARATÓN"}
            </span>
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
            Estrategia de carrera y avituallamiento
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Simula tus tiempos de paso y calcula automáticamente el número de geles y el cronograma
            de tomas a partir de tu objetivo de ingesta (g/hora) y gramos por gel.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 grid grid-cols-1 gap-3 rounded-md border border-border bg-background/50 p-4 sm:grid-cols-2">
          <div>
            <Label className="text-[11px] text-muted-foreground">Tiempo Objetivo (HH:MM:SS)</Label>
            <Input
              value={targetTimeStr}
              onChange={(e) => setTargetTimeStr(e.target.value)}
              onBlur={() => commitStrategy()}
              placeholder="03:58:00"
              className="mt-1 h-8 text-xs font-semibold"
            />
          </div>
          <div>
            <Label className="text-[11px] text-muted-foreground">Estrategia de Ritmo</Label>
            <Select
              value={strategy}
              onValueChange={(val) => {
                const next = val as RacePacingStrategy;
                setStrategy(next);
                commitStrategy({ strategy: next });
              }}
            >
              <SelectTrigger className="mt-1 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="constant">Ritmo Constante</SelectItem>
                <SelectItem value="negative">Doblaje Negativo (-1.5% 2ª mitad)</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-[11px] text-muted-foreground">Carbohidratos por gel (g)</Label>
            <Select
              value={String(carbsPerGel)}
              onValueChange={(val) => {
                const nextGrams = normalizeCarbsPerGel(Number(val));
                setCarbsPerGel(nextGrams);
                commitStrategy({ carbsPerGel: nextGrams, carbsPerHourTarget });
              }}
            >
              <SelectTrigger aria-label="Carbohidratos por gel (g)" className="mt-1 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {gelOptions.map((g) => (
                  <SelectItem key={g} value={String(g)}>
                    {g} g por gel
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <Label className="text-[11px] text-muted-foreground">
              Objetivo de ingesta (g/hora)
            </Label>
            <Select
              value={String(carbsPerHourTarget)}
              onValueChange={(val) => {
                const nextRate = normalizeCarbsPerHour(Number(val));
                setCarbsPerHourTarget(nextRate);
                commitStrategy({ carbsPerGel, carbsPerHourTarget: nextRate });
              }}
            >
              <SelectTrigger aria-label="Objetivo de ingesta (g/hora)" className="mt-1 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {hourOptions.map((rate) => (
                  <SelectItem key={rate} value={String(rate)}>
                    {CARBS_HOUR_LABELS[rate] ?? `${rate} g/hora`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <section className="mt-5 space-y-3" aria-label="Tabla de tiempos de paso">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Tabla de pasos por kilómetro
          </h3>
          <div className="overflow-hidden rounded-md border border-border">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border bg-secondary/50 text-muted-foreground">
                <tr>
                  <th className="p-2.5 font-semibold">Punto</th>
                  <th className="p-2.5 font-semibold">Ritmo medio</th>
                  <th className="p-2.5 text-right font-semibold">Tiempo estimado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-background/40">
                {splits.map((s) => (
                  <tr key={s.km} className="transition-colors hover:bg-accent/50">
                    <td className="p-2.5 font-medium text-foreground">{s.label}</td>
                    <td className="p-2.5 text-muted-foreground">{s.paceStr} /km</td>
                    <td className="p-2.5 text-right font-bold text-primary">{s.timeStr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="mt-5 space-y-3" aria-label="Plan de avituallamiento y geles">
          <div className="flex items-center gap-2">
            <Zap className="size-4 text-amber-400" />
            <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
              Cronograma de avituallamiento y carbohidratos
            </h3>
          </div>

          <div
            className="grid grid-cols-1 gap-2 rounded-md border border-border bg-background/60 p-3 text-xs sm:grid-cols-3"
            data-testid="race-day-nutrition-summary"
          >
            <div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Carbohidratos objetivo
              </div>
              <div className="mt-0.5 font-bold text-foreground">
                {schedule.totalCarbsTargetG} g HC{" "}
                <span className="text-[11px] font-normal text-muted-foreground">
                  ({carbsPerHourTarget} g/h)
                </span>
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Geles calculados
              </div>
              <div className="mt-0.5 font-bold text-primary">
                {schedule.recommendedGels} {schedule.recommendedGels === 1 ? "gel" : "geles"} ·{" "}
                {schedule.totalPlannedCarbsG} g HC
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Aporte por unidad
              </div>
              <div className="mt-0.5 font-semibold text-foreground">{carbsPerGel} g / gel</div>
            </div>
          </div>

          <div className="space-y-2" data-testid="race-day-nutrition-timeline">
            {schedule.items.map((item) => (
              <div
                key={item.id}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 ${
                  item.isPreRace
                    ? "border-amber-500/35 bg-amber-500/5"
                    : "border-border bg-background/60"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <div
                    className={`flex h-7 min-w-8 items-center justify-center rounded px-1.5 text-xs font-bold ${
                      item.isPreRace
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-primary/15 text-primary"
                    }`}
                  >
                    {item.code}
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-foreground">
                      <span>{item.kmLabel}</span>
                      <span className="inline-flex items-center gap-1 rounded bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                        <Clock className="size-2.5 text-primary" />
                        {item.isPreRace ? "min -15" : `min ${item.minute}`}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Droplet className="size-3 shrink-0 text-sky-400" />
                      <span>{item.recommendation}</span>
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs font-bold text-primary">
                    {item.isPreRace ? item.timeStr : `~ ${item.timeStr}`}
                  </div>
                  <div className="text-[10px] font-medium text-muted-foreground">
                    {item.isPreRace
                      ? `+${item.carbsG} g HC previos`
                      : `+${item.carbsG} g · ${item.cumulativeCarbsG} g HC acumulados`}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
