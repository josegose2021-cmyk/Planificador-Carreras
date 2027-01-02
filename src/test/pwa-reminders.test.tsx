import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { InstallAppButton, PwaPanel } from "@/components/pwa-panel";
import { registerServiceWorker } from "@/lib/pwa";
import {
  REMINDERS_SENT_STORAGE_KEY,
  REMINDERS_STORAGE_KEY,
  dispatchSessionReminders,
  getDueSessionReminders,
  loadReminderSettings,
  localDateString,
} from "@/lib/session-reminders";
import type { Results, Session } from "@/lib/training";

class MockNotification {
  static permission: NotificationPermission = "default";
  static requestPermission = vi.fn(async () => MockNotification.permission);
  static instances: MockNotification[] = [];
  title: string;
  options: NotificationOptions | undefined;
  onclick: (() => void) | null = null;
  close = vi.fn();

  constructor(title: string, options?: NotificationOptions) {
    this.title = title;
    this.options = options;
    MockNotification.instances.push(this);
  }

  static reset(permission: NotificationPermission = "default") {
    MockNotification.permission = permission;
    MockNotification.instances = [];
    MockNotification.requestPermission.mockReset();
    MockNotification.requestPermission.mockImplementation(async () => MockNotification.permission);
  }
}

function session(partial: Partial<Session> & { id: string; date: string }): Session {
  return {
    week: 6,
    type: "Carrera Suave",
    km: 8,
    goal: "Rodaje suave en Z2",
    gels: 0,
    ...partial,
  };
}

const todaySession = session({ id: "today", date: "2027-01-05", km: 10, type: "Carrera Grupo" });
const tomorrowSession = session({
  id: "tomorrow",
  date: "2027-01-06",
  km: 12,
  type: "Tirada Larga",
});
const completedToday = session({ id: "done", date: "2027-01-05", km: 6 });

