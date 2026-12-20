import { describe, expect, it } from "vitest";
import {
  crossCategory,
  crossSummary,
  crossTrainingForWeek,
  mergeCrossTraining,
  plan,
  reconcileActivities,
  sortCrossTraining,
  type Activity,
} from "@/lib/training";

const gym: Activity = {
  id: "gym",
  start_date_local: "2026-12-01T18:00:00",
  type: "WeightTraining",
  moving_time: 3600,
  distance: 5000,
  average_heartrate: 110,
  calories: 300,
};
const bike: Activity = {
  id: "bike",
  start_date_local: "2026-12-05T09:00:00",
  type: "Ride",
  moving_time: 7200,
  distance: 40000,
};
const swim: Activity = {
  id: "swim",
  start_date_local: "2026-12-03T09:00:00",
  type: "Swim",
  elapsed_time: 1800,
  distance: 1000,
};

describe("Entrenamiento cruzado separado del plan", () => {
  it("agrupa extras por las mismas semanas de lunes a domingo del plan", () => {
    const extras = mergeCrossTraining(
      [],
      [
        gym,
        bike,
        { ...gym, id: "sunday", start_date_local: "2026-12-06T18:00:00" },
        { ...bike, id: "monday", start_date_local: "2026-12-07T18:00:00" },
      ],
    );
    expect(crossTrainingForWeek(extras, 1).map((extra) => extra.id)).toEqual([
      "cross-sunday",
      "cross-bike",
      "cross-gym",
    ]);
    expect(crossTrainingForWeek(extras, 2).map((extra) => extra.id)).toEqual(["cross-monday"]);
  });
  it("la semana 21 termina el domingo 25 de abril sin incluir fechas posteriores", () => {
    const extras = mergeCrossTraining(
      [],
      [
        { ...gym, id: "last", start_date_local: "2027-04-25T18:00:00" },
        { ...gym, id: "after", start_date_local: "2027-04-26T18:00:00" },
      ],
    );
    expect(crossTrainingForWeek(extras, 21).map((extra) => extra.id)).toEqual(["cross-last"]);
    expect(crossTrainingForWeek(extras, "all")).toHaveLength(2);
  });
  it("combina semana y disciplina manteniendo el resumen acumulado", () => {
    const extras = mergeCrossTraining(
      [],
      [gym, bike, { ...bike, id: "next", start_date_local: "2026-12-07T18:00:00" }],
    );
    expect(
      sortCrossTraining(crossTrainingForWeek(extras, 1), "bike").map((extra) => extra.id),
    ).toEqual(["cross-bike"]);
    expect(crossSummary(extras)).toEqual({ gym: 1, bike: 2, other: 0, bikeKm: 80, seconds: 18000 });
  });
  it.each(["WeightTraining", "Workout", "Strength"])("clasifica %s como gimnasio", (type) =>
    expect(crossCategory(type)).toBe("gym"),
  );
  it.each(["Ride", "VirtualRide", "MountainBikeRide"])("clasifica %s como bici", (type) =>
    expect(crossCategory(type)).toBe("bike"),
  );
  it.each(["Run", "VirtualRun", "TrailRun"])("no importa %s como entrenamiento cruzado", (type) =>
    expect(crossCategory(type)).toBeNull(),
  );
  it("guarda otras disciplinas sin mezclarlas con carreras ni sumar sus kilómetros", () => {
    const activities = [gym, bike, swim];
    const extras = mergeCrossTraining([], activities);
    expect(extras).toHaveLength(3);
    expect(extras.find((extra) => extra.id === "cross-swim")?.category).toBe("other");
    expect(reconcileActivities(activities, plan, {}).matched).toEqual({});
    expect(reconcileActivities(activities, plan, {}).pending).toEqual([]);
    expect(
      plan.filter((session) => session.week === 1).reduce((sum, session) => sum + session.km, 0),
    ).toBe(42);
  });
  it("resume sesiones de fuerza, sesiones y km de bici y tiempo de todas las disciplinas", () => {
    expect(crossSummary(mergeCrossTraining([], [gym, bike, swim]))).toEqual({
      gym: 1,
      bike: 1,
      other: 1,
      bikeKm: 40,
      seconds: 12600,
    });
  });
  it("solo conserva distancia para bicicleta y recoge pulsaciones y calorías disponibles", () => {
    const extras = mergeCrossTraining([], [gym, bike, swim]);
    expect(extras.find((extra) => extra.id === "cross-gym")).toMatchObject({
      km: 0,
      seconds: 3600,
      hr: 110,
      calories: 300,
    });
    expect(extras.find((extra) => extra.id === "cross-bike")?.km).toBe(40);
    expect(extras.find((extra) => extra.id === "cross-swim")?.km).toBe(0);
  });
  it("ordena de reciente a antiguo y filtra gimnasio y bici", () => {
    const extras = mergeCrossTraining([], [gym, bike, swim]);
    expect(sortCrossTraining(extras).map((extra) => extra.id)).toEqual([
      "cross-bike",
      "cross-swim",
      "cross-gym",
    ]);
    expect(sortCrossTraining(extras, "gym").map((extra) => extra.id)).toEqual(["cross-gym"]);
    expect(sortCrossTraining(extras, "bike").map((extra) => extra.id)).toEqual(["cross-bike"]);
  });
  it("no duplica actividades al sincronizar otra vez", () => {
    const extras = mergeCrossTraining([], [gym, bike, bike]);
    expect(mergeCrossTraining(extras, [gym, bike])).toHaveLength(2);
    expect(crossSummary(mergeCrossTraining(extras, [gym, bike])).bikeKm).toBe(40);
  });
  it("respeta ediciones manuales y mantiene sesiones manuales sin reloj", () => {
    const imported = mergeCrossTraining([], [gym])[0];
    if (!imported) throw new Error("Falta el entrenamiento de fuerza");
    const edited = { ...imported, seconds: 4500, source: "manual" as const };
    const manual = { ...edited, id: "manual-cross-1", date: "2026-12-06", seconds: 1800 };
    expect(mergeCrossTraining([edited, manual], [gym])).toEqual([manual, edited]);
    expect(crossSummary([edited, manual]).gym).toBe(2);

    const garminWithNotes = { ...imported, notes: "Molestia leve en gemelo" };
    expect(mergeCrossTraining([garminWithNotes], [gym])[0]?.notes).toBe("Molestia leve en gemelo");
  });

  it("redondea a 2 decimales la distancia de bici y a enteros pulso y calorías al importar", () => {
    const extras = mergeCrossTraining(
      [],
      [
        {
          id: "bike-decimals",
          start_date_local: "2026-12-05T09:00:00",
          type: "Ride",
          moving_time: 4321.7,
          distance: 32547,
          average_heartrate: 132.7,
          calories: 480.6,
        },
      ],
    );
    expect(extras[0]).toMatchObject({
      km: 32.55,
      seconds: 4322,
      hr: 133,
      calories: 481,
    });
  });
});
