import { useEffect, useState } from "react";
import { Flag, Trophy, Clock, Zap, Droplet } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import type { RaceDayStrategy, RacePacingStrategy, TargetModality } from "@/lib/training";

const GEL_OPTIONS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] as const;

export function RaceDayDialog({
  open,
  onOpenChange,
  defaultTargetTime = "04:00:00",
  modality = "marathon",
  savedStrategy,
  onSaveStrategy,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultTargetTime?: string;
  modality?: TargetModality;
  savedStrategy?: RaceDayStrategy | null;
  onSaveStrategy?: (next: RaceDayStrategy) => void;
}) {
  const isHalf = modality === "half-marathon";
  const isTrail = modality === "long-trail";
  const [targetTimeStr, setTargetTimeStr] = useState(
    savedStrategy?.targetTime || defaultTargetTime,
  );
  const [strategy, setStrategy] = useState<RacePacingStrategy>(
    savedStrategy?.strategy ?? "constant",
  );
  const [gelCount, setGelCount] = useState<number>(savedStrategy?.gels ?? (isHalf ? 2 : 5));

  useEffect(() => {
    if (open) {
      setTargetTimeStr(savedStrategy?.targetTime || defaultTargetTime);
      setStrategy(savedStrategy?.strategy ?? "constant");
      setGelCount(savedStrategy?.gels ?? (isHalf ? 2 : 5));
    }
  }, [open, defaultTargetTime, isHalf, savedStrategy]);

  const commitStrategy = (patch?: Partial<RaceDayStrategy>) => {
    if (!onSaveStrategy) return;
    const nextTargetTime = (patch?.targetTime ?? targetTimeStr).trim() || defaultTargetTime;
    const nextStrategy = patch?.strategy ?? strategy;
    const nextGels = Math.max(1, Math.min(20, Math.round(patch?.gels ?? gelCount)));
    if (
      savedStrategy &&
      savedStrategy.targetTime === nextTargetTime &&
      savedStrategy.strategy === nextStrategy &&
      savedStrategy.gels === nextGels
    ) {
      return;
    }
    onSaveStrategy({
      targetTime: nextTargetTime,
      strategy: nextStrategy,
      gels: nextGels,
    });
  };

  // Parse targetTimeStr (HH:MM:SS or MM:SS) to total seconds
  const parseSeconds = (str: string): number => {
    const parts = str.split(":").map(Number);
    if (parts.length === 3) {
      return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    if (parts.length === 2) {
      return parts[0] * 60 + parts[1];
    }
    return isHalf ? 6300 : isTrail ? 18000 : 14400;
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

  // Split distances in km
  const splitDistances = isHalf
    ? [5, 10, 15, 20, 21.0975]
    : [5, 10, 15, 21.097, 25, 30, 35, 40, 42.195];

  const halfSplitKm = isHalf ? 10.5 : 21.097;

  const splits = splitDistances.map((km) => {
    let paceMultiplier = 1;
    if (strategy === "negative") {
      // First half slightly slower (+1%), second half slightly faster (-1.5%)
      if (km <= halfSplitKm) {
        paceMultiplier = 1.01;
      } else {
        paceMultiplier = 0.985;
      }
    }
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

  // Gels plan calculation
  const gelsList = Array.from({ length: gelCount }, (_, i) => {
    const startKm = isHalf ? 5 : 8;
    const endKm = isHalf ? 18 : 38;
    const span = Math.max(5, endKm - startKm);
    const intervalKm = span / (gelCount + 1);
    const km = Math.round((startKm + (i + 1) * intervalKm) * 10) / 10;
    const estSec = km * basePaceSec;
    return {
      index: i + 1,
      km,
      timeStr: formatTime(estSec),
    };
  });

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
            Simula tus tiempos de paso cada 5 km y tu plan de geles e hidratación para clavar tu
            objetivo de {isHalf ? "media maratón" : isTrail ? "trail" : "maratón"}.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-md border border-border bg-background/50 p-4">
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
            <Label className="text-[11px] text-muted-foreground">Número de Geles</Label>
            <Select
              value={String(gelCount)}
              onValueChange={(val) => {
                const next = Number(val);
                setGelCount(next);
                commitStrategy({ gels: next });
              }}
            >
              <SelectTrigger aria-label="Número de Geles" className="mt-1 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {GEL_OPTIONS.map((count) => (
                  <SelectItem key={count} value={String(count)}>
                    {count} {count === 1 ? "Gel" : "Geles"}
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
          <div className="rounded-md border border-border overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-secondary/50 text-muted-foreground border-b border-border">
                <tr>
                  <th className="p-2.5 font-semibold">Punto</th>
                  <th className="p-2.5 font-semibold">Ritmo medio</th>
                  <th className="p-2.5 font-semibold text-right">Tiempo estimado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-background/40">
                {splits.map((s) => (
                  <tr key={s.km} className="hover:bg-accent/50 transition-colors">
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
              Plan de avituallamiento y geles
            </h3>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {gelsList.map((gel) => (
              <div
                key={gel.index}
                className="rounded-md border border-border bg-background/60 p-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <div className="flex h-7 w-7 items-center justify-center rounded bg-primary/15 text-primary text-xs font-bold">
                    G{gel.index}
                  </div>
                  <div>
                    <div className="font-semibold text-foreground text-xs">Kilómetro {gel.km}</div>
                    <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <Droplet className="size-3 text-sky-400" /> Tomar con vaso de agua
                    </div>
                  </div>
                </div>
                <div className="text-right text-xs font-bold text-primary">~ {gel.timeStr}</div>
              </div>
            ))}
          </div>
        </section>
      </DialogContent>
    </Dialog>
  );
}
