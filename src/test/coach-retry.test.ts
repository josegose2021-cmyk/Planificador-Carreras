import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { requestGeminiCoachAnalysis, requestGeminiCoachChat } from "@/lib/gemini-coach";

const { getCoachIdTokenMock } = vi.hoisted(() => ({
  getCoachIdTokenMock: vi.fn(),
}));

vi.mock("@/lib/coach-auth", () => ({
  getCoachIdToken: getCoachIdTokenMock,
}));

describe("Reintento automático del Coach IA ante errores temporales", () => {
  beforeEach(() => {
    getCoachIdTokenMock.mockReset();
    getCoachIdTokenMock.mockResolvedValue(null);
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("reintenta una vez un 502 temporal del Worker y devuelve la respuesta", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 502,
        json: async () => ({
          error: "No se pudo generar el análisis de IA en el servidor.",
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ text: "Respuesta tras reintento." }),
      });
    vi.stubGlobal("fetch", fetchMock);

    vi.useFakeTimers();
    const pending = requestGeminiCoachChat({ prompt: "¿Cómo voy?" });
    await vi.advanceTimersByTimeAsync(1300);
    await expect(pending).resolves.toBe("Respuesta tras reintento.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("también reintenta un 503 en los análisis", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({ error: "Servicio temporalmente no disponible." }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ text: "Análisis recuperado." }),
      });
    vi.stubGlobal("fetch", fetchMock);

    vi.useFakeTimers();
    const pending = requestGeminiCoachAnalysis({ prompt: "Analiza la semana" });
    await vi.advanceTimersByTimeAsync(1300);
    await expect(pending).resolves.toBe("Análisis recuperado.");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("no reintenta si el 502 indica que el modelo configurado no está disponible", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 502,
      json: async () => ({
        error:
          "El modelo de Gemini configurado no está disponible para tu clave. Prueba con otro valor en la variable GEMINI_MODEL del Worker.",
      }),
    });
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestGeminiCoachChat({ prompt: "Hola" })).rejects.toThrow(
      /modelo de Gemini configurado no está disponible/i,
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("no reintenta errores 400 ni 429", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 400,
        json: async () => ({ error: "Falta el texto de análisis." }),
      })
      .mockResolvedValueOnce({
        ok: false,
        status: 429,
        json: async () => ({
          error: "Se alcanzó el límite temporal de solicitudes de Gemini.",
        }),
      });
    vi.stubGlobal("fetch", fetchMock);

    await expect(requestGeminiCoachChat({ prompt: "Hola" })).rejects.toThrow(
      /Falta el texto de análisis/,
    );
    await expect(requestGeminiCoachChat({ prompt: "Hola" })).rejects.toThrow(
      /límite temporal de solicitudes de Gemini/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
