import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SUB4_PROFILE,
  computeHrZoneBounds,
  plan,
  zone,
  type Results,
  type RunnerProfile,
} from "@/lib/training";
import { Route } from "@/routes/index";

describe("Cambio de umbral LTHR en configuración", () => {
  const originalFetch = globalThis.fetch;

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
    localStorage.setItem("sub4-athlete", "i12345");
    localStorage.setItem("sub4-key", "secret-key");
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    vi.restoreAllMocks();
  });

  it("permite cambiar el umbral en configuración sin alterar entrenos ya cargados y lo aplica a los siguientes y próximos", async () => {
    // w1-s1 ya cargado previamente con 150 ppm (bajo LTHR 166 es Z3, bajo LTHR 180 sería Z2)
    localStorage.setItem(
      "sub4-results",
      JSON.stringify({
        "w1-s1": {
          km: 8.1,
          seconds: 2600,
          hr: 150,
          cadence: 174,
          zones: [200, 1400, 1000, 0, 0],
          completed: true,
          source: "Garmin",
        },
      }),
    );

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify([
          {
            id: "act-1",
            type: "Run",
            start_date_local: plan[0]!.date,
            distance: 9900,
            moving_time: 3100,
            average_heartrate: 160,
            average_cadence: 88,
          },
          {
            id: "act-2",
            type: "Run",
            start_date_local: plan[1]!.date,
            distance: 10000,
            moving_time: 3200,
            average_heartrate: 150,
            average_cadence: 87,
          },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    const s1Button = screen.getAllByRole("button", { name: /^S1$/ })[0];
    if (!s1Button) throw new Error("Missing S1 week button");
    fireEvent.click(s1Button);

    // Antes del cambio, w1-s1 (150 ppm) está en Z3 respecto a 166 ppm
    expect(zone(150, 166)).toBe(3);
    expect(zone(150, 180)).toBe(2);
    const card1Before = screen.getByText("Series Z4").closest("article")!;
    expect(card1Before.querySelector(".zone-text-3")).toBeTruthy();

    // Abrir Configuración y Perfil y cambiar el umbral a 180 ppm
    fireEvent.click(screen.getByRole("button", { name: /^Configuración$/i }));
    const thresholdInput = screen.getByLabelText(/Umbral LTHR \(ppm\)/i) as HTMLInputElement;
    expect(thresholdInput.value).toBe("166");

    fireEvent.change(thresholdInput, { target: { value: "180" } });
    fireEvent.click(
      within(thresholdInput.closest("form")!).getByRole("button", { name: /Guardar/i }),
    );

    const savedProfile = JSON.parse(localStorage.getItem("sub4-profile") ?? "{}") as RunnerProfile;
    expect(savedProfile.thresholdHr).toBe(180);

    // Los entrenos ya cargados reciben el sello del umbral previo (166) y conservan su clasificación Z3
    const storedAfterChange = JSON.parse(localStorage.getItem("sub4-results") ?? "{}") as Results;
    expect(storedAfterChange["w1-s1"]?.thresholdHr).toBe(166);
    expect(storedAfterChange["w1-s1"]?.km).toBe(8.1);

    const card1AfterChange = screen.getByText("Series Z4").closest("article")!;
    expect(card1AfterChange.querySelector(".zone-text-3")).toBeTruthy();

    // Las próximas sesiones planificadas sin cargar usan el nuevo umbral 180 ppm
    const bounds180 = computeHrZoneBounds(180);
    const w1s2Preview = screen.getByTestId("session-plan-preview-w1-s2");
    expect(w1s2Preview).toHaveTextContent(`${bounds180.z3Min}–${bounds180.z3Max} ppm`);
    const w1s3Preview = screen.getByTestId("session-plan-preview-w1-s3");
    expect(w1s3Preview).toHaveTextContent(`${bounds180.z2Min}–${bounds180.z2Max} ppm`);

    // Cerrar Configuración y sincronizar de nuevo: w1-s1 permanece inalterado (8.1 km, 150 ppm, LTHR 166), mientras w1-s2 carga con LTHR 180 (Z2 para 150 ppm)
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.click(screen.getByRole("button", { name: /Sincronizar con Garmin/i }));

    await waitFor(() => {
      const syncedResults = JSON.parse(localStorage.getItem("sub4-results") ?? "{}") as Results;
      expect(syncedResults["w1-s2"]?.completed).toBe(true);
      expect(syncedResults["w1-s2"]?.thresholdHr).toBe(180);
      expect(syncedResults["w1-s1"]?.km).toBe(8.1);
      expect(syncedResults["w1-s1"]?.hr).toBe(150);
      expect(syncedResults["w1-s1"]?.thresholdHr).toBe(166);
    });

    const card2AfterSync = screen.getByText(/Tempo/i).closest("article")!;
    expect(card2AfterSync.querySelector(".zone-text-2")).toBeTruthy();
  }, 15000);
});
