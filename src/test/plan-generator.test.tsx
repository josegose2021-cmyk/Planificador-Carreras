import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { OnboardingWizard } from "@/components/onboarding-wizard";
import { RaceDayDialog } from "@/components/race-day-dialog";
import { buildBackupPayload, parseBackupPayload } from "@/lib/backup";
import { Route } from "@/routes/index";
import {
  addDays,
  computeHrZones,
  computePlanStartDate,
  computeTrainingPaces,
  DEFAULT_SUB4_PROFILE,
  duration,
  generateTrainingPlan,
  getWeekStrengthTransferRecommendation,
  plan,
  PRECOMPETITIVE_ACTIVATION_DETAIL,
  PRECOMPETITIVE_ACTIVATION_TITLE,
  predictMarathonRiegel,
  predictTargetTimeRiegel,
  sessionBreakdown,
  STRENGTH_TRANSFER_RECOMMENDATION,
  zone,
  type RunnerProfile,
} from "@/lib/training";

describe("Motor generador de planes personalizados", () => {
  it("predice el tiempo de maratón con la fórmula de Riegel", () => {
    const from10k = predictMarathonRiegel(45 * 60, 10);
    // 2700 * (42.195 / 10)^1.06 ~= 12413s (~3h26m53s)
    expect(from10k).toBeGreaterThan(12000);
    expect(from10k).toBeLessThan(12900);

    const fromHm = predictMarathonRiegel(1 * 3600 + 42 * 60, 21.0975);
    // 6120 * 2^1.06 ~= 12760s (~3h32m40s)
    expect(fromHm).toBeGreaterThan(12400);
    expect(fromHm).toBeLessThan(13200);
  });

  it("calcula zonas cardíacas dinámicas desde cualquier LTHR", () => {
    const zones180 = computeHrZones(180);
    expect(zones180).toHaveLength(5);
    expect(zones180[0]?.range).toBe("< 146 ppm");
    expect(zones180[1]?.range).toBe("146–160 ppm");
    expect(zones180[2]?.range).toBe("161–167 ppm");
    expect(zones180[3]?.range).toBe("168–180 ppm");
    expect(zones180[4]?.range).toBe("> 180 ppm");

    expect(zone(145, 180)).toBe(1);
    expect(zone(150, 180)).toBe(2);
    expect(zone(165, 180)).toBe(3);
    expect(zone(175, 180)).toBe(4);
    expect(zone(185, 180)).toBe(5);
  });

  it("adapta ritmos al tiempo objetivo", () => {
    const p330 = computeTrainingPaces(3 * 3600 + 30 * 60);
    expect(p330.rmHighSec).toBe(Math.round(12600 / 42.195));
    expect(p330.rmRange).toBe("4:54–4:59");
    expect(p330.rmLowSec).toBeLessThan(310);

    const p400 = computeTrainingPaces(4 * 3600);
    expect(p400.rmRange).toBe("5:35–5:40");

    // Media Maratón: 1h45m (6300s) -> ~4:59 min/km
    const pHalf = computeTrainingPaces(6300, "half-marathon");
    expect(pHalf.rmHighSec).toBe(Math.round(6300 / 21.0975));
    expect(pHalf.rmRange).toBe("4:54–4:59");

    // Riegel para Media Maratón desde 10K en 45:00 (2700s) -> ~1:39:05 (no ~3:27 de maratón)
    const hmPred = predictTargetTimeRiegel(45 * 60, 10, "half-marathon");
    expect(hmPred).toBeGreaterThan(5800);
    expect(hmPred).toBeLessThan(6100);
  });

  it("reproduce exactamente el plan clásico Sub-4h con el perfil de ejemplo", () => {
    const generated = generateTrainingPlan(DEFAULT_SUB4_PROFILE);
    expect(generated.totalWeeks).toBe(21);
    expect(generated.plan).toEqual(plan);
  });

  it("limita el pico a 28-30 km y reduce un 10% la base para Primer Maratón", () => {
    const base: RunnerProfile = {
      name: "Lucía",
      raceDate: "2027-04-25",
      experience: "beginner",
      targetTime: "04:15:00",
      thresholdHr: 170,
      totalWeeks: 21,
      sessionsPerWeek: 4,
      trainingDays: [0, 2, 3, 5],
    };
    const beginnerPlan = generateTrainingPlan(base);
    const intermediatePlan = generateTrainingPlan({ ...base, experience: "intermediate" });

    const beginnerLongRuns = beginnerPlan.plan
      .filter((s) => s.type === "Tirada Larga")
      .map((s) => s.km);
    const maxBeginnerLong = Math.max(...beginnerLongRuns);
    expect(maxBeginnerLong).toBeLessThanOrEqual(30);
    expect(maxBeginnerLong).toBeGreaterThanOrEqual(28);

    const maxInterLong = Math.max(
      ...intermediatePlan.plan.filter((s) => s.type === "Tirada Larga").map((s) => s.km),
    );
    expect(maxInterLong).toBe(32);

    const w1Beginner = beginnerPlan.plan.filter((s) => s.week === 1).reduce((a, s) => a + s.km, 0);
    const w1Inter = intermediatePlan.plan.filter((s) => s.week === 1).reduce((a, s) => a + s.km, 0);
    expect(w1Beginner).toBeLessThan(w1Inter);
  });

  it("soporta 3, 4 y 5 sesiones semanales y respeta la fecha del maratón", () => {
    const profile3 = generateTrainingPlan({
      name: "Ana",
      raceDate: "2027-05-02",
      experience: "intermediate",
      targetTime: "03:45:00",
      thresholdHr: 168,
      totalWeeks: 12,
      sessionsPerWeek: 3,
      trainingDays: [1, 3, 6],
    });
    expect(profile3.plan).toHaveLength(36);
    expect(profile3.startDate).toBe(computePlanStartDate("2027-05-02", 12));
    expect(profile3.plan.at(-1)?.type).toBe("Maratón");
    expect(profile3.plan.at(-1)?.date).toBe("2027-05-02");
    expect(Object.values(profile3.weekLabels)).toContain("Pico");
    expect(Object.values(profile3.weekLabels)).toContain("Tapering 1");
    expect(Object.values(profile3.weekLabels)).toContain("Tapering 3");

    const profile5 = generateTrainingPlan({
      name: "Diego",
      raceDate: "2027-05-02",
      experience: "experienced",
      targetTime: "03:30:00",
      thresholdHr: 175,
      totalWeeks: 16,
      sessionsPerWeek: 5,
      trainingDays: [0, 1, 2, 4, 5],
    });
    expect(profile5.plan).toHaveLength(80);
    expect(profile5.plan.some((s) => /regenerativo/i.test(s.goal))).toBe(true);
    expect(profile5.plan.at(-1)?.date).toBe("2027-05-02");
  });

  it("añade progresivos post-fuerza solo en semanas de carga y los excluye en descarga y competición", () => {
    const generated = generateTrainingPlan({
      name: "Sofía",
      raceDate: "2027-04-25",
      experience: "intermediate",
      targetTime: "03:50:00",
      thresholdHr: 170,
      totalWeeks: 21,
      sessionsPerWeek: 4,
      trainingDays: [0, 2, 3, 5],
      customMilestones: [
        {
          id: "test-b",
          name: "10K Test Primavera",
          date: "2027-02-07", // Semana 10 (normalmente de carga, convertida en competición B)
          distanceKm: 10,
          priority: "B",
        },
        {
          id: "rodaje-c",
          name: "Rodaje Social 12K",
          date: "2027-01-17", // Semana 7 (prioridad C, sigue siendo carga)
          distanceKm: 12,
          priority: "C",
        },
      ],
    });

    // Semana 1 (carga) y Semana 14 (Pico) incluyen la recomendación
    expect(generated.strengthTransferWeeks[1]).toBe(STRENGTH_TRANSFER_RECOMMENDATION);
    expect(generated.strengthTransferWeeks[14]).toBe(STRENGTH_TRANSFER_RECOMMENDATION);
    // Semana 7 (con hito C) sigue siendo semana de carga
    expect(generated.strengthTransferWeeks[7]).toBe(STRENGTH_TRANSFER_RECOMMENDATION);

    // Semanas de descarga (4, 8, 12, 16) y tapering (18, 19, 20) excluidas
    for (const deloadWeek of [4, 8, 12, 16, 18, 19, 20]) {
      expect(generated.strengthTransferWeeks[deloadWeek]).toBeUndefined();
      expect(
        getWeekStrengthTransferRecommendation({
          week: deloadWeek,
          totalWeeks: generated.totalWeeks,
          weekLabels: generated.weekLabels,
          sessions: generated.plan,
          modality: generated.profile.modality,
        }).recommended,
      ).toBe(false);
    }

    // Semana de competición por hito Prioridad B (semana 10) y semana final (21) excluidas
    expect(generated.strengthTransferWeeks[10]).toBeUndefined();
    expect(generated.strengthTransferWeeks[21]).toBeUndefined();
  });

  it("genera Activación Precompetitiva el día previo a Maratón, Media, Trail e hitos Prioridad B", () => {
    const modalities = [
      { modality: "marathon" as const, targetTime: "03:50:00", sessionsPerWeek: 3 as const },
      { modality: "half-marathon" as const, targetTime: "01:45:00", sessionsPerWeek: 4 as const },
      { modality: "long-trail" as const, targetTime: "06:00:00", sessionsPerWeek: 5 as const },
    ];

    for (const cfg of modalities) {
      const raceDate = "2027-05-02";
      const preRaceDate = addDays(raceDate, -1);
      const generated = generateTrainingPlan({
        name: "Corredor",
        raceDate,
        modality: cfg.modality,
        experience: "intermediate",
        targetTime: cfg.targetTime,
        thresholdHr: 170,
        totalWeeks: 12,
        sessionsPerWeek: cfg.sessionsPerWeek,
        trainingDays:
          cfg.sessionsPerWeek === 3
            ? [1, 3, 6]
            : cfg.sessionsPerWeek === 4
              ? [0, 2, 3, 5]
              : [0, 1, 2, 4, 5],
      });

      const preRace = generated.plan.find((s) => s.date === preRaceDate);
      expect(preRace).toBeDefined();
      expect(preRace?.type).toBe("Activación");
      expect(preRace?.goal).toContain(PRECOMPETITIVE_ACTIVATION_TITLE);
      expect(preRace?.goal).toContain(PRECOMPETITIVE_ACTIVATION_DETAIL);

      const bd = sessionBreakdown(preRace!, {
        totalWeeks: generated.totalWeeks,
        weekLabels: generated.weekLabels,
        thresholdHr: generated.thresholdHr,
        modality: cfg.modality,
      });
      expect(bd.targetZone).toContain("Z1");
      expect(bd.structure).toContain("20 minutos de trote muy suave (Z1)");
      expect(bd.structure).toContain("5 progresivos cortos de 60 metros");
      expect(bd.structure).toContain("movilidad/flexibilidad suave");
    }

    // Hito Prioridad B en día no habitual de entreno (domingo, siendo viernes día previo de descanso)
    const withMilestones = generateTrainingPlan({
      name: "Raúl",
      raceDate: "2027-04-25",
      modality: "marathon",
      experience: "intermediate",
      targetTime: "03:45:00",
      thresholdHr: 170,
      totalWeeks: 21,
      sessionsPerWeek: 4,
      trainingDays: [0, 2, 3, 5],
      customMilestones: [
        {
          id: "hm-b",
          name: "Media de Sevilla",
          date: "2027-02-28", // Domingo -> día previo sábado 2027-02-27
          distanceKm: 21.1,
          priority: "B",
        },
        {
          id: "test-b-sab",
          name: "15K Test",
          date: "2027-01-30", // Sábado -> día previo viernes 2027-01-29 (no es trainingDay)
          distanceKm: 15,
          priority: "B",
        },
        {
          id: "rodaje-c",
          name: "Carrera Popular 10K",
          date: "2027-01-17", // Prioridad C -> NO genera Activación Precompetitiva
          distanceKm: 10,
          priority: "C",
        },
      ],
    });

    const preB1 = withMilestones.plan.find((s) => s.date === "2027-02-27");
    expect(preB1?.type).toBe("Activación");
    expect(preB1?.goal).toContain(PRECOMPETITIVE_ACTIVATION_TITLE);
    expect(withMilestones.plan.find((s) => s.date === "2027-02-28")?.specialRace).toBe(true);

    const preB2 = withMilestones.plan.find((s) => s.date === "2027-01-29");
    expect(preB2?.type).toBe("Activación");
    expect(preB2?.goal).toContain(PRECOMPETITIVE_ACTIVATION_DETAIL);
    expect(withMilestones.plan.find((s) => s.date === "2027-01-30")?.specialRace).toBe(true);

    const preC = withMilestones.plan.find((s) => s.date === "2027-01-16");
    expect(preC).toBeUndefined();
    expect(withMilestones.plan.find((s) => s.date === "2027-01-17")?.specialRace).toBe(true);
  });
});

