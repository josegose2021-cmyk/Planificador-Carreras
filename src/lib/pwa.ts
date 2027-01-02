export interface PwaInstallState {
  /** El navegador ha lanzado beforeinstallprompt y se puede abrir el diálogo nativo. */
  available: boolean;
  /** La app ya está instalada o abierta en modo aplicación. */
  installed: boolean;
  standalone: boolean;
  ios: boolean;
}

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: readonly string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt: () => Promise<void>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedThisSession = false;
let listening = false;
const installListeners = new Set<(state: PwaInstallState) => void>();

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (
      typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches
    ) {
      return true;
    }
  } catch {
    // matchMedia no disponible: seguimos con la comprobación de iOS.
  }
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true;
}

export function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent ?? "";
  const ios = /iphone|ipad|ipod/i.test(ua);
  // iPadOS 13+ se presenta como Mac con pantalla táctil.
  return ios || (/Macintosh/i.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

export function getPwaInstallState(): PwaInstallState {
  const standalone = isStandalone();
  return {
    available: deferredPrompt !== null,
    installed: installedThisSession || standalone,
    standalone,
    ios: isIosDevice(),
  };
}

function notifyInstallListeners(): void {
  const state = getPwaInstallState();
  for (const listener of installListeners) listener(state);
}

function handleBeforeInstallPrompt(event: Event): void {
  event.preventDefault();
  deferredPrompt = event as BeforeInstallPromptEvent;
  notifyInstallListeners();
}

function handleAppInstalled(): void {
  installedThisSession = true;
  deferredPrompt = null;
  notifyInstallListeners();
}

export function ensureInstallPromptListener(): void {
  if (listening || typeof window === "undefined") return;
  listening = true;
  window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
  window.addEventListener("appinstalled", handleAppInstalled);
}

export function subscribePwaInstall(listener: (state: PwaInstallState) => void): () => void {
  ensureInstallPromptListener();
  installListeners.add(listener);
  return () => {
    installListeners.delete(listener);
  };
}

export async function promptPwaInstall(): Promise<"accepted" | "dismissed" | "unavailable"> {
  ensureInstallPromptListener();
  const event = deferredPrompt;
  if (!event) return "unavailable";
  // El evento solo se puede usar una vez; el navegador lo volverá a emitir si procede.
  deferredPrompt = null;
  try {
    await event.prompt();
    const choice = await event.userChoice;
    notifyInstallListeners();
    return choice.outcome;
  } catch {
    notifyInstallListeners();
    return "dismissed";
  }
}

export async function registerServiceWorker(
  options: { force?: boolean } = {},
): Promise<ServiceWorkerRegistration | null> {
  if (
    typeof window === "undefined" ||
    typeof navigator === "undefined" ||
    !("serviceWorker" in navigator)
  ) {
    return null;
  }
  if (!import.meta.env.PROD && !options.force) return null;
  try {
    const base = import.meta.env.BASE_URL || "/";
    const swUrl = `${base}sw.js`.replace(/([^:]\/)\/+/g, "$1");
    return await navigator.serviceWorker.register(swUrl, { scope: base });
  } catch (error) {
    console.warn("No se pudo registrar el service worker:", error);
    return null;
  }
}
