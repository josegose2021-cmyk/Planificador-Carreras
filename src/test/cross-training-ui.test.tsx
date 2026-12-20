import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CrossTrainingSection } from "@/components/cross-training";
import { mergeCrossTraining, type Activity } from "@/lib/training";

const week1Gym: Activity = {
  id: "w1-gym",
  start_date_local: "2026-12-01T18:00:00",
  type: "WeightTraining",
  moving_time: 3600,
};

const week1Bike: Activity = {
  id: "w1-bike",
  start_date_local: "2026-12-05T09:00:00",
  type: "Ride",
  moving_time: 5400,
  distance: 32500,
};

const week2Bike: Activity = {
  id: "w2-bike",
  start_date_local: "2026-12-08T09:00:00",
  type: "Ride",
  moving_time: 3600,
  distance: 20000,
};

describe("Resumen semanal de CrossTrainingSection", () => {
  it("actualiza el resumen debajo del encabezado entre semana concreta y todas las semanas", () => {
    const extras = mergeCrossTraining([], [week1Gym, week1Bike, week2Bike]);

    render(<CrossTrainingSection extras={extras} today="2026-12-03" onSave={vi.fn()} />);

    const values = () =>
      Array.from(document.querySelectorAll(".cross-summary dd")).map((el) => el.textContent);

    // Semana 1 (actual según today): 1 gimnasio, 1 bici (32,5 km), 0 otros, 02:30:00
    expect(values()).toEqual(["1sesión", "1sesión · 32,5 km", "0sesiones", "02:30:00"]);
    expect(screen.getByText("Bicicleta")).toBeInTheDocument();
    expect(screen.getByText("Otros entrenamientos")).toBeInTheDocument();

    // Cambiar a Todas las semanas: 1 gimnasio, 2 bicis (52,5 km), 0 otros, 03:30:00
    fireEvent.click(screen.getByRole("button", { name: "Todas las semanas" }));
    expect(values()).toEqual(["1sesión", "2sesiones · 52,5 km", "0sesiones", "03:30:00"]);
    expect(screen.getByText("Bicicleta acumulada")).toBeInTheDocument();

    // Cambiar a Semana 2: 0 gimnasio, 1 bici (20 km), 0 otros, 01:00:00
    fireEvent.click(screen.getByRole("button", { name: "S2" }));
    expect(values()).toEqual(["0sesiones", "1sesión · 20 km", "0sesiones", "01:00:00"]);
    expect(screen.getByText("Bicicleta")).toBeInTheDocument();
  });

  it("muestra la hora de inicio junto a la fecha cuando existe detalle", () => {
    const extras = mergeCrossTraining([], [week1Gym]);

    render(
      <CrossTrainingSection
        extras={extras}
        today="2026-12-03"
        onSave={vi.fn()}
        activityDetails={{
          "cross-w1-gym": {
            activityId: "w1-gym",
            name: "Fuerza",
            startTime: "18:00",
            deviceName: "Garmin",
            distanceKm: 0,
            movingSeconds: 3600,
            elapsedSeconds: 3600,
            avgHr: 0,
            maxHr: 0,
            avgCadence: 0,
            maxCadence: 0,
            elevationGain: 0,
            elevationLoss: 0,
            calories: 0,
            trainingLoad: 0,
            intensity: 0,
            trimp: 0,
            zones: [],
            splits: [],
            intervals: [],
            route: [],
          },
        }}
      />,
    );

    expect(screen.getByText(/18:00/)).toBeInTheDocument();
  });

  it("permite añadir un entrenamiento extra de categoría 'Otros' con nombre personalizado", () => {
    const handleSave = vi.fn();
    render(<CrossTrainingSection extras={[]} today="2026-12-03" onSave={handleSave} />);

    // Click on "Añadir extra manual"
    fireEvent.click(screen.getByRole("button", { name: /añadir extra manual/i }));

    // Select category "Otro"
    fireEvent.click(screen.getByRole("button", { name: "Otro" }));

    // Input custom name and duration
    const nameInput = screen.getByPlaceholderText(/pádel, natación/i);
    expect(nameInput).toBeInTheDocument();
    fireEvent.change(nameInput, { target: { value: "Pádel" } });

    const timeInput = screen.getByPlaceholderText("HH:MM:SS");
    fireEvent.change(timeInput, { target: { value: "01:30:00" } });

    // Submit form
    fireEvent.click(screen.getByRole("button", { name: /guardar extra/i }));

    expect(handleSave).toHaveBeenCalledTimes(1);
    const saved = handleSave.mock.calls[0][0];
    expect(saved.category).toBe("other");
    expect(saved.type).toBe("Pádel");
    expect(saved.seconds).toBe(5400);
  });

  it("muestra el contador de Otros entrenamientos a 0 si está vacío y lo suma cuando hay sesiones", () => {
    const { rerender } = render(
      <CrossTrainingSection extras={[]} today="2026-12-03" onSave={vi.fn()} />,
    );

    const getValues = () =>
      Array.from(document.querySelectorAll(".cross-summary dd")).map((el) => el.textContent);

    expect(screen.getByText("Otros entrenamientos")).toBeInTheDocument();
    expect(getValues()).toEqual(["0sesiones", "0sesiones · 0 km", "0sesiones", "00:00:00"]);

    rerender(
      <CrossTrainingSection
        extras={[
          {
            id: "other-1",
            date: "2026-12-03",
            category: "other",
            type: "Pádel",
            seconds: 3600,
            km: 0,
            hr: 132,
            calories: 400,
            source: "manual",
          },
        ]}
        today="2026-12-03"
        onSave={vi.fn()}
      />,
    );

    expect(getValues()).toEqual(["0sesiones", "0sesiones · 0 km", "1sesión", "01:00:00"]);
    expect(screen.getByText("Pádel")).toBeInTheDocument();
  });

  it("muestra inmediatamente en Entrenamiento Cruzado y Extras un registro manual hecho antes del inicio futuro del plan", () => {
    const futureSessions = [
      {
        id: "w1-1",
        week: 1,
        date: "2027-01-05",
        type: "Carrera Suave" as const,
        km: 8,
        goal: "Base",
        gels: 0,
      },
      {
        id: "w2-1",
        week: 2,
        date: "2027-01-12",
        type: "Carrera Suave" as const,
        km: 10,
        goal: "Base",
        gels: 0,
      },
    ];

    let savedExtras: import("@/lib/training").CrossTraining[] = [];
    const { rerender } = render(
      <CrossTrainingSection
        extras={savedExtras}
        today="2026-12-13"
        startDate="2027-01-04"
        totalWeeks={2}
        sessions={futureSessions}
        onSave={(extra) => {
          savedExtras = [...savedExtras, extra];
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /añadir extra manual/i }));
    fireEvent.click(screen.getByRole("button", { name: "Otro" }));
    fireEvent.change(screen.getByPlaceholderText(/pádel, natación/i), {
      target: { value: "Natación" },
    });
    fireEvent.change(screen.getByPlaceholderText("HH:MM:SS"), {
      target: { value: "00:45:00" },
    });
    fireEvent.click(screen.getByRole("button", { name: /guardar extra/i }));

    rerender(
      <CrossTrainingSection
        extras={savedExtras}
        today="2026-12-13"
        startDate="2027-01-04"
        totalWeeks={2}
        sessions={futureSessions}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByText("Las 2 semanas · Extras")).toBeInTheDocument();
    expect(screen.getByText("Natación")).toBeInTheDocument();
    const values = Array.from(document.querySelectorAll(".cross-summary dd")).map(
      (el) => el.textContent,
    );
    expect(values).toEqual(["0sesiones", "0sesiones · 0 km", "1sesión", "00:45:00"]);
  });

  it("cambia de semana y limpia filtros incompatibles al guardar manualmente otro tipo de extra", () => {
    const planSessions = [
      {
        id: "w1-1",
        week: 1,
        date: "2026-12-01",
        type: "Carrera Suave" as const,
        km: 8,
        goal: "Base",
        gels: 0,
      },
      {
        id: "w2-1",
        week: 2,
        date: "2026-12-09",
        type: "Carrera Suave" as const,
        km: 10,
        goal: "Base",
        gels: 0,
      },
    ];

    let savedExtras: import("@/lib/training").CrossTraining[] = [];
    const { rerender } = render(
      <CrossTrainingSection
        extras={savedExtras}
        today="2026-12-03"
        startDate="2026-11-30"
        totalWeeks={2}
        sessions={planSessions}
        onSave={(extra) => {
          savedExtras = [...savedExtras, extra];
        }}
      />,
    );

    // Filter to Gimnasio while on Semana 1
    fireEvent.click(screen.getByRole("button", { name: "Gimnasio" }));

    // Add a manual Bici session in Semana 2
    fireEvent.click(screen.getByRole("button", { name: /añadir extra manual/i }));
    fireEvent.click(screen.getByRole("button", { name: "Bici" }));
    fireEvent.change(screen.getByLabelText("Fecha"), {
      target: { value: "2026-12-09" },
    });
    fireEvent.change(screen.getByPlaceholderText("HH:MM:SS"), {
      target: { value: "01:15:00" },
    });
    fireEvent.change(screen.getByLabelText("Distancia (km)"), {
      target: { value: "30" },
    });
    fireEvent.click(screen.getByRole("button", { name: /guardar extra/i }));

    rerender(
      <CrossTrainingSection
        extras={savedExtras}
        today="2026-12-03"
        startDate="2026-11-30"
        totalWeeks={2}
        sessions={planSessions}
        onSave={vi.fn()}
      />,
    );

    expect(screen.getByText("Semana 2 · Extras")).toBeInTheDocument();
    expect(screen.getByText("Ciclismo")).toBeInTheDocument();
    const values = Array.from(document.querySelectorAll(".cross-summary dd")).map(
      (el) => el.textContent,
    );
    expect(values).toEqual(["0sesiones", "1sesión · 30 km", "0sesiones", "01:15:00"]);
  });

  it("guarda observaciones en entrenamiento cruzado y conserva origen Garmin si solo se editan observaciones", () => {
    const handleSave = vi.fn();
    const garminExtras = mergeCrossTraining([], [week1Gym]);

    const { rerender } = render(
      <CrossTrainingSection extras={[]} today="2026-12-03" onSave={handleSave} />,
    );

    fireEvent.click(screen.getByRole("button", { name: /añadir extra manual/i }));
    fireEvent.change(screen.getByPlaceholderText("HH:MM:SS"), {
      target: { value: "00:50:00" },
    });
    fireEvent.change(screen.getByLabelText(/Observaciones \(para Coach IA\)/i), {
      target: { value: "Trabajo de core y tobillo sin molestias" },
    });
    fireEvent.click(screen.getByRole("button", { name: /guardar extra/i }));

    expect(handleSave).toHaveBeenCalledTimes(1);
    expect(handleSave.mock.calls[0]?.[0]).toMatchObject({
      source: "manual",
      notes: "Trabajo de core y tobillo sin molestias",
    });

    handleSave.mockReset();
    rerender(<CrossTrainingSection extras={garminExtras} today="2026-12-03" onSave={handleSave} />);
    fireEvent.click(screen.getByRole("button", { name: /editar extra/i }));
    fireEvent.change(screen.getByLabelText(/Observaciones \(para Coach IA\)/i), {
      target: { value: "Sensación de fatiga media en cuádriceps" },
    });
    fireEvent.click(screen.getByRole("button", { name: /guardar extra/i }));

    expect(handleSave).toHaveBeenCalledTimes(1);
    expect(handleSave.mock.calls[0]?.[0]).toMatchObject({
      id: "cross-w1-gym",
      source: "Garmin",
      notes: "Sensación de fatiga media en cuádriceps",
    });
  });

  it("permite editar una actividad de bici de Garmin que tenía más de 2 decimales sin error de validación", () => {
    const handleSave = vi.fn();
    render(
      <CrossTrainingSection
        extras={[
          {
            id: "cross-legacy-bike",
            date: "2026-12-05",
            category: "bike",
            type: "Ride",
            seconds: 5400,
            km: 32.5438,
            hr: 134.6,
            calories: 420.4,
            source: "Garmin",
          },
        ]}
        today="2026-12-03"
        onSave={handleSave}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /editar extra/i }));
    const kmInput = screen.getByLabelText("Distancia (km)") as HTMLInputElement;
    const form = kmInput.closest("form")!;
    expect(kmInput.value).toBe("32.54");
    expect(form.checkValidity()).toBe(true);

    fireEvent.change(screen.getByLabelText(/Observaciones \(para Coach IA\)/i), {
      target: { value: "Rodaje suave sin viento" },
    });
    fireEvent.click(screen.getByRole("button", { name: /guardar extra/i }));

    expect(handleSave).toHaveBeenCalledTimes(1);
    expect(handleSave.mock.calls[0]?.[0]).toMatchObject({
      id: "cross-legacy-bike",
      km: 32.54,
      hr: 135,
      calories: 420,
      source: "Garmin",
      notes: "Rodaje suave sin viento",
    });
  });
});
