import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ActivityDetailDialog } from "@/components/activity-detail-dialog";
import {
  buildGlobalPlanCoachPrompt,
  buildSessionCoachPrompt,
  buildWeeklyCoachPrompt,
  GEMINI_ANALYZE_ENDPOINT,
  requestGeminiCoachAnalysis,
} from "@/lib/gemini-coach";
import { GEMINI_SERVER_MODEL, handleGeminiAnalyzeRequest } from "@/lib/gemini-server";
import {
  DEFAULT_SUB4_PROFILE,
  milestones,
  plan,
  START,
  type ActivityDetails,
  type CrossTraining,
  type Results,
} from "@/lib/training";
import { Route as IndexRoute } from "@/routes/index";

const { interactionsCreateMock } = vi.hoisted(() => ({
  interactionsCreateMock: vi.fn(),
}));

vi.mock("@google/genai", () => ({
  GoogleGenAI: class MockGoogleGenAI {
    interactions = {
      create: interactionsCreateMock,
    };
  },
}));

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

function buildSampleCoachData(): {
  results: Results;
  crossTraining: CrossTraining[];
  activityDetails: ActivityDetails;
} {
  const w1 = plan.filter((s) => s.week === 1);
  const w2 = plan.filter((s) => s.week === 2);
  const results: Results = {
    [w1[0]!.id]: {
      km: 8.2,
      seconds: 2640,
      hr: 148,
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
      seconds: 6300,
      hr: 142,
      cadence: 170,
      zones: [600, 5200, 500, 0, 0],
      completed: true,
      source: "Garmin",
    },
    [w2[0]!.id]: {
      km: 8.5,
      seconds: 2680,
      hr: 145,
      cadence: 176,
      zones: [350, 1900, 430, 0, 0],
      completed: true,
      source: "Garmin",
    },
    [w2[1]!.id]: {
      km: 9.0,
      seconds: 2800,
      hr: 143,
      cadence: 176,
      zones: [300, 2100, 400, 0, 0],
      completed: true,
      source: "Garmin",
    },
  };

  const crossTraining: CrossTraining[] = [
    {
      id: "cross-gym-1",
      date: "2026-12-01",
      category: "gym",
      type: "Fuerza piernas",
      seconds: 2700,
      km: 0,
      hr: 118,
      calories: 320,
      source: "Garmin",
    },
    {
      id: "cross-bike-1",
      date: "2026-12-04",
      category: "bike",
      type: "Rodillo suave Z2",
      seconds: 3600,
      km: 26,
      hr: 122,
      calories: 480,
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
      elevationGain: 135,
      elevationLoss: 130,
      avgHr: 142,
      maxHr: 158,
      avgCadence: 170,
      maxCadence: 182,
      calories: 1240,
      trainingLoad: 95,
      intensity: 72,
      trimp: 110,
      deviceName: "Forerunner 265",
      description: "Buenas sensaciones, algo de viento al final.",
      zones: [600, 5200, 500, 0, 0],
      splits: [
        {
          label: "Km 1",
          distanceM: 1000,
          seconds: 345,
          pace: "5:45",
          hr: 136,
          elevationGain: 10,
          elevationLoss: 5,
          cadence: 170,
        },
        {
          label: "Km 2",
          distanceM: 1000,
          seconds: 342,
          pace: "5:42",
          hr: 139,
          elevationGain: 12,
          elevationLoss: 8,
          cadence: 170,
        },
        {
          label: "Km 3",
          distanceM: 1000,
          seconds: 344,
          pace: "5:44",
          hr: 144,
          elevationGain: 15,
          elevationLoss: 10,
          cadence: 171,
        },
        {
          label: "Km 4",
          distanceM: 1000,
          seconds: 346,
          pace: "5:46",
          hr: 148,
          elevationGain: 20,
          elevationLoss: 12,
          cadence: 169,
        },
      ],
      intervals: [],
    },
  };

  return { results, crossTraining, activityDetails };
}

