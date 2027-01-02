import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildSessionShoeInfo,
  computeCoachShoeWear,
  resolveSessionShoe,
  sessionShoeLabel,
} from "@/lib/coach-shoes";
import { buildCoachPlanAdjustmentPrompt } from "@/lib/coach-adjustments";
import {
  buildCoachChatPrompt,
  buildGlobalPlanCoachPrompt,
  buildSessionCoachPrompt,
  buildWeeklyCoachPrompt,
} from "@/lib/gemini-coach";
import type { Shoe } from "@/lib/shoes";
import {
  DEFAULT_SUB4_PROFILE,
  START,
  milestones,
  plan,
  type ActivityDetails,
  type Results,
} from "@/lib/training";
import { Route as IndexRoute } from "@/routes/index";

vi.mock("@/lib/coach-auth", () => ({
  getCoachIdToken: vi.fn().mockResolvedValue(null),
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

const SHOES: Shoe[] = [
  { id: "shoe-daily", name: "Clifton 10_2026", initialKm: 300, limitKm: 750, usageType: "daily" },
  { id: "shoe-trail", name: "Trabuco", initialKm: 10, limitKm: 750, usageType: "trail" },
  { id: "shoe-race", name: "Vaporfly", initialKm: 100, limitKm: 500, usageType: "long" },
  { id: "shoe-old", name: "Pegasus 39", initialKm: 760, limitKm: 750, usageType: "manual" },
];

function makeResults(): Results {
  const first = plan.find((s) => s.id === "w1-s1")!;
  return {
    [first.id]: {
      km: 8.2,
      seconds: 2640,
      hr: 148,
      cadence: 174,
      zones: [400, 1800, 440, 0, 0],
      completed: true,
      source: "Garmin",
    },
  };
}

function makePromptInput() {
  return {
    profile: { ...DEFAULT_SUB4_PROFILE, name: "Lucía", age: 34 },
    raceTitle: "Maratón de Madrid",
    today: "2026-12-03",
    startDate: START,
    totalWeeks: 21,
    sessions: plan,
    results: makeResults(),
    crossTraining: [],
    activityDetails: {} as ActivityDetails,
    milestones,
    planOverrides: {},
    question: "¿Qué zapatillas me pongo mañana y cómo va el desgaste?",
    shoes: SHOES,
    shoeAssignments: { "w1-s1": "shoe-daily", "w1-s2": "shoe-race" },
    garminRunTypes: {},
    joseMode: true,
  };
}

describe("Coach IA con datos de zapatillas", () => {
  beforeEach(() => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("calcula kilómetros, porcentaje y estado de cada par", () => {
    const wear = computeCoachShoeWear(
      SHOES,
      plan,
      makeResults(),
      { "w1-s1": "shoe-daily", "w1-s2": "shoe-race" },
      { joseMode: true, activityDetails: {}, garminRunTypes: {} },
    );
    const daily = wear.find((w) => w.id === "shoe-daily")!;
    expect(daily.totalKm).toBeCloseTo(308.2, 1);
    expect(daily.pct).toBe(41);
    expect(daily.statusLabel).toBe("En buen estado");

    const old = wear.find((w) => w.id === "shoe-old")!;
    expect(old.pct).toBe(101);
    expect(old.statusLabel).toBe("Cambio recomendado");
  });

  it("respeta la asignación manual del par frente a la automática", () => {
    const session = plan.find((s) => s.id === "w1-s3")!;
    const resolved = resolveSessionShoe(session, SHOES, { "w1-s3": "shoe-race" }, makeResults(), {
      joseMode: true,
      activityDetails: {},
      garminRunTypes: {},
    });
    expect(resolved?.name).toBe("Vaporfly");

    const wear = computeCoachShoeWear(
      SHOES,
      plan,
      makeResults(),
      { "w1-s3": "shoe-race" },
      {
        joseMode: true,
        activityDetails: {},
        garminRunTypes: {},
      },
    );
    expect(
      sessionShoeLabel(session, SHOES, { "w1-s3": "shoe-race" }, makeResults(), wear, {
        joseMode: true,
        activityDetails: {},
        garminRunTypes: {},
      }),
    ).toBe("Vaporfly (20% del límite)");
  });

  it("incluye los pares, su desgaste y el par de cada sesión en el prompt del chat", () => {
    const prompt = buildCoachChatPrompt(makePromptInput());
    expect(prompt).toContain("ZAPATILLAS DEL CORREDOR");
    expect(prompt).toContain("Clifton 10_2026 (rodajes diarios): 308.2 / 750 km acumulados (41%");
    expect(prompt).toContain("Trabuco (trail): 10.0 / 750 km");
    expect(prompt).toContain("Pegasus 39 (uso manual / secundarias): 760.0 / 750 km");
    expect(prompt).toContain("Cambio recomendado");
    expect(prompt).toContain("Zapatillas: Clifton 10_2026 (41% del límite)");
    expect(prompt).toContain("Zapatillas: Vaporfly (20% del límite)");
    expect(prompt).toContain("úsalos sin pedírselos al corredor");
  });

  it("añade las zapatillas al análisis semanal, global, de sesión y de ajustes", () => {
    const input = makePromptInput();
    const weekly = buildWeeklyCoachPrompt({
      week: 1,
      totalWeeks: 21,
      phaseLabel: "Adaptación",
      startDate: START,
      today: "2026-12-03",
      sessions: plan,
      results: input.results,
      crossTraining: [],
      activityDetails: {},
      thresholdHr: 172,
      shoes: SHOES,
      shoeAssignments: { "w1-s1": "shoe-daily" },
      garminRunTypes: {},
      joseMode: true,
    });
    expect(weekly).toContain("Zapatillas del corredor");
    expect(weekly).toContain("Clifton 10_2026 (rodajes diarios): 308.2 / 750 km");
    expect(weekly).toContain("Zapatillas: Clifton 10_2026");

    const global = buildGlobalPlanCoachPrompt(input);
    expect(global).toContain("ZAPATILLAS DEL CORREDOR");
    expect(global).toContain("Clifton 10_2026 (rodajes diarios): 308.2 / 750 km");
    expect(global).toContain("Zapatillas: Clifton 10_2026");

    const adjustments = buildCoachPlanAdjustmentPrompt(input);
    expect(adjustments).toContain("ZAPATILLAS DEL CORREDOR");
    expect(adjustments).toContain("Clifton 10_2026 (rodajes diarios): 308.2 / 750 km");

    const shoeInfo = buildSessionShoeInfo(SHOES[0]!, [
      {
        id: "shoe-daily",
        name: "Clifton 10_2026",
        usageType: "daily",
        usageLabel: "rodajes diarios",
        totalKm: 308.2,
        recordedKm: 8.2,
        limitKm: 750,
        pct: 41,
        statusLabel: "En buen estado",
      },
    ]);
    const session = buildSessionCoachPrompt({
      sessionType: "Carrera Suave",
      sessionTitle: "Rodaje suave",
      date: "2026-12-02",
      isRun: true,
      actualKm: 8.2,
      actualSeconds: 2640,
      avgHr: 148,
      zones: [400, 1800, 440, 0, 0],
      thresholdHr: 172,
      shoe: shoeInfo,
    });
    expect(session).toContain(
      "Zapatillas usadas: Clifton 10_2026 (rodajes diarios) · 308.2 / 750 km acumulados (En buen estado)",
    );
  });

  it("el Coach recibe las zapatillas guardadas al preguntar desde la app", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: "Usa las Clifton para los rodajes." }),
    });
    vi.stubGlobal("fetch", fetchMock);
    localStorage.setItem(
      "sub4-profile",
      JSON.stringify({ ...DEFAULT_SUB4_PROFILE, name: "Lucía", startDate: START }),
    );
    localStorage.setItem("sub4-shoes", JSON.stringify(SHOES));
    localStorage.setItem("sub4-shoe-assignments", JSON.stringify({ "w1-s1": "shoe-daily" }));
    localStorage.setItem(
      "sub4-results",
      JSON.stringify({
        "w1-s1": {
          km: 8.2,
          seconds: 2640,
          hr: 148,
          cadence: 174,
          zones: [400, 1800, 440, 0, 0],
          completed: true,
          source: "Garmin",
        },
      }),
    );

    const Dashboard = IndexRoute.options.component!;
    render(<Dashboard />);

    fireEvent.click(screen.getByTestId("coach-chat-btn"));
    const input = screen.getByLabelText(/Pregunta al Coach IA/i);
    fireEvent.change(input, {
      target: { value: "¿Qué zapatillas me pongo mañana y cómo va el desgaste?" },
    });
    fireEvent.click(screen.getByTestId("coach-chat-send"));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const body = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
      prompt?: string;
    };
    expect(body.prompt).toContain("ZAPATILLAS DEL CORREDOR");
    expect(body.prompt).toContain("Clifton 10_2026 (rodajes diarios): 308.2 / 750 km");
    expect(body.prompt).toContain("Trabuco (trail): 10.0 / 750 km");
    expect(body.prompt).toContain("Zapatillas: Clifton 10_2026");
    expect(screen.getByTestId("coach-chat-messages")).toHaveTextContent(
      "Usa las Clifton para los rodajes.",
    );
  }, 15000);
});
