import { useState, useMemo, useEffect, useRef } from "react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from "recharts";
import { Activity, ShieldAlert, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { pace, type Results, type Session, type ActivityDetails } from "@/lib/training";

export interface AerobicEfficiencyProps {
  results: Results;
  sessions: Session[];
  activityDetails: ActivityDetails;
}

export function AerobicEfficiencyCard({
  results,
  sessions,
  activityDetails,
}: AerobicEfficiencyProps) {
  const [onlyLongRuns, setOnlyLongRuns] = useState(false);
  const [viewMode, setViewMode] = useState<"global" | "monthly">("global");
  const [excludedIds, setExcludedIds] = useState<string[]>([]);
  const isLoadedRef = useRef(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("sub4-ef-excluded");
      if (saved) {
        setExcludedIds(JSON.parse(saved));
      }
    } catch {
      // ignore
    } finally {
      isLoadedRef.current = true;
    }
  }, []);

  useEffect(() => {
    if (!isLoadedRef.current) return;
    try {
      localStorage.setItem("sub4-ef-excluded", JSON.stringify(excludedIds));
    } catch {
      // ignore
    }
  }, [excludedIds]);

  const toggleExclude = (sessionId: string) => {
    setExcludedIds((old) =>
      old.includes(sessionId) ? old.filter((id) => id !== sessionId) : [...old, sessionId],
    );
  };

  const rawFilteredSessions = useMemo(() => {
    const raw: Array<{
      sessionId: string;
      dateStr: string;
      dateKey: string;
      distanceKm: number;
      movingSec: number;
      avgHr: number;
      ef: number;
      paceStr: string;
      name: string;
    }> = [];

    for (const session of sessions) {
      const res = results[session.id];
      if (!res || !res.completed || res.hr <= 30 || res.seconds <= 60 || res.km < 5) {
        continue;
      }
      if (excludedIds.includes(session.id)) {
        continue;
      }

      // Check cadence lock / optical sensor error: pace slower than 5:45/km (345 sec/km) and avgHr > 155
      const secPerKm = res.seconds / res.km;
      if (secPerKm > 345 && res.hr > 155) {
        continue;
      }

      const detail = activityDetails[session.id];
      const name = detail?.name ?? session.goal;
      const description = detail?.description ?? "";
      const lower = `${name} ${description}`.toLowerCase();
      if (/trail|ride|cycling|bike|gym|strength|weight|cinta|treadmill/i.test(lower)) {
        continue;
      }
      if (onlyLongRuns && session.km < 14 && res.km < 14) {
        continue;
      }
      if (detail?.intensity && detail.intensity > 82) {
        continue;
      }
      if (/series|intervalos|test|competición|carrera 10k/i.test(lower) && !detail?.intensity) {
        continue;
      }

      const distanceM = res.km * 1000;
      const speedMPerMin = (distanceM / res.seconds) * 60;
      const ef = Number((speedMPerMin / res.hr).toFixed(2));

      raw.push({
        sessionId: session.id,
        dateStr: new Date(`${session.date}T12:00:00`).toLocaleDateString("es", {
          day: "2-digit",
          month: "2-digit",
        }),
        dateKey: session.date,
        distanceKm: res.km,
        movingSec: res.seconds,
        avgHr: res.hr,
        ef,
        paceStr: pace(res.km, res.seconds),
        name,
      });
    }

    raw.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    return raw;
  }, [results, sessions, activityDetails, onlyLongRuns, excludedIds]);

  const dataPoints = useMemo(() => {
    if (viewMode === "monthly") {
      const groups = new Map<
        string,
        {
          monthKey: string;
          monthLabel: string;
          efs: number[];
          dists: number[];
          hrs: number[];
          secs: number[];
          count: number;
        }
      >();

      for (const item of rawFilteredSessions) {
        const monthKey = item.dateKey.slice(0, 7); // "YYYY-MM"
        if (!groups.has(monthKey)) {
          const [y, m] = monthKey.split("-");
          const dateObj = new Date(Number(y), Number(m) - 1, 1);
          const monthLabel = dateObj.toLocaleDateString("es", {
            month: "short",
            year: "2-digit",
          });
          groups.set(monthKey, {
            monthKey,
            monthLabel: monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1),
            efs: [],
            dists: [],
            hrs: [],
            secs: [],
            count: 0,
          });
        }
        const g = groups.get(monthKey)!;
        g.efs.push(item.ef);
        g.dists.push(item.distanceKm);
        g.hrs.push(item.avgHr);
        g.secs.push(item.movingSec);
        g.count++;
      }

      const sortedKeys = Array.from(groups.keys()).sort();
      const monthlyResult = sortedKeys.map((key) => {
        const g = groups.get(key)!;
        const avgEf = Number((g.efs.reduce((a, b) => a + b, 0) / g.count).toFixed(2));
        const avgDist = Number((g.dists.reduce((a, b) => a + b, 0) / g.count).toFixed(1));
        const avgHr = Math.round(g.hrs.reduce((a, b) => a + b, 0) / g.count);
        const avgSec = g.secs.reduce((a, b) => a + b, 0) / g.count;
        const avgDistM = avgDist * 1000;
        const avgSpeed = avgSec > 0 ? (avgDistM / avgSec) * 60 : 0;
        const avgPaceSec = avgSpeed > 0 ? 1000 / (avgSpeed / 60) : 0;
        const paceStr = avgPaceSec > 0 ? pace(1, avgPaceSec) : "—";

        return {
          sessionId: `month-${key}`,
          dateStr: g.monthLabel,
          dateKey: key,
          distanceKm: avgDist,
          movingSec: Math.round(avgSec),
          avgHr,
          ef: avgEf,
          paceStr,
          name: `${g.count} sesiones mes`,
        };
      });

      return monthlyResult.map((item, idx, arr) => {
        const windowSlice = arr.slice(Math.max(0, idx - 2), idx + 1);
        const trend = Number(
          (windowSlice.reduce((acc, cur) => acc + cur.ef, 0) / windowSlice.length).toFixed(2),
        );
        return { ...item, trend };
      });
    }

    // "global"
    return rawFilteredSessions.map((item, idx, arr) => {
      const windowSlice = arr.slice(Math.max(0, idx - 2), idx + 1);
      const trend = Number(
        (windowSlice.reduce((acc, cur) => acc + cur.ef, 0) / windowSlice.length).toFixed(2),
      );
      return { ...item, trend };
    });
  }, [rawFilteredSessions, viewMode]);

  const avgEf = useMemo(() => {
    if (dataPoints.length === 0) return 0;
    const sum = dataPoints.reduce((acc, p) => acc + p.ef, 0);
    return Number((sum / dataPoints.length).toFixed(2));
  }, [dataPoints]);

  const progressionPct = useMemo(() => {
    if (dataPoints.length < 4) return 0;
    const first3 = dataPoints.slice(0, 3);
    const last3 = dataPoints.slice(-3);
    const avgFirst = first3.reduce((acc, p) => acc + p.ef, 0) / first3.length;
    const avgLast = last3.reduce((acc, p) => acc + p.ef, 0) / last3.length;
    if (!avgFirst) return 0;
    return Number((((avgLast - avgFirst) / avgFirst) * 100).toFixed(1));
  }, [dataPoints]);

  return (
    <section className="chart-section" data-testid="aerobic-efficiency-section">
      <div className="section-heading">
        <div>
          <h2>Eficiencia Aeróbica (Ritmo vs. Pulso)</h2>
          <p>Factor EF = Velocidad media (m/min) / Pulsaciones medias</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {excludedIds.length > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setExcludedIds([])}
              className="h-7 gap-1 text-[11px]"
              title="Restaurar sesiones excluidas manualmente"
            >
              <RotateCcw className="size-3" />
              Restaurar ({excludedIds.length})
            </Button>
          )}

          <div className="inline-flex rounded-md bg-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setViewMode("global")}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                viewMode === "global"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Global
            </button>
            <button
              type="button"
              onClick={() => setViewMode("monthly")}
              className={`rounded px-2.5 py-1 font-medium transition-colors ${
                viewMode === "monthly"
                  ? "bg-background text-foreground shadow-sm"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Mensual
            </button>
          </div>

          <Button
            variant={onlyLongRuns ? "secondary" : "outline"}
            size="sm"
            onClick={() => setOnlyLongRuns(!onlyLongRuns)}
            className="h-7 text-[11px]"
          >
            {onlyLongRuns ? "Solo Tiradas ≥14km" : "Todos los rodajes"}
          </Button>
          <span className="mini-label">
            {dataPoints.length} {viewMode === "monthly" ? "MESES" : "SESIONES"}
          </span>
        </div>
      </div>

      <div className="chart-legend flex items-center justify-between">
        <div className="flex items-center gap-4">
          <span>
            <i className="legend-dot actual" />
            Índice EF: <strong className="text-foreground">{avgEf || "—"}</strong>
          </span>
          {progressionPct !== 0 && (
            <span
              className={`inline-flex items-center gap-1 font-semibold ${
                progressionPct >= 0 ? "text-[var(--success)]" : "text-destructive"
              }`}
            >
              {progressionPct >= 0 ? `+${progressionPct}%` : `${progressionPct}%`} progresión
            </span>
          )}
        </div>
        <span className="chart-unit">EF (m/min / bpm) · Clic punto para excluir</span>
      </div>

      <div className="chart-frame">
        {dataPoints.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dataPoints} margin={{ top: 10, right: 12, left: -19, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
              <XAxis
                dataKey="dateStr"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
              />
              <YAxis
                domain={["dataMin - 0.05", "dataMax + 0.05"]}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                tickFormatter={(val) => Number(val).toFixed(2)}
              />
              {viewMode === "global" && avgEf > 0 && (
                <ReferenceLine
                  y={avgEf}
                  stroke="var(--primary)"
                  strokeDasharray="2 2"
                  strokeOpacity={0.6}
                  label={{
                    value: `Media Global: ${avgEf}`,
                    fill: "var(--primary)",
                    fontSize: 10,
                    position: "top",
                  }}
                />
              )}
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const data = payload[0]?.payload;
                  if (!data) return null;
                  const isMonthly = viewMode === "monthly";
                  return (
                    <div className="rounded-md border border-border bg-popover p-3 text-xs text-foreground shadow-xl">
                      <div className="font-bold text-primary">
                        {data.dateStr} · {data.name}
                      </div>
                      <div className="mt-1 space-y-1 text-muted-foreground">
                        <div>
                          {isMonthly ? "Distancia media:" : "Distancia:"}{" "}
                          <b className="text-foreground">{data.distanceKm} km</b>
                        </div>
                        <div>
                          Ritmo medio: <b className="text-foreground">{data.paceStr} /km</b>
                        </div>
                        <div>
                          Pulso medio: <b className="text-foreground">{data.avgHr} ppm</b>
                        </div>
                        <div>
                          Índice EF: <b className="text-primary">{data.ef}</b>
                        </div>
                        {!isMonthly && (
                          <div className="pt-1">
                            <button
                              type="button"
                              onClick={() => toggleExclude(data.sessionId)}
                              className="inline-flex items-center gap-1 rounded bg-destructive/15 px-2 py-1 text-[11px] font-medium text-destructive hover:bg-destructive/25"
                            >
                              <ShieldAlert className="size-3" />
                              Sin banda / Excluir de eficiencia
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                }}
              />
              <Line
                type="monotone"
                dataKey="ef"
                name="Índice EF"
                stroke="var(--primary)"
                strokeWidth={2}
                dot={{
                  r: 5,
                  fill: "var(--primary)",
                  cursor: "pointer",
                  onClick: (e: { payload?: { sessionId?: string } }) => {
                    const sessionId = e?.payload?.sessionId;
                    if (sessionId && !sessionId.startsWith("month-")) toggleExclude(sessionId);
                  },
                }}
                activeDot={{
                  r: 7,
                  cursor: "pointer",
                  onClick: (e: { payload?: { sessionId?: string } }) => {
                    const sessionId = e?.payload?.sessionId;
                    if (sessionId && !sessionId.startsWith("month-")) toggleExclude(sessionId);
                  },
                }}
              />
              <Line
                type="monotone"
                dataKey="trend"
                name="Tendencia"
                stroke="var(--zone-3)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
              />
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <div className="chart-empty">
            Faltan carreras aeróbicas en asfalto (&ge;5 km con pulsaciones válidas) para calcular el
            factor EF.
          </div>
        )}
      </div>

      <div className="chart-foot heart-foot">
        FACTOR EF MEDIO <strong>{avgEf || "—"}</strong>
      </div>
    </section>
  );
}
