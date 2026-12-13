import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { ActivityCalendar } from "@/components/activity-calendar";
import { type Session, type Results, type CrossTraining } from "@/lib/training";
import { type Shoe } from "@/lib/shoes";

const mockSessions: Session[] = [
  {
    id: "session-1",
    week: 1,
    day: "M",
    date: "2026-12-05",
    km: 10,
    goal: "Rodaje aeróbico 10k",
    type: "Run",
    gels: 0,
  },
  {
    id: "session-2",
    week: 1,
    day: "D",
    date: "2026-12-06",
    km: 15,
    goal: "Trail montaña 15k",
    type: "TrailRun",
    gels: 1,
  },
];

const mockResults: Results = {
  "session-1": {
    completed: true,
    km: 10.2,
    seconds: 3100,
    hr: 142,
    cadence: 172,
    zones: [0, 2000, 1100, 0, 0],
    source: "Garmin",
  },
  "session-2": {
    completed: true,
    km: 15.5,
    seconds: 5600,
    hr: 152,
    cadence: 168,
    zones: [0, 1000, 3600, 1000, 0],
    source: "Garmin",
  },
};

const mockCrossTraining: CrossTraining[] = [
  {
    id: "cross-bike-1",
    date: "2026-12-05",
    category: "bike",
    type: "Ride",
    seconds: 5400,
    km: 45,
    hr: 125,
    calories: 700,
    source: "Garmin",
  },
  {
    id: "cross-gym-1",
    date: "2026-12-07",
    category: "gym",
    type: "WeightTraining",
    seconds: 3600,
    km: 0,
    hr: 110,
    calories: 350,
    source: "Garmin",
  },
];

const mockShoes: Shoe[] = [
  { id: "shoe-1", name: "Nike Pegasus 40", initialKm: 0, limitKm: 750, usageType: "daily" },
  { id: "shoe-2", name: "Asics Metaspeed Sky", initialKm: 0, limitKm: 500, usageType: "long" },
];

