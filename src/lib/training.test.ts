import { describe, it, expect } from "vitest";
import {
  plan,
  SESSION_TYPES,
  applyPlanOverrides,
  applyTypeOverrides,
  zone,
  daysToRace,
  currentWeek,
  matchActivities,
  pace,
  duration,
  parseDuration,
  distanceStatus,
  currentMilestone,
  mergeSynced,
  extractActivityDetail,
  computeKmSplits,
  extractRoutePoints,
  mergeActivityDetails,
  GARMIN_RUN_TYPES,
  detectGarminRunType,
  runTypeHeadline,
  sessionBreakdown,
  computeSessionNutrition,
  computeRaceDaySchedule,
  DEFAULT_SUB4_PROFILE,
  generateTrainingPlan,
  normalizeThresholdHr,
  reconcileActivities,
  acceptActivity,
  computeHrZoneBounds,
} from "./training";
describe("Plan exacto del maratón", () => {
  it("no sobrescribe una sesión editada a mano al sincronizar", () => {
    const manual = {
      km: 20,
      seconds: 7000,
      hr: 140,
      cadence: 170,
      zones: [],
      completed: true,
      source: "manual" as const,
    };
    const garmin = { ...manual, km: 18, source: "Garmin" as const };
    expect(mergeSynced({ "w1-s4": manual }, { "w1-s4": garmin, "w1-s1": garmin })).toEqual({
      "w1-s4": manual,
      "w1-s1": garmin,
    });
    const existingGarminWithNotes = { ...garmin, notes: "Sensación de viento fuerte" };
    expect(
      mergeSynced({ "w1-s1": existingGarminWithNotes }, { "w1-s1": garmin })["w1-s1"]?.notes,
    ).toBe("Sensación de viento fuerte");
  });
  it.each([
    ["2026-12-04", "Trail de Cercedilla"],
    ["2026-12-13", "Trail de Cercedilla"],
    ["2026-12-14", "San Silvestre Vallecana"],
    ["2026-12-31", "San Silvestre Vallecana"],
    ["2027-01-01", "Trail Minitrail do Castelo 19K"],
    ["2027-03-06", "La tirada más larga"],
    ["2027-03-07", "Media Maratón de Mérida"],
    ["2027-04-10", "Media Maratón de Mérida"],
    ["2027-04-11", "Maratón de Madrid"],
    ["2027-04-25", "Maratón de Madrid"],
  ])("el %s muestra %s", (day, name) => expect(currentMilestone(day)?.name).toBe(name));
  it("no muestra hitos tras el día del maratón", () => {
    expect(currentMilestone("2027-04-26")).toBeNull();
  });
  it("clasifica kilómetros inferiores al objetivo", () => {
    expect(distanceStatus(7.9, 8)).toBe("below");
  });
  it("clasifica kilómetros superiores al objetivo", () => {
    expect(distanceStatus(8.1, 8)).toBe("above");
  });
  it("mantiene neutral una distancia igual al objetivo", () => {
    expect(distanceStatus(8, 8)).toBe("equal");
  });
  it("precarga 21 semanas de cuatro sesiones y sus fechas extremas", () => {
    expect(plan).toHaveLength(84);
    expect(plan[0]?.date).toBe("2026-11-30");
    expect(plan[83]?.date).toBe("2027-04-25");
    for (let w = 1; w <= 21; w++) expect(plan.filter((s) => s.week === w)).toHaveLength(4);
  });
  it("respeta cada distancia del plan", () => {
    expect(
      Array.from({ length: 21 }, (_, i) => plan.filter((s) => s.week === i + 1).map((s) => s.km)),
    ).toEqual([
      [8, 8, 8, 18],
      [9, 9, 8, 20],
      [10, 10, 9, 22],
      [8, 8, 7, 15],
      [10, 10, 9, 23],
      [10, 11, 9, 25],
      [11, 11, 9, 27],
      [8, 9, 7, 18],
      [11, 11, 10, 26],
      [11, 12, 9, 28],
      [11, 12, 10, 29],
      [9, 9, 8, 19],
      [12, 12, 10, 30],
      [12, 13, 10, 32],
      [11, 12, 10, 30],
      [9, 9, 8, 20],
      [11, 13, 10, 28],
      [10, 11, 8, 22],
      [9, 9, 7, 16],
      [8, 8, 6, 12],
      [7, 6, 3, 42.2],
    ]);
  });
  it("respeta los geles de cada tirada y del maratón", () => {
    expect(plan.filter((s) => s.gels > 0).map((s) => s.gels)).toEqual([
      2, 3, 3, 2, 4, 4, 5, 3, 5, 5, 5, 3, 6, 6, 6, 3, 5, 4, 2, 1, 8,
    ]);
  });
  it("mantiene pico de 32 km y activación el sábado de maratón", () => {
    expect(plan.find((s) => s.date === "2027-03-06")?.km).toBe(32);
    expect(plan.find((s) => s.date === "2027-04-24")?.type).toBe("Activación");
  });
  it("calcula semana y cuenta atrás", () => {
    expect(currentWeek("2026-12-03")).toBe(1);
    expect(currentWeek("2026-12-07")).toBe(2);
    expect(currentWeek("2027-04-25")).toBe(21);
    expect(daysToRace("2026-12-03")).toBe(143);
    expect(daysToRace("2027-04-25")).toBe(0);
  });
  it.each([
    [133, 1],
    [134, 2],
    [148, 2],
    [149, 3],
    [154, 3],
    [155, 4],
    [166, 4],
    [167, 5],
  ])("clasifica %i ppm en zona %i", (hr, z) => expect(zone(hr)).toBe(z));
  it("cruza Garmin por fecha y convierte metros, cadencia y zonas", () => {
    const r = matchActivities([
      {
        start_date_local: "2026-11-30T18:00:00",
        type: "Run",
        distance: 8000,
        moving_time: 2880,
        average_heartrate: 145,
        average_cadence: 87.4,
        icu_hr_zone_times: [
          { id: "Z1", secs: 200 },
          { id: "Z2", secs: 2680 },
        ],
      },
    ]);
    expect(r["w1-s1"]).toEqual({
      km: 8,
      seconds: 2880,
      hr: 145,
      cadence: 175,
      zones: [200, 2680],
      completed: true,
      source: "Garmin",
    });
    expect(pace(8, 2880)).toBe("6:00");
    expect(duration(2880)).toBe("00:48:00");
  });
  it("ignora ciclismo y fechas fuera del plan", () =>
    expect(
      matchActivities([
        { start_date_local: "2026-11-30", type: "Ride" },
        { start_date_local: "2026-12-01", type: "Run" },
      ]),
    ).toEqual({}));
  it("agrega las carreras del mismo día sin duplicar sesiones", () => {
    const a = { start_date_local: "2026-11-30", type: "Run", distance: 4000, moving_time: 1200 };
    expect(matchActivities([a, a])["w1-s1"]?.km).toBe(8);
    expect(matchActivities([a, a])["w1-s1"]?.seconds).toBe(2400);
  });
  it("redondea a 2 decimales los kilómetros y a enteros las métricas importadas de Intervals", () => {
    const matched = matchActivities([
      {
        start_date_local: "2026-11-30T08:00:00",
        type: "Run",
        distance: 5123,
        moving_time: 1520.6,
        average_heartrate: 145.6,
        average_cadence: 86.2,
        icu_hr_zone_times: [
          { id: "Z1", secs: 120.4 },
          { id: "Z2", secs: 1400.6 },
        ],
      },
      {
        start_date_local: "2026-11-30T19:00:00",
        type: "Run",
        distance: 4879,
        moving_time: 1479.2,
        average_heartrate: 148.2,
        average_cadence: 87.4,
        icu_hr_zone_times: [
          { id: "Z1", secs: 100.2 },
          { id: "Z2", secs: 1379.1 },
        ],
      },
    ]);
    expect(matched["w1-s1"]).toMatchObject({
      km: 10,
      seconds: 3000,
      hr: 147,
      cadence: 173,
      zones: [220, 2780, 0, 0, 0],
    });

    const single = matchActivities([
      {
        start_date_local: "2026-12-02T08:00:00",
        type: "Run",
        distance: 10234,
        moving_time: 3120,
        average_heartrate: 144.4,
      },
    ]);
    expect(single["w1-s2"]?.km).toBe(10.23);
    expect(single["w1-s2"]?.hr).toBe(144);
  });
  it("valida el tiempo manual", () => {
    expect(parseDuration("01:30:00")).toBe(5400);
    expect(() => parseDuration("00:90:00")).toThrow();
  });
  it("extrae metadatos detallados de Intervals.icu y calcula parciales por km", () => {
    const detail = extractActivityDetail({
      id: "i999",
      name: "Rodaje matinal Z2",
      start_date_local: "2026-12-03T07:42:15",
      type: "Run",
      distance: 2100,
      moving_time: 720,
      elapsed_time: 740,
      total_elevation_gain: 35,
      total_elevation_loss: 30,
      average_heartrate: 142,
      max_heartrate: 156,
      average_cadence: 86,
      icu_training_load: 48,
      icu_intensity: 78,
      calories: 165,
      device_name: "Forerunner 265",
    });
    expect(detail.startTime).toBe("07:42");
    expect(detail.elevationGain).toBe(35);
    expect(detail.maxHr).toBe(156);
    expect(detail.avgCadence).toBe(172);
    expect(detail.deviceName).toBe("Forerunner 265");

    const splits = computeKmSplits([
      { type: "time", data: [0, 175, 350, 525, 700, 740] },
      { type: "distance", data: [0, 500, 1000, 1500, 2000, 2100] },
      { type: "heartrate", data: [130, 138, 142, 148, 152, 154] },
      { type: "altitude", data: [100, 105, 110, 108, 115, 115] },
      { type: "cadence", data: [84, 85, 86, 87, 88, 88] },
    ]);
    expect(splits).toHaveLength(3);
    expect(splits[0]?.label).toBe("Km 1");
    expect(splits[0]?.hr).toBe(137);
    expect(splits[0]?.elevationGain).toBe(10);
    expect(splits[1]?.label).toBe("Km 2");
    expect(splits[1]?.hr).toBe(147);
    expect(splits[2]?.distanceM).toBe(100);
  });
  it("ofrece los tipos del planning (incluidos Trail, 10K y Media) y aplica cambios de tipo sin alterar el resto de sesiones", () => {
    expect(SESSION_TYPES).toEqual([
      "Carrera Grupo",
      "Carrera Suave",
      "Tirada Larga",
      "Activación",
      "Maratón",
      "Trail",
      "10K",
      "Media",
    ]);
    const updated = applyTypeOverrides(plan, {
      "w1-s1": "Trail",
      "w1-s2": "10K",
      "w1-s3": "Media",
    });
    expect(updated.find((s) => s.id === "w1-s1")?.type).toBe("Trail");
    expect(updated.find((s) => s.id === "w1-s2")?.type).toBe("10K");
    expect(updated.find((s) => s.id === "w1-s3")?.type).toBe("Media");
    expect(updated.find((s) => s.id === "w1-s4")?.type).toBe(plan[3]?.type);
    expect(sessionBreakdown(updated.find((s) => s.id === "w1-s1")!).targetPace).toContain(
      "desnivel",
    );
    expect(sessionBreakdown(updated.find((s) => s.id === "w1-s2")!).targetPace).toContain("10K");
    expect(sessionBreakdown(updated.find((s) => s.id === "w1-s3")!).targetPace).toContain("media");
  });
  it("detecta el tipo de carrera Garmin desde el nombre del trayecto y genera el titular", () => {
    expect(GARMIN_RUN_TYPES).toContain("Carrera");
    expect(GARMIN_RUN_TYPES).toContain("Trail running");
    expect(GARMIN_RUN_TYPES).toContain("Carrera en cinta");
    expect(detectGarminRunType("Cercedilla - Trail Running")).toBe("Trail running");
    expect(runTypeHeadline("Trail running")).toBe("Trail");
    expect(detectGarminRunType("Madrid - Carrera")).toBe("Carrera");
    expect(runTypeHeadline("Carrera")).toBe("Carrera");
    expect(detectGarminRunType("Rodaje en cinta")).toBe("Carrera en cinta");
    expect(detectGarminRunType("Series en pista")).toBe("Carrera en pista");
    expect(detectGarminRunType("Ultra Pirineu")).toBe("Ultra trail");
    expect(detectGarminRunType("Zwift Virtual Run")).toBe("Carrera virtual");
    expect(detectGarminRunType("Spartan Race")).toBe("Carrera de obstáculos");
  });
  it("genera desglose completo para las sesiones pendientes de distintos tipos", () => {
    const z4 = plan.find((s) => /series/i.test(s.goal));
    const tempo = plan.find((s) => /tempo/i.test(s.goal));
    const prog = plan.find((s) => /\+.*5:35/i.test(s.goal));
    const z1 = plan.find((s) => /z1/i.test(s.goal));
    const longRun = plan.find((s) => s.date === "2027-03-06");
    const marathon = plan.find((s) => s.type === "Maratón");
    const activation = plan.find((s) => s.date === "2027-04-24");

    expect(z4 && sessionBreakdown(z4).targetZone).toContain("Z4");
    expect(tempo && sessionBreakdown(tempo).targetZone).toContain("Z3");
    expect(prog && sessionBreakdown(prog).structure).toContain("progresivo");
    expect(z1 && sessionBreakdown(z1).targetZone).toContain("Z1");
    expect(longRun && sessionBreakdown(longRun).hydration).toContain("geles");
    expect(longRun && sessionBreakdown(longRun).milestoneName).toBe("La tirada más larga");
    expect(marathon && sessionBreakdown(marathon).targetPace).toContain("5:35");
    expect(marathon && sessionBreakdown(marathon).milestoneName).toBe("Maratón de Madrid");
    expect(activation && sessionBreakdown(activation).structure).toContain("activación");
  });
  it("aplica modificaciones de sesiones planificadas acotando valores válidos", () => {
    const updated = applyPlanOverrides(plan, {
      "w1-s1": {
        km: 12.5,
        goal: "  Rodaje progresivo con cambios cortos  ",
        gels: 2,
      },
      "w1-s2": {
        km: 999,
        goal: "   ",
        gels: 99,
      },
    });
    const s1 = updated.find((s) => s.id === "w1-s1");
    expect(s1?.km).toBe(12.5);
    expect(s1?.goal).toBe("Rodaje progresivo con cambios cortos");
    expect(s1?.gels).toBe(2);

    const s2 = updated.find((s) => s.id === "w1-s2");
    expect(s2?.km).toBe(300);
    expect(s2?.gels).toBe(30);
    expect(s2?.goal).toBe(plan[1]?.goal);
  });
  it("extrae puntos GPS de streams latlng (tuplas y data/data2) filtrando nulos y simplificando a <= 250 puntos", () => {
    const fromTuples = extractRoutePoints([
      {
        type: "latlng",
        data: [null, [0, 0], [40.4167754, -3.7037902], [40.4178, -3.7045], [999, -3.7]],
      },
    ]);
    expect(fromTuples).toEqual([
      { lat: 40.41678, lng: -3.70379 },
      { lat: 40.4178, lng: -3.7045 },
    ]);

    const denseLats = Array.from(
      { length: 600 },
      (_, i) => 40.4 + i * 0.0001 + Math.sin(i / 8) * 0.0002,
    );
    const denseLngs = Array.from({ length: 600 }, (_, i) => -3.7 + i * 0.00012);
    const simplified = extractRoutePoints({
      latlng: { data: denseLats, data2: denseLngs },
    });
    expect(simplified.length).toBeGreaterThanOrEqual(2);
    expect(simplified.length).toBeLessThanOrEqual(250);
    expect(simplified[0]).toEqual({
      lat: Math.round(denseLats[0]! * 100000) / 100000,
      lng: Math.round(denseLngs[0]! * 100000) / 100000,
    });
    expect(simplified[simplified.length - 1]).toEqual({
      lat: Math.round(denseLats[denseLats.length - 1]! * 100000) / 100000,
      lng: Math.round(denseLngs[denseLngs.length - 1]! * 100000) / 100000,
    });
  });
  it("conserva el recorrido GPS en caché cuando se actualiza solo el resumen de la misma actividad", () => {
    const prev = extractActivityDetail({
      id: "act-1",
      start_date_local: "2026-12-03T08:00:00",
      type: "Ride",
      distance: 25000,
    });
    prev.route = [
      { lat: 40.41, lng: -3.7 },
      { lat: 40.42, lng: -3.71 },
    ];
    const incomingSummary = extractActivityDetail({
      id: "act-1",
      start_date_local: "2026-12-03T08:00:00",
      type: "Ride",
      distance: 25100,
    });
    const merged = mergeActivityDetails(
      { "cross-act-1": prev },
      { "cross-act-1": incomingSummary },
    );
    expect(merged["cross-act-1"]?.route).toEqual(prev.route);
  });
});