describe("PWA y recordatorios de sesiones", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    MockNotification.reset("default");
    vi.stubGlobal("Notification", MockNotification);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("calcula los avisos de hoy a partir de las 08:00 y los de mañana a partir de las 20:00", () => {
    const results: Results = {
      done: {
        km: 6,
        seconds: 2000,
        hr: 140,
        cadence: 170,
        zones: [0, 0, 0, 0, 0],
        completed: true,
        source: "Garmin",
      },
    };
    const sessions = [todaySession, completedToday, tomorrowSession];

    expect(getDueSessionReminders(sessions, results, new Date("2027-01-05T07:59:00"))).toEqual([]);

    const morning = getDueSessionReminders(sessions, results, new Date("2027-01-05T08:00:00"));
    expect(morning).toHaveLength(1);
    expect(morning[0]).toMatchObject({
      key: "morning:2027-01-05",
      title: "Hoy tienes sesión de entrenamiento",
    });
    expect(morning[0]?.body).toContain("Carrera Grupo · 10 km");
    expect(morning[0]?.body).not.toContain("6 km");

    const afternoon = getDueSessionReminders(sessions, results, new Date("2027-01-05T19:59:00"));
    expect(afternoon.map((r) => r.key)).toEqual(["morning:2027-01-05"]);

    const evening = getDueSessionReminders(sessions, results, new Date("2027-01-05T20:00:00"));
    expect(evening).toHaveLength(1);
    expect(evening[0]).toMatchObject({
      key: "evening:2027-01-06",
      title: "Mañana tienes sesión de entrenamiento",
    });
    expect(evening[0]?.body).toContain("Tirada Larga · 12 km");

    // Si mañana ya está completada, no hay aviso de víspera.
    const allDone = { ...results, tomorrow: { ...results["done"]!, completed: true } };
    expect(getDueSessionReminders(sessions, allDone, new Date("2027-01-05T21:00:00"))).toEqual([]);
  });

  it("envía cada aviso una sola vez al día y respeta la configuración", async () => {
    const sessions = [todaySession, tomorrowSession];
    const now = new Date("2027-01-05T09:00:00");

    // Desactivado por defecto: no envía nada.
    expect(await dispatchSessionReminders(sessions, {}, now)).toEqual([]);
    expect(MockNotification.instances).toHaveLength(0);

    localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify({ enabled: true }));
    MockNotification.permission = "denied";
    expect(await dispatchSessionReminders(sessions, {}, now)).toEqual([]);
    expect(MockNotification.instances).toHaveLength(0);

    MockNotification.permission = "granted";
    expect(await dispatchSessionReminders(sessions, {}, now)).toEqual(["morning:2027-01-05"]);
    expect(MockNotification.instances).toHaveLength(1);
    expect(MockNotification.instances[0]?.title).toBe("Hoy tienes sesión de entrenamiento");
    expect(localStorage.getItem(REMINDERS_SENT_STORAGE_KEY)).toContain("morning:2027-01-05");

    // Segunda ejecución el mismo día: no duplica.
    expect(await dispatchSessionReminders(sessions, {}, new Date("2027-01-05T09:05:00"))).toEqual(
      [],
    );
    expect(MockNotification.instances).toHaveLength(1);

    // Por la noche sí llega el aviso de mañana.
    expect(await dispatchSessionReminders(sessions, {}, new Date("2027-01-05T20:10:00"))).toEqual([
      "evening:2027-01-06",
    ]);
    expect(MockNotification.instances).toHaveLength(2);
  });

  it("registra el service worker en el ámbito de la app", async () => {
    const register = vi.fn().mockResolvedValue({ scope: "/" });
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: { register },
    });
    const registration = await registerServiceWorker({ force: true });
    expect(registration).toEqual({ scope: "/" });
    expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
    // Restauramos para no afectar a otras pruebas.
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("activa, prueba y desactiva los recordatorios desde el panel", async () => {
    MockNotification.permission = "default";
    MockNotification.requestPermission.mockImplementation(async () => {
      MockNotification.permission = "granted";
      return "granted";
    });
    const onChange = vi.fn();

    const { rerender } = render(
      <PwaPanel
        remindersEnabled={false}
        onRemindersChange={onChange}
        sessions={[todaySession]}
        results={{}}
      />,
    );

    expect(screen.getByTestId("pwa-panel")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("reminders-toggle"));

    await waitFor(() => expect(onChange).toHaveBeenCalledWith(true));
    expect(MockNotification.requestPermission).toHaveBeenCalledTimes(1);
    expect(loadReminderSettings().enabled).toBe(true);
    expect(screen.getByTestId("pwa-message")).toHaveTextContent(/Recordatorios activados/i);

    rerender(
      <PwaPanel
        remindersEnabled
        onRemindersChange={onChange}
        sessions={[todaySession]}
        results={{}}
      />,
    );

    fireEvent.click(screen.getByTestId("reminders-test"));
    await waitFor(() =>
      expect(screen.getByTestId("pwa-message")).toHaveTextContent(/prueba enviado/i),
    );
    expect(MockNotification.instances).toHaveLength(1);
    expect(MockNotification.instances[0]?.title).toContain("Recordatorios activos");
    expect(MockNotification.instances[0]?.options?.body).toContain("Carrera Grupo");

    fireEvent.click(screen.getByTestId("reminders-toggle"));
    await waitFor(() => expect(onChange).toHaveBeenCalledWith(false));
    expect(loadReminderSettings().enabled).toBe(false);
    expect(screen.getByTestId("pwa-message")).toHaveTextContent(/Recordatorios desactivados/i);
  });

  it("explica cuando el navegador bloquea las notificaciones", async () => {
    MockNotification.permission = "default";
    MockNotification.requestPermission.mockResolvedValue("denied");
    const onChange = vi.fn();
    render(
      <PwaPanel remindersEnabled={false} onRemindersChange={onChange} sessions={[]} results={{}} />,
    );
    fireEvent.click(screen.getByTestId("reminders-toggle"));
    await waitFor(() =>
      expect(screen.getByTestId("pwa-message")).toHaveTextContent(/bloqueado las notificaciones/i),
    );
    expect(onChange).not.toHaveBeenCalled();
    expect(loadReminderSettings().enabled).toBe(false);
  });

  it("muestra el botón de instalar cuando el navegador lo permite", async () => {
    let resolveChoice: ((value: { outcome: "accepted"; platform: string }) => void) | undefined;
    const userChoice = new Promise<{ outcome: "accepted"; platform: string }>((resolve) => {
      resolveChoice = resolve;
    });
    const prompt = vi.fn().mockResolvedValue(undefined);
    const event = new Event("beforeinstallprompt");
    Object.assign(event, { prompt, userChoice });

    render(
      <div>
        <InstallAppButton />
        <PwaPanel
          remindersEnabled={false}
          onRemindersChange={() => {}}
          sessions={[]}
          results={{}}
        />
      </div>,
    );
    expect(screen.queryByTestId("pwa-install-btn")).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(event);
    });

    expect(await screen.findByTestId("pwa-install-btn")).toBeInTheDocument();
    expect(screen.getByTestId("pwa-panel-install-btn")).toBeInTheDocument();

    fireEvent.click(screen.getByTestId("pwa-panel-install-btn"));
    expect(prompt).toHaveBeenCalledTimes(1);
    resolveChoice?.({ outcome: "accepted", platform: "web" });
    await waitFor(() =>
      expect(screen.getByTestId("pwa-message")).toHaveTextContent(/Instalando la app/i),
    );
    expect(screen.queryByTestId("pwa-panel-install-btn")).not.toBeInTheDocument();
  });

  it("formatea la fecha local sin desplazamientos de zona horaria", () => {
    expect(localDateString(new Date(2027, 0, 5, 23, 30))).toBe("2027-01-05");
    expect(localDateString(new Date(2027, 0, 6, 0, 5))).toBe("2027-01-06");
  });
});
