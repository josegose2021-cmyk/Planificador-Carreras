import {
  AlertCircle,
  ArrowRight,
  CalendarClock,
  Check,
  LoaderCircle,
  RefreshCw,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoachFormattedText } from "@/components/coach-analysis-card";
import type { CoachAdjustmentAction, CoachPlanAdjustmentProposal } from "@/lib/coach-adjustments";
import type { Session } from "@/lib/training";

const ACTION_LABELS: Record<CoachAdjustmentAction, string> = {
  move: "Mover de día",
  soften: "Suavizar",
  substitute: "Sustituir",
};

const num = (value: number) => value.toLocaleString("es", { maximumFractionDigits: 2 });

function formatDay(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("es", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
}

export interface CoachPlanAdjustmentsPanelProps {
  loading: boolean;
  error: string;
  summary: string;
  proposals: readonly CoachPlanAdjustmentProposal[];
  rejectedCount: number;
  sessions: readonly Session[];
  onRetry: () => void;
  onClose: () => void;
  onApply: (proposals: readonly CoachPlanAdjustmentProposal[]) => void;
  onDismiss: (proposals: readonly CoachPlanAdjustmentProposal[]) => void;
}

function AdjustmentCard({
  proposal,
  session,
  onApply,
  onDismiss,
}: {
  proposal: CoachPlanAdjustmentProposal;
  session: Session | undefined;
  onApply: (proposal: CoachPlanAdjustmentProposal) => void;
  onDismiss: (proposal: CoachPlanAdjustmentProposal) => void;
}) {
  const actionClass =
    proposal.action === "move"
      ? "border-sky-400/40 bg-sky-400/10 text-sky-200"
      : proposal.action === "soften"
        ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
        : "border-violet-400/40 bg-violet-400/10 text-violet-200";

  return (
    <div
      data-testid={`coach-adjustment-${proposal.sessionId}`}
      className="rounded border border-white/10 bg-black/20 p-3"
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span
          className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${actionClass}`}
        >
          {ACTION_LABELS[proposal.action]}
        </span>
        {session && (
          <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
            <CalendarClock className="size-3" />
            {formatDay(session.date)} · {session.id}
          </span>
        )}
      </div>

      {session ? (
        <div className="space-y-1 text-xs">
          {proposal.action === "move" && proposal.date ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted-foreground line-through">{formatDay(session.date)}</span>
              <ArrowRight className="size-3 shrink-0 text-primary" />
              <span className="font-semibold text-foreground">{formatDay(proposal.date)}</span>
              <span className="text-[11px] text-muted-foreground">(día libre)</span>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-muted-foreground">
                  {session.type} · {num(session.km)} km
                </span>
                <ArrowRight className="size-3 shrink-0 text-primary" />
                <span className="font-semibold text-foreground">
                  {proposal.type ?? session.type} · {num(proposal.km ?? session.km)} km
                </span>
              </div>
              {proposal.goal && proposal.goal !== session.goal && (
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  Nuevo objetivo: <span className="text-foreground">{proposal.goal}</span>
                </p>
              )}
            </>
          )}
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Motivo: {proposal.reason}
          </p>
        </div>
      ) : (
        <p className="text-xs text-muted-foreground">
          La sesión ya no está disponible en el plan actual.
        </p>
      )}

      <div className="mt-2.5 flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          className="h-7 gap-1 text-[11px]"
          data-testid={`coach-adjustment-apply-${proposal.sessionId}`}
          disabled={!session}
          onClick={() => onApply(proposal)}
        >
          <Check className="size-3" />
          Aplicar
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="h-7 gap-1 text-[11px]"
          data-testid={`coach-adjustment-dismiss-${proposal.sessionId}`}
          onClick={() => onDismiss(proposal)}
        >
          <X className="size-3" />
          Descartar
        </Button>
      </div>
    </div>
  );
}

export function CoachPlanAdjustmentsPanel({
  loading,
  error,
  summary,
  proposals,
  rejectedCount,
  sessions,
  onRetry,
  onClose,
  onApply,
  onDismiss,
}: CoachPlanAdjustmentsPanelProps) {
  const sessionById = new Map(sessions.map((s) => [s.id, s]));

  return (
    <section
      data-testid="coach-adjustments-panel"
      className="rounded-md border border-primary/30 bg-[#11141d] p-4 text-foreground"
    >
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded bg-primary/15 text-primary">
            <SlidersHorizontal className="size-3.5" />
          </span>
          <div>
            <h4 className="text-xs font-semibold tracking-wide text-foreground">
              Ajustes del plan con IA
            </h4>
            <p className="text-[11px] text-muted-foreground">
              El Coach revisa tu plan y propone cambios; nada se aplica sin tu confirmación.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7 shrink-0 text-muted-foreground hover:text-foreground"
          aria-label="Cerrar ajustes"
          onClick={onClose}
        >
          <X className="size-4" />
        </Button>
      </div>

      {loading && (
        <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
          <LoaderCircle className="size-3.5 animate-spin text-primary" />
          <span>El Coach está revisando tu plan…</span>
        </div>
      )}

      {!loading && error && (
        <div className="space-y-2 rounded border border-destructive/40 bg-destructive/10 p-3 text-xs">
          <div className="flex items-start gap-2 text-foreground">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
            <span>{error}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onRetry}
            className="h-7 gap-1 text-[11px]"
          >
            <RefreshCw className="size-3" />
            Reintentar
          </Button>
        </div>
      )}

      {!loading && !error && (
        <>
          {summary && (
            <div className="mb-3 rounded border border-white/10 bg-black/20 px-3 py-2">
              <CoachFormattedText content={summary} />
            </div>
          )}

          {rejectedCount > 0 && (
            <p
              data-testid="coach-adjustments-rejected"
              className="mb-3 text-[11px] text-muted-foreground"
            >
              {rejectedCount === 1
                ? "Se ha descartado 1 propuesta que no cumplía las reglas del plan."
                : `Se han descartado ${rejectedCount} propuestas que no cumplían las reglas del plan.`}
            </p>
          )}

          {proposals.length === 0 ? (
            <p data-testid="coach-adjustments-empty" className="text-xs text-muted-foreground">
              No hay ajustes pendientes: el Coach no ha detectado cambios necesarios ahora mismo.
            </p>
          ) : (
            <>
              <div className="space-y-2">
                {proposals.map((proposal) => (
                  <AdjustmentCard
                    key={proposal.sessionId}
                    proposal={proposal}
                    session={sessionById.get(proposal.sessionId)}
                    onApply={(item) => onApply([item])}
                    onDismiss={(item) => onDismiss([item])}
                  />
                ))}
              </div>
              {proposals.length > 1 && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-8 gap-1.5 text-[11px]"
                    data-testid="coach-adjustments-apply-all"
                    onClick={() => onApply(proposals)}
                  >
                    <Check className="size-3.5" />
                    Aplicar todas ({proposals.length})
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-8 text-[11px]"
                    data-testid="coach-adjustments-dismiss-all"
                    onClick={() => onDismiss(proposals)}
                  >
                    Descartar todas
                  </Button>
                </div>
              )}
            </>
          )}
        </>
      )}
    </section>
  );
}
