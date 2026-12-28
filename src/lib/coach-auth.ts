import { auth } from "@/lib/firebase";

/**
 * Devuelve el ID token de Firebase del usuario con sesión iniciada para autenticar
 * las llamadas al Coach IA. Devuelve null si no hay sesión activa.
 */
export async function getCoachIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken();
}
