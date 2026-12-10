import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  ReferenceLine,
  ReferenceArea,
} from "recharts";
import { computeHrZoneBounds, THRESHOLD, type Results, type Session } from "@/lib/training";
export function TrainingCharts({
  results,
  selected,
  sessions,
  totalWeeks = 21,
  thresholdHr = THRESHOLD,
}: {
  results: Results;
  selected: number | "all";
  sessions: Session[];
  totalWeeks?: number;
  thresholdHr?: number;
}) {
  const bounds = computeHrZoneBounds(thresholdHr);
  const weekly = Array.from({ length: totalWeeks }, (_, i) => ({
    name: `S${i + 1}`,
    planned: sessions.filter((s) => s.week === i + 1).reduce((a, s) => a + s.km, 0),
    actual: sessions
      .filter((s) => s.week === i + 1)
      .reduce((a, s) => a + (results[s.id]?.completed ? (results[s.id]?.km ?? 0) : 0), 0),
  }));
  const maxWeeklyKm = Math.max(80, ...weekly.map((w) => Math.max(w.planned, w.actual)));
  const yMax = Math.ceil(maxWeeklyKm / 10) * 10;
  const points = sessions
    .filter((s) => selected === "all" || s.week === selected)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => ({
      date: new Date(`${s.date}T12:00:00`).toLocaleDateString("es", {
        day: "2-digit",
        month: "2-digit",
      }),
      hr: results[s.id]?.completed && results[s.id]?.hr ? results[s.id]?.hr : null,
    }));
  const hasHr = points.some((s) => s.hr);
  const yDomainMax = Math.max(180, bounds.lthr + 14);
  return (
    <div className="charts-grid">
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
            <BarChart data={weekly} margin={{ top: 10, right: 2, left: -24, bottom: 0 }} barGap={2}>
              <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 5" />
              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                tick={{ fill: "var(--muted-foreground)", fontSize: 10 }}
                interval="preserveStartEnd"
                minTickGap={6}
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
              <Bar dataKey="planned" fill="var(--chart-plan)" radius={[2, 2, 0, 0]} />
              <Bar dataKey="actual" fill="var(--primary)" radius={[2, 2, 0, 0]} />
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
      <section className="chart-section">
        <div className="section-heading">
          <div>
            <h2>Tu corazón, bajo control</h2>
            <p>Pulsaciones medias por sesión</p>
          </div>
          <span className="mini-label">
            {selected === "all" ? "PLAN COMPLETO" : `SEMANA ${selected}`}
          </span>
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
            <LineChart data={points} margin={{ top: 10, right: 12, left: -19, bottom: 0 }}>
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
    </div>
  );
}