describe("Copia de seguridad (.json)", () => {
  it("exporta y restaura perfil, sesiones y resultados", () => {
    const profile: RunnerProfile = {
      name: "Carlos",
      raceName: "Maratón de Valencia",
      raceDate: "2027-12-05",
      experience: "intermediate",
      targetTime: "03:45:00",
      thresholdHr: 172,
      totalWeeks: 16,
      sessionsPerWeek: 4,
      trainingDays: [0, 2, 3, 5],
    };
    const generated = generateTrainingPlan(profile);
    const payload = buildBackupPayload({
      profile,
      plan: generated.plan,
      results: {
        "w1-s1": {
          km: 8.2,
          seconds: 2650,
          hr: 149,
          cadence: 174,
          zones: [100, 2400, 150, 0, 0],
          completed: true,
          source: "manual",
        },
      },
      moves: { "w1-s1": generated.plan[0]?.date ?? "2027-08-16" },
      typeOverrides: {},
      planOverrides: {
        "w1-s1": { km: 11, goal: "Fartlek por sensaciones", gels: 1 },
      },
      garminRunTypes: {},
      crossTraining: [],
      inbox: { extras: [], assignments: {}, pending: [] },
      activityDetails: {},
      athleteId: "i99999",
      lastSync: "07/12 10:00",
    });

    const restored = parseBackupPayload(JSON.stringify(payload));
    expect(restored.profile.name).toBe("Carlos");
    expect(restored.profile.raceName).toBe("Maratón de Valencia");
    expect(restored.athleteId).toBe("i99999");
    expect(restored.results["w1-s1"]?.km).toBe(8.2);
    expect(restored.planOverrides?.["w1-s1"]).toEqual({
      km: 11,
      goal: "Fartlek por sensaciones",
      gels: 1,
    });
  });

  it("rechaza JSON corrupto o de otro formato", () => {
    expect(() => parseBackupPayload("no-es-json")).toThrow();
    expect(() => parseBackupPayload('{"version":99}')).toThrow();
  });
});

