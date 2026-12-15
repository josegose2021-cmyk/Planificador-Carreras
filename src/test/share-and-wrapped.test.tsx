import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PreparationWrappedDialog } from "@/components/preparation-wrapped-dialog";
import { WeeklyShareDialog } from "@/components/weekly-share-dialog";
import * as shareImage from "@/lib/share-image";
import { type Shoe } from "@/lib/shoes";
import {
  computePreparationWrappedSummary,
  computeWeeklyShareSummary,
  DEFAULT_SUB4_PROFILE,
  plan,
  RACE,
  START,
  weekLabels,
  type ActivityDetails,
  type CrossTraining,
  type Results,
} from "@/lib/training";
import { Route as IndexRoute } from "@/routes/index";

vi.mock("@/components/firebase-provider", () => ({
  useFirebaseAuth: () => ({
    user: null,
    authReady: true,
    authBusy: false,
    authError: "",
    signInWithGoogle: vi.fn(),
    signOutUser: vi.fn(),
    clearAuthError: vi.fn(),
  }),
}));

vi.mock("@/lib/share-image", () => ({
  downloadNodeAsPng: vi.fn().mockResolvedValue(undefined),
}));

const sampleShoes: Shoe[] = [
  { id: "shoe-1", name: "Hoka Clifton 10", initialKm: 50, limitKm: 750, usageType: "daily" },
  { id: "shoe-2", name: "Asics Trabuco", initialKm: 20, limitKm: 750, usageType: "trail" },
];

function buildSampleTrainingData(): {
  results: Results;
  crossTraining: CrossTraining[];
  activityDetails: ActivityDetails;
} {
  const w1 = plan.filter((s) => s.week === 1);
  const w14 = plan.filter((s) => s.week === 14);
  const results: Results = {
    [w1[0]!.id]: {
      km: 8.2,
      seconds: 2640, // 44 min (speed ~186 m/min)
      hr: 148, // EF ~ 1.26
      cadence: 174,
      zones: [400, 1800, 440, 0, 0],
      completed: true,
      source: "Garmin",
    },
    [w1[1]!.id]: {
      km: 8.0,
      seconds: 2560,
      hr: 146,
      cadence: 174,
      zones: [300, 1800, 460, 0, 0],
      completed: true,
      source: "Garmin",
    },
    [w1[2]!.id]: {
      km: 8.1,
      seconds: 2620,
      hr: 144,
      cadence: 172,
      zones: [400, 2100, 120, 0, 0],
      completed: true,
      source: "Garmin",
    },
    [w1[3]!.id]: {
      km: 18.2,
      seconds: 6300, // 105 min -> Tirada Larga (> 75 min)
      hr: 142,
      cadence: 170,
      zones: [600, 5200, 500, 0, 0],
      completed: true,
      source: "Garmin",
    },
    // Week 14 faster & lower HR -> better EF
    [w14[0]!.id]: {
      km: 12.0,
      seconds: 3540,
      hr: 144,
      cadence: 178,
      zones: [200, 2200, 800, 340, 0],
      completed: true,
      source: "Garmin",
    },
    [w14[1]!.id]: {
      km: 13.0,
      seconds: 3820,
      hr: 142,
      cadence: 178,
      zones: [300, 2400, 1120, 0, 0],
      completed: true,
      source: "Garmin",
    },
    [w14[2]!.id]: {
      km: 10.0,
      seconds: 2980,
      hr: 136,
      cadence: 174,
      zones: [500, 2480, 0, 0, 0],
      completed: true,
      source: "Garmin",
    },
    [w14[3]!.id]: {
      km: 32.4,
      seconds: 10800, // 3h -> Tirada Larga pico
      hr: 145,
      cadence: 172,
      zones: [500, 8500, 1800, 0, 0],
      completed: true,
      source: "Garmin",
    },
  };

  const crossTraining: CrossTraining[] = [
    {
      id: "cross-gym-1",
      date: "2026-12-01", // Tuesday between Mon (w1-s1) and Wed (w1-s2) -> makes streak of 4 days
      category: "gym",
      type: "Fuerza piernas",
      seconds: 3000,
      km: 0,
      hr: 118,
      calories: 380,
      source: "Garmin",
    },
    {
      id: "cross-bike-1",
      date: "2026-12-04", // Friday -> extends streak to 6 days (Nov 30 .. Dec 5)
      category: "bike",
      type: "Rodillo suave",
      seconds: 3600,
      km: 28,
      hr: 124,
      calories: 520,
      source: "Garmin",
    },
  ];

  const activityDetails: ActivityDetails = {
    [w1[3]!.id]: {
      activityId: "act-w1-long",
      name: "Tirada larga base",
      startTime: "08:30",
      startDateLocal: "2026-12-05T08:30:00",
      elapsedSeconds: 6350,
      movingSeconds: 6300,
      distanceKm: 18.2,
      elevationGain: 120,
      elevationLoss: 120,
      avgHr: 142,
      maxHr: 158,
      avgCadence: 170,
      maxCadence: 182,
      calories: 1250,
      trainingLoad: 95,
      intensity: 72,
      trimp: 110,
      deviceName: "Forerunner",
      description: "",
      zones: [600, 5200, 500, 0, 0],
      splits: [],
      intervals: [],
    },
  };

  return { results, crossTraining, activityDetails };
}

