import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  AlertCircle,
  LoaderCircle,
  MessageCircle,
  RefreshCw,
  SendHorizontal,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoachFormattedText } from "@/components/coach-analysis-card";
import {
  COACH_CHAT_SUGGESTIONS,
  MAX_COACH_CHAT_QUESTION_LENGTH,
  appendCoachChatMessage,
  parseStoredCoachChat,
  requestGeminiCoachChat,
  sanitizeCoachChatQuestion,
  type CoachChatMessage,
} from "@/lib/gemini-coach";

export interface CoachChatProps {
  /** Clave de localStorage para guardar la conversación (incluye el uid del usuario). */
  storageKey: string;
  enabled: boolean;
  disabledMessage?: string;
  buildPrompt: (question: string) => string;
}

function readStoredChat(storageKey: string): CoachChatMessage[] {
  try {
    return parseStoredCoachChat(localStorage.getItem(storageKey));
  } catch {
    return [];
  }
}

export function CoachChat({
  storageKey,
  enabled,
  disabledMessage,
  buildPrompt,
}: CoachChatProps) {
  const [messages, setMessages] = useState<CoachChatMessage[]>(() => readStoredChat(storageKey));
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [lastQuestion, setLastQuestion] = useState("");
  const abortRef = useRef<AbortController | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(messages));
    } catch {
      // Sin almacenamiento disponible: la conversación sigue funcionando en memoria.
    }
  }, [messages, storageKey]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const el = listEndRef.current;
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [messages, loading]);

  async function requestAnswer(question: string, historyBase: CoachChatMessage[]) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoading(true);
    setError("");
    try {
      const prompt = buildPrompt(question);
      const reply = await requestGeminiCoachChat({
        prompt,
        history: historyBase,
        signal: controller.signal,
      });
      if (!controller.signal.aborted) {
        setMessages((prev) => appendCoachChatMessage(prev, { role: "assistant", text: reply }));
        setLoading(false);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "No se pudo contactar con el Coach IA.");
        setLoading(false);
      }
    }
  }

  async function sendQuestion(rawQuestion: string) {
    const question = sanitizeCoachChatQuestion(rawQuestion);
    if (!enabled || !question || loading) return;
    setDraft("");
    setLastQuestion(question);
    const historyBase = messages;
    setMessages(appendCoachChatMessage(messages, { role: "user", text: question }));
    await requestAnswer(question, historyBase);
  }

  function retryLast() {
    if (!enabled || !lastQuestion || loading) return;
    const last = messages[messages.length - 1];
    const historyBase = last && last.role === "user" ? messages.slice(0, -1) : messages;
    void requestAnswer(lastQuestion, historyBase);
  }

  function clearConversation() {
    abortRef.current?.abort();
    setMessages([]);
    setDraft("");
    setError("");
    setLastQuestion("");
    setLoading(false);
    try {
      localStorage.removeItem(storageKey);
    } catch {
      // ignore
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendQuestion(draft);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendQuestion(draft);
    }
  }

  return (
    <section
      data-testid="coach-chat"
      className="rounded-md border border-primary/30 bg-[#11141d] p-4 text-foreground"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded bg-primary/15 text-primary">
            <MessageCircle className="size-3.5" />
          </span>
          <div>
            <h4 className="text-xs font-semibold tracking-wide text-foreground">
              Pregunta al Coach
            </h4>
            <p className="text-[11px] text-muted-foreground">
              Chat con tus datos actuales del plan
            </p>
          </div>
        </div>
        {messages.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1 text-[11px] text-muted-foreground hover:text-foreground"
            aria-label="Limpiar conversación"
            onClick={clearConversation}
          >
            <Trash2 className="size-3.5" />
            Limpiar
          </Button>
        )}
      </div>

      {!enabled ? (
        <p className="text-xs text-muted-foreground">
          {disabledMessage ?? "El Coach IA no está disponible en esta versión."}
        </p>
      ) : (
        <>
          <div
            data-testid="coach-chat-messages"
            className="mb-3 max-h-80 space-y-2 overflow-y-auto pr-1"
          >
            {messages.length === 0 && !loading && (
              <p className="text-xs text-muted-foreground">
                Pregúntame lo que quieras sobre tu plan, tus sesiones o tu pulso. Tengo delante tus
                datos actuales.
              </p>
            )}
            {messages.map((message, idx) => (
              <div
                key={idx}
                className={message.role === "user" ? "flex justify-end" : "flex justify-start"}
              >
                <div
                  data-testid={`coach-chat-${message.role}`}
                  className={
                    message.role === "user"
                      ? "max-w-[85%] rounded-md bg-primary/20 px-3 py-2 text-xs leading-relaxed text-foreground"
                      : "max-w-[92%] rounded-md border border-white/10 bg-black/20 px-3 py-2"
                  }
                >
                  {message.role === "user" ? (
                    message.text
                  ) : (
                    <CoachFormattedText content={message.text} />
                  )}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex items-center gap-2 py-1 text-xs text-muted-foreground">
                <LoaderCircle className="size-3.5 animate-spin text-primary" />
                <span>El Coach está pensando…</span>
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {error && (
            <div className="mb-3 space-y-2 rounded border border-destructive/40 bg-destructive/10 p-3 text-xs">
              <div className="flex items-start gap-2 text-foreground">
                <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
                <span>{error}</span>
              </div>
              {lastQuestion && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={retryLast}
                  className="h-7 text-[11px]"
                >
                  <RefreshCw className="size-3" />
                  Reintentar
                </Button>
              )}
            </div>
          )}

          {messages.length === 0 && (
            <div className="mb-3 flex flex-wrap gap-1.5">
              {COACH_CHAT_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => void sendQuestion(suggestion)}
                  className="rounded-full border border-primary/25 bg-primary/10 px-2.5 py-1 text-[11px] text-primary transition hover:bg-primary/20"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex items-end gap-2">
            <textarea
              aria-label="Pregunta al Coach IA"
              data-testid="coach-chat-input"
              value={draft}
              onChange={(event) =>
                setDraft(event.target.value.slice(0, MAX_COACH_CHAT_QUESTION_LENGTH))
              }
              onKeyDown={handleKeyDown}
              rows={2}
              maxLength={MAX_COACH_CHAT_QUESTION_LENGTH}
              placeholder="Ej.: ¿Cómo voy hacia el objetivo?"
              className="min-h-10 flex-1 resize-none rounded-md border border-white/10 bg-black/30 px-3 py-2 text-xs text-foreground outline-none placeholder:text-muted-foreground focus:border-primary/50"
            />
            <Button
              type="submit"
              size="sm"
              data-testid="coach-chat-send"
              disabled={loading || !draft.trim()}
              className="h-9 shrink-0 gap-1.5"
            >
              {loading ? (
                <LoaderCircle className="size-3.5 animate-spin" />
              ) : (
                <SendHorizontal className="size-3.5" />
              )}
              Enviar
            </Button>
          </form>
        </>
      )}
    </section>
  );
}