describe("Coach IA en servidor (@google/genai)", () => {
  beforeEach(() => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
    vi.restoreAllMocks();
    interactionsCreateMock.mockReset();
    delete process.env.GEMINI_API_KEY;
  });

  it("construye los prompts de Nivel A (sesión), Nivel B (semana) y Nivel C (global) con todos los datos clave", () => {
    const { results, crossTraining, activityDetails } = buildSampleCoachData();
    const w1Long = plan.find((s) => s.week === 1 && s.type === "Tirada Larga")!;

    const sessionPrompt = buildSessionCoachPrompt({
      sessionType: w1Long.type,
      sessionTitle: "Tirada larga base",
      date: w1Long.date,
      isRun: true,
      plannedGoal: w1Long.goal,
      plannedKm: w1Long.km,
      plannedPace: "5:35–5:55 min/km",
      plannedZone: "Z2 · 138–153 ppm",
      actualKm: 18.2,
      actualSeconds: 6300,
      avgHr: 142,
      maxHr: 158,
      cadence: 170,
      elevationGain: 135,
      elevationLoss: 130,
      zones: [600, 5200, 500, 0, 0],
      thresholdHr: 172,
      notes: "Buenas sensaciones, algo de viento al final.",
      detail: activityDetails[w1Long.id],
    });
    expect(sessionPrompt).toContain("MÁXIMO 120 palabras");
    expect(sessionPrompt).toContain("LTHR 172 ppm");
    expect(sessionPrompt).toContain("Buenas sensaciones");
    expect(sessionPrompt).toContain("Comparativa mitades (deriva)");

    const weeklyPromptWithObs = buildWeeklyCoachPrompt({
      week: 1,
      totalWeeks: 21,
      phaseLabel: "Adaptación",
      startDate: START,
      today: "2026-12-08",
      sessions: plan,
      results: {
        ...results,
        [plan[0]!.id]: {
          ...results[plan[0]!.id]!,
          notes: "Piernas cargadas al empezar, mejor ritmo en los últimos 3 km",
        },
      },
      crossTraining: crossTraining.map((c) =>
        c.id === "cross-gym-1" ? { ...c, notes: "Sentadillas pesadas 4x6, buena estabilidad" } : c,
      ),
      activityDetails,
      thresholdHr: 172,
    });
    expect(weeklyPromptWithObs).toContain("MÁXIMO 150 palabras");
    expect(weeklyPromptWithObs).toContain("FINALIZADA");
    expect(weeklyPromptWithObs).toContain("Fuerza piernas");
    expect(weeklyPromptWithObs).toContain("Rodillo suave Z2");
    expect(weeklyPromptWithObs).toContain("Carga planificada SEMANA 2");
    expect(weeklyPromptWithObs).toContain(
      "Observaciones: Piernas cargadas al empezar, mejor ritmo en los últimos 3 km",
    );
    expect(weeklyPromptWithObs).toContain(
      "Observaciones: Sentadillas pesadas 4x6, buena estabilidad",
    );

    // Análisis a mitad de semana (jueves con 2 de 4 sesiones hechas y 2 aún por llegar)
    const midWeekPrompt = buildWeeklyCoachPrompt({
      week: 1,
      totalWeeks: 21,
      phaseLabel: "Adaptación",
      startDate: START,
      today: "2026-12-03", // Jueves de la semana 1 (sesiones: lun 30 nov, mie 2 dic, jue 3 dic, sab 5 dic)
      sessions: plan,
      results: {
        "w1-s1": results["w1-s1"]!,
        "w1-s2": results["w1-s2"]!,
      },
      crossTraining,
      activityDetails,
      thresholdHr: 172,
    });
    expect(midWeekPrompt).toContain("hoy es Jueves 2026-12-03");
    expect(midWeekPrompt).toContain("EN CURSO");
    expect(midWeekPrompt).toContain("2 de 4 completadas");
    expect(midWeekPrompt).toContain("0 sin hacer de días anteriores");
    expect(midWeekPrompt).toContain("2 programadas entre hoy y el domingo");
    expect(midWeekPrompt).toContain("[Pendiente hoy] Jueves 2026-12-03");
    expect(midWeekPrompt).toContain("[Programada próximamente] Sábado 2026-12-05");
    expect(midWeekPrompt).not.toContain("[No realizada]");

    const globalPrompt = buildGlobalPlanCoachPrompt({
      profile: {
        ...DEFAULT_SUB4_PROFILE,
        name: "Lucía",
        age: 34,
        raceName: "Maratón de Madrid",
      },
      raceTitle: "Maratón de Madrid",
      today: "2026-12-10",
      startDate: START,
      totalWeeks: 21,
      sessions: plan,
      results,
      crossTraining,
      activityDetails,
      milestones,
      planOverrides: {},
    });
    expect(globalPrompt).toContain("MÁXIMO 200 palabras");
    expect(globalPrompt).toContain("Lucía, 34 años");
    expect(globalPrompt).toContain("Maratón de Madrid");
    expect(globalPrompt).toContain("ÚLTIMAS 6 SESIONES REALIZADAS");
    expect(globalPrompt).toContain("Factor de Eficiencia Aeróbica (EF)");
  });

  it("ejecuta ai.interactions.create en el servidor usando process.env.GEMINI_API_KEY y store: false", async () => {
    const missingResp = await handleGeminiAnalyzeRequest(
      new Request("http://localhost:3000/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Analiza sesión" }),
      }),
    );
    expect(missingResp.status).toBe(500);
    const missingJson = (await missingResp.json()) as { error?: string };
    expect(missingJson.error).toContain("GEMINI_API_KEY");

    process.env.GEMINI_API_KEY = "server-secret-key";
    interactionsCreateMock.mockResolvedValue({
      output_text: "- **1. Cumplimiento:** Todo en orden.",
    });

    const okResp = await handleGeminiAnalyzeRequest(
      new Request("http://localhost:3000/api/gemini/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Analiza sesión" }),
      }),
    );

    expect(okResp.status).toBe(200);
    expect(interactionsCreateMock).toHaveBeenCalledWith({
      model: GEMINI_SERVER_MODEL,
      input: "Analiza sesión",
      store: false,
    });
    const okJson = (await okResp.json()) as { text?: string };
    expect(okJson.text).toBe("- **1. Cumplimiento:** Todo en orden.");
  });

  it("el cliente envía el análisis al endpoint del servidor /api/gemini/analyze sin exponer claves", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        text: "- **1. Cumplimiento del objetivo:** Sesión clavada en Z2.",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const text = await requestGeminiCoachAnalysis({ prompt: "Analiza sesión" });

    expect(fetchMock).toHaveBeenCalledWith(
      GEMINI_ANALYZE_ENDPOINT,
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json" },
      }),
    );
    expect(text).toContain("**1. Cumplimiento del objetivo:**");
  });

  it("analiza una sesión individual (Nivel A) vía servidor desde ActivityDetailDialog", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        text: "- **1. Cumplimiento:** Objetivo cumplido.\n- **2. Lectura fisiológica:** Deriva mínima en Z2.\n- **3. Recuperación:** Hidrátate bien hoy.",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const { activityDetails } = buildSampleCoachData();
    const w1Long = plan.find((s) => s.week === 1 && s.type === "Tirada Larga")!;

    render(
      <ActivityDetailDialog
        target={{
          key: w1Long.id,
          title: `${w1Long.type} · ${w1Long.goal}`,
          subtitle: "Semana 1",
          date: w1Long.date,
          isRun: true,
          sessionType: w1Long.type,
          plannedGoal: w1Long.goal,
          plannedKm: w1Long.km,
          fallbackKm: 18.2,
          fallbackSeconds: 6300,
          fallbackHr: 142,
          source: "Garmin",
        }}
        detail={activityDetails[w1Long.id]}
        loading={false}
        error=""
        hasApiKey={true}
        thresholdHr={172}
        onRefresh={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /Analizar con IA/i }));
    await waitFor(() => {
      expect(screen.getByTestId("coach-analysis-card")).toHaveTextContent("Objetivo cumplido.");
    });
    expect(fetchMock).toHaveBeenCalledWith(GEMINI_ANALYZE_ENDPOINT, expect.any(Object));
  });

  it("ejecuta los análisis Global (C) y Semanal (B) directamente sin pedir Gemini API Key en Configuración", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        text: "- **Balance:** Carga equilibrada esta semana.\n- **Recomendación:** Mantén la progresión.",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    localStorage.setItem(
      "sub4-profile",
      JSON.stringify({ ...DEFAULT_SUB4_PROFILE, name: "Lucía" }),
    );
    const Dashboard = IndexRoute.options.component!;
    render(<Dashboard />);

    fireEvent.click(screen.getByTestId("global-coach-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("global-coach-container")).toHaveTextContent(
        "Carga equilibrada esta semana.",
      );
    });

    fireEvent.click(screen.getByTestId("weekly-coach-btn"));
    await waitFor(() => {
      expect(screen.getByTestId("weekly-coach-container")).toHaveTextContent(
        "Mantén la progresión.",
      );
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(1, GEMINI_ANALYZE_ENDPOINT, expect.any(Object));
    expect(fetchMock).toHaveBeenNthCalledWith(2, GEMINI_ANALYZE_ENDPOINT, expect.any(Object));

    fireEvent.click(screen.getByRole("button", { name: /Configuración/i }));
    expect(screen.queryByLabelText(/Gemini API Key/i)).not.toBeInTheDocument();
  }, 15000);

  it("incluye las observaciones subidas en el entrenamiento y detalle al analizar sesión y semana con IA", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        text: "- **1. Cumplimiento:** Sesión completada con buenas sensaciones.",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const w1Long = plan.find((s) => s.week === 1 && s.type === "Tirada Larga")!;

    const { unmount } = render(
      <ActivityDetailDialog
        target={{
          key: w1Long.id,
          title: `${w1Long.type} · ${w1Long.goal}`,
          subtitle: "Semana 1",
          date: w1Long.date,
          isRun: true,
          sessionType: w1Long.type,
          plannedGoal: w1Long.goal,
          plannedKm: w1Long.km,
          fallbackKm: 18,
          fallbackSeconds: 6200,
          fallbackHr: 145,
          source: "manual",
          notes: "Mucho calor en la segunda mitad, gel en el km 10",
        }}
        detail={undefined}
        loading={false}
        error=""
        hasApiKey={false}
        thresholdHr={172}
        onRefresh={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(
      screen.getByText("Mucho calor en la segunda mitad, gel en el km 10"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Analizar con IA/i }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const sessionBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
      prompt?: string;
    };
    expect(sessionBody.prompt).toContain("Mucho calor en la segunda mitad, gel en el km 10");
    unmount();

    localStorage.setItem(
      "sub4-profile",
      JSON.stringify({ ...DEFAULT_SUB4_PROFILE, name: "Lucía" }),
    );
    const Dashboard = IndexRoute.options.component!;
    render(<Dashboard />);

    const registerButtons = screen.getAllByRole("button", { name: /Registrar sesión/i });
    fireEvent.click(registerButtons[0]!);

    const notesInput = screen.getByLabelText(/Observaciones \(para Coach IA\)/i);
    fireEvent.change(notesInput, {
      target: { value: "Dormí poco pero el pulso respondió muy estable" },
    });
    const timeInput = screen.getByPlaceholderText("HH:MM:SS");
    fireEvent.change(timeInput, { target: { value: "00:44:00" } });
    fireEvent.click(screen.getByRole("button", { name: /Guardar sesión/i }));

    expect(screen.getByText("Dormí poco pero el pulso respondió muy estable")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("weekly-coach-btn"));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const weeklyBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body ?? "{}")) as {
      prompt?: string;
    };
    expect(weeklyBody.prompt).toContain("Dormí poco pero el pulso respondió muy estable");
  }, 15000);
});