describe("ActivityCalendar", () => {
  it("renderiza el calendario mensual, los 4 resúmenes y navega entre meses", () => {
    render(
      <ActivityCalendar
        sessions={mockSessions}
        results={mockResults}
        crossTraining={mockCrossTraining}
        activityDetails={{}}
        garminRunTypes={{}}
        shoes={mockShoes}
        shoeAssignments={{}}
        onAssignShoe={vi.fn()}
        today="2026-12-05"
      />,
    );

    expect(screen.getByText("Calendario de Actividad")).toBeInTheDocument();
    expect(screen.getByText("Carrera (Asfalto + Trail)")).toBeInTheDocument();
    expect(screen.getAllByText(/ciclismo/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/fuerza/i).length).toBeGreaterThan(0);
    expect(screen.getByText("Días activos")).toBeInTheDocument();

    expect(screen.getByRole("button", { name: /mes anterior/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /mes actual/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /mes siguiente/i })).toBeInTheDocument();
  });

  it("muestra etiquetas diferenciadas por deporte y detalles al hacer clic en un día", () => {
    const handleAssignShoe = vi.fn();
    render(
      <ActivityCalendar
        sessions={mockSessions}
        results={mockResults}
        crossTraining={mockCrossTraining}
        activityDetails={{}}
        garminRunTypes={{}}
        shoes={mockShoes}
        shoeAssignments={{ "session-1": "shoe-1" }}
        onAssignShoe={handleAssignShoe}
        today="2026-12-05"
      />,
    );

    // Day 5 has running (10.2 km) and bike (45 km)
    expect(screen.getByText("10.2 km")).toBeInTheDocument();
    expect(screen.getByText("45 km")).toBeInTheDocument();

    // Day 6 has trail (15.5 km)
    expect(screen.getByText("15.5 km")).toBeInTheDocument();

    // Day 7 has gym (60 min)
    expect(screen.getByText("60 min")).toBeInTheDocument();

    // Click on Day 5
    const day5Buttons = screen
      .getAllByRole("button")
      .filter((btn) => btn.textContent?.includes("5"));
    fireEvent.click(day5Buttons[0]);

    // Detail panel displays day information and comparison
    expect(screen.getByText(/detalle del día seleccionado/i)).toBeInTheDocument();
    expect(screen.getAllByText(/carrera en asfalto/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/ciclismo/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText("Nike Pegasus 40").length).toBeGreaterThan(0);
  });

  it("muestra la hora de inicio y aplica las zapatillas de joseMode por defecto", () => {
    const joseShoes: Shoe[] = [
      { id: "hoka-25", name: "Hoka 2025", initialKm: 0, limitKm: 750, usageType: "daily" },
      { id: "hoka-26", name: "Hoka 2026", initialKm: 0, limitKm: 750, usageType: "daily" },
      { id: "trabuco", name: "Trabuco", initialKm: 0, limitKm: 750, usageType: "trail" },
    ];
    const monSession: Session[] = [
      {
        id: "w1-s1",
        week: 1,
        date: "2026-11-30",
        km: 8,
        goal: "Series Z4",
        type: "Carrera Grupo",
        gels: 0,
      },
    ];
    const monResults: Results = {
      "w1-s1": {
        completed: true,
        km: 8.1,
        seconds: 2500,
        hr: 148,
        cadence: 176,
        zones: [0, 1200, 1300, 0, 0],
        source: "Garmin",
      },
    };

    render(
      <ActivityCalendar
        sessions={monSession}
        results={monResults}
        crossTraining={[]}
        activityDetails={{
          "w1-s1": {
            activityId: "123",
            name: "Series lunes",
            startTime: "19:35",
            deviceName: "Garmin",
            distanceKm: 8.1,
            movingSeconds: 2500,
            elapsedSeconds: 2550,
            avgHr: 148,
            maxHr: 168,
            avgCadence: 176,
            maxCadence: 188,
            elevationGain: 25,
            elevationLoss: 25,
            calories: 510,
            trainingLoad: 72,
            intensity: 85,
            trimp: 78,
            zones: [0, 1200, 1300, 0, 0],
            splits: [],
            intervals: [],
            route: [],
          },
        }}
        garminRunTypes={{}}
        shoes={joseShoes}
        shoeAssignments={{}}
        onAssignShoe={vi.fn()}
        today="2026-11-30"
        joseMode
      />,
    );

    expect(screen.getByText("19:35")).toBeInTheDocument();
    expect(screen.getAllByText("Hoka 2025").length).toBeGreaterThan(0);
  });

  it("muestra el campo de zapatilla inicialmente vacío ('Sin zapatilla') cuando no está asignada", () => {
    const regularShoes: Shoe[] = [
      { id: "shoe-1", name: "Clifton 10_2026", initialKm: 0, limitKm: 750, usageType: "daily" },
    ];
    const session: Session[] = [
      {
        id: "w1-s1",
        week: 1,
        date: "2026-11-30",
        km: 8,
        goal: "Rodaje",
        type: "Carrera Grupo",
        gels: 0,
      },
    ];
    const results: Results = {
      "w1-s1": {
        completed: true,
        km: 8,
        seconds: 2400,
        hr: 140,
        cadence: 170,
        zones: [0, 1200, 1200, 0, 0],
        source: "Garmin",
      },
    };

    render(
      <ActivityCalendar
        sessions={session}
        results={results}
        crossTraining={[]}
        activityDetails={{}}
        garminRunTypes={{}}
        shoes={regularShoes}
        shoeAssignments={{}}
        onAssignShoe={vi.fn()}
        today="2026-11-30"
      />,
    );

    // Selected day is today (2026-11-30) by default, showing the running activity
    expect(screen.getByText("Sin zapatilla")).toBeInTheDocument();
  });

  it("calcula la constancia mensual según los días transcurridos hasta hoy en el mes actual, mes completo en pasados y sin iniciar en futuros", () => {
    const decCross: CrossTraining[] = [
      {
        id: "c-1",
        date: "2026-12-01",
        category: "gym",
        type: "Strength",
        seconds: 3600,
        km: 0,
        hr: 120,
        calories: 300,
        source: "manual",
      },
      {
        id: "c-2",
        date: "2026-12-05",
        category: "bike",
        type: "Ride",
        seconds: 3600,
        km: 25,
        hr: 130,
        calories: 400,
        source: "manual",
      },
      {
        id: "c-3",
        date: "2026-12-10",
        category: "other",
        type: "Pádel",
        seconds: 3600,
        km: 0,
        hr: 135,
        calories: 450,
        source: "manual",
      },
      {
        id: "c-nov",
        date: "2026-11-20",
        category: "gym",
        type: "Strength",
        seconds: 3600,
        km: 0,
        hr: 120,
        calories: 300,
        source: "manual",
      },
    ];

    render(
      <ActivityCalendar
        sessions={[]}
        results={{}}
        crossTraining={decCross}
        activityDetails={{}}
        garminRunTypes={{}}
        shoes={[]}
        shoeAssignments={{}}
        onAssignShoe={vi.fn()}
        today="2026-12-10"
      />,
    );

    // Mes actual (diciembre, día 10): 3 días activos / 10 días = 30%
    expect(screen.getByText(/\/ 10 días/)).toBeInTheDocument();
    expect(screen.getByText("30% constancia mensual (hasta hoy, día 10)")).toBeInTheDocument();

    // Mes pasado (noviembre, 30 días): 1 día activo / 30 días = 3%
    fireEvent.click(screen.getByRole("button", { name: /mes anterior/i }));
    expect(screen.getByText(/\/ 30 días/)).toBeInTheDocument();
    expect(screen.getByText("3% constancia mensual")).toBeInTheDocument();

    // Mes futuro (enero 2027, sin iniciar)
    fireEvent.click(screen.getByRole("button", { name: /mes actual/i }));
    fireEvent.click(screen.getByRole("button", { name: /mes siguiente/i }));
    expect(screen.getByText(/\/ 31 días/)).toBeInTheDocument();
    expect(screen.getByText("Mes aún no iniciado")).toBeInTheDocument();
  });
});
