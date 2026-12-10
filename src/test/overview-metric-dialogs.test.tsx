import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AccumulatedKmDialog } from "@/components/km-accumulated-dialog";
import { CurrentWeekDialog } from "@/components/current-week-dialog";
import { plan, type CrossTraining, type Results } from "@/lib/training";

describe("AccumulatedKmDialog", () => {
  it("muestra bloques, barras de las 21 semanas y permite saltar a una semana concreta", () => {
    const s1 = plan[0];
    if (!s1) throw new Error("Plan vacío");

    const results: Results = {
      [s1.id]: {
        km: 8.5,
        seconds: 2900,
        hr: 144,
        cadence: 172,
        zones: [200, 2400, 300, 0, 0],
        completed: true,
        source: "Garmin",
      },
    };
    const onGoToWeek = vi.fn();
    const onOpenChange = vi.fn();

    render(
      <AccumulatedKmDialog
        open={true}
        onOpenChange={onOpenChange}
        actualWeek={1}
        sessions={plan}
        results={results}
        onGoToWeek={onGoToWeek}
      />,
    );

    expect(screen.getByText("Progreso total de la preparación")).toBeInTheDocument();
    expect(screen.getByText("Progreso global del plan")).toBeInTheDocument();
    expect(screen.getByText(/1\.?095,2 km totales/)).toBeInTheDocument();
    expect(screen.getByText("0,8%")).toBeInTheDocument();
    expect(screen.getByText("Base aeróbica")).toBeInTheDocument();
    expect(screen.getByText("Construcción y Pico")).toBeInTheDocument();
    expect(screen.getByText("Tapering y Maratón")).toBeInTheDocument();

    const week14Button = screen.getByRole("button", { name: /Semana 14:/i });
    fireEvent.mouseEnter(week14Button);
    expect(screen.getByTestId("week-bar-readout")).toHaveTextContent("Semana 14");
    expect(screen.getByTestId("week-bar-readout")).toHaveTextContent("Conseguidos: 0 km");
    expect(screen.getByTestId("week-bar-readout")).toHaveTextContent("Objetivo: 67 km");

    fireEvent.click(week14Button);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onGoToWeek).toHaveBeenCalledWith(14);
  });
});

describe("CurrentWeekDialog", () => {
  it("muestra el detalle semanal, sesiones completadas/pendientes y entrenamiento cruzado", () => {
    const s1 = plan[0];
    const s2 = plan[1];
    if (!s1 || !s2) throw new Error("Plan vacío");

    const results: Results = {
      [s1.id]: {
        km: 8,
        seconds: 2880,
        hr: 145,
        cadence: 175,
        zones: [200, 2680, 0, 0, 0],
        completed: true,
        source: "Garmin",
      },
    };
    const crossTrainings: CrossTraining[] = [
      {
        id: "cross-g1",
        date: "2026-12-01",
        category: "gym",
        type: "Fuerza tren inferior",
        seconds: 3600,
        km: 0,
        hr: 118,
        calories: 320,
        source: "manual",
      },
    ];
    const onInspectSession = vi.fn();
    const onEditSession = vi.fn();
    const onGoToWeek = vi.fn();

    render(
      <CurrentWeekDialog
        open={true}
        onOpenChange={vi.fn()}
        today="2026-12-03"
        actualWeek={1}
        sessions={plan}
        results={results}
        crossTrainings={crossTrainings}
        onInspectSession={onInspectSession}
        onEditSession={onEditSession}
        onGoToWeek={onGoToWeek}
      />,
    );

    expect(screen.getByText("Resumen y sesiones de esta semana")).toBeInTheDocument();
    expect(screen.getByText("SEMANA 1 DE 21")).toBeInTheDocument();
    expect(screen.getByText("Series Z4")).toBeInTheDocument();
    expect(screen.getByText("Fuerza tren inferior")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Detalle" }));
    expect(onInspectSession).toHaveBeenCalledWith(s1, results[s1.id]);

    const registerButtons = screen.getAllByRole("button", { name: "Registrar" });
    if (registerButtons[0]) {
      fireEvent.click(registerButtons[0]);
    }
    expect(onEditSession).toHaveBeenCalledWith(s2);
  });
});
