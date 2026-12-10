import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HrZonesDialog, hrPositionInZonesBar } from "@/components/hr-zones-dialog";
import { plan, type Results } from "@/lib/training";

describe("hrPositionInZonesBar", () => {
  it("sitúa cada pulsación dentro del tramo correspondiente de Z1 a Z5", () => {
    expect(hrPositionInZonesBar(125)).toBeGreaterThan(0);
    expect(hrPositionInZonesBar(125)).toBeLessThan(20);

    expect(hrPositionInZonesBar(142)).toBeGreaterThan(20);
    expect(hrPositionInZonesBar(142)).toBeLessThan(40);

    expect(hrPositionInZonesBar(151)).toBeGreaterThan(40);
    expect(hrPositionInZonesBar(151)).toBeLessThan(60);

    expect(hrPositionInZonesBar(160)).toBeGreaterThan(60);
    expect(hrPositionInZonesBar(160)).toBeLessThan(80);

    expect(hrPositionInZonesBar(174)).toBeGreaterThan(80);
    expect(hrPositionInZonesBar(174)).toBeLessThan(100);
  });
});

describe("HrZonesDialog", () => {
  it("muestra el desglose por zonas y el marcador visual de la media entre Z1 y Z5", () => {
    const s1 = plan[0];
    const s2 = plan[1];
    if (!s1 || !s2) throw new Error("Plan vacío");

    const results: Results = {
      [s1.id]: {
        km: 8,
        seconds: 2800,
        hr: 146,
        cadence: 170,
        zones: [300, 1800, 500, 200, 0],
        completed: true,
        source: "Garmin",
      },
      [s2.id]: {
        km: 8,
        seconds: 2600,
        hr: 138,
        cadence: 168,
        zones: [400, 1700, 400, 100, 0],
        completed: true,
        source: "Garmin",
      },
    };

    render(
      <HrZonesDialog
        open={true}
        onOpenChange={vi.fn()}
        sessions={[s1, s2]}
        results={results}
        avgHr={142}
        zones={[700, 3500, 900, 300, 0]}
      />,
    );

    expect(screen.getByText("Pulsaciones por zona cardíaca")).toBeInTheDocument();
    expect(screen.getByTestId("hr-average-marker")).toHaveTextContent("142 ppm");
    expect(screen.getByText("Media: 142 ppm · Z2")).toBeInTheDocument();
    expect(screen.getByText("Media actual")).toBeInTheDocument();
    expect(screen.getByText("65%")).toBeInTheDocument();
  });
});