describe("plan personalizado de José (S5, S12 y S19 + hitos)", () => {
  it("mantiene intacto el plan estándar cuando no se activa la variante jose-2027", () => {
    const standard = generateTrainingPlan(DEFAULT_SUB4_PROFILE);
    expect(standard.plan.find((s) => s.id === "w2-s4")?.date).toBe("2026-12-12");
    expect(standard.plan.find((s) => s.id === "w2-s4")?.type).toBe("Tirada Larga");
    expect(standard.plan.find((s) => s.id === "w2-s4")?.specialRace).toBeUndefined();
    expect(standard.plan.find((s) => s.id === "w5-s3")?.km).toBe(9);
    expect(standard.plan.find((s) => s.id === "w12-s3")?.date).toBe("2027-02-18");
    expect(standard.plan.find((s) => s.id === "w19-s4")?.km).toBe(16);
    expect(standard.milestones.find((m) => m.date === "2027-02-20")?.name).toBe(
      "Trail Minitrail do Castelo 19K",
    );
  });

  it("adapta las semanas 2, 5, 12 y 19 y los hitos de Cercedilla, San Silvestre, Quiroga y Mérida conservando el resto del plan", () => {
    const josePlan = generateTrainingPlan(DEFAULT_SUB4_PROFILE, { planVariant: "jose-2027" });

    // Semana 2: Trail Cercedilla el domingo 13 dic (+510 m, carrera especial)
    const w2Race = josePlan.plan.find((s) => s.id === "w2-s4");
    expect(w2Race).toMatchObject({
      id: "w2-s4",
      date: "2026-12-13",
      type: "Trail",
      goal: "Trail Cercedilla",
      elevationGain: 510,
      specialRace: true,
    });

    // Hitos actualizados
    expect(josePlan.milestones.find((m) => m.date === "2026-12-31")?.name).toBe(
      "San Silvestre Vallecana",
    );
    expect(josePlan.milestones.find((m) => m.date === "2027-02-20")?.name).toBe("Trail de Quiroga");
    expect(josePlan.milestones.find((m) => m.date === "2027-04-10")?.name).toBe(
      "Media Maratón de Mérida",
    );

    // Semana 5: suavizada + San Silvestre Vallecana el jueves 31 dic
    const w5 = josePlan.plan.filter((s) => s.week === 5);
    expect(w5.map((s) => [s.id, s.date, s.type, s.km])).toEqual([
      ["w5-s1", "2026-12-28", "Carrera Grupo", 9],
      ["w5-s2", "2026-12-30", "Activación", 6],
      ["w5-s3", "2026-12-31", "10K", 10],
      ["w5-s4", "2027-01-02", "Tirada Larga", 20],
    ]);

    // Semana 12: suavizada, descanso jueves y Trail de Quiroga el sábado 20 feb
    const w12 = josePlan.plan.filter((s) => s.week === 12);
    expect(w12.map((s) => [s.id, s.date, s.type, s.km])).toEqual([
      ["w12-s1", "2027-02-15", "Carrera Suave", 8],
      ["w12-s2", "2027-02-17", "Carrera Suave", 6],
      ["w12-s4", "2027-02-20", "Trail", 19],
    ]);

    // Semana 19: suavizada, descanso jueves y MM Mérida el sábado 10 abr
    const w19 = josePlan.plan.filter((s) => s.week === 19);
    expect(w19.map((s) => [s.id, s.date, s.type, s.km])).toEqual([
      ["w19-s1", "2027-04-05", "Carrera Grupo", 8],
      ["w19-s2", "2027-04-07", "Activación", 6],
      ["w19-s4", "2027-04-10", "Media", 21.1],
    ]);

    // El resto de semanas y geles no cambia
    expect(josePlan.plan.find((s) => s.id === "w1-s1")?.km).toBe(8);
    expect(josePlan.plan.find((s) => s.id === "w12-s4")?.gels).toBe(3);
    expect(josePlan.plan.find((s) => s.id === "w19-s4")?.gels).toBe(2);
    expect(sessionBreakdown(w19.find((s) => s.id === "w19-s4")!).targetPace).not.toContain(
      "undefined",
    );
  });

  it("calcula geles y carbohidratos automáticamente por duración en sesiones largas y solo hidratación en cortas", () => {
    const longSession = plan.find((s) => s.id === "w14-s4")!; // 32 km tirada larga
    const shortSession = plan.find((s) => s.id === "w1-s1")!; // 8 km series

    const longHighCarb = sessionBreakdown(longSession, {
      carbsPerGel: 30,
      carbsPerHourTarget: 60,
    });
    expect(longHighCarb.nutrition.needsGels).toBe(true);
    expect(longHighCarb.nutrition.estimatedMinutes).toBeGreaterThanOrEqual(75);
    expect(longHighCarb.nutrition.gels).toBeGreaterThanOrEqual(6);
    expect(longHighCarb.nutrition.totalCarbsG).toBe(longHighCarb.nutrition.gels * 30);
    expect(longHighCarb.hydration).toContain(`${longHighCarb.nutrition.totalCarbsG} g HC`);

    const longSmallGel = sessionBreakdown(longSession, {
      carbsPerGel: 20,
      carbsPerHourTarget: 75,
    });
    expect(longSmallGel.nutrition.gels).toBeGreaterThan(longHighCarb.nutrition.gels);

    const shortBreakdown = sessionBreakdown(shortSession, {
      carbsPerGel: 25,
      carbsPerHourTarget: 60,
    });
    expect(shortBreakdown.nutrition.needsGels).toBe(false);
    expect(shortBreakdown.nutrition.gels).toBe(0);
    expect(shortBreakdown.nutrition.totalCarbsG).toBe(0);
    expect(shortBreakdown.hydration).toMatch(/Hidratación general/i);

    const directShort = computeSessionNutrition({
      estimatedMinMinutes: 45,
      estimatedMaxMinutes: 55,
      carbsPerGel: 25,
      carbsPerHourTarget: 60,
    });
    expect(directShort.gels).toBe(0);
    expect(directShort.needsGels).toBe(false);
  });

  it("genera el cronograma cronológico de Día D con pre-salida, minuto, km y gramos acumulados", () => {
    const constantSchedule = computeRaceDaySchedule({
      targetSeconds: 14400, // 4h
      modality: "marathon",
      strategy: "constant",
      carbsPerGel: 30,
      carbsPerHourTarget: 60,
    });

    expect(constantSchedule.totalCarbsTargetG).toBe(240);
    expect(constantSchedule.recommendedGels).toBe(8);
    expect(constantSchedule.plannedGels).toBe(8);
    expect(constantSchedule.totalPlannedCarbsG).toBe(240);
    expect(constantSchedule.hasPreRaceIntake).toBe(true);
    expect(constantSchedule.items[0]).toMatchObject({
      code: "PRE",
      isPreRace: true,
      minute: -15,
      carbsG: 30,
    });

    const raceGels = constantSchedule.items.filter((i) => !i.isPreRace);
    expect(raceGels).toHaveLength(8);
    expect(raceGels[0].cumulativeCarbsG).toBe(30);
    expect(raceGels[7].cumulativeCarbsG).toBe(240);
    expect(raceGels[0].minute).toBeLessThan(raceGels[1].minute);
    expect(raceGels[0].km).toBeLessThan(raceGels[1].km);
    expect(raceGels[0].recommendation).toMatch(/agua|avituallamiento/i);

    const negativeSchedule = computeRaceDaySchedule({
      targetSeconds: 14400,
      modality: "marathon",
      strategy: "negative",
      carbsPerGel: 30,
      carbsPerHourTarget: 60,
    });
    const negFirstGel = negativeSchedule.items.find((i) => i.code === "G1")!;
    expect(negFirstGel.km).toBeLessThan(raceGels[0].km);
  });

  it("permite actualizar el umbral LTHR del plan sin sobrescribir entrenamientos cargados con un umbral anterior", () => {
    expect(normalizeThresholdHr(90)).toBe(100);
    expect(normalizeThresholdHr(250)).toBe(230);
    expect(normalizeThresholdHr(174.6)).toBe(175);

    const updatedDefaultGen = generateTrainingPlan({
      ...DEFAULT_SUB4_PROFILE,
      thresholdHr: 176,
    });
    expect(updatedDefaultGen.thresholdHr).toBe(176);
    const bounds176 = computeHrZoneBounds(176);
    const s2 = updatedDefaultGen.plan.find((s) => s.id === "w1-s2")!;
    const s3 = updatedDefaultGen.plan.find((s) => s.id === "w1-s3")!;
    expect(s2.goal).toContain(`${bounds176.z3Min}–${bounds176.z3Max} ppm`);
    expect(s3.goal).toContain(`${bounds176.z2Min}–${bounds176.z2Max} ppm`);

    const oldGarmin = matchActivities(
      [
        {
          id: "act-old",
          type: "Run",
          start_date_local: plan[0]!.date,
          distance: 8200,
          moving_time: 2600,
          average_heartrate: 150,
          average_cadence: 86,
        },
      ],
      plan,
      166,
    );
    expect(oldGarmin[plan[0]!.id]?.thresholdHr).toBe(166);

    const newSynced = reconcileActivities(
      [
        {
          id: "act-old",
          type: "Run",
          start_date_local: plan[0]!.date,
          distance: 8300,
          moving_time: 2620,
          average_heartrate: 151,
          average_cadence: 86,
        },
        {
          id: "act-new",
          type: "Run",
          start_date_local: plan[1]!.date,
          distance: 10000,
          moving_time: 3300,
          average_heartrate: 158,
          average_cadence: 87,
        },
      ],
      plan,
      {},
      undefined,
      undefined,
      180,
    );
    expect(newSynced.matched[plan[0]!.id]?.thresholdHr).toBe(180);
    expect(newSynced.matched[plan[1]!.id]?.thresholdHr).toBe(180);

    const merged = mergeSynced(oldGarmin, newSynced.matched);
    // La sesión ya cargada conserva sus métricas y umbral previos (166), la nueva adopta 180
    expect(merged[plan[0]!.id]?.km).toBe(8.2);
    expect(merged[plan[0]!.id]?.hr).toBe(150);
    expect(merged[plan[0]!.id]?.thresholdHr).toBe(166);
    expect(merged[plan[1]!.id]?.km).toBe(10);
    expect(merged[plan[1]!.id]?.thresholdHr).toBe(180);

    const accepted = acceptActivity(
      { extras: [], assignments: {}, pending: [] },
      {
        id: "act-extra",
        type: "Run",
        start_date_local: "2026-12-07T08:00:00",
        distance: 6500,
        moving_time: 2100,
        average_heartrate: 146,
      },
      null,
      undefined,
      21,
      180,
    );
    expect(accepted.results[accepted.session.id]?.thresholdHr).toBe(180);
  });
});
