import { Bell, BellOff, CheckCircle2, Download, Share, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  getPwaInstallState,
  promptPwaInstall,
  subscribePwaInstall,
  type PwaInstallState,
} from "@/lib/pwa";
import {
  getNotificationPermission,
  requestNotificationPermission,
  saveReminderSettings,
  showTestReminder,
  type NotificationPermissionState,
} from "@/lib/session-reminders";
import type { Results, Session } from "@/lib/training";

function usePwaInstallState(): PwaInstallState {
  const [state, setState] = useState<PwaInstallState>({
    available: false,
    installed: false,
    standalone: false,
    ios: false,
  });

  useEffect(() => {
    setState(getPwaInstallState());
    return subscribePwaInstall(setState);
  }, []);

  return state;
}

export function InstallAppButton() {
  const state = usePwaInstallState();
  if (!state.available || state.installed) return null;

  return (
    <Button
      type="button"
      variant="ghost"
      className="config-button"
      data-testid="pwa-install-btn"
      title="Instalar el planificador como aplicación"
      onClick={() => void promptPwaInstall()}
    >
      <Download />
      <span>Instalar app</span>
    </Button>
  );
}

export interface PwaPanelProps {
  remindersEnabled: boolean;
  onRemindersChange: (enabled: boolean) => void;
  sessions: readonly Session[];
  results: Results;
}

export function PwaPanel({
  remindersEnabled,
  onRemindersChange,
  sessions,
  results,
}: PwaPanelProps) {
  const installState = usePwaInstallState();
  const [permission, setPermission] = useState<NotificationPermissionState>("default");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setPermission(getNotificationPermission());
  }, []);

  async function handleInstall() {
    const outcome = await promptPwaInstall();
    if (outcome === "accepted") {
      setMessage("Instalando la app en tu dispositivo…");
    } else if (outcome === "unavailable") {
      setMessage(
        "Tu navegador no ha abierto el diálogo de instalación. Usa su menú («Instalar app» o «Añadir a pantalla de inicio»).",
      );
    }
  }

  async function handleToggleReminders() {
    setBusy(true);
    try {
      if (remindersEnabled) {
        saveReminderSettings({ enabled: false });
        onRemindersChange(false);
        setMessage("Recordatorios desactivados.");
        return;
      }

      const result = await requestNotificationPermission();
      setPermission(result);
      if (result === "granted") {
        saveReminderSettings({ enabled: true });
        onRemindersChange(true);
        setMessage(
          "Recordatorios activados: aviso la víspera a las 20:00 y el mismo día a las 08:00. Se muestran con la app abierta o en segundo plano.",
        );
      } else if (result === "denied") {
        setMessage(
          "El navegador ha bloqueado las notificaciones. Actívalas en los ajustes del sitio y vuelve a intentarlo.",
        );
      } else if (result === "unsupported") {
        setMessage("Este navegador no admite notificaciones.");
      } else {
        setMessage(
          "Necesitamos tu permiso para enviarte avisos. Vuelve a pulsar «Activar avisos» y acepta el permiso.",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleTestReminder() {
    setBusy(true);
    try {
      await showTestReminder(sessions, results);
      setMessage("Aviso de prueba enviado.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "No se pudo enviar el aviso de prueba.");
    } finally {
      setBusy(false);
    }
  }

  const notificationsSupported = permission !== "unsupported";
  const remindersNeedPermission = remindersEnabled && permission !== "granted";

  return (
    <section data-testid="pwa-panel" className="space-y-4 border-t border-border pt-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            <Smartphone className="size-3.5 text-primary" />
            Instalar como app
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Añádela a tu pantalla de inicio para abrirla a pantalla completa y con acceso básico sin
            conexión.
          </p>
        </div>
        <div className="shrink-0">
          {installState.installed ? (
            <span
              data-testid="pwa-installed-status"
              className="inline-flex items-center gap-1 rounded-full border border-primary/40 bg-primary/10 px-2.5 py-1 text-[11px] font-medium text-primary"
            >
              <CheckCircle2 className="size-3" />
              Instalada
            </span>
          ) : installState.available ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="pwa-panel-install-btn"
              onClick={() => void handleInstall()}
            >
              <Download className="size-3.5" />
              Instalar app
            </Button>
          ) : installState.ios ? (
            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
              <Share className="size-3.5" />
              Compartir → Añadir a pantalla de inicio
            </span>
          ) : (
            <span className="text-[11px] text-muted-foreground">
              Menú del navegador → Instalar app
            </span>
          )}
        </div>
      </div>

      <div className="flex items-start justify-between gap-3 border-t border-border/60 pt-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
            {remindersEnabled ? (
              <Bell className="size-3.5 text-primary" />
            ) : (
              <BellOff className="size-3.5 text-muted-foreground" />
            )}
            Recordatorios de sesiones
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Aviso la víspera a las 20:00 y el mismo día a las 08:00. Se lanzan con la app abierta o
            en segundo plano; si la cierras del todo, pueden retrasarse hasta que vuelvas a abrirla.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <Button
            type="button"
            size="sm"
            variant={remindersEnabled ? "outline" : "secondary"}
            data-testid="reminders-toggle"
            disabled={busy || !notificationsSupported}
            onClick={() => void handleToggleReminders()}
          >
            {remindersEnabled ? "Desactivar avisos" : "Activar avisos"}
          </Button>
          {remindersEnabled && permission === "granted" && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 text-[11px]"
              data-testid="reminders-test"
              disabled={busy}
              onClick={() => void handleTestReminder()}
            >
              Probar aviso
            </Button>
          )}
        </div>
      </div>

      {!notificationsSupported && (
        <p data-testid="reminders-unsupported" className="text-[11px] text-muted-foreground">
          Este navegador no admite notificaciones. En iPhone o iPad, instala primero la app en la
          pantalla de inicio para poder recibirlas.
        </p>
      )}

      {remindersNeedPermission && notificationsSupported && (
        <p data-testid="reminders-permission-warning" className="text-[11px] text-amber-300">
          Los avisos están marcados como activos, pero el navegador no tiene concedido el permiso.
          Desactívalos y vuelve a activarlos para concederlo.
        </p>
      )}

      {message && (
        <p
          data-testid="pwa-message"
          role="status"
          className="rounded border border-border/70 bg-secondary/60 px-2.5 py-2 text-[11px] text-foreground"
        >
          {message}
        </p>
      )}
    </section>
  );
}
