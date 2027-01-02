import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CoachChat } from "@/components/coach-chat";
import {
  GEMINI_ANALYZE_ENDPOINT,
  appendCoachChatMessage,
  buildCoachChatHistoryPayload,
  buildCoachChatPrompt,
  coachChatStorageKey,
  parseStoredCoachChat,
  requestGeminiCoachChat,
  sanitizeCoachChatHistory,
  MAX_COACH_CHAT_STORED_MESSAGES,
  type CoachChatMessage,
} from "@/lib/gemini-coach";
import { Route as IndexRoute } from "@/routes/index";
import {
  DEFAULT_SUB4_PROFILE,
  START,
  milestones,
  plan,
  type ActivityDetails,
  type CrossTraining,
  type Results,
} from "@/lib/training";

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

function makeChatData(): {
  results: Results;
  crossTraining: CrossTraining[];
  activityDetails: ActivityDetails;
} {
  const week1 = plan.filter((s) => s.week === 1);
  const results: Results = {};
  if (week1[0]) {
    results[week1[0].id] = {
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
      id: "cross-gym-chat",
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

describe("Coach IA conversacional", () => {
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

  it("construye el prompt de chat con perfil, semana actual, sesiones y la pregunta", () => {
    const { results, crossTraining, activityDetails } = makeChatData();
    const prompt = buildCoachChatPrompt({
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
      question: "¿Por qué voy alto de pulso?",
    });

    expect(prompt).toContain("MÁXIMO 180 palabras");
    expect(prompt).toContain("Lucía, 34 años");
    expect(prompt).toContain("Maratón de Madrid");
    expect(prompt).toContain("SEMANA ACTUAL (semana 1 de 21");
    expect(prompt).toContain("[Completada]");
    expect(prompt).toContain("[Pendiente hoy]");
    expect(prompt).toContain("Fuerza piernas");
    expect(prompt).toContain("PREGUNTA ACTUAL DEL CORREDOR:");
    expect(prompt).toContain("¿Por qué voy alto de pulso?");
  });

  it("sanea el historial, limita el tamaño y conserva solo los mensajes más recientes", () => {
    const cleaned = sanitizeCoachChatHistory([
      null,
      { role: "system", text: "no permitido" },
      { role: "user", text: "  Hola  " },
      { role: "assistant", text: "Respuesta" },
      { role: "user", text: "   " },
      "texto suelto",
    ]);
    expect(cleaned).toEqual([
      { role: "user", text: "Hola" },
      { role: "assistant", text: "Respuesta" },
    ]);

    expect(parseStoredCoachChat("{no es json")).toEqual([]);
    expect(parseStoredCoachChat(null)).toEqual([]);

    let stored: CoachChatMessage[] = [];
    for (let i = 0; i < MAX_COACH_CHAT_STORED_MESSAGES + 5; i += 1) {
      stored = appendCoachChatMessage(stored, {
        role: i % 2 === 0 ? "user" : "assistant",
        text: `mensaje-${i}`,
      });
    }
    expect(stored).toHaveLength(MAX_COACH_CHAT_STORED_MESSAGES);
    expect(stored[0]?.text).toBe("mensaje-5");
    expect(stored[stored.length - 1]?.text).toBe(
      `mensaje-${MAX_COACH_CHAT_STORED_MESSAGES + 4}`,
    );
    expect(stored[0]?.role).toBe("assistant");

    const many: CoachChatMessage[] = Array.from({ length: 12 }, (_, i) => ({
      role: i % 2 === 0 ? "user" : "assistant",
      text: `turno-${i}`,
    }));
    const payload = buildCoachChatHistoryPayload(many);
    expect(payload).toHaveLength(10);
    expect(payload[0]?.text).toBe("turno-2");
    expect(payload[9]?.text).toBe("turno-11");

    const long = buildCoachChatHistoryPayload([
      { role: "assistant", text: "a".repeat(5000) },
    ]);
    expect(long[0]?.text.length).toBeLessThanOrEqual(2000);
  });

  it("envía la pregunta y el historial al endpoint del Coach con el token de Firebase", async () => {
    getCoachIdTokenMock.mockResolvedValueOnce("firebase-chat-token");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ text: "Vas muy bien." }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const history: CoachChatMessage[] = [
      { role: "user", text: "¿Cómo voy?" },
      { role: "assistant", text: "Vas bien." },
      { role: "user", text: "¿Y esta semana?" },
      { role: "assistant", text: "Carga razonable." },
    ];
    const reply = await requestGeminiCoachChat({
      prompt: "PREGUNTA: ¿Ajusto el domingo?",
      history,
    });

    expect(reply).toBe("Vas muy bien.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(GEMINI_ANALYZE_ENDPOINT);
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe(
      "Bearer firebase-chat-token",
    );
    const body = JSON.parse(String(init.body)) as {
      prompt?: string;
      history?: CoachChatMessage[];
    };
    expect(body.prompt).toContain("¿Ajusto el domingo?");
    expect(body.history).toEqual(history);

    // Sin historial, el cuerpo no incluye la propiedad history
    fetchMock.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ text: "Otra respuesta." }),
    });
    await requestGeminiCoachChat({ prompt: "Pregunta suelta" });
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body ?? "{}")) as {
      prompt?: string;
      history?: CoachChatMessage[];
    };
    expect(secondBody.history).toBeUndefined();
  });

  it("muestra sugerencias, envía la conversación, conserva el historial y permite limpiarla", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ text: "- **1. Bien:** Sigue así." }),
      })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ text: "Respuesta a la segunda pregunta." }),
      });
    vi.stubGlobal("fetch", fetchMock);
    const storageKey = coachChatStorageKey("u1");
    const buildPrompt = vi.fn((question: string) => `PROMPT:${question}`);

    render(<CoachChat storageKey={storageKey} enabled buildPrompt={buildPrompt} />);

    expect(screen.getByText("¿Cómo voy hacia el objetivo?")).toBeInTheDocument();

    const input = screen.getByLabelText(/Pregunta al Coach IA/i);
    fireEvent.change(input, { target: { value: "¿Por qué voy alto de pulso?" } });
    fireEvent.click(screen.getByTestId("coach-chat-send"));

    await waitFor(() => {
      expect(screen.getByTestId("coach-chat-messages")).toHaveTextContent(
        "Sigue así.",
      );
    });
    expect(screen.getByTestId("coach-chat-messages")).toHaveTextContent(
      "¿Por qué voy alto de pulso?",
    );
    expect(buildPrompt).toHaveBeenCalledWith("¿Por qué voy alto de pulso?");
    const firstBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body ?? "{}")) as {
      prompt?: string;
      history?: CoachChatMessage[];
    };
    expect(firstBody.prompt).toBe("PROMPT:¿Por qué voy alto de pulso?");
    expect(firstBody.history).toBeUndefined();

    fireEvent.change(input, { target: { value: "¿Y la semana que viene?" } });
    fireEvent.click(screen.getByTestId("coach-chat-send"));

    await waitFor(() => {
      expect(screen.getByTestId("coach-chat-messages")).toHaveTextContent(
        "Respuesta a la segunda pregunta.",
      );
    });
    const secondBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body ?? "{}")) as {
      prompt?: string;
      history?: CoachChatMessage[];
    };
    expect(secondBody.prompt).toBe("PROMPT:¿Y la semana que viene?");
    expect(secondBody.history).toEqual([
      { role: "user", text: "¿Por qué voy alto de pulso?" },
      { role: "assistant", text: "- **1. Bien:** Sigue así." },
    ]);

    await waitFor(() => {
      const saved = JSON.parse(localStorage.getItem(storageKey) ?? "[]") as CoachChatMessage[];
      expect(saved).toHaveLength(4);
    });

    fireEvent.click(screen.getByRole("button", { name: /Limpiar conversación/i }));
    expect(screen.queryAllByTestId("coach-chat-user")).toHaveLength(0);
    expect(screen.queryAllByTestId("coach-chat-assistant")).toHaveLength(0);
    expect(screen.getByText("¿Cómo voy hacia el objetivo?")).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem(storageKey) ?? "null")).toEqual([]);
  });

  it("muestra el error y reintenta la última pregunta sin duplicarla", async () => {
    const fetchMock = vi
      .fn()
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ text: "Respuesta recuperada." }),
      });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CoachChat
        storageKey={coachChatStorageKey("u2")}
        enabled
        buildPrompt={(question) => `PROMPT:${question}`}
      />,
    );

    fireEvent.change(screen.getByLabelText(/Pregunta al Coach IA/i), {
      target: { value: "¿Cómo llego al objetivo?" },
    });
    fireEvent.click(screen.getByTestId("coach-chat-send"));

    await waitFor(() => {
      expect(screen.getByText(/No se pudo conectar con el servidor del Coach IA/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: /Reintentar/i }));

    await waitFor(() => {
      expect(screen.getByTestId("coach-chat-messages")).toHaveTextContent(
        "Respuesta recuperada.",
      );
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getAllByTestId("coach-chat-user")).toHaveLength(1);
    expect(screen.getAllByTestId("coach-chat-assistant")).toHaveLength(1);

    const retryBody = JSON.parse(String(fetchMock.mock.calls[1]?.[1]?.body ?? "{}")) as {
      prompt?: string;
      history?: CoachChatMessage[];
    };
    expect(retryBody.prompt).toBe("PROMPT:¿Cómo llego al objetivo?");
    expect(retryBody.history).toBeUndefined();
  });

  it("abre el chat desde el botón del panel principal", () => {
    localStorage.setItem(
      "sub4-profile",
      JSON.stringify({ ...DEFAULT_SUB4_PROFILE, name: "Lucía", startDate: START }),
    );
    const Dashboard = IndexRoute.options.component!;
    render(<Dashboard />);

    expect(screen.queryByTestId("coach-chat-container")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("coach-chat-btn"));
    expect(screen.getByTestId("coach-chat-container")).toBeInTheDocument();
    expect(screen.getByTestId("coach-chat")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("coach-chat-btn"));
    expect(screen.queryByTestId("coach-chat-container")).not.toBeInTheDocument();
  }, 15000);
});
