import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  SEASONAL_PHOTOS,
  SeasonalAmbientOverlay,
  SeasonalBannerPhoto,
  SeasonalDetailsItem,
} from "@/components/seasonal-banner";
import { DEFAULT_SUB4_PROFILE, resolveSeasonalTheme } from "@/lib/training";
import { Route } from "@/routes/index";

describe("Banner estacional (4 estaciones + Navidad) y detalles temporales", () => {
  beforeEach(() => {
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["2026-12-20", "christmas", "Navidad"],
    ["2026-12-25", "christmas", "Navidad"],
    ["2027-01-06", "christmas", "Navidad"],
    ["2027-01-07", "winter", "Invierno"],
    ["2027-02-15", "winter", "Invierno"],
    ["2027-03-19", "winter", "Invierno"],
    ["2027-03-20", "spring", "Primavera"],
    ["2027-05-01", "spring", "Primavera"],
    ["2027-06-20", "spring", "Primavera"],
    ["2027-06-21", "summer", "Verano"],
    ["2027-08-10", "summer", "Verano"],
    ["2027-09-21", "summer", "Verano"],
    ["2027-09-22", "autumn", "Otoño"],
    ["2027-11-12", "autumn", "Otoño"],
    ["2026-12-19", "autumn", "Otoño"],
  ])("clasifica %s en %s (%s)", (date, expectedKey, expectedLabel) => {
    const theme = resolveSeasonalTheme(date);
    expect(theme.key).toBe(expectedKey);
    expect(theme.label).toBe(expectedLabel);
    expect(SEASONAL_PHOTOS[theme.key]).toBeTruthy();
  });

  it("dispone de 5 fotografías distintas para Navidad y las 4 estaciones", () => {
    const values = Object.values(SEASONAL_PHOTOS);
    expect(values).toHaveLength(5);
    expect(new Set(values).size).toBe(5);
  });

  it("renderiza foto, detalle temporal y etiqueta acorde a cada época del año", () => {
    for (const date of ["2026-12-25", "2027-02-10", "2027-04-25", "2027-07-15", "2027-10-18"]) {
      const season = resolveSeasonalTheme(date);
      const { unmount } = render(
        <div>
          <SeasonalBannerPhoto season={season} />
          <SeasonalAmbientOverlay season={season.key} />
          <SeasonalDetailsItem season={season} />
        </div>,
      );
      const img = screen.getByTestId("seasonal-banner-img") as HTMLImageElement;
      expect(img.getAttribute("src")).toBe(SEASONAL_PHOTOS[season.key]);
      expect(img.alt).toBe(season.alt);
      expect(screen.getByTestId("seasonal-ambient-layer")).toHaveClass(
        `seasonal-ambient-${season.key}`,
      );
      expect(screen.getByTestId("hero-season-tag")).toHaveTextContent(season.label);
      unmount();
    }
  });

  it("muestra automáticamente la foto y detalle de Navidad en el dashboard el 21 de diciembre", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
    localStorage.setItem("sub4-profile", JSON.stringify(DEFAULT_SUB4_PROFILE));

    const Dashboard = Route.options.component;
    if (!Dashboard) throw new Error("Missing dashboard component");

    render(<Dashboard />);

    const banner = document.getElementById("summary");
    expect(banner?.getAttribute("data-season")).toBe("christmas");
    expect(screen.getByTestId("hero-season-tag")).toHaveTextContent("Navidad");
    expect(screen.getByTestId("seasonal-banner-img")).toHaveAttribute(
      "src",
      SEASONAL_PHOTOS.christmas,
    );
  });
});
