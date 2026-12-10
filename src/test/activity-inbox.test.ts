import { describe, expect, it } from "vitest";
import {
  acceptActivity,
  activityKey,
  applyMoves,
  extraSession,
  matchActivities,
  plan,
  reconcileActivities,
  replacementCandidates,
  type Activity,
} from "@/lib/training";

const saturday: Activity = {
  id: "sat",
  type: "Run",
  start_date_local: "2026-12-05T09:00:00",
  distance: 18000,
  moving_time: 6000,
};
const sunday: Activity = {
  id: "sun",
  type: "Run",
  start_date_local: "2026-12-06T09:00:00",
  distance: 19000,
  moving_time: 6300,
};

describe("Carreras detectadas fuera del plan", () => {
  it("incluye automáticamente una carrera que coincide con el día programado", () => {
    const imported = reconcileActivities([saturday], plan, {});
    expect(imported.matched["w1-s4"]?.km).toBe(18);
    expect(imported.assignments["sat"]).toBe("w1-s4");
    expect(imported.pending).toHaveLength(0);
  });
  it("consulta la carrera del domingo en lugar de ignorarla o sustituir el sábado automáticamente", () => {
    const imported = reconcileActivities([sunday], plan, {});
    expect(imported.pending).toEqual([sunday]);
    expect(imported.matched).toEqual({});
  });
  it("añade una nueva sesión sin cambiar los 42 km objetivo de la semana", () => {
    const extra = extraSession(sunday);
    const sessions = [...plan, extra];
    expect(sessions.filter((s) => s.week === 1)).toHaveLength(5);
    expect(sessions.filter((s) => s.week === 1).reduce((sum, s) => sum + s.km, 0)).toBe(42);
    expect(extra.date).toBe("2026-12-06");
    expect(matchActivities([sunday], [extra])[extra.id]?.seconds).toBe(6300);
  });
  it("solo ofrece sustituir las cuatro sesiones de la misma semana", () => {
    expect(replacementCandidates(sunday, [...plan, extraSession(sunday)]).map((s) => s.id)).toEqual(
      ["w1-s1", "w1-s2", "w1-s3", "w1-s4"],
    );
  });
  it("mantiene el objetivo de 18 km al vincular el domingo con la tirada del sábado", () => {
    const imported = reconcileActivities([sunday], plan, { sun: "w1-s4" });
    expect(imported.matched["w1-s4"]?.km).toBe(19);
    expect(plan.find((s) => s.id === "w1-s4")?.km).toBe(18);
    expect(imported.pending).toHaveLength(0);
  });
  it("no duplica ni vuelve a preguntar por una carrera adicional aceptada", () => {
    const extra = extraSession(sunday);
    const imported = reconcileActivities([sunday, sunday], [...plan, extra], {
      [activityKey(sunday)]: extra.id,
    });
    expect(Object.keys(imported.matched)).toEqual([extra.id]);
    expect(imported.matched[extra.id]?.km).toBe(19);
    expect(imported.pending).toHaveLength(0);
    expect(reconcileActivities([sunday], [...plan, extra], imported.assignments).matched).toEqual(
      imported.matched,
    );
  });
  it("ignora ciclismo y agrega dos carreras distintas del mismo día sin duplicarlas", () => {
    const imported = reconcileActivities(
      [saturday, { ...saturday, id: "sat2" }, { ...sunday, type: "Ride" }],
      plan,
      {},
    );
    expect(imported.matched["w1-s4"]?.km).toBe(36);
    expect(imported.matched["w1-s4"]?.seconds).toBe(12000);
    expect(imported.pending).toHaveLength(0);
  });
  it("una sustitución no recupera los datos antiguos ni suma la carrera reemplazada en la siguiente sincronización", () => {
    const target = plan.find((s) => s.id === "w1-s4");
    if (!target) throw new Error("Falta la tirada larga");
    const accepted = acceptActivity(
      { extras: [], assignments: { sat: target.id }, pending: [sunday] },
      sunday,
      target,
    );
    expect(accepted.inbox.pending).toHaveLength(0);
    const imported = reconcileActivities([saturday, sunday], plan, accepted.inbox.assignments);
    expect(imported.matched["w1-s4"]?.km).toBe(19);
    expect(imported.matched["w1-s4"]?.seconds).toBe(6300);
    expect(imported.pending).toHaveLength(0);
  });
  it("si sustituye a una sesión planificada quita el día planificado original y deja el entrenamiento en su nueva fecha; si no, conserva todo", () => {
    const target = plan.find((s) => s.id === "w1-s4");
    if (!target) throw new Error("Falta la tirada larga");

    const replaced = acceptActivity(
      { extras: [], assignments: {}, pending: [sunday] },
      sunday,
      target,
    );
    const movedPlan = applyMoves(plan, { [target.id]: "2026-12-06" });
    expect(movedPlan.filter((s) => s.week === 1)).toHaveLength(4);
    expect(movedPlan.some((s) => s.date === "2026-12-05")).toBe(false);
    expect(movedPlan.find((s) => s.id === target.id)?.date).toBe("2026-12-06");
    expect(replaced.results[target.id]?.km).toBe(19);

    const added = acceptActivity({ extras: [], assignments: {}, pending: [sunday] }, sunday, null);
    const conserved = [...plan, ...added.inbox.extras];
    expect(conserved.filter((s) => s.week === 1)).toHaveLength(5);
    expect(conserved.some((s) => s.date === "2026-12-05" && s.id === "w1-s4")).toBe(true);
    expect(conserved.some((s) => s.date === "2026-12-06" && s.extra)).toBe(true);
  });
});
