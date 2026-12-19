import { GoogleGenAI } from "@google/genai";

export const GEMINI_SERVER_MODEL = "gemini-helium";
const MAX_PROMPT_LENGTH = 24000;

export async function handleGeminiAnalyzeRequest(request: Request): Promise<Response> {
  if (request.method !== "POST") {
    return Response.json({ error: "Método no permitido." }, { status: 405 });
  }

  let body: { prompt?: unknown } | null = null;
  try {
    body = (await request.json()) as { prompt?: unknown } | null;
  } catch {
    return Response.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt) {
    return Response.json(
      { error: "Falta el texto de análisis para enviar al Coach IA." },
      { status: 400 },
    );
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return Response.json(
      { error: "La solicitud de análisis supera el tamaño máximo permitido." },
      { status: 400 },
    );
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      {
        error: "El servicio de Coach IA requiere configurar GEMINI_API_KEY en Settings > Secrets.",
      },
      { status: 500 },
    );
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } },
    });

    const interaction = await ai.interactions.create({
      model: GEMINI_SERVER_MODEL,
      input: prompt,
      store: false,
    });

    const text = interaction.output_text?.trim() ?? "";
    if (!text) {
      return Response.json(
        { error: "El modelo no devolvió texto en la respuesta. Inténtalo de nuevo." },
        { status: 502 },
      );
    }

    return Response.json({ text });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const statusMatch =
      typeof err === "object" && err !== null && "status" in err
        ? Number((err as { status?: unknown }).status)
        : NaN;

    if (
      statusMatch === 400 ||
      statusMatch === 401 ||
      statusMatch === 403 ||
      /API_KEY_INVALID|PERMISSION_DENIED/i.test(message)
    ) {
      return Response.json(
        {
          error:
            "La clave de Gemini del servidor no es válida o no tiene permisos. Revisa Settings > Secrets.",
        },
        { status: statusMatch === 400 ? 400 : 403 },
      );
    }

    if (statusMatch === 429 || /RESOURCE_EXHAUSTED/i.test(message)) {
      return Response.json(
        {
          error:
            "Se alcanzó el límite temporal de solicitudes de Gemini. Espera unos segundos e inténtalo de nuevo.",
        },
        { status: 429 },
      );
    }

    console.error("Server Gemini analysis error:", err);
    return Response.json(
      { error: "No se pudo generar el análisis de IA en el servidor." },
      { status: 502 },
    );
  }
}