describe("Resúmenes compartibles semanal y Wrapped", () => {
  beforeEach(() => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
    vi.clearAllMocks();
  });

  it("calcula el resumen semanal sumando carrera + bici + gimnasio y contexto global", () => {
    const { results, crossTraining } = buildSampleTrainingData();
    const summary = computeWeeklyShareSummary({
      week: 1,
      totalWeeks: 21,
      sessions: plan,
      results,
      crossTraining,
      weekLabels,
      startDate: START,
      raceDate: RACE,
      today: "2026-12-06",
      runnerName: "José",
      raceTitle: "Maratón de Madrid",
    });

    expect(summary.headerLabel).toBe("Semana 1 de 21 — Completada");
    expect(summary.runKm).toBe(42.5);
    expect(summary.plannedKm).toBe(42);
    expect(summary.totalTrainingSeconds).toBe(14120 + 6600);
    expect(summary.avgHr).toBe(145);
    expect(summary.avgPace).toBe("5:32");
    expect(summary.totalPlanRunKm).toBe(109.9);
    expect(summary.daysRemaining).toBe(140);
  });

  it("calcula el Wrapped completo con EF, racha, tirada más larga, geles y zapatilla favorita", () => {
    const { results, crossTraining, activityDetails } = buildSampleTrainingData();
    const summary = computePreparationWrappedSummary({
      runnerName: "José",
      raceTitle: "Maratón de Madrid",
      raceDate: RACE,
      targetTime: "04:00:00",
      today: "2027-04-25",
      startDate: START,
      totalWeeks: 21,
      sessions: plan,
      results,
      crossTraining,
      activityDetails,
      shoeTotals: [
        { id: "shoe-1", name: "Hoka Clifton 10", planKm: 109.9, totalKm: 159.9 },
        { id: "shoe-2", name: "Asics Trabuco", planKm: 0, totalKm: 20 },
      ],
      carbsPerGel: 25,
      carbsPerHourTarget: 60,
    });

    expect(summary.isRaceDayOrAfter).toBe(true);
    expect(summary.completedWeeks).toBe(2);
    expect(summary.totalRunKm).toBe(109.9);
    expect(summary.totalSessions).toBe(10); // 8 runs + 2 cross
    expect(summary.efChangePct).toBeGreaterThan(0);
    expect(summary.longestRun?.km).toBe(32.4);
    expect(summary.longestRun?.date).toBe("2027-03-06");
    expect(summary.peakVolumeWeek?.week).toBe(14);
    expect(summary.peakVolumeWeek?.km).toBe(67.4);
    expect(summary.bestStreakDays).toBe(6); // Nov 30, Dec 1, Dec 2, Dec 3, Dec 4, Dec 5
    expect(summary.totalGelsConsumed).toBeGreaterThan(0);
    expect(summary.totalCalories).toBeGreaterThan(2150);
    expect(summary.topShoe?.name).toBe("Hoka Clifton 10");
  });

  it("muestra la tarjeta semanal 9:16 y dispara la descarga PNG", async () => {
    const { results, crossTraining } = buildSampleTrainingData();

    render(
      <WeeklyShareDialog
        open={true}
        onOpenChange={vi.fn()}
        initialWeek={1}
        totalWeeks={21}
        sessions={plan}
        results={results}
        crossTraining={crossTraining}
        weekLabels={weekLabels}
        startDate={START}
        raceDate={RACE}
        today="2026-12-06"
        runnerName="Lucía"
        raceTitle="Maratón de Madrid"
      />,
    );

    const poster = screen.getByTestId("weekly-share-poster");
    expect(poster).toHaveTextContent("Lucía");
    expect(poster).toHaveTextContent("Maratón de Madrid");
    expect(poster).toHaveTextContent("Semana 1 de 21 — Completada");
    expect(poster).toHaveTextContent("42,5");
    expect(poster).toHaveTextContent("145 ppm");

    fireEvent.click(screen.getByRole("button", { name: /Descargar imagen PNG/i }));

    await waitFor(() => {
      expect(shareImage.downloadNodeAsPng).toHaveBeenCalledWith(
        poster,
        "resumen-semana-1-luc-a.png",
      );
    });
  });

  it("navega por las 3 Stories del Wrapped y descarga el Poster Finisher PNG", async () => {
    const { results, crossTraining, activityDetails } = buildSampleTrainingData();

    render(
      <PreparationWrappedDialog
        open={true}
        onOpenChange={vi.fn()}
        runnerName="Lucía"
        raceTitle="Maratón de Madrid"
        raceDate={RACE}
        targetTime="04:00:00"
        today="2027-04-25"
        startDate={START}
        totalWeeks={21}
        sessions={plan}
        results={results}
        crossTraining={crossTraining}
        activityDetails={activityDetails}
        shoes={sampleShoes}
        shoeAssignments={{}}
        garminRunTypes={{}}
        joseMode={false}
        carbsPerGel={25}
        carbsPerHourTarget={60}
        planOverrides={{}}
      />,
    );

    // Slide 1: Portada y Volumen unificados
    const slide1 = screen.getByTestId("wrapped-slide-1");
    expect(slide1).toHaveTextContent("Lucía");
    expect(slide1).toHaveTextContent("Maratón de Madrid");
    expect(slide1).toHaveTextContent("109,9");
    expect(slide1).toHaveTextContent("10 sesiones");

    // Slide 2: Hitos máximos
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));
    const slide2 = screen.getByTestId("wrapped-slide-2");
    expect(slide2).toHaveTextContent("32,4 km");
    expect(slide2).toHaveTextContent("6 días");

    // Slide 3: Poster Finisher descargable con calorías
    fireEvent.click(screen.getByRole("button", { name: /Siguiente/i }));
    const poster = screen.getByTestId("finisher-poster");
    expect(poster).toHaveTextContent("POSTER FINISHER");
    expect(poster).toHaveTextContent("Lucía");
    expect(poster).toHaveTextContent("109,9");
    expect(poster).toHaveTextContent("Calorías quemadas");
    expect(poster).toHaveTextContent("kcal");

    fireEvent.click(screen.getByRole("button", { name: /Descargar Poster Finisher \(PNG\)/i }));

    await waitFor(() => {
      expect(shareImage.downloadNodeAsPng).toHaveBeenCalledWith(
        poster,
        "poster-finisher-luc-a.png",
      );
    });
  });

  it("muestra los botones Compartir Semana y Ver mi Wrapped en el dashboard y el banner al llegar a la carrera", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2027-04-25T10:00:00Z"));
    try {
      localStorage.setItem(
        "sub4-profile",
        JSON.stringify({ ...DEFAULT_SUB4_PROFILE, name: "Lucía" }),
      );
      const Dashboard = IndexRoute.options.component!;
      render(<Dashboard />);

      expect(screen.getByTestId("race-day-wrapped-banner")).toBeInTheDocument();
      const shareBtn = screen.getByRole("button", { name: /Compartir Semana 📤/i });
      expect(shareBtn).toBeInTheDocument();
      const wrappedButtons = screen.getAllByRole("button", { name: /Ver mi Wrapped 🏆/i });
      expect(wrappedButtons.length).toBeGreaterThanOrEqual(2);

      fireEvent.click(shareBtn);
      expect(screen.getByTestId("weekly-share-poster")).toBeInTheDocument();
      fireEvent.click(screen.getAllByRole("button", { name: /^Cerrar$/i })[0]!);

      fireEvent.click(screen.getAllByRole("button", { name: /Ver mi Wrapped 🏆/i })[0]!);
      expect(screen.getByTestId("wrapped-slide-1")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  }, 15000);
});