describe("OnboardingWizard", () => {
  it("permite completar el asistente paso a paso aplicando la sugerencia de Riegel", () => {
    const onComplete = vi.fn();
    const onLoadExample = vi.fn();

    render(<OnboardingWizard onComplete={onComplete} onLoadExample={onLoadExample} />);

    // Paso 1: Nombre y fecha
    const nameInput = screen.getByPlaceholderText("Ej. Carlos");
    fireEvent.change(nameInput, { target: { value: "Marta" } });
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));

    // Paso 2: Experiencia y marca reciente con fórmula de Riegel
    fireEvent.click(screen.getByRole("button", { name: /Principiante/i }));
    const recentInput = screen.getByPlaceholderText("45:00");
    fireEvent.change(recentInput, { target: { value: "45:00" } });

    expect(screen.getByTestId("riegel-suggestion-badge")).toBeInTheDocument();
    const expectedRiegel = duration(predictMarathonRiegel(45 * 60, 10));
    expect(screen.getByTestId("riegel-suggestion-badge")).toHaveTextContent(expectedRiegel);

    fireEvent.click(screen.getByRole("button", { name: /Aplicar tiempo sugerido/i }));
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));

    // Paso 3: Objetivo y LTHR
    const targetInput = screen.getByDisplayValue(expectedRiegel);
    expect(targetInput).toBeInTheDocument();
    const lthrInput = screen.getByPlaceholderText("166");
    fireEvent.change(lthrInput, { target: { value: "176" } });
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));

    // Paso 4: Duración del plan (12 semanas)
    fireEvent.click(screen.getByRole("button", { name: "12 semanas" }));
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));

    // Paso 5: Días semanales (3 días)
    fireEvent.click(screen.getByRole("button", { name: /3 días/i }));
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));

    // Paso 6: Intervals.icu -> Configurar más tarde
    fireEvent.click(screen.getByRole("button", { name: /Configurar más tarde/i }));

    expect(onComplete).toHaveBeenCalledTimes(1);
    const arg = onComplete.mock.calls[0]?.[0];
    expect(arg?.profile.name).toBe("Marta");
    expect(arg?.profile.experience).toBe("beginner");
    expect(arg?.profile.targetTime).toBe(expectedRiegel);
    expect(arg?.profile.thresholdHr).toBe(176);
    expect(arg?.profile.totalWeeks).toBe(12);
    expect(arg?.profile.sessionsPerWeek).toBe(3);
    expect(arg?.intervalsKey).toBe("");
  });

  it("calcula el tiempo sugerido y los ritmos de los pasos 2 y 3 según Media Maratón", () => {
    render(<OnboardingWizard onComplete={vi.fn()} onLoadExample={vi.fn()} />);

    // Paso 1: Elegir Media Maratón y nombre
    fireEvent.click(screen.getByRole("button", { name: /Media Maratón/i }));
    fireEvent.change(screen.getByPlaceholderText("Ej. Carlos"), { target: { value: "Laura" } });
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));

    // Paso 2: Marca reciente 10K 45:00 -> Riegel debe predecir Media Maratón (~01:39:05)
    fireEvent.change(screen.getByPlaceholderText("45:00"), { target: { value: "45:00" } });
    const expectedHm = duration(predictTargetTimeRiegel(45 * 60, 10, "half-marathon"));
    const badge = screen.getByTestId("riegel-suggestion-badge");
    expect(badge).toHaveTextContent(expectedHm);
    expect(badge).toHaveTextContent(
      computeTrainingPaces(predictTargetTimeRiegel(45 * 60, 10, "half-marathon"), "half-marathon")
        .rmRange,
    );

    fireEvent.click(screen.getByRole("button", { name: /Aplicar tiempo sugerido/i }));
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));

    // Paso 3: Ritmos automáticos calculados con la distancia de Media Maratón (RMP)
    const expectedPaces = computeTrainingPaces(
      predictTargetTimeRiegel(45 * 60, 10, "half-marathon"),
      "half-marathon",
    );
    expect(screen.getByText(/Ritmo Objetivo \(RMP\):/i)).toBeInTheDocument();
    expect(screen.getByText(`${expectedPaces.rmRange} min/km`)).toBeInTheDocument();
  });

  it("permite cargar el plan de ejemplo Sub-4h desde el acceso discreto", () => {
    const onLoadExample = vi.fn();
    render(<OnboardingWizard onComplete={vi.fn()} onLoadExample={onLoadExample} />);

    fireEvent.click(
      screen.getByRole("button", { name: /Cargar plan de ejemplo \(21 semanas Sub-4h\)/i }),
    );
    expect(onLoadExample).toHaveBeenCalledTimes(1);
  });
});

