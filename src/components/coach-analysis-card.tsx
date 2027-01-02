import { Fragment, type ReactNode } from "react";
import { AlertCircle, LoaderCircle, RefreshCw, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";

function renderInlineBold(text: string): ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export function CoachFormattedText({ content }: { content: string }) {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  return (
    <div className="space-y-2 text-xs leading-relaxed text-muted-foreground">
      {lines.map((rawLine, idx) => {
        const trimmed = rawLine.trim();
        const bulletMatch = /^(?:[-*•]|(\d+\.))\s+(.*)$/.exec(trimmed);
        if (bulletMatch) {
          const marker = bulletMatch[1];
          const body = bulletMatch[2] ?? "";
          return (
            <div key={idx} className="flex items-start gap-2">
              <span className="mt-1 shrink-0 font-semibold text-primary">
                {marker ? marker : "•"}
              </span>
              <span className="flex-1">{renderInlineBold(body)}</span>
            </div>
          );
        }
        return (
          <p key={idx} className="leading-relaxed">
            {renderInlineBold(trimmed)}
          </p>
        );
      })}
    </div>
  );
}

export function CoachAnalysisCard({
  title,
  subtitle,
  loading,
  text,
  error,
  onRetry,
  onClose,
}: {
  title: string;
  subtitle?: string;
  loading: boolean;
  text: string;
  error: string;
  onRetry?: () => void;
  onClose?: () => void;
}) {
  if (!loading && !text && !error) {
    return null;
  }

  return (
    <section
      data-testid="coach-analysis-card"
      className="rounded-md border border-primary/30 bg-[#11141d] p-4 text-foreground"
    >
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-6 shrink-0 items-center justify-center rounded bg-primary/15 text-primary">
            <Sparkles className="size-3.5" />
          </span>
          <div>
            <h4 className="text-xs font-semibold tracking-wide text-foreground">{title}</h4>
            {subtitle && <p className="text-[11px] text-muted-foreground">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {!loading && onRetry && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-foreground"
              aria-label="Regenerar análisis IA"
              onClick={onRetry}
            >
              <RefreshCw className="size-3.5" />
            </Button>
          )}
          {onClose && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-7 text-muted-foreground hover:text-foreground"
              aria-label="Cerrar análisis IA"
              onClick={onClose}
            >
              <X className="size-3.5" />
            </Button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
          <LoaderCircle className="size-4 animate-spin text-primary" />
          <span>Analizando tus datos con Coach IA…</span>
        </div>
      ) : error ? (
        <div className="space-y-2 rounded border border-destructive/40 bg-destructive/10 p-3 text-xs">
          <div className="flex items-start gap-2 text-foreground">
            <AlertCircle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
            <span>{error}</span>
          </div>
          {onRetry && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onRetry}
              className="h-7 text-[11px]"
            >
              Reintentar
            </Button>
          )}
        </div>
      ) : (
        <CoachFormattedText content={text} />
      )}
    </section>
  );
}
