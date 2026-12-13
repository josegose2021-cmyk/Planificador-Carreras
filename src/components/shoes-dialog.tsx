import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { type Shoe, type ShoeUsageType } from "@/lib/shoes";

export function ShoesDialog({
  open,
  onOpenChange,
  shoes,
  onSaveShoes,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  shoes: Shoe[];
  onSaveShoes: (shoes: Shoe[]) => void;
}) {
  const [list, setList] = useState<Shoe[]>(shoes);
  const [name, setName] = useState("");
  const [initialKm, setInitialKm] = useState("0");
  const [limitKm, setLimitKm] = useState("750");
  const [usageType, setUsageType] = useState<ShoeUsageType>("daily");

  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (open) {
      setList(shoes);
      setDirty(false);
    }
  }, [open, shoes]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const newShoe: Shoe = {
      id: `shoe-${Date.now()}`,
      name: name.trim(),
      initialKm: Math.max(0, Number(initialKm) || 0),
      limitKm: Math.max(100, Number(limitKm) || 750),
      usageType,
    };
    const updated = [...list, newShoe];
    setList(updated);
    setDirty(false);
    onSaveShoes(updated);
    setName("");
    setInitialKm("0");
    setLimitKm("750");
    setUsageType("daily");
  };

  const handleDelete = (id: string) => {
    const updated = list.filter((s) => s.id !== id);
    setList(updated);
    setDirty(false);
    onSaveShoes(updated);
  };

  const handleUpdateField = (id: string, field: keyof Shoe, value: string | number) => {
    const updated = list.map((s) => (s.id === id ? { ...s, [field]: value } : s));
    setList(updated);
    setDirty(true);
  };

  const flushChanges = (nextList = list) => {
    if (!dirty) return;
    setDirty(false);
    onSaveShoes(nextList);
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) flushChanges();
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="max-h-[88vh] max-w-xl overflow-y-auto border-border bg-card p-6 text-foreground">
        <DialogHeader className="space-y-2 text-left">
          <div className="flex flex-wrap items-center gap-2 text-[10px] font-semibold tracking-[1.2px] uppercase">
            <span className="inline-flex items-center gap-1.5 rounded bg-primary/15 px-2 py-0.5 text-primary">
              MIS ZAPATILLAS
            </span>
            <span className="rounded border border-border bg-secondary/50 px-2 py-0.5 text-muted-foreground">
              CONTROL DE DESGASTE
            </span>
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight text-foreground">
            Gestión de zapatillas de running
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Registra tus zapatillas, define su uso predeterminado (rodajes, tiradas largas, trail) y
            controla su kilometraje exacto.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleAdd}
          className="mt-4 space-y-3 rounded-md border border-border bg-background/50 p-4"
        >
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Añadir nuevo par
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <Label className="text-[11px] text-muted-foreground">Nombre / Modelo</Label>
              <Input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Nike Vaporfly 3"
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label className="text-[11px] text-muted-foreground">Uso principal</Label>
              <Select value={usageType} onValueChange={(val) => setUsageType(val as ShoeUsageType)}>
                <SelectTrigger className="mt-1 h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="daily">Rodajes diarios asfalto (&lt;14km)</SelectItem>
                  <SelectItem value="long">Tiradas largas / Competición (&ge;14km)</SelectItem>
                  <SelectItem value="trail">Trail Running</SelectItem>
                  <SelectItem value="manual">Secundarias / Manual</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[11px] text-muted-foreground">Kilómetros iniciales</Label>
              <Input
                type="number"
                min="0"
                value={initialKm}
                onChange={(e) => setInitialKm(e.target.value)}
                className="mt-1 h-8 text-xs"
              />
            </div>
            <div>
              <Label className="text-[11px] text-muted-foreground">Límite de vida útil (km)</Label>
              <Input
                type="number"
                min="100"
                value={limitKm}
                onChange={(e) => setLimitKm(e.target.value)}
                className="mt-1 h-8 text-xs"
              />
            </div>
          </div>
          <div className="pt-1 text-right">
            <Button type="submit" size="sm" className="h-8 gap-1 text-xs">
              <Plus className="size-3.5" />
              Guardar zapatilla
            </Button>
          </div>
        </form>

        <div className="mt-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Tus zapatillas registradas ({list.length})
          </h3>
          {list.length === 0 ? (
            <div className="rounded-md border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              No hay zapatillas registradas todavía. Añade tu primer par arriba.
            </div>
          ) : (
            <div className="space-y-2">
              {list.map((shoe) => (
                <div
                  key={shoe.id}
                  className="rounded-md border border-border bg-background/60 p-3 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold text-foreground text-xs">{shoe.name}</div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDelete(shoe.id)}
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                      title="Eliminar zapatilla"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                    <div>
                      <span className="text-muted-foreground">Uso:</span>{" "}
                      <span className="font-medium">
                        {shoe.usageType === "daily" && "Rodajes diarios"}
                        {shoe.usageType === "long" && "Tiradas largas"}
                        {shoe.usageType === "trail" && "Trail Running"}
                        {shoe.usageType === "manual" && "Manual"}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Límite:</span>{" "}
                      <input
                        type="number"
                        value={shoe.limitKm}
                        onChange={(e) =>
                          handleUpdateField(shoe.id, "limitKm", Number(e.target.value) || 750)
                        }
                        onBlur={() => flushChanges()}
                        className="w-16 rounded border border-border bg-background px-1 py-0.5 text-xs text-foreground"
                      />{" "}
                      km
                    </div>
                    <div>
                      <span className="text-muted-foreground">Km iniciales:</span>{" "}
                      <input
                        type="number"
                        value={shoe.initialKm}
                        onChange={(e) =>
                          handleUpdateField(shoe.id, "initialKm", Number(e.target.value) || 0)
                        }
                        onBlur={() => flushChanges()}
                        className="w-16 rounded border border-border bg-background px-1 py-0.5 text-xs text-foreground"
                      />{" "}
                      km
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
