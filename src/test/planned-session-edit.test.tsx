import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_SUB4_PROFILE, type SessionPlanOverrides } from "@/lib/training";
import { Route } from "@/routes/index";

describe("Edición de sesiones planificadas sin registrar", () => {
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

  it("permite abrir una sesión planificada sin registrar, modificar sus datos y restaurar el original", () => {
    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    const s1Button = screen.getAllByRole("button", { name: /^S1$/ })[0];
    if (!s1Button) throw new Error("Missing S1 week button");
    fireEvent.click(s1Button);
    const preview = screen.getByTestId("session-plan-preview-w1-s1");
    fireEvent.click(preview);

    expect(screen.getByText("Editar sesión planificada")).toBeInTheDocument();

    const kmInput = screen.getByLabelText("Km objetivo") as HTMLInputElement;
    const gelsInput = screen.getByLabelText("Geles previstos") as HTMLInputElement;
    const goalInput = screen.getByLabelText(
      "Objetivo / descripción del entrenamiento",
    ) as HTMLTextAreaElement;

    fireEvent.change(kmInput, { target: { value: "12" } });
    fireEvent.change(gelsInput, { target: { value: "2" } });
    fireEvent.change(goalInput, { target: { value: "Series progresivas personalizadas" } });
    fireEvent.click(screen.getByRole("button", { name: "Carrera Suave" }));

    expect(screen.getByTestId("planned-session-live-preview")).toHaveTextContent("2 geles");

    fireEvent.click(screen.getByRole("button", { name: /Guardar cambios/i }));

    const updatedPreview = screen.getByTestId("session-plan-preview-w1-s1");
    expect(updatedPreview).toHaveTextContent("— km");
    expect(updatedPreview).toHaveTextContent("Objetivo 12 km");
    expect(updatedPreview).toHaveTextContent("Series progresivas personalizadas");
    expect(screen.getByText(/Construyendo la base · 46 km/i)).toBeInTheDocument();

    const storedOverrides = JSON.parse(
      localStorage.getItem("sub4-plan-overrides") ?? "{}",
    ) as SessionPlanOverrides;
    expect(storedOverrides["w1-s1"]).toEqual({
      km: 12,
      goal: "Series progresivas personalizadas",
      gels: 2,
    });

    // Reabre la sesión y restaura los valores originales del plan
    fireEvent.click(updatedPreview);
    fireEvent.click(screen.getByRole("button", { name: /Restaurar original/i }));

    const restoredPreview = screen.getByTestId("session-plan-preview-w1-s1");
    expect(restoredPreview).toHaveTextContent("— km");
    expect(restoredPreview).toHaveTextContent("Objetivo 8 km");
    expect(restoredPreview).toHaveTextContent("Series Z4");

    const clearedOverrides = JSON.parse(
      localStorage.getItem("sub4-plan-overrides") ?? "{}",
    ) as SessionPlanOverrides;
    expect(clearedOverrides["w1-s1"]).toBeUndefined();
  }, 15000);

  it("muestra Trail Cercedilla con +510 m y sin la caja genérica solo en la cuenta de José", () => {
    localStorage.setItem("sub4-jose-plan", "1");
    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    const s2Button = screen.getAllByRole("button", { name: /^S2$/ })[0];
    if (!s2Button) throw new Error("Missing S2 week button");
    fireEvent.click(s2Button);

    const preview = screen.getByTestId("session-plan-preview-w2-s4");
    expect(preview).toHaveTextContent("Trail Cercedilla");
    expect(preview).toHaveTextContent("Desnivel: +510 m");
    expect(preview).not.toHaveTextContent("Zona objetivo");
    expect(preview).not.toHaveTextContent("Duración aprox.");
    expect(preview).not.toHaveTextContent("Ritmo previsto");
    expect(preview).not.toHaveTextContent("Hidratación");
    expect(preview).not.toHaveTextContent("Objetivo 20 km");
  });

  it("permite editar una carrera importada con más de 2 decimales sin error de validación y conserva origen Garmin si solo cambian observaciones", () => {
    localStorage.setItem(
      "sub4-results",
      JSON.stringify({
        "w1-s1": {
          km: 10.2345,
          seconds: 3120,
          hr: 145.4,
          cadence: 174.2,
          zones: [65, 1200, 0, 0, 0],
          completed: true,
          source: "Garmin",
        },
      }),
    );

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    const s1Button = screen.getAllByRole("button", { name: /^S1$/ })[0];
    if (!s1Button) throw new Error("Missing S1 week button");
    fireEvent.click(s1Button);

    const editButtons = screen.getAllByRole("button", { name: /Editar/i });
    fireEvent.click(editButtons[0]!);

    const kmInput = screen.getByLabelText("Km reales") as HTMLInputElement;
    const form = kmInput.closest("form")!;
    expect(kmInput.value).toBe("10.23");
    expect(form.checkValidity()).toBe(true);

    fireEvent.change(screen.getByLabelText(/Observaciones \(para Coach IA\)/i), {
      target: { value: "Buen ritmo y respiración cómoda" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Guardar sesión/i }));

    const stored = JSON.parse(localStorage.getItem("sub4-results") ?? "{}") as Record<
      string,
      { km: number; hr: number; cadence: number; source: string; notes?: string }
    >;
    expect(stored["w1-s1"]).toMatchObject({
      km: 10.23,
      hr: 145,
      cadence: 174,
      source: "Garmin",
      notes: "Buen ritmo y respiración cómoda",
    });
  }, 15000);

  it("permite asignar y modificar zapatillas al editar por primera vez una carrera sin haberlas cambiado en el calendario", () => {
    if (!Element.prototype.hasPointerCapture) {
      Element.prototype.hasPointerCapture = () => false;
    }
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }

    localStorage.setItem(
      "sub4-shoes",
      JSON.stringify([
        { id: "shoe-1", name: "Clifton 10_2026", initialKm: 0, limitKm: 750, usageType: "daily" },
        { id: "shoe-2", name: "Trabuco 12", initialKm: 0, limitKm: 750, usageType: "trail" },
      ]),
    );
    localStorage.setItem("sub4-shoe-assignments", JSON.stringify({}));
    localStorage.setItem(
      "sub4-results",
      JSON.stringify({
        "w1-s1": {
          km: 8.15,
          seconds: 2500,
          hr: 148,
          cadence: 176,
          zones: [0, 1200, 1300, 0, 0],
          completed: true,
          source: "Garmin",
        },
      }),
    );

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    const s1Button = screen.getAllByRole("button", { name: /^S1$/ })[0];
    if (!s1Button) throw new Error("Missing S1 week button");
    fireEvent.click(s1Button);

    const editButtons = screen.getAllByRole("button", { name: /Editar/i });
    fireEvent.click(editButtons[0]!);

    const shoeTrigger = screen.getByRole("combobox", { name: "Zapatilla" });
    expect(shoeTrigger).toHaveTextContent("Sin zapatilla");
    fireEvent.click(shoeTrigger);

    const option = screen.getByRole("option", { name: "Clifton 10_2026" });
    fireEvent.click(option);

    fireEvent.click(screen.getByRole("button", { name: /Guardar sesión/i }));

    const storedAssignments = JSON.parse(
      localStorage.getItem("sub4-shoe-assignments") ?? "{}",
    ) as Record<string, string>;
    expect(storedAssignments["w1-s1"]).toBe("shoe-1");

    const storedResults = JSON.parse(localStorage.getItem("sub4-results") ?? "{}") as Record<
      string,
      { source: string }
    >;
    expect(storedResults["w1-s1"]?.source).toBe("Garmin");
  }, 15000);

  it("muestra y permite cambiar la zapatilla resuelta en joseMode tanto al editar como en el detalle por primera vez", () => {
    if (!Element.prototype.hasPointerCapture) {
      Element.prototype.hasPointerCapture = () => false;
    }
    if (!Element.prototype.scrollIntoView) {
      Element.prototype.scrollIntoView = () => {};
    }

    localStorage.setItem("sub4-jose-plan", "1");
    localStorage.setItem(
      "sub4-shoes",
      JSON.stringify([
        { id: "hoka-25", name: "Hoka 2025", initialKm: 0, limitKm: 750, usageType: "daily" },
        { id: "hoka-26", name: "Hoka 2026", initialKm: 0, limitKm: 750, usageType: "daily" },
      ]),
    );
    localStorage.setItem("sub4-shoe-assignments", JSON.stringify({}));
    localStorage.setItem(
      "sub4-results",
      JSON.stringify({
        "w1-s1": {
          km: 8.1,
          seconds: 2500,
          hr: 148,
          cadence: 176,
          zones: [0, 1200, 1300, 0, 0],
          completed: true,
          source: "Garmin",
        },
      }),
    );

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    const s1Button = screen.getAllByRole("button", { name: /^S1$/ })[0];
    if (!s1Button) throw new Error("Missing S1 week button");
    fireEvent.click(s1Button);

    // Abrir detalle de la sesión completada y comprobar que muestra Hoka 2025 en vez de "Sin asignar"
    fireEvent.click(screen.getByText(/Series Z4/i));
    const detailSelect = screen.getByRole("combobox", { name: "Zapatilla" }) as HTMLSelectElement;
    expect(detailSelect.value).toBe("hoka-25");

    // Cambiar directamente en el detalle
    fireEvent.change(detailSelect, { target: { value: "hoka-26" } });
    expect(
      (JSON.parse(localStorage.getItem("sub4-shoe-assignments") ?? "{}") as Record<string, string>)[
        "w1-s1"
      ],
    ).toBe("hoka-26");
  }, 15000);
});
