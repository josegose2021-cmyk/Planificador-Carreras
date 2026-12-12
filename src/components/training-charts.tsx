import { useState, useMemo } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Cell,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  ReferenceLine,
  ReferenceArea,
} from "recharts";
import { Button } from "@/components/ui/button";
import {
  computeHrZoneBounds,
  THRESHOLD,
  type Results,
  type Session,
  type ActivityDetails,
  type GarminRunTypeOverrides,
} from "@/lib/training";
import { AerobicEfficiencyCard } from "./aerobic-efficiency-card";
import { ShoesCard } from "./shoes-card";
import { type Shoe } from "@/lib/shoes";

export function TrainingCharts({
  results,
  selected,
  onSelectWeek,
  sessions,
  totalWeeks = 21,
  thresholdHr = THRESHOLD,
  activityDetails = {},
  garminRunTypes = {},
  shoes = [],
  onSaveShoes = () => {},
  shoeAssignments = {},
  joseMode = false,
}: {
  results: Results;
  selected: number | "all";
  onSelectWeek?: (week: number) => void;
  sessions: Session[];
  totalWeeks?: number;
  thresholdHr?: number;
  activityDetails?: ActivityDetails;
  garminRunTypes?: GarminRunTypeOverrides;
  shoes?: Shoe[];
  onSaveShoes?: (shoes: Shoe[]) => void;
  shoeAssignments?: Record<string, string>;
  joseMode?: boolean;
}) {
  const [hrViewMode, setHrViewMode] = useState<"global" | "monthly" | "weekly">("global");
  const [hrOnlyLongRuns, setHrOnlyLongRuns] = useState(false);

  const bounds = computeHrZoneBounds(thresholdHr);
  const weekly = Array.from({ length: totalWeeks }, (_, i) => ({
    week: i + 1,
    name: `S${i + 1}`,
    planned: sessions.filter((s) => s.week === i + 1).reduce((a, s) => a + s.km, 0),
    actual: sessions
      .filter((s) => s.week === i + 1)
      .reduce((a, s) => a + (results[s.id]?.completed ? (results[s.id]?.km ?? 0) : 0), 0),
  }));
  const maxWeeklyKm = Math.max(80, ...weekly.map((w) => Math.max(w.planned, w.actual)));
  const yMax = Math.ceil(maxWeeklyKm / 10) * 10;

  const hrPoints = useMemo(() => {
    if (hrViewMode === "monthly") {
      const groups = new Map<string, { monthLabel: string; hrs: number[]; dateKey: string }>();
      for (const s of sessions) {
        const res = results[s.id];
        if (!res || !res.completed || !res.hr || res.hr <= 30) continue;
        if (hrOnlyLongRuns && s.km < 14 && res.km < 14) continue;
        const detail = activityDetails[s.id];
        const name = detail?.name ?? s.goal;
        const description = detail?.description ?? "";
        const lower = `${name} ${description}`.toLowerCase();
        if (/ride|cycling|bike|gym|strength|weight|natación|swim|swimming/i.test(lower)) {
          continue;
        }
        const monthKey = s.date.slice(0, 7);
        if (!groups.has(monthKey)) {
          const [y, m] = monthKey.split("-");
          const dateObj = new Date(Number(y), Number(m) - 1, 1);
          const label = dateObj.toLocaleDateString("es", { month: "short", year: "2-digit" });
          groups.set(monthKey, {
            monthLabel: label.charAt(0).toUpperCase() + label.slice(1),
            hrs: [],
            dateKey: monthKey,
          });
        }
        groups.get(monthKey)!.hrs.push(res.hr);
      }
      const sortedKeys = Array.from(groups.keys()).sort();
      return sortedKeys.map((key) => {
        const g = groups.get(key)!;
        const avgHr = Math.round(g.hrs.reduce((a, b) => a + b, 0) / g.hrs.length);
        return {
          date: g.monthLabel,
          hr: avgHr,
          dateKey: key,
        };
      });
    }

    const targetWeek = typeof selected === "number" ? selected : 1;
    const filtered = sessions.filter((s) => {
      const res = results[s.id];
      if (!res || !res.completed || !res.hr || res.hr <= 30) return false;
      if (hrOnlyLongRuns && s.km < 14 && res.km < 14) return false;
      const detail = activityDetails[s.id];
      const name = detail?.name ?? s.goal;
      const description = detail?.description ?? "";
      const lower = `${name} ${description}`.toLowerCase();
      if (/ride|cycling|bike|gym|strength|weight|natación|swim|swimming/i.test(lower)) {
        return false;
      }
      if (hrViewMode === "weekly") {
        return s.week === targetWeek;
      }
      return true;
    });

    return filtered
      .sort((a, b) => a.date.localeCompare(b.date))
      .map((s) => ({
        date: new Date(`${s.date}T12:00:00`).toLocaleDateString("es", {
          day: "2-digit",
          month: "2-digit",
        }),
        hr: results[s.id]?.completed && results[s.id]?.hr ? results[s.id]?.hr : null,
        dateKey: s.date,
      }));
  }, [sessions, results, hrViewMode, selected, hrOnlyLongRuns, activityDetails]);

  const hasHr = hrPoints.some((s) => s.hr);
  const yDomainMax = Math.max(180, bounds.lthr + 14);

  return (
    <div className="space-y-8">
      {/* 1. El camino a los 42,195 km */}
      <section className="chart-section">
        <div className="section-heading">
          <div>
            <h2>El camino a los 42,195 km</h2>
            <p>Volumen de entrenamiento semanal</p>
          </div>
          <span className="mini-label">{totalWeeks} SEMANAS</span>
        </div>
        <div className="chart-legend">
          <span>
            <i className="legend-dot planned" />
            Planificados
          </span>
          <span>
            <i className="legend-dot actual" />
            Reales
          </span>
          <span className="chart-unit">km</span>
        </div>
        <div className="chart-frame">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={weekly}
              margin={{ top: 10, right: 12, left: -19, bottom: 0 }}
              barGap={2}
              style={onSelectWeek ? { cursor: "pointer" } : undefined}
              onClick={(state) => {
                if (!onSelectWeek || !state) return;
                const payloadWeek = (
                  state as { activePayload?: Array<{ payload?: { week?: number } }> }
                ).activePayload?.[0]?.payload?.week;
                if (typeof payloadWeek === "number") {
                  onSelectWeek(payloadWeek);
                  return;
                }
                const tooltipIdx = (state as { activeTooltipIndex?: number }).activeTooltipIndex;
                if (typeof tooltipIdx === "number" && weekly[tooltipIdx]) {
                  onSelectWeek(weekly[tooltipIdx].week);
                  return;
                }
                if (typeof state.activeLabel === "string") {
                  const parsed = Number(state.activeLabel.replace(/^S/i, ""));
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= totalWeeks) {
                    onSelectWeek(parsed);
                  }
                }
              }}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                interval="preserveStartEnd"
                minTickGap={6}
                tick={(props: { x?: number; y?: number; payload?: { value?: string } }) => {
                  const label = props.payload?.value ?? "";
                  const weekNum = Number(label.replace(/^S/i, ""));
                  const isSel = typeof selected === "number" && selected === weekNum;
                  return (
                    <g
                      transform={`translate(${props.x ?? 0},${props.y ?? 0})`}
                      onClick={() => {
                        if (onSelectWeek && Number.isFinite(weekNum) && weekNum >= 1) {
                          onSelectWeek(weekNum);
                        }
                      }}
                      style={onSelectWeek ? { cursor: "pointer" } : undefined}
                    >
                      <rect x={-12} y={0} width={24} height={22} fill="transparent" />
                      <text
                        x={0}
                        y={0}
                        dy={12}
                        textAnchor="middle"
                        fill={isSel ? "var(--primary)" : "var(--muted-foreground)"}
                        fontSize={10}
                        fontWeight={isSel ? 700 : 400}
                      >
                        {label}
                      </text>
                    </g>
                  );
                }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
                domain={[0, yMax]}
              />
              <Tooltip
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 6,
                  color: "var(--foreground)",
                }}
                cursor={{ fill: "var(--accent)" }}
                formatter={(v: number, name: string) => [
                  `${v.toLocaleString("es")} km`,
                  name === "planned" ? "Planificados" : "Reales",
                ]}
              />
              <Bar
                dataKey="planned"
                fill="var(--chart-plan)"
                radius={[2, 2, 0, 0]}
                className={onSelectWeek ? "cursor-pointer" : undefined}
                onClick={(entry, idx) => {
                  const weekNum =
                    Number(
                      (entry as { week?: number; payload?: { week?: number } })?.week ??
                        (entry as { payload?: { week?: number } })?.payload?.week,
                    ) || (typeof idx === "number" ? idx + 1 : 0);
                  if (onSelectWeek && Number.isFinite(weekNum) && weekNum >= 1) {
                    onSelectWeek(weekNum);
                  }
                }}
              >
                {weekly.map((entry) => (
                  <Cell
                    key={`planned-${entry.week}`}
                    fill="var(--chart-plan)"
                    fillOpacity={typeof selected === "number" && selected !== entry.week ? 0.55 : 1}
                  />
                ))}
              </Bar>
              <Bar
                dataKey="actual"
                fill="var(--primary)"
                radius={[2, 2, 0, 0]}
                className={onSelectWeek ? "cursor-pointer" : undefined}
                onClick={(entry, idx) => {
                  const weekNum =
                    Number(
                      (entry as { week?: number; payload?: { week?: number } })?.week ??
                        (entry as { payload?: { week?: number } })?.payload?.week,
                    ) || (typeof idx === "number" ? idx + 1 : 0);
                  if (onSelectWeek && Number.isFinite(weekNum) && weekNum >= 1) {
                    onSelectWeek(weekNum);
                  }
                }}
              >
                {weekly.map((entry) => (
                  <Cell
                    key={`actual-${entry.week}`}
                    fill="var(--primary)"
                    fillOpacity={typeof selected === "number" && selected !== entry.week ? 0.65 : 1}
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-foot">
          <span>BASE</span>
          <span>CONSTRUCCIÓN</span>
          <span>PICO</span>
          <span>TAPERING</span>
        </div>
      </section>

      {/* 2. Tu corazón, bajo control */}
      <section className="chart-section">
        <div className="section-heading">
          <div>
            <h2>Tu corazón, bajo control</h2>
            <p>Pulsaciones medias por sesión</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-md bg-muted p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setHrViewMode("global")}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  hrViewMode === "global"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Global
              </button>
              <button
                type="button"
                onClick={() => setHrViewMode("monthly")}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  hrViewMode === "monthly"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Mensual
              </button>
              <button
                type="button"
                onClick={() => setHrViewMode("weekly")}
                className={`rounded px-2.5 py-1 font-medium transition-colors ${
                  hrViewMode === "weekly"
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {typeof selected === "number" ? `Semana ${selected}` : "Semana 1"}
              </button>
            </div>
            <Button
              variant={hrOnlyLongRuns ? "secondary" : "outline"}
              size="sm"
              onClick={() => setHrOnlyLongRuns(!hrOnlyLongRuns)}
              className="h-7 text-[11px]"
            >
              {hrOnlyLongRuns ? "Solo Tiradas ≥14km" : "Todos los rodajes"}
            </Button>
            <span className="mini-label">
              {hrViewMode === "global"
                ? "PLAN COMPLETO"
                : hrViewMode === "monthly"
                  ? "VISTA MENSUAL"
                  : typeof selected === "number"
                    ? `SEMANA ${selected}`
                    : "SEMANA 1"}
            </span>
          </div>
        </div>
        <div className="chart-legend">
          <span>
            <i className="legend-dot actual" />
            Zona 2 · {bounds.z2Min}–{bounds.z2Max}
          </span>
          <span>
            <i className="legend-dot threshold" />
            Umbral · {bounds.lthr}
          </span>
          <span className="chart-unit">ppm</span>
        </div>
        <div className="chart-frame">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={hrPoints} margin={{ top: 10, right: 12, left: -19, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
              <XAxis
                dataKey="date"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
              />
              <YAxis
                domain={[110, yDomainMax]}
                ticks={[110, 130, 150, 170]}
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
              />
              <ReferenceArea
                y1={bounds.z2Min}
                y2={bounds.z2Max}
                fill="var(--zone-2)"
                fillOpacity={0.09}
              />
              <ReferenceLine y={bounds.lthr} stroke="var(--zone-4)" strokeDasharray="5 5" />
              <Tooltip
                contentStyle={{
                  background: "var(--popover)",
                  border: "1px solid var(--border)",
                  borderRadius: 6,
                }}
                formatter={(v: number) => [`${v} ppm`, "Pulsaciones"]}
              />
              <Line
                dataKey="hr"
                stroke="var(--primary)"
                strokeWidth={2}
                dot={{ r: 4, fill: "var(--primary)" }}
                connectNulls={false}
              />
            </LineChart>
          </ResponsiveContainer>
          {!hasHr && <div className="chart-empty">Sin registros de pulsaciones todavía</div>}
        </div>
        <div className="chart-foot heart-foot">
          UMBRAL ANAERÓBICO <strong>{bounds.lthr} ppm</strong>
        </div>
      </section>

      {/* 3. Eficiencia Aeróbica */}
      <div>
        <AerobicEfficiencyCard
          results={results}
          sessions={sessions}
          activityDetails={activityDetails}
        />
      </div>

      {/* 4. Mis Zapatillas */}
      <div>
        <ShoesCard
          shoes={shoes}
          onSaveShoes={onSaveShoes}
          sessions={sessions}
          results={results}
          shoeAssignments={shoeAssignments}
          joseMode={joseMode}
          activityDetails={activityDetails}
          garminRunTypes={garminRunTypes}
        />
      </div>
    </div>
  );
}
