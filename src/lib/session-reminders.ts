import { addDays, type Results, type Session } from "@/lib/training";

export const REMINDERS_STORAGE_KEY = "sub4-reminders";
export const REMINDERS_SENT_STORAGE_KEY = "sub4-reminders-sent";

const MORNING_START_MINUTES = 8 * 60;
const EVENING_START_MINUTES = 20 * 60;
const SENT_RETENTION_MS = 21 * 24 * 60 * 60 * 1000;

export interface ReminderSettings {
  enabled: boolean;
}

export interface DueSessionReminder {
  key: string;
  title: string;
  body: string;
  url: string;
}

export type NotificationPermissionState = "granted" | "denied" | "default" | "unsupported";

type SentReminderMap = Record<string, number>;

function defaultSettings(): ReminderSettings {
  return { enabled: false };
}

export function loadReminderSettings(): ReminderSettings {
  if (typeof window === "undefined") return defaultSettings();
  try {
    const raw = window.localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return defaultSettings();
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const enabled = (parsed as { enabled?: unknown }).enabled;
      if (typeof enabled === "boolean") return { enabled };
    }
  } catch {
    // JSON dañado o almacenamiento no disponible: volvemos a la configuración por defecto.
  }
  return defaultSettings();
}

export function saveReminderSettings(settings: ReminderSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Sin almacenamiento disponible: la preferencia durará solo esta sesión.
  }
}

export function localDateString(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function loadSentMap(nowMs: number): SentReminderMap {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(REMINDERS_SENT_STORAGE_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const result: SentReminderMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (
        typeof value === "number" &&
        Number.isFinite(value) &&
        nowMs - value < SENT_RETENTION_MS
      ) {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

function saveSentMap(map: SentReminderMap): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(REMINDERS_SENT_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Sin almacenamiento: en el peor caso se repite un aviso.
  }
}

function formatKm(km: number): string {
  return km.toLocaleString("es", { maximumFractionDigits: 2 });
}

export function describeReminderSession(session: Session): string {
  const goal = session.goal.trim();
  return goal
    ? `${session.type} · ${formatKm(session.km)} km — ${goal}`
    : `${session.type} · ${formatKm(session.km)} km`;
}

export function formatReminderDate(date: string): string {
  const parsed = new Date(`${date}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("es", { weekday: "short", day: "numeric", month: "short" });
}

/**
 * Devuelve los avisos que tocan ahora mismo según la hora local:
 * - a partir de las 08:00 (hasta las 20:00), aviso de las sesiones de hoy;
 * - a partir de las 20:00, aviso de las sesiones de mañana.
 * Las sesiones ya completadas no generan aviso.
 */
export function getDueSessionReminders(
  sessions: readonly Session[],
  results: Results,
  now: Date,
): DueSessionReminder[] {
  const today = localDateString(now);
  const tomorrow = addDays(today, 1);
  const minutes = now.getHours() * 60 + now.getMinutes();
  const pendingOn = (date: string) =>
    sessions
      .filter((session) => session.date === date && !results[session.id]?.completed)
      .sort((a, b) => a.id.localeCompare(b.id));

  const due: DueSessionReminder[] = [];

  if (minutes >= MORNING_START_MINUTES && minutes < EVENING_START_MINUTES) {
    const todays = pendingOn(today);
    if (todays.length > 0) {
      due.push({
        key: `morning:${today}`,
        title:
          todays.length === 1
            ? "Hoy tienes sesión de entrenamiento"
            : `Hoy tienes ${todays.length} sesiones de entrenamiento`,
        body: todays.map(describeReminderSession).join(" · "),
        url: "./",
      });
    }
  }

  if (minutes >= EVENING_START_MINUTES) {
    const tomorrows = pendingOn(tomorrow);
    if (tomorrows.length > 0) {
      due.push({
        key: `evening:${tomorrow}`,
        title:
          tomorrows.length === 1
            ? "Mañana tienes sesión de entrenamiento"
            : `Mañana tienes ${tomorrows.length} sesiones de entrenamiento`,
        body: `${formatReminderDate(tomorrow)}: ${tomorrows
          .map(describeReminderSession)
          .join(" · ")}`,
        url: "./",
      });
    }
  }

  return due;
}

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

function notificationIconUrl(): string {
  return `${import.meta.env.BASE_URL || "/"}icons/icon-192.png`;
}

export async function showReminderNotification(reminder: DueSessionReminder): Promise<void> {
  if (typeof window === "undefined" || !("Notification" in window)) {
    throw new Error("Este navegador no admite notificaciones.");
  }
  if (Notification.permission !== "granted") {
    throw new Error("Los avisos no están permitidos en el navegador.");
  }
  const icon = notificationIconUrl();
  const options: NotificationOptions = {
    body: reminder.body,
    icon,
    badge: icon,
    tag: reminder.key,
    data: { url: reminder.url },
  };

  if (typeof navigator !== "undefined" && "serviceWorker" in navigator) {
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (registration && typeof registration.showNotification === "function") {
        await registration.showNotification(reminder.title, options);
        return;
      }
    } catch {
      // Si el service worker falla, probamos con la notificación directa.
    }
  }

  const notification = new Notification(reminder.title, options);
  notification.onclick = () => {
    window.focus();
    notification.close();
  };
}

export async function dispatchSessionReminders(
  sessions: readonly Session[],
  results: Results,
  now: Date = new Date(),
): Promise<string[]> {
  if (!loadReminderSettings().enabled) return [];
  if (getNotificationPermission() !== "granted") return [];

  const due = getDueSessionReminders(sessions, results, now);
  if (due.length === 0) return [];

  const sent = loadSentMap(now.getTime());
  const pending = due.filter((reminder) => sent[reminder.key] === undefined);
  const delivered: string[] = [];

  for (const reminder of pending) {
    try {
      await showReminderNotification(reminder);
      sent[reminder.key] = now.getTime();
      delivered.push(reminder.key);
    } catch (error) {
      console.warn("No se pudo mostrar el recordatorio de sesión:", error);
    }
  }

  if (delivered.length > 0) saveSentMap(sent);
  return delivered;
}

export async function showTestReminder(
  sessions: readonly Session[],
  results: Results,
  now: Date = new Date(),
): Promise<void> {
  const today = localDateString(now);
  const next = [...sessions]
    .filter((session) => session.date >= today && !results[session.id]?.completed)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const body = next
    ? `Así se verá un aviso: ${formatReminderDate(next.date)} · ${describeReminderSession(next)}`
    : "Los recordatorios de sesiones están activos.";
  await showReminderNotification({
    key: `test:${now.getTime()}`,
    title: "Planificador de carreras · Recordatorios activos",
    body,
    url: "./",
  });
}
