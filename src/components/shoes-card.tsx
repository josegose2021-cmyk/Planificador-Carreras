import { useState } from "react";
import { Footprints, Settings, AlertTriangle, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Shoe, getShoeStatus } from "@/lib/shoes";
import { ShoesDialog } from "./shoes-dialog";
import { type Session, type Results } from "@/lib/training";

export function ShoesCard({
  shoes,
  onSaveShoes,
  sessions,
  results,
  shoeAssignments,
}: {
  shoes: Shoe[];
  onSaveShoes: (shoes: Shoe[]) => void;
  sessions: Session[];
  results: Results;
  shoeAssignments: Record<string, string>;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);

  // Calculate km per shoe
  const shoeKmMap = new Map<string, number>();
  for (const s of sessions) {
    const res = results[s.id];
    if (!res || !res.completed || res.km <= 0) continue;
    const assignedShoeId = shoeAssignments[s.id];
    if (assignedShoeId) {
      shoeKmMap.set(assignedShoeId, (shoeKmMap.get(assignedShoeId) ?? 0) + res.km);
    } else {
      // Auto-assign logic
      const isTrail = s.type === "TrailRun" || /trail/i.test(`${s.goal} ${s.id}`);
      let targetUsage = "daily";
      if (isTrail) targetUsage = "trail";
      else if (s.km >= 14 || res.km >= 14) targetUsage = "long";

      const matchedShoe =
        shoes.find((sh) => sh.usageType === targetUsage) ??
        shoes.find((sh) => sh.usageType === "daily") ??
        shoes[0];

      if (matchedShoe) {
        shoeKmMap.set(matchedShoe.id, (shoeKmMap.get(matchedShoe.id) ?? 0) + res.km);
      }
    }
  }

  return (
    <>
      <section className="chart-section" data-testid="shoes-section">
        <div className="section-heading">
          <div>
            <h2>Mis Zapatillas</h2>
            <p>Control de desgaste y vida útil por par</p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setDialogOpen(true)}
            className="h-7 gap-1 text-[11px]"
          >
            <Settings className="size-3" />
            Gestionar zapatillas
          </Button>
        </div>

        <div className="mt-4 space-y-3">
          {shoes.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No hay zapatillas configuradas. Haz clic en "Gestionar zapatillas" para añadir tu
              primer par.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {shoes.map((shoe) => {
                const recordedKm = shoeKmMap.get(shoe.id) ?? 0;
                const totalKm = shoe.initialKm + recordedKm;
                const limit = shoe.limitKm || 750;
                const pct = Math.min(100, Math.round((totalKm / limit) * 100));
                const status = getShoeStatus(totalKm, limit);

                return (
                  <div
                    key={shoe.id}
                    className="rounded-md border border-border bg-background/60 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Footprints className="size-4 text-primary" />
                        <span className="font-semibold text-foreground text-xs">{shoe.name}</span>
                      </div>
                      <span
                        className={`rounded border px-2 py-0.5 text-[10px] font-semibold ${status.colorClass}`}
                      >
                        {status.label}
                      </span>
                    </div>

                    <div className="flex items-baseline justify-between text-xs">
                      <span className="text-muted-foreground">
                        {shoe.usageType === "daily" && "Rodajes diarios"}
                        {shoe.usageType === "long" && "Tiradas largas / Competición"}
                        {shoe.usageType === "trail" && "Trail Running"}
                        {shoe.usageType === "manual" && "Secundarias / Manual"}
                      </span>
                      <strong className="text-foreground text-sm font-bold tabular-nums">
                        {totalKm.toFixed(1)}{" "}
                        <small className="text-[10px] font-normal text-muted-foreground">
                          / {limit} km
                        </small>
                      </strong>
                    </div>

                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            status.variant === "danger"
                              ? "var(--destructive)"
                              : status.variant === "warning"
                                ? "#f59e0b"
                                : "var(--primary)",
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <ShoesDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        shoes={shoes}
        onSaveShoes={onSaveShoes}
      />
    </>
  );
}
