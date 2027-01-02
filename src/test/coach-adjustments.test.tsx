import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  COACH_ADJUSTMENT_HORIZON_DAYS,
  applyCoachAdjustmentProposals,
  buildCoachPlanAdjustmentPrompt,
  parseCoachPlanAdjustments,
  requestCoachPlanAdjustments,
  type CoachPlanAdjustmentProposal,
} from "@/lib/coach-adjustments";
import { GEMINI_ANALYZE_ENDPOINT } from "@/lib/gemini-coach";
import {
  DEFAULT_SUB4_PROFILE,
  START,
  applyMoves,
  applyPlanOverrides,
  applyTypeOverrides,
  milestones,
  plan,
  type ActivityDetails,
  type CrossTraining,
  type Moves,
  type Results,
  type Session,
  type SessionPlanOverrides,
  type TypeOverrides,
} from "@/lib/training";
import { Route as IndexRoute } from "@/routes/index";

const { getCoachIdTokenMock } = vi.hoisted(() => ({
  getCoachIdTokenMock: vi.fn(),
}));

vi.mock("@/lib/coach-auth", () => ({
  getCoachIdToken: getCoachIdTokenMock,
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

function makePromptData(): {
  results: Results;
  crossTraining: CrossTraining[];
  activityDetails: ActivityDetails;
} {
  const w1 = plan.filter((s) => s.week === 1);
  const results: Results = {};
  if (w1[0]) {
    results[w1[0].id] = {
      km: 8.2,
      seconds: 2640,
      hr: 148,
      cadence: 174,
      zones: [400, 1800, 440, 0, 0],
      completed: true,
      source: "Garmin",
    };
  }
  const crossTraining: CrossTraining[] = [
    {
      id: "cross-gym-adjust",
      date: "2026-12-01",
      category: "gym",
      type: "Fuerza piernas",
      seconds: 2700,
      km: 0,
      hr: 118,
      calories: 320,
      source: "Garmin",
    },
  ];
  return { results, crossTraining, activityDetails: {} };
}

function makeSession(id: string, date: string): Session {
  return {
    id,
    date,
    week: 6,
    type: "Carrera Suave",
    km: 8,
    goal: "Rodaje suave",
    gels: 0,
  };
}

describe("Coach IA · propuestas de ajustes del plan", () => {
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
    getCoachIdTokenMock.mockReset();
    getCoachIdTokenMock.mockResolvedValue(null);
  });

  it("construye el prompt con el calendario, los ids de sesión y el formato JSON", () => {
    const { results, crossTraining, activityDetails } = makePromptData();
    const prompt = buildCoachPlanAdjustmentPrompt({
      profile: { ...DEFAULT_SUB4_PROFILE, name: "Lucía", age: 34 },
      raceTitle: "Maratón de Madrid",
      today: "2026-12-03",
      startDate: START,
      totalWeeks: 21,
      sessions: plan,
      results,
      crossTraining,
      activityDetails,
      milestones,
      planOverrides: {},
    });

    expect(prompt).toContain("Lucía, 34 años");
    expect(prompt).toContain("FORMATO DE SALIDA OBLIGATORIO");
    expect(prompt).toContain('"action":"soften"');
    expect(prompt).toContain('"action":"move"');
    expect(prompt).toContain('"action":"substitute"');
    expect(prompt).toContain("[w1-s4]");
    expect(prompt).toContain("LIBRE");
    expect(prompt).toContain("Fuerza piernas");
    expect(prompt).toContain(`próximos ${COACH_ADJUSTMENT_HORIZON_DAYS} días`);
    expect(prompt).toContain("hasta 2026-12-16");
  });

  it("parsea el JSON, acepta propuestas válidas y descarta las que no cumplen las reglas", () => {
    const results: Results = {
      "w7-s4": {
        km: 25,
        seconds: 7800,
        hr: 145,
        cadence: 172,
        zones: [0, 0, 0, 0, 0],
        completed: true,
        source: "Garmin",
      },
    };
    const raw = `Aquí tienes mi valoración:
\`\`\`json
${JSON.stringify({
  summary: "Semana cargada: conviene rebajar la sesión del miércoles y reordenar.",
  proposals: [
    {
      sessionId: "w6-s2",
      action: "soften",
      reason: "Acumula mucha carga y conviene bajar el volumen.",
      type: "Carrera Suave",
      km: 7,
      goal: "Rodaje suave de 7 km en Z2",
    },
    {
      sessionId: "w6-s3",
      action: "move",
      reason: "El viernes está libre y mejora la recuperación.",
      date: "2027-01-08",
    },
    {
      sessionId: "w6-s4",
      action: "substitute",
      reason: "Cambio a rodaje suave para asimilar la carga.",
      type: "Carrera Suave",
      km: 12,
      goal: "Rodaje suave de 12 km en Z2",
    },
    {
      sessionId: "w6-s1",
      action: "soften",
      reason: "Sesión pasada.",
      km: 5,
    },
    {
      sessionId: "w6-s2",
      action: "soften",
      reason: "Duplicada.",
      km: 6,
    },
    {
      sessionId: "w7-s1",
      action: "move",
      reason: "Día ocupado.",
      date: "2027-01-13",
    },
    {
      sessionId: "w7-s2",
      action: "soften",
      reason: "No reduce nada.",
      km: 11,
    },
    {
      sessionId: "w7-s3",
      action: "substitute",
      reason: "Tipo inválido.",
      type: "Yoga",
      km: 6,
      goal: "Yoga suave",
    },
    {
      sessionId: "w8-s2",
      action: "soften",
      reason: "Fuera del horizonte.",
      km: 5,
    },
    {
      sessionId: "w7-s4",
      action: "substitute",
      reason: "Ya completada.",
      type: "Carrera Suave",
      km: 10,
      goal: "Rodaje suave",
    },
  ],
})}
\`\`\``;

    const parsed = parseCoachPlanAdjustments(raw, {
      today: "2027-01-05",
      raceDate: "2027-04-25",
      sessions: plan,
      results,
    });

    expect(parsed.summary).toContain("Semana cargada");
    expect(parsed.proposals).toHaveLength(3);
    expect(parsed.rejectedCount).toBe(7);
    expect(parsed.proposals[0]).toEqual({
      sessionId: "w6-s2",
      action: "soften",
      reason: "Acumula mucha carga y conviene bajar el volumen.",
      type: "Carrera Suave",
      km: 7,
      goal: "Rodaje suave de 7 km en Z2",
    });
    expect(parsed.proposals[1]).toMatchObject({
      sessionId: "w6-s3",
      action: "move",
      date: "2027-01-08",
    });
    expect(parsed.proposals[2]).toMatchObject({
      sessionId: "w6-s4",
      action: "substitute",
      type: "Carrera Suave",
      km: 12,
    });
  });

  it("lanza un error claro si el modelo no devuelve JSON válido", () => {
    expect(() =>
      parseCoachPlanAdjustments("Lo siento, no puedo ayudarte con eso.", {
        today: "2027-01-05",
        raceDate: "2027-04-25",
        sessions: plan,
        results: {},
      }),
    ).toThrow(/no devolvió una propuesta de ajustes válida/i);
    expect(() =>
      parseCoachPlanAdjustments("   ", {
        today: "2027-01-05",
        raceDate: "2027-04-25",
        sessions: plan,
        results: {},
      }),
    ).toThrow(/no devolvió una propuesta de ajustes válida/i);
  });

  it("aplica propuestas de mover, suavizar y sustituir calculando los cambios para la nube", () => {
    const proposals: CoachPlanAdjustmentProposal[] = [
      {
        sessionId: "w6-s2",
        action: "soften",
        reason: "Bajar carga.",
        type: "Carrera Suave",
        km: 7,
        goal: "Rodaje suave de 7 km en Z2",
      },
      {
        sessionId: "w6-s3",
        action: "move",
        reason: "Mejor recuperación.",
        date: "2027-01-08",
      },
      {
        sessionId: "w6-s4",
        action: "substitute",
        reason: "Asimilar carga.",
        type: "Carrera Suave",
        km: 12,
        goal: "Rodaje suave de 12 km en Z2",
      },
    ];

    const result = applyCoachAdjustmentProposals({
      activePlan: plan,
      sessions: plan,
      moves: {},
      typeOverrides: {},
      planOverrides: {},
      proposals,
      gelsForSession: () => 2,
    });

    expect(result.appliedCount).toBe(3);
    expect(result.moves).toEqual({ "w6-s3": "2027-01-08" });
    expect(result.planOverrides["w6-s2"]).toEqual({
      km: 7,
      goal: "Rodaje suave de 7 km en Z2",
      gels: 2,
    });
    expect(result.planOverrides["w6-s4"]).toEqual({
      km: 12,
      goal: "Rodaje suave de 12 km en Z2",
      gels: 2,
    });
    expect(result.typeOverrides["w6-s2"]).toBe("Carrera Suave");
    expect(result.typeOverrides["w6-s4"]).toBe("Carrera Suave");

    const applied = applyTypeOverrides(
      applyPlanOverrides(applyMoves([...plan], result.moves), result.planOverrides),
      result.typeOverrides,
    );
    const s2 = applied.find((s) => s.id === "w6-s2");
    const s3 = applied.find((s) => s.id === "w6-s3");
    const s4 = applied.find((s) => s.id === "w6-s4");
    expect(s2).toMatchObject({
      type: "Carrera Suave",
      km: 7,
      goal: "Rodaje suave de 7 km en Z2",
      gels: 2,
    });
    expect(s3?.date).toBe("2027-01-08");
    expect(s4).toMatchObject({
      type: "Carrera Suave",
      km: 12,
      goal: "Rodaje suave de 12 km en Z2",
      gels: 2,
    });

    const moveChange = result.cloudChanges.find((c) => c.sessionId === "w6-s3");
    expect(moveChange?.moveDate).toBe("2027-01-08");
    const softenChange = result.cloudChanges.find((c) => c.sessionId === "w6-s2");
    expect(softenChange?.type).toBe("Carrera Suave");
    expect(softenChange?.planOverride).toEqual({
      km: 7,
      goal: "Rodaje suave de 7 km en Z2",
      gels: 2,
    });
    // Las sesiones que no cambian de día no generan escrituras de movimiento.
    expect(result.cloudChanges.find((c) => c.sessionId === "w6-s2")?.moveDate).toBeUndefined();
  });

  it("reconstruye los cambios de día cuando hay varios movimientos encadenados", () => {
    const base = [
      makeSession("a", "2027-01-04"),
      makeSession("b", "2027-01-05"),
      makeSession("c", "2027-01-06"),
    ];
    const oldMoves: Moves = { a: "2027-01-05", b: "2027-01-06" };
    const current = applyMoves(base, oldMoves);

    const result = applyCoachAdjustmentProposals({
      activePlan: base,
      sessions: current,
      moves: oldMoves,
      typeOverrides: {},
      planOverrides: {},
      proposals: [
        {
          sessionId: "a",
          action: "move",
          reason: "Mover al día libre.",
          date: "2027-01-07",
        },
      ],
      gelsForSession: () => 0,
    });

    const effective = applyMoves(base, result.moves);
    expect(effective.find((s) => s.id === "a")?.date).toBe("2027-01-07");
    expect(effective.find((s) => s.id === "b")?.date).toBe("2027-01-06");
    expect(effective.find((s) => s.id === "c")?.date).toBe("2027-01-04");
  });

  it("elimina el movimiento de la nube cuando una sesión vuelve a su día original", () => {
    const base = [makeSession("a", "2027-01-04"), makeSession("b", "2027-01-05")];
    const oldMoves: Moves = { a: "2027-01-07" };
    const current = applyMoves(base, oldMoves);

    const result = applyCoachAdjustmentProposals({
      activePlan: base,
      sessions: current,
      moves: oldMoves,
      typeOverrides: {},
      planOverrides: {},
      proposals: [
        {
          sessionId: "a",
          action: "move",
          reason: "Volver a su día original.",
          date: "2027-01-04",
        },
      ],
      gelsForSession: () => 0,
    });

    expect(result.moves).toEqual({});
    expect(result.cloudChanges).toContainEqual({ sessionId: "a", moveDate: null });
  });

  it("envía el prompt al endpoint del Coach y devuelve las propuestas parseadas", async () => {
    getCoachIdTokenMock.mockResolvedValueOnce("firebase-adjust-token");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        text: JSON.stringify({
          summary: "Todo correcto.",
          proposals: [
            {
              sessionId: "w6-s2",
              action: "soften",
              reason: "Bajar carga.",
              km: 7,
            },
          ],
        }),
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const parsed = await requestCoachPlanAdjustments({
      prompt: "PROMPT DE AJUSTES",
      context: {
        today: "2027-01-05",
        raceDate: "2027-04-25",
        sessions: plan,
        results: {},
      },
    });

    expect(parsed.proposals).toHaveLength(1);
    expect(parsed.proposals[0]).toMatchObject({ sessionId: "w6-s2", action: "soften", km: 7 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(GEMINI_ANALYZE_ENDPOINT);
    expect((init.headers as Record<string, string>)["Authorization"]).toBe(
      "Bearer firebase-adjust-token",
    );
    const body = JSON.parse(String(init.body)) as { prompt?: string; history?: unknown };
    expect(body.prompt).toBe("PROMPT DE AJUSTES");
    expect(body.history).toBeUndefined();
  });

  describe("integración en el panel principal", () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    it("muestra las propuestas, permite descartar y aplica solo lo confirmado", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2027-01-05T10:00:00"));
      localStorage.setItem(
        "sub4-profile",
        JSON.stringify({ ...DEFAULT_SUB4_PROFILE, name: "Lucía", startDate: START }),
      );

      const serverResponse = {
        summary: "La semana está algo cargada; propongo tres cambios concretos.",
        proposals: [
          {
            sessionId: "w6-s2",
            action: "soften",
            reason: "Reduce el volumen para asimilar mejor la carga.",
            type: "Carrera Suave",
            km: 7,
            goal: "Rodaje suave de 7 km en Z2",
          },
          {
            sessionId: "w6-s3",
            action: "move",
            reason: "El viernes está libre y da un día extra de recuperación.",
            date: "2027-01-08",
          },
          {
            sessionId: "w6-s4",
            action: "substitute",
            reason: "Cambio la tirada por un rodaje más corto.",
            type: "Carrera Suave",
            km: 12,
            goal: "Rodaje suave de 12 km en Z2",
          },
        ],
      };
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ text: JSON.stringify(serverResponse) }),
      });
      vi.stubGlobal("fetch", fetchMock);

      const Dashboard = IndexRoute.options.component!;
      render(<Dashboard />);

      expect(screen.queryByTestId("coach-adjustments-container")).not.toBeInTheDocument();
      fireEvent.click(screen.getByTestId("coach-adjustments-btn"));

      await waitFor(() => {
        expect(screen.getByTestId("coach-adjustment-w6-s2")).toBeInTheDocument();
      });
      expect(screen.getByTestId("coach-adjustment-w6-s3")).toBeInTheDocument();
      expect(screen.getByTestId("coach-adjustment-w6-s4")).toBeInTheDocument();
      expect(screen.getByTestId("coach-adjustments-panel")).toHaveTextContent(
        "La semana está algo cargada",
      );
      expect(screen.getByTestId("coach-adjustment-w6-s2")).toHaveTextContent("Suavizar");
      expect(screen.getByTestId("coach-adjustment-w6-s3")).toHaveTextContent("Mover de día");
      expect(screen.getByTestId("coach-adjustment-w6-s4")).toHaveTextContent("Sustituir");

      const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      expect(url).toBe(GEMINI_ANALYZE_ENDPOINT);
      const body = JSON.parse(String(init.body)) as { prompt?: string };
      expect(body.prompt).toContain("[w6-s2]");
      expect(body.prompt).toContain("FORMATO DE SALIDA OBLIGATORIO");

      // Aplicar una propuesta suelta
      fireEvent.click(screen.getByTestId("coach-adjustment-apply-w6-s2"));
      await waitFor(() => {
        expect(screen.queryByTestId("coach-adjustment-w6-s2")).not.toBeInTheDocument();
      });
      await waitFor(() => {
        const storedOverrides = JSON.parse(
          localStorage.getItem("sub4-plan-overrides") ?? "{}",
        ) as SessionPlanOverrides;
        expect(storedOverrides["w6-s2"]).toMatchObject({
          km: 7,
          goal: "Rodaje suave de 7 km en Z2",
        });
      });
      const storedTypes = JSON.parse(localStorage.getItem("sub4-types") ?? "{}") as TypeOverrides;
      expect(storedTypes["w6-s2"]).toBe("Carrera Suave");
      expect(screen.getByRole("status")).toHaveTextContent(
        /Ajuste aplicado al plan en este navegador/i,
      );

      // Descartar otra
      fireEvent.click(screen.getByTestId("coach-adjustment-dismiss-w6-s4"));
      await waitFor(() => {
        expect(screen.queryByTestId("coach-adjustment-w6-s4")).not.toBeInTheDocument();
      });
      expect(
        (JSON.parse(localStorage.getItem("sub4-plan-overrides") ?? "{}") as SessionPlanOverrides)[
          "w6-s4"
        ],
      ).toBeUndefined();

      // Aplicar la que queda desde la tarjeta
      fireEvent.click(screen.getByTestId("coach-adjustment-apply-w6-s3"));
      await waitFor(() => {
        const storedMoves = JSON.parse(localStorage.getItem("sub4-moves") ?? "{}") as Moves;
        expect(storedMoves["w6-s3"]).toBe("2027-01-08");
      });
      expect(screen.getByTestId("coach-adjustments-empty")).toBeInTheDocument();
      expect(screen.getByTestId("coach-adjustments-container")).toBeInTheDocument();

      // Cerrar panel
      fireEvent.click(screen.getByRole("button", { name: /Cerrar ajustes/i }));
      expect(screen.queryByTestId("coach-adjustments-container")).not.toBeInTheDocument();
    }, 20000);

    it("permite aplicar todas las propuestas de una vez", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2027-01-05T10:00:00"));
      localStorage.setItem(
        "sub4-profile",
        JSON.stringify({ ...DEFAULT_SUB4_PROFILE, name: "Lucía", startDate: START }),
      );

      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          text: JSON.stringify({
            summary: "Propongo dos ajustes.",
            proposals: [
              {
                sessionId: "w6-s2",
                action: "soften",
                reason: "Bajar carga.",
                km: 7,
              },
              {
                sessionId: "w6-s3",
                action: "move",
                reason: "Día libre.",
                date: "2027-01-08",
              },
              // Propuesta inválida: debe descartarse sin romper el panel
              {
                sessionId: "w6-s4",
                action: "move",
                reason: "Día ocupado.",
                date: "2027-01-06",
              },
            ],
          }),
        }),
      });
      vi.stubGlobal("fetch", fetchMock);

      const Dashboard = IndexRoute.options.component!;
      render(<Dashboard />);

      fireEvent.click(screen.getByTestId("coach-adjustments-btn"));
      await waitFor(() => {
        expect(screen.getByTestId("coach-adjustments-panel")).toHaveTextContent(
          "Propongo dos ajustes.",
        );
      });
      expect(screen.getByTestId("coach-adjustments-rejected")).toHaveTextContent("1 propuesta");

      fireEvent.click(screen.getByTestId("coach-adjustments-apply-all"));
      await waitFor(() => {
        expect(screen.getByTestId("coach-adjustments-empty")).toBeInTheDocument();
      });
      await waitFor(() => {
        const storedMoves = JSON.parse(localStorage.getItem("sub4-moves") ?? "{}") as Moves;
        const storedOverrides = JSON.parse(
          localStorage.getItem("sub4-plan-overrides") ?? "{}",
        ) as SessionPlanOverrides;
        expect(storedMoves["w6-s3"]).toBe("2027-01-08");
        expect(storedOverrides["w6-s2"]).toMatchObject({ km: 7 });
      });
      expect(screen.getByRole("status")).toHaveTextContent(
        /2 ajustes aplicados al plan en este navegador/i,
      );
    }, 20000);

    it("muestra el error del servidor y permite reintentar", async () => {
      vi.useFakeTimers({ toFake: ["Date"] });
      vi.setSystemTime(new Date("2027-01-05T10:00:00"));
      localStorage.setItem(
        "sub4-profile",
        JSON.stringify({ ...DEFAULT_SUB4_PROFILE, name: "Lucía", startDate: START }),
      );

      const fetchMock = vi
        .fn()
        .mockRejectedValueOnce(new Error("network down"))
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            text: JSON.stringify({
              summary: "Sin cambios.",
              proposals: [],
            }),
          }),
        });
      vi.stubGlobal("fetch", fetchMock);

      const Dashboard = IndexRoute.options.component!;
      render(<Dashboard />);

      fireEvent.click(screen.getByTestId("coach-adjustments-btn"));
      await waitFor(() => {
        expect(screen.getByTestId("coach-adjustments-panel")).toHaveTextContent(
          /No se pudo conectar con el servidor del Coach IA/i,
        );
      });

      fireEvent.click(
        within(screen.getByTestId("coach-adjustments-panel")).getByRole("button", {
          name: /Reintentar/i,
        }),
      );
      await waitFor(() => {
        expect(screen.getByTestId("coach-adjustments-empty")).toBeInTheDocument();
      });
      expect(screen.getByTestId("coach-adjustments-panel")).toHaveTextContent("Sin cambios.");
      expect(fetchMock).toHaveBeenCalledTimes(2);
    }, 20000);
  });
});
