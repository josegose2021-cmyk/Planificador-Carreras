import { describe, expect, it } from "vitest";

import {
  applyMoves,
  matchActivities,
  migrateResults,
  plan,
  weekDays,
  type Moves,
  type Result,
} from "@/lib/training";

const result = (km: number, seconds: number): Result => ({
  km,
  seconds,
  hr: 142,
  cadence: 168,
  zones: [0, 600, 0, 0, 0],
  completed: true,
  source: "manual",
});

describe("Mover una sesión de día", () => {
  it("mueve una sesión a un día libre de su semana sin tocar las demás", () => {
    const moves: Moves = { "w1-s1": "2026-12-01" };
    const moved = applyMoves(plan, moves);

    expect(moved.find((s) => s.id === "w1-s1")?.date).toBe("2026-12-01");
    expect(moved.filter((s) => s.date === "2026-12-01")).toHaveLength(1);
    expect(moved.find((s) => s.id === "w1-s2")?.date).toBe("2026-12-02");
    expect(moved.find((s) => s.id === "w1-s4")?.date).toBe("2026-12-05");
  });

  it("intercambia los días cuando el día elegido ya tiene otra sesión", () => {
    const moved = applyMoves(plan, { "w1-s1": "2026-12-02" });

    expect(moved.find((s) => s.id === "w1-s1")?.date).toBe("2026-12-02");
    expect(moved.find((s) => s.id === "w1-s2")?.date).toBe("2026-11-30");
  });

  it("mantiene las 4 sesiones y los kilómetros de la semana", () => {
    const before = plan.filter((s) => s.week === 1);
    const moved = applyMoves(plan, { "w1-s1": "2026-12-04", "w1-s3": "2026-12-05" });
    const week = moved.filter((s) => s.week === 1);

    expect(week).toHaveLength(before.length);
    expect(week.reduce((a, s) => a + s.km, 0)).toBe(before.reduce((a, s) => a + s.km, 0));
    expect(new Set(week.map((s) => s.date)).size).toBe(4);
  });

  it("ignora un día inválido y deja el plan tal cual", () => {
    const moved = applyMoves(plan, { "w1-s1": "no-es-fecha" });

    expect(moved.find((s) => s.id === "w1-s1")?.date).toBe("2026-11-30");
  });

  it("la semana de una sesión es siempre lunes a domingo", () => {
    const days = weekDays("2026-12-03");

    expect(days[0]).toBe("2026-11-30");
    expect(days[6]).toBe("2026-12-06");
    expect(days).toHaveLength(7);
  });

  it("el registro sigue a la sesión aunque cambie de día", () => {
    const moved = applyMoves(plan, { "w1-s1": "2026-12-01" });
    const results = matchActivities(
      [
        {
          start_date_local: "2026-12-01T07:12:00",
          type: "Run",
          distance: 8000,
          moving_time: 2700,
          average_heartrate: 142,
        },
      ],
      moved,
    );

    expect(Object.keys(results)).toEqual(["w1-s1"]);
    expect(results["w1-s1"]?.km).toBe(8);
  });

  it("no registra una actividad de un día que ya no tiene sesión", () => {
    const results = matchActivities([
      { start_date_local: "2026-12-01T07:12:00", type: "Run", distance: 8000, moving_time: 2700 },
    ]);

    expect(results).toEqual({});
  });

  it("convierte los registros antiguos guardados por fecha", () => {
    const migrated = migrateResults({ "2026-11-30": result(8, 2700) });

    expect(migrated["w1-s1"]?.completed).toBe(true);
    expect(migrated["2026-11-30"]).toBeUndefined();
  });
});
