import {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";
import {
  auth,
  googleProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from "@/lib/firebase";
import { Button } from "@/components/ui/button";

interface FirebaseContextValue {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const FirebaseContext = createContext<FirebaseContextValue>({
  user: null,
  authReady: false,
  authBusy: false,
  authError: "",
  signInWithGoogle: async () => {},
  signOutUser: async () => {},
  clearAuthError: () => {},
});

export function FirebaseProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthBusy(true);
    setAuthError("");
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const message =
        error instanceof Error && error.message.includes("popup-closed-by-user")
          ? "Inicio de sesión cancelado."
          : "No se pudo iniciar sesión con Google. Revisa si tu navegador bloqueó la ventana emergente.";
      setAuthError(message);
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthBusy(true);
    setAuthError("");
    try {
      await signOut(auth);
    } catch {
      setAuthError("No se pudo cerrar la sesión.");
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(""), []);

  const value = useMemo<FirebaseContextValue>(
    () => ({
      user,
      authReady,
      authBusy,
      authError,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
    }),
    [user, authReady, authBusy, authError, signInWithGoogle, signOutUser, clearAuthError],
  );

  return <FirebaseContext.Provider value={value}>{children}</FirebaseContext.Provider>;
}

export function useFirebaseAuth() {
  return useContext(FirebaseContext);
}

interface BoundaryState {
  error: Error | null;
}

export class FirebaseErrorBoundary extends Component<{ children: ReactNode }, BoundaryState> {
  override state: BoundaryState = { error: null };

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("FirebaseErrorBoundary caught error:", error, info);
  }

  override render() {
    if (!this.state.error) return this.props.children;
    const message = this.state.error.message ?? "";
    const isQuota = message.includes("Quota exceeded") || message.includes("resource-exhausted");
    const isChunkError =
      message.includes("Failed to fetch dynamically imported module") ||
      message.includes("Importing a module script failed") ||
      message.includes("Loading chunk");
    const isFirebaseError =
      isQuota ||
      message.includes("Firestore") ||
      message.includes("operationType") ||
      message.includes("permission-denied") ||
      message.includes("firebase") ||
      message.includes("auth/");

    const title = isQuota
      ? "Cuota diaria de Firestore alcanzada"
      : isChunkError
        ? "Error al cargar la aplicación"
        : isFirebaseError
          ? "Error al sincronizar con la nube"
          : "No se pudo mostrar esta vista";

    const description = isQuota
      ? "Se ha alcanzado el límite diario gratuito de operaciones en la nube (se restablece a medianoche hora del Pacífico)."
      : isChunkError
        ? "No se pudo descargar uno de los módulos de la página. Recarga la vista para recuperar la última versión."
        : isFirebaseError
          ? "Ocurrió un problema de permisos o conexión al guardar tus datos. Tus cambios locales siguen protegidos."
          : "Ocurrió un error inesperado en la interfaz. Puedes reintentar o recargar la página; tus datos locales siguen guardados.";

    return (
      <div className="flex min-h-screen items-center justify-center bg-background px-4">
        <div className="max-w-md rounded-lg border border-border bg-card p-6 text-center">
          <h1 className="text-lg font-semibold text-foreground">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{description}</p>
          <div className="mt-5 flex justify-center gap-2">
            {!isChunkError && (
              <Button variant="outline" onClick={() => this.setState({ error: null })}>
                Reintentar
              </Button>
            )}
            <Button onClick={() => window.location.reload()}>Recargar página</Button>
          </div>
        </div>
      </div>
    );
  }
}
