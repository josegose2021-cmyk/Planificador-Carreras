import { useState, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Footprints,
  Mountain,
  Bike,
  Dumbbell,
  CalendarCheck2,
  CalendarDays,
  Target,
  Timer,
  Heart,
  Zap,
  Flame,
  CheckCircle2,
  Clock,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  duration,
  pace,
  detectGarminRunType,
  type Results,
  type Session,
  type CrossTraining,
  type ActivityDetails,
  type GarminRunTypeOverrides,
} from "@/lib/training";
import { type Shoe, resolveShoeForSession } from "@/lib/shoes";

export interface ActivityCalendarProps {
  sessions: Session[];
  results: Results;
  crossTraining: CrossTraining[];
  activityDetails: ActivityDetails;
  garminRunTypes: GarminRunTypeOverrides;
  shoes: Shoe[];
  shoeAssignments: Record<string, string>;
  onAssignShoe: (sessionId: string, shoeId: string) => void;
  today: string;
  joseMode?: boolean;
}

interface CalendarDayActivity {
  id: string;
  kind: "run" | "trail" | "bike" | "gym" | "other";
  title: string;
  badgeLabel: string;
  startTime?: string;
  km?: number;
  seconds: number;
  hr?: number;
  paceStr?: string;
  speedKmh?: string;
  trainingLoad?: number;
  calories?: number;
  sessionId?: string;
  shoe?: Shoe;
}

const WEEKDAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export function ActivityCalendar({
  sessions,
  results,
  crossTraining,
  activityDetails,
  garminRunTypes,
  shoes,
  shoeAssignments,
  onAssignShoe,
  today,
  joseMode = false,
}: ActivityCalendarProps) {
  // Current view date (year and month)
  const [currentDate, setCurrentDate] = useState(() => {
    const parts = today.split("-").map(Number);
    return new Date(parts[0] || new Date().getFullYear(), (parts[1] || 1) - 1, 1);
  });

  const [selectedDateKey, setSelectedDateKey] = useState<string>(today);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const prevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const nextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const jumpToToday = () => {
    const parts = today.split("-").map(Number);
    setCurrentDate(new Date(parts[0] || new Date().getFullYear(), (parts[1] || 1) - 1, 1));
    setSelectedDateKey(today);
  };

  const monthLabel = currentDate.toLocaleDateString("es", {
    month: "long",
    year: "numeric",
  });
  const capitalizedMonthLabel = monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  // Group all activities by date key YYYY-MM-DD
  const activitiesByDate = useMemo(() => {
    const map = new Map<string, CalendarDayActivity[]>();

    const addActivity = (date: string, item: CalendarDayActivity) => {
      const list = map.get(date) ?? [];
      list.push(item);
      map.set(date, list);
    };

    // 1. Running sessions completed
    for (const s of sessions) {
      const res = results[s.id];
      if (!res || !res.completed) continue;
      const detail = activityDetails[s.id];
      const gType = garminRunTypes[s.id] ?? detectGarminRunType(detail?.name, s.type);
      const isTrail =
        gType === "Trail running" ||
        gType === "Ultra trail" ||
        s.type === "Trail" ||
        s.type === "TrailRun" ||
        /trail|monta[ñn]a/i.test(`${detail?.name ?? ""} ${s.goal}`);

      const assignedId = shoeAssignments[s.id];
      const assignedShoe = assignedId ? shoes.find((sh) => sh.id === assignedId) : undefined;
      const shoe =
        assignedShoe ??
        (joseMode
          ? resolveShoeForSession(s.id, Math.max(res.km, s.km), isTrail, shoes, shoeAssignments, {
              date: s.date,
              type: s.type,
              goal: s.goal,
              name: detail?.name,
              joseMode: true,
            })
          : undefined);
      const paceStr = res.km > 0 && res.seconds > 0 ? pace(res.km, res.seconds) : undefined;

      addActivity(s.date, {
        id: s.id,
        kind: isTrail ? "trail" : "run",
        title: detail?.name ?? s.goal,
        badgeLabel: `${res.km.toFixed(1)} km`,
        startTime: detail?.startTime || undefined,
        km: res.km,
        seconds: res.seconds,
        hr: res.hr > 0 ? res.hr : undefined,
        paceStr,
        trainingLoad: detail?.trainingLoad,
        sessionId: s.id,
        shoe,
      });
    }

    // 2. Cross-training activities (bike, gym, etc.)
    for (const extra of crossTraining) {
      const isBike = extra.category === "bike" || /ride|cycling|bike/i.test(extra.type);
      const isGym = extra.category === "gym" || /weight|workout|strength|gym/i.test(extra.type);

      const kind = isBike ? "bike" : isGym ? "gym" : "other";
      const badgeLabel = isBike
        ? `${extra.km.toFixed(extra.km % 1 === 0 ? 0 : 1)} km`
        : `${Math.round(extra.seconds / 60)} min`;

      const speedKmh =
        isBike && extra.km > 0 && extra.seconds > 0
          ? `${((extra.km * 3600) / extra.seconds).toFixed(1)} km/h`
          : undefined;

      addActivity(extra.date, {
        id: extra.id,
        kind,
        title: activityDetails[extra.id]?.name ?? extra.type,
        badgeLabel,
        startTime: activityDetails[extra.id]?.startTime || undefined,
        km: isBike ? extra.km : undefined,
        seconds: extra.seconds,
        hr: extra.hr > 0 ? extra.hr : undefined,
        speedKmh,
        calories: extra.calories > 0 ? extra.calories : undefined,
        trainingLoad: activityDetails[extra.id]?.trainingLoad,
      });
    }

    return map;
  }, [
    sessions,
    results,
    crossTraining,
    activityDetails,
    garminRunTypes,
    shoes,
    shoeAssignments,
    joseMode,
  ]);

  // Map of planned marathon sessions by date
  const plannedSessionsByDate = useMemo(() => {
    const map = new Map<string, Session>();
    for (const s of sessions) {
      if (!s.extra) {
        map.set(s.date, s);
      }
    }
    return map;
  }, [sessions]);

  // Calculate monthly metrics for current month
  const monthKeyPrefix = `${year}-${String(month + 1).padStart(2, "0")}`;
  const totalDaysInMonth = new Date(year, month + 1, 0).getDate();
  const todayPrefix = today.slice(0, 7);
  const todayDayNum = Number(today.slice(8, 10));
  const isCurrentTodayMonth = monthKeyPrefix === todayPrefix;
  const isFutureMonth = monthKeyPrefix > todayPrefix;
  const elapsedDaysInMonth = isFutureMonth
    ? 0
    : isCurrentTodayMonth
      ? Math.max(
          1,
          Math.min(
            totalDaysInMonth,
            Number.isFinite(todayDayNum) && todayDayNum > 0 ? todayDayNum : 1,
          ),
        )
      : totalDaysInMonth;

  const monthStats = useMemo(() => {
    let runKm = 0;
    let bikeKm = 0;
    let gymSessions = 0;
    const activeDaysSet = new Set<string>();

    for (const [dateKey, acts] of activitiesByDate.entries()) {
      if (dateKey.startsWith(monthKeyPrefix)) {
        if (acts.length > 0) {
          activeDaysSet.add(dateKey);
        }
        for (const act of acts) {
          if (act.kind === "run" || act.kind === "trail") {
            runKm += act.km ?? 0;
          } else if (act.kind === "bike") {
            bikeKm += act.km ?? 0;
          } else if (act.kind === "gym") {
            gymSessions++;
          }
        }
      }
    }

    return {
      runKm: Number(runKm.toFixed(1)),
      bikeKm: Number(bikeKm.toFixed(1)),
      gymSessions,
      activeDays: activeDaysSet.size,
    };
  }, [activitiesByDate, monthKeyPrefix]);

  const consistencyPct =
    elapsedDaysInMonth > 0
      ? Math.min(100, Math.round((monthStats.activeDays / elapsedDaysInMonth) * 100))
      : 0;

  // Calendar grid computation
  const calendarDays = useMemo(() => {
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();
    // In JS: 0=Sun, 1=Mon, ..., 6=Sat.
    // Shift to Mon=0 ... Sun=6:
    const firstDayOfWeek = (new Date(year, month, 1).getDay() + 6) % 7;

    const list: Array<{
      dateKey: string;
      dayNumber: number;
      isCurrentMonth: boolean;
      isToday: boolean;
      activities: CalendarDayActivity[];
      plannedSession?: Session;
    }> = [];

    // Preceding days from previous month
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const prevDate = new Date(year, month - 1, dayNum);
      const y = prevDate.getFullYear();
      const m = String(prevDate.getMonth() + 1).padStart(2, "0");
      const d = String(dayNum).padStart(2, "0");
      const dateKey = `${y}-${m}-${d}`;

      list.push({
        dateKey,
        dayNumber: dayNum,
        isCurrentMonth: false,
        isToday: dateKey === today,
        activities: activitiesByDate.get(dateKey) ?? [],
        plannedSession: plannedSessionsByDate.get(dateKey),
      });
    }

    // Days in current month
    for (let dayNum = 1; dayNum <= daysInMonth; dayNum++) {
      const d = String(dayNum).padStart(2, "0");
      const m = String(month + 1).padStart(2, "0");
      const dateKey = `${year}-${m}-${d}`;

      list.push({
        dateKey,
        dayNumber: dayNum,
        isCurrentMonth: true,
        isToday: dateKey === today,
        activities: activitiesByDate.get(dateKey) ?? [],
        plannedSession: plannedSessionsByDate.get(dateKey),
      });
    }

    // Trailing days from next month to complete 7-day row
    const remainder = list.length % 7;
    if (remainder > 0) {
      const nextNeeded = 7 - remainder;
      for (let dayNum = 1; dayNum <= nextNeeded; dayNum++) {
        const nextDate = new Date(year, month + 1, dayNum);
        const y = nextDate.getFullYear();
        const m = String(nextDate.getMonth() + 1).padStart(2, "0");
        const d = String(dayNum).padStart(2, "0");
        const dateKey = `${y}-${m}-${d}`;

        list.push({
          dateKey,
          dayNumber: dayNum,
          isCurrentMonth: false,
          isToday: dateKey === today,
          activities: activitiesByDate.get(dateKey) ?? [],
          plannedSession: plannedSessionsByDate.get(dateKey),
        });
      }
    }

    return list;
  }, [year, month, today, activitiesByDate, plannedSessionsByDate]);

  // Selected date info
  const selectedDateActivities = activitiesByDate.get(selectedDateKey) ?? [];
  const selectedPlannedSession = plannedSessionsByDate.get(selectedDateKey);
  const selectedFormattedDate = selectedDateKey
    ? new Date(`${selectedDateKey}T12:00:00`).toLocaleDateString("es", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

  return (
    <section
      id="activity-calendar"
      className="chart-section space-y-5"
      data-testid="activity-calendar-section"
    >
      {/* 1. SECTION HEADING & MONTH NAVIGATION */}
      <div className="section-heading flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2>Calendario de Actividad</h2>
          <p>Vista mensual de entrenamientos de carrera, ciclismo y fuerza</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={prevMonth}
            className="h-8 gap-1 text-xs"
            title="Mes anterior"
          >
            <ChevronLeft className="size-3.5" />
            <span className="hidden sm:inline">Mes anterior</span>
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={jumpToToday}
            className="h-8 text-xs font-semibold"
          >
            Mes Actual
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={nextMonth}
            className="h-8 gap-1 text-xs"
            title="Mes siguiente"
          >
            <span className="hidden sm:inline">Mes siguiente</span>
            <ChevronRight className="size-3.5" />
          </Button>
        </div>
      </div>

      {/* 2. FOUR MONTHLY SUMMARY METRIC CARDS */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {/* Run + TrailRun km */}
        <div className="rounded-md border border-border bg-background/60 p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Carrera (Asfalto + Trail)</span>
            <Footprints className="size-3.5 text-emerald-400" />
          </div>
          <div className="mt-1 text-lg font-bold text-foreground">
            {monthStats.runKm.toLocaleString("es")}{" "}
            <small className="text-xs font-normal text-muted-foreground">km</small>
          </div>
          <div className="mt-0.5 text-[10px] text-emerald-400 font-medium">
            En {capitalizedMonthLabel}
          </div>
        </div>

        {/* Bike km */}
        <div className="rounded-md border border-border bg-background/60 p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Ciclismo</span>
            <Bike className="size-3.5 text-cyan-400" />
          </div>
          <div className="mt-1 text-lg font-bold text-foreground">
            {monthStats.bikeKm.toLocaleString("es")}{" "}
            <small className="text-xs font-normal text-muted-foreground">km</small>
          </div>
          <div className="mt-0.5 text-[10px] text-cyan-400 font-medium">Bicicleta y rodillo</div>
        </div>

        {/* Gym workouts */}
        <div className="rounded-md border border-border bg-background/60 p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Fuerza / Gimnasio</span>
            <Dumbbell className="size-3.5 text-purple-400" />
          </div>
          <div className="mt-1 text-lg font-bold text-foreground">
            {monthStats.gymSessions}{" "}
            <small className="text-xs font-normal text-muted-foreground">sesiones</small>
          </div>
          <div className="mt-0.5 text-[10px] text-purple-400 font-medium">
            Entrenamiento funcional
          </div>
        </div>

        {/* Active days in month */}
        <div className="rounded-md border border-border bg-background/60 p-3">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Días activos</span>
            <CalendarCheck2 className="size-3.5 text-primary" />
          </div>
          <div className="mt-1 text-lg font-bold text-foreground">
            {monthStats.activeDays}{" "}
            <small className="text-xs font-normal text-muted-foreground">
              / {isFutureMonth ? totalDaysInMonth : elapsedDaysInMonth} días
            </small>
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground">
            {isFutureMonth
              ? "Mes aún no iniciado"
              : `${consistencyPct}% constancia mensual${
                  isCurrentTodayMonth ? ` (hasta hoy, día ${elapsedDaysInMonth})` : ""
                }`}
          </div>
        </div>
      </div>

      {/* 3. CALENDAR MONTH HEADER & GRID */}
      <div className="rounded-md border border-border bg-background/40 p-3.5 sm:p-5 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm font-bold tracking-tight text-foreground uppercase">
            {capitalizedMonthLabel}
          </span>
          <div className="flex items-center gap-3 text-[10px] text-muted-foreground">
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-emerald-400 inline-block" /> Asfalto
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-amber-400 inline-block" /> Trail
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-cyan-400 inline-block" /> Bici
            </span>
            <span className="flex items-center gap-1">
              <span className="size-2 rounded-full bg-purple-400 inline-block" /> Fuerza
            </span>
          </div>
        </div>

        {/* Weekday headers */}
        <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center text-xs font-semibold text-muted-foreground">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        {/* Day cells grid */}
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {calendarDays.map((day) => {
            const isSelected = day.dateKey === selectedDateKey;
            const hasActivities = day.activities.length > 0;
            const hasUncompletedPlan =
              day.plannedSession &&
              !day.activities.some((a) => a.kind === "run" || a.kind === "trail");

            return (
              <button
                key={day.dateKey}
                type="button"
                onClick={() => setSelectedDateKey(day.dateKey)}
                className={`relative flex min-h-[72px] sm:min-h-[88px] flex-col rounded-md border p-1 sm:p-1.5 text-left transition-all ${
                  isSelected
                    ? "border-primary bg-primary/10 ring-1 ring-primary shadow-sm"
                    : day.isCurrentMonth
                      ? "border-border bg-background/60 hover:border-foreground/40 hover:bg-background/80"
                      : "border-border/40 bg-background/20 text-muted-foreground/40 hover:bg-background/40"
                }`}
              >
                {/* Day header: Number + Today indicator */}
                <div className="flex items-center justify-between w-full">
                  <span
                    className={`text-[11px] font-bold ${
                      day.isToday
                        ? "flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground font-black"
                        : day.isCurrentMonth
                          ? "text-foreground"
                          : "text-muted-foreground/50"
                    }`}
                  >
                    {day.dayNumber}
                  </span>
                  {day.isToday && (
                    <span className="hidden sm:inline-block text-[8px] font-bold uppercase tracking-wider text-primary">
                      Hoy
                    </span>
                  )}
                </div>

                {/* Badges container */}
                <div className="mt-1 flex flex-1 flex-col gap-1 overflow-hidden">
                  {day.activities.map((act) => {
                    let colorClass = "";
                    let IconComponent = Footprints;

                    if (act.kind === "run") {
                      colorClass = "bg-emerald-500/15 text-emerald-400 border-emerald-500/30";
                      IconComponent = Footprints;
                    } else if (act.kind === "trail") {
                      colorClass = "bg-amber-500/15 text-amber-400 border-amber-500/30";
                      IconComponent = Mountain;
                    } else if (act.kind === "bike") {
                      colorClass = "bg-cyan-500/15 text-cyan-400 border-cyan-500/30";
                      IconComponent = Bike;
                    } else if (act.kind === "gym") {
                      colorClass = "bg-purple-500/15 text-purple-400 border-purple-500/30";
                      IconComponent = Dumbbell;
                    } else {
                      colorClass = "bg-sky-500/15 text-sky-400 border-sky-500/30";
                    }

                    return (
                      <span
                        key={act.id}
                        className={`inline-flex items-center gap-1 rounded border px-1 py-0.5 text-[9px] sm:text-[10px] font-semibold leading-tight truncate ${colorClass}`}
                        title={act.title}
                      >
                        <IconComponent className="size-2.5 sm:size-3 shrink-0" />
                        <span className="truncate">{act.badgeLabel}</span>
                      </span>
                    );
                  })}

                  {/* Planned session if not yet recorded */}
                  {hasUncompletedPlan && (
                    <span
                      className="inline-flex items-center gap-1 rounded border border-dashed border-border px-1 py-0.5 text-[9px] text-muted-foreground/75 truncate"
                      title={`Planificado: ${day.plannedSession?.goal}`}
                    >
                      <Target className="size-2.5 shrink-0" />
                      <span className="truncate">
                        {day.plannedSession?.specialRace
                          ? day.plannedSession.goal
                          : `Plan: ${day.plannedSession?.km}k`}
                      </span>
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 4. SELECTED DAY DETAIL CARD / COMPARISON PANEL */}
      {selectedDateKey && (
        <div className="rounded-md border border-border bg-background/60 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <div>
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                DETALLE DEL DÍA SELECCIONADO
              </span>
              <h3 className="text-base font-bold capitalize text-foreground">
                {selectedFormattedDate}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="mini-label">
                {selectedDateActivities.length}{" "}
                {selectedDateActivities.length === 1 ? "ACTIVIDAD" : "ACTIVIDADES"}
              </span>
            </div>
          </div>

          {/* Planned marathon session comparison card */}
          {selectedPlannedSession && (
            <div className="rounded-md border border-border/80 bg-background/50 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                  <Target className="size-4 text-primary" />
                  <span>
                    Sesión planificada: Semana {selectedPlannedSession.week} ·{" "}
                    {selectedPlannedSession.goal}
                  </span>
                </div>
                <span
                  className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${
                    selectedDateActivities.some((a) => a.kind === "run" || a.kind === "trail")
                      ? "text-emerald-400 bg-emerald-500/15 border-emerald-500/30"
                      : "text-amber-400 bg-amber-500/15 border-amber-500/30"
                  }`}
                >
                  {selectedDateActivities.some((a) => a.kind === "run" || a.kind === "trail")
                    ? "Completada"
                    : "Pendiente"}
                </span>
              </div>
              {selectedPlannedSession.specialRace ? (
                <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground pt-1">
                  <div>
                    <span>Tipo:</span>{" "}
                    <strong className="text-foreground">{selectedPlannedSession.type}</strong>
                  </div>
                  {typeof selectedPlannedSession.elevationGain === "number" &&
                    selectedPlannedSession.elevationGain > 0 && (
                      <div>
                        <span>Desnivel:</span>{" "}
                        <strong className="text-foreground">
                          +{selectedPlannedSession.elevationGain} m
                        </strong>
                      </div>
                    )}
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs text-muted-foreground pt-1">
                  <div>
                    <span>Distancia objetivo:</span>{" "}
                    <strong className="text-foreground">{selectedPlannedSession.km} km</strong>
                  </div>
                  <div>
                    <span>Tipo:</span>{" "}
                    <strong className="text-foreground">{selectedPlannedSession.type}</strong>
                  </div>
                  <div>
                    <span>Geles planificados:</span>{" "}
                    <strong className="text-foreground">
                      {selectedPlannedSession.gels ?? 0} geles
                    </strong>
                  </div>
                  <div>
                    <span>Fase:</span>{" "}
                    <strong className="text-foreground">
                      {selectedPlannedSession.week <= 6
                        ? "Base"
                        : selectedPlannedSession.week <= 14
                          ? "Construcción"
                          : selectedPlannedSession.week <= 18
                            ? "Pico"
                            : "Tapering"}
                    </strong>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Activities list for selected day */}
          {selectedDateActivities.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              Sin entrenamientos registrados en esta fecha.
            </div>
          ) : (
            <div className="space-y-3">
              {selectedDateActivities.map((act) => (
                <div key={act.id} className="rounded-md border border-border bg-card p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                    <div className="flex items-center gap-2">
                      {act.kind === "run" && (
                        <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold text-emerald-400 border border-emerald-500/30">
                          <Footprints className="size-3.5" /> Carrera en asfalto
                        </span>
                      )}
                      {act.kind === "trail" && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 text-xs font-semibold text-amber-400 border border-amber-500/30">
                          <Mountain className="size-3.5" /> Trail Running
                        </span>
                      )}
                      {act.kind === "bike" && (
                        <span className="inline-flex items-center gap-1 rounded bg-cyan-500/15 px-2 py-0.5 text-xs font-semibold text-cyan-400 border border-cyan-500/30">
                          <Bike className="size-3.5" /> Ciclismo
                        </span>
                      )}
                      {act.kind === "gym" && (
                        <span className="inline-flex items-center gap-1 rounded bg-purple-500/15 px-2 py-0.5 text-xs font-semibold text-purple-400 border border-purple-500/30">
                          <Dumbbell className="size-3.5" /> Fuerza / Gimnasio
                        </span>
                      )}
                      <h4 className="font-bold text-foreground text-sm">{act.title}</h4>
                      {act.startTime && (
                        <span className="inline-flex items-center gap-1 rounded border border-border/60 bg-background/60 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          <Clock className="size-3 text-primary" />
                          {act.startTime}
                        </span>
                      )}
                    </div>

                    {act.sessionId && selectedPlannedSession && act.km && (
                      <span className="text-xs text-muted-foreground">
                        {act.km >= selectedPlannedSession.km ? (
                          <span className="text-emerald-400 font-semibold">
                            +{(act.km - selectedPlannedSession.km).toFixed(1)} km vs plan
                          </span>
                        ) : (
                          <span className="text-amber-400 font-semibold">
                            {(act.km - selectedPlannedSession.km).toFixed(1)} km vs plan
                          </span>
                        )}
                      </span>
                    )}
                  </div>

                  {/* Metrics grid */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                    {act.km !== undefined && (
                      <div>
                        <div className="text-[10px] text-muted-foreground">Distancia</div>
                        <div className="text-sm font-bold text-foreground">
                          {act.km.toFixed(1)} <small className="text-[10px] font-normal">km</small>
                        </div>
                      </div>
                    )}
                    <div>
                      <div className="text-[10px] text-muted-foreground">Tiempo</div>
                      <div className="text-sm font-bold text-foreground">
                        {duration(act.seconds)}
                      </div>
                    </div>
                    {act.paceStr && (
                      <div>
                        <div className="text-[10px] text-muted-foreground">Ritmo medio</div>
                        <div className="text-sm font-bold text-foreground">
                          {act.paceStr} <small className="text-[10px] font-normal">/km</small>
                        </div>
                      </div>
                    )}
                    {act.speedKmh && (
                      <div>
                        <div className="text-[10px] text-muted-foreground">Velocidad media</div>
                        <div className="text-sm font-bold text-foreground">{act.speedKmh}</div>
                      </div>
                    )}
                    {act.hr !== undefined && (
                      <div>
                        <div className="text-[10px] text-muted-foreground">FC media</div>
                        <div className="text-sm font-bold text-foreground flex items-center gap-1">
                          <Heart className="size-3 text-red-500" />
                          {act.hr} <small className="text-[10px] font-normal">ppm</small>
                        </div>
                      </div>
                    )}
                    {act.trainingLoad !== undefined && (
                      <div>
                        <div className="text-[10px] text-muted-foreground">Carga</div>
                        <div className="text-sm font-bold text-foreground flex items-center gap-1">
                          <Zap className="size-3 text-primary" />
                          {act.trainingLoad} <small className="text-[10px] font-normal">load</small>
                        </div>
                      </div>
                    )}
                    {act.calories !== undefined && (
                      <div>
                        <div className="text-[10px] text-muted-foreground">Energía</div>
                        <div className="text-sm font-bold text-foreground flex items-center gap-1">
                          <Flame className="size-3 text-amber-400" />
                          {act.calories} <small className="text-[10px] font-normal">kcal</small>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Assigned Shoe selector for running activities */}
                  {act.sessionId && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-background/50 px-3 py-2 text-xs">
                      <div className="flex items-center gap-2">
                        <Footprints className="size-3.5 text-primary" />
                        <span className="text-muted-foreground">Zapatilla asignada:</span>
                        <strong className="text-foreground">
                          {act.shoe ? act.shoe.name : "Sin zapatilla"}
                        </strong>
                      </div>
                      {shoes.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-muted-foreground">Cambiar:</span>
                          <Select
                            value={act.shoe?.id ?? ""}
                            onValueChange={(val) => {
                              if (act.sessionId) {
                                onAssignShoe(act.sessionId, val);
                              }
                            }}
                          >
                            <SelectTrigger className="h-7 w-44 text-[11px]">
                              <SelectValue placeholder="Seleccionar zapatilla" />
                            </SelectTrigger>
                            <SelectContent>
                              {shoes.map((sh) => (
                                <SelectItem key={sh.id} value={sh.id}>
                                  {sh.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
