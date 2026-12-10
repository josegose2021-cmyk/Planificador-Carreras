import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { MilestonesDialog, resolveMilestoneEntries } from "@/components/milestones-dialog";
import { milestones, plan, type Results } from "@/lib/training";

describe("resolveMilestoneEntries", () => {
  it("vincula cada hito con su semana y sesión correspondiente", () => {
    const entries = resolveMilestoneEntries("2026-12-06", plan, {});
    expect(entries).toHaveLength(milestones.length);
    expect(entries[0]?.name).toBe("Trail de Cercedilla");
    expect(entries[0]?.isCurrent).toBe(true);
    expect(entries[0]?.week).toBe(2);
    expect(entries[3]?.name).toBe("La tirada más larga");
    expect(entries[3]?.session?.km).toBe(32);
    expect(entries[5]?.name).toBe("Maratón de Madrid");
    expect(entries[5]?.session?.km).toBe(42.2);
  });
});

describe("MilestonesDialog", () => {
  it("despliega todos los hitos y permite abrir el detalle específico de cada uno", () => {
    const longest = plan.find((s) => s.date === "2027-03-06");
    if (!longest) throw new Error("Falta la tirada más larga");

    const results: Results = {
      [longest.id]: {
        km: 32.2,
        seconds: 11200,
        hr: 147,
        cadence: 172,
        zones: [500, 8200, 2000, 500, 0],
        completed: true,
        source: "Garmin",
      },
    };
    const onInspectSession = vi.fn();
    const onGoToWeek = vi.fn();

    render(
      <MilestonesDialog
        open={true}
        onOpenChange={vi.fn()}
        today="2026-12-06"
        sessions={plan}
        results={results}
        activityDetails={{}}
        onInspectSession={onInspectSession}
        onGoToWeek={onGoToWeek}
      />,
    );

    for (const m of milestones) {
      expect(screen.getByText(m.name)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByRole("button", { name: /La tirada más larga/i }));
    expect(screen.getByText(/PICO MÁXIMO/)).toBeInTheDocument();
    expect(screen.getByText("32,2 km")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Detalle completo" }));
    expect(onInspectSession).toHaveBeenCalledWith(longest, results[longest.id]);
  });
});