describe("Cabecera del Dashboard y edición de Nombre del corredor", () => {
  it("muestra 'Corredor' si no hay nombre y permite editarlo desde Configuración guardándolo en localStorage", () => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
    localStorage.setItem("sub4-profile", JSON.stringify(DEFAULT_SUB4_PROFILE));

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    expect(screen.queryByText(/EL OBJETIVO ESTÁ CLARO/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("hero-runner-name")).toHaveTextContent("Corredor");

    fireEvent.click(screen.getByRole("button", { name: /Configuración/i }));

    const nameInput = screen.getByPlaceholderText("Corredor");
    fireEvent.change(nameInput, { target: { value: "Javier" } });
    fireEvent.click(screen.getByRole("button", { name: /^Guardar$/i }));

    expect(screen.getByTestId("hero-runner-name")).toHaveTextContent("Javier");
    const saved = JSON.parse(localStorage.getItem("sub4-profile") ?? "{}") as RunnerProfile;
    expect(saved.name).toBe("Javier");
  });

  it("muestra 21,097 km en la pantalla inicial cuando el objetivo es Media Maratón", () => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
    const hmProfile: RunnerProfile = {
      ...DEFAULT_SUB4_PROFILE,
      name: "Lucía",
      raceName: "Media de Madrid",
      modality: "half-marathon",
      targetTime: "01:45:00",
      totalWeeks: 12,
      isExamplePlan: false,
    };
    localStorage.setItem("sub4-profile", JSON.stringify(hmProfile));

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    expect(screen.getByText("21,097 km")).toBeInTheDocument();
    expect(screen.getByText(/LA MEDIA MARATÓN TE ESPERA EN/i)).toBeInTheDocument();
    expect(screen.queryByText("42,195 km")).not.toBeInTheDocument();
    expect(
      screen.getByText(/No hay zapatillas configuradas\. Haz clic en "Gestionar zapatillas"/i),
    ).toBeInTheDocument();
  });

  it("calcula el número de geles desde la ingesta por hora entre el gramaje (hasta 55 g) y oculta el selector manual", () => {
    const onSaveStrategy = vi.fn();
    render(
      <RaceDayDialog
        open={true}
        onOpenChange={vi.fn()}
        defaultTargetTime="01:45:00"
        modality="half-marathon"
        savedStrategy={{
          targetTime: "01:44:00",
          strategy: "negative",
          gels: 2,
          carbsPerGel: 25,
          carbsPerHourTarget: 60,
        }}
        onSaveStrategy={onSaveStrategy}
      />,
    );

    expect(screen.getByDisplayValue("01:44:00")).toBeInTheDocument();
    expect(screen.queryByLabelText("Número de Geles")).not.toBeInTheDocument();
    // 1h44m at 60 g/h = 104 g HC -> 104 / 25 = 4 geles
    expect(screen.getByTestId("race-day-nutrition-summary")).toHaveTextContent(
      "4 geles · 100 g HC",
    );
    expect(screen.getByText("G4")).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText("Carbohidratos por gel (g)"));
    expect(screen.getByRole("option", { name: "55 g por gel" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "55 g por gel" }));

    // 104 / 55 = 1.89 -> 2 geles
    expect(onSaveStrategy).toHaveBeenCalledWith({
      targetTime: "01:44:00",
      strategy: "negative",
      gels: 2,
      carbsPerGel: 55,
      carbsPerHourTarget: 60,
    });
    expect(screen.getByTestId("race-day-nutrition-summary")).toHaveTextContent(
      "2 geles · 110 g HC",
    );
  });

  it("no arrastra zapatillas Hoka ni Trabuco previas de localStorage al crear un perfil nuevo", () => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
    localStorage.setItem(
      "sub4-shoes",
      JSON.stringify([
        { id: "hoka-2025", name: "Hoka 2025", initialKm: 100, limitKm: 750, usageType: "daily" },
        { id: "trabuco", name: "Trabuco", initialKm: 50, limitKm: 750, usageType: "trail" },
      ]),
    );

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    fireEvent.change(screen.getByPlaceholderText("Ej. Carlos"), { target: { value: "Nuevo" } });
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));
    fireEvent.click(screen.getByRole("button", { name: /Crear mi plan/i }));

    expect(
      screen.getByText(/No hay zapatillas configuradas\. Haz clic en "Gestionar zapatillas"/i),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Hoka 2025/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Trabuco/i)).not.toBeInTheDocument();
  });

  it("calcula el cronograma y carbohidratos totales en Estrategia Día D al configurar gramaje y g/hora", () => {
    const onSaveStrategy = vi.fn();
    render(
      <RaceDayDialog
        open={true}
        onOpenChange={vi.fn()}
        defaultTargetTime="04:00:00"
        modality="marathon"
        defaultCarbsPerGel={25}
        defaultCarbsPerHourTarget={60}
        onSaveStrategy={onSaveStrategy}
      />,
    );

    expect(screen.getByTestId("race-day-nutrition-summary")).toHaveTextContent("240 g HC");
    expect(screen.getByTestId("race-day-nutrition-timeline")).toHaveTextContent("PRE");
    expect(screen.getByTestId("race-day-nutrition-timeline")).toHaveTextContent("min -15");
    expect(screen.getByTestId("race-day-nutrition-timeline")).toHaveTextContent("g HC acumulados");
    expect(screen.getByTestId("race-day-nutrition-timeline")).toHaveTextContent("avituallamiento");

    fireEvent.click(screen.getByLabelText("Carbohidratos por gel (g)"));
    fireEvent.click(screen.getByRole("option", { name: "30 g por gel" }));

    expect(onSaveStrategy).toHaveBeenCalledWith({
      targetTime: "04:00:00",
      strategy: "constant",
      gels: 8,
      carbsPerGel: 30,
      carbsPerHourTarget: 60,
    });
    expect(screen.getByTestId("race-day-nutrition-timeline")).toHaveTextContent(
      "240 g HC acumulados",
    );
  });

  it("muestra geles y carbohidratos en tiradas largas y solo hidratación general en sesiones cortas", () => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
    localStorage.setItem(
      "sub4-profile",
      JSON.stringify({
        ...DEFAULT_SUB4_PROFILE,
        name: "Elena",
        isExamplePlan: false,
        carbsPerGel: 25,
        carbsPerHourTarget: 60,
      }),
    );

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    const s1Button = screen.getAllByRole("button", { name: /^S1$/ })[0];
    if (!s1Button) throw new Error("Missing S1 week button");
    fireEvent.click(s1Button);

    const shortCardNutrition = screen.getByTestId("session-nutrition-w1-s1");
    expect(shortCardNutrition).toHaveTextContent(/Hidratación general/i);

    const longCardNutrition = screen.getByTestId("session-nutrition-w1-s4");
    expect(longCardNutrition).toHaveTextContent(/geles · \d+ g HC/i);
  });

  it("muestra los progresivos post-fuerza en el panel durante semanas de carga y los oculta en descarga/competición", () => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
    localStorage.setItem("sub4-profile", JSON.stringify(DEFAULT_SUB4_PROFILE));

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    // Semana 1 (carga) -> visible
    const s1Btn = screen.getAllByRole("button", { name: /^S1$/ })[0]!;
    fireEvent.click(s1Btn);
    expect(screen.getByTestId("week-strength-transfer-note")).toHaveTextContent(
      STRENGTH_TRANSFER_RECOMMENDATION,
    );

    // Semana 4 (descarga) -> oculto
    const s4Btn = screen.getAllByRole("button", { name: /^S4$/ })[0]!;
    fireEvent.click(s4Btn);
    expect(screen.queryByTestId("week-strength-transfer-note")).not.toBeInTheDocument();

    // Semana 21 (competición) -> oculto y activación precompetitiva visible
    const s21Btn = screen.getAllByRole("button", { name: /^S21$/ })[0]!;
    fireEvent.click(s21Btn);
    expect(screen.queryByTestId("week-strength-transfer-note")).not.toBeInTheDocument();
    expect(screen.getByTestId("session-plan-preview-w21-s3")).toHaveTextContent(
      PRECOMPETITIVE_ACTIVATION_TITLE,
    );
  });
});
