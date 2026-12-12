import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TrainingCharts } from "@/components/training-charts";
import { plan, type Results } from "@/lib/training";

vi.mock("recharts", async () => {
  const React = await import("react");
  return {
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => (
      <div data-testid="responsive-container">{children}</div>
    ),
    BarChart: ({
      data,
      onClick,
      children,
    }: {
      data?: Array<{ week: number; name: string }>;
      onClick?: (state: {
        activeLabel?: string;
        activePayload?: Array<{ payload: { week: number } }>;
      }) => void;
      children: React.ReactNode;
    }) => (
      <div data-testid="bar-chart">
        {data?.map((entry) => (
          <button
            key={entry.name}
            type="button"
            onClick={() =>
              onClick?.({
                activeLabel: entry.name,
                activePayload: [{ payload: { week: entry.week } }],
              })
            }
          >
            {entry.name}
          </button>
        ))}
        {children}
      </div>
    ),
    Bar: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
    Cell: () => null,
    XAxis: () => null,
    YAxis: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    LineChart: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
    Line: () => null,
    ReferenceLine: () => null,
    ReferenceArea: () => null,
  };
});

describe("TrainingCharts semana clicable", () => {
  it("cambia la semana seleccionada al pulsar una semana en El camino a los 42,195 km", () => {
    const handleSelectWeek = vi.fn();
    const results: Results = {
      "w1-s1": {
        km: 8,
        seconds: 2600,
        hr: 145,
        cadence: 174,
        zones: [0, 1800, 800, 0, 0],
        completed: true,
        source: "Garmin",
      },
    };

    render(
      <TrainingCharts
        results={results}
        selected={1}
        onSelectWeek={handleSelectWeek}
        sessions={plan}
        totalWeeks={21}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "S12" }));
    expect(handleSelectWeek).toHaveBeenCalledWith(12);
  });
});
