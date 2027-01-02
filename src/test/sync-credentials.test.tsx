import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SUB4_PROFILE } from "@/lib/training";
import { Route as IndexRoute } from "@/routes/index";

vi.mock("@/components/firebase-provider", () => ({
  useFirebaseAuth: () => ({
    user: null,
    authReady: true,
    authBusy: false,
    authError: "",
    signInWithGoogle: vi.fn(),
    signOutUser: vi.fn(),
    clearAuthError: vi.fn(),
  }),
}));

describe("Sincronización con Garmin sin credenciales", () => {
  beforeEach(() => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
    localStorage.setItem("sub4-profile", JSON.stringify(DEFAULT_SUB4_PROFILE));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("no abre Configuración si faltan Athlete ID o API Key y avisa del requisito", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const Dashboard = IndexRoute.options.component!;
    render(<Dashboard />);

    fireEvent.click(screen.getByRole("button", { name: /Sincronizar con Garmin/i }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(
        /Athlete ID y tu API Key de Intervals\.icu/i,
      );
    });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Configuración y Perfil")).not.toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("usa las credenciales guardadas en el navegador si el estado aún no las tiene", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify([]), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const Dashboard = IndexRoute.options.component!;
    render(<Dashboard />);

    // Simulamos credenciales que ya estaban en localStorage cuando el estado aún no las refleja.
    localStorage.setItem("sub4-athlete", "i12345");
    localStorage.setItem("sub4-key", "secret-key");

    fireEvent.click(screen.getByRole("button", { name: /Sincronizar con Garmin/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/athlete/i12345/activities");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe(
      `Basic ${btoa("API_KEY:secret-key")}`,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent(/sincronizadas con Garmin/i);
    });
  });
});
