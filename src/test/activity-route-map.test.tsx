import { render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ActivityDetailDialog, type DetailTarget } from "@/components/activity-detail-dialog";
import type { ActivityDetail } from "@/lib/training";

const mockMapInstance = {
  fitBounds: vi.fn().mockReturnThis(),
  invalidateSize: vi.fn().mockReturnThis(),
  remove: vi.fn(),
};
const mockPolylineInstance = {
  addTo: vi.fn().mockReturnThis(),
  getBounds: vi.fn(() => ({ isValid: () => true })),
};
const mockCircleInstance = {
  bindTooltip: vi.fn().mockReturnThis(),
  addTo: vi.fn().mockReturnThis(),
};
const mockTileLayer = {
  addTo: vi.fn().mockReturnThis(),
};

vi.mock("leaflet", () => {
  const api = {
    map: vi.fn(() => mockMapInstance),
    tileLayer: vi.fn(() => mockTileLayer),
    polyline: vi.fn(() => mockPolylineInstance),
    circleMarker: vi.fn(() => mockCircleInstance),
  };
  return {
    default: api,
    ...api,
  };
});

function makeDetail(overrides: Partial<ActivityDetail> = {}): ActivityDetail {
  return {
    activityId: "i12345",
    name: "Salida en bici por la sierra",
    startTime: "09:15",
    startDateLocal: "2026-12-05T09:15:00",
    elapsedSeconds: 5400,
    movingSeconds: 5200,
    distanceKm: 42.5,
    elevationGain: 620,
    elevationLoss: 615,
    avgHr: 141,
    maxHr: 168,
    avgCadence: 84,
    maxCadence: 104,
    calories: 1180,
    trainingLoad: 92,
    intensity: 76,
    trimp: 110,
    deviceName: "Garmin Edge",
    description: "",
    zones: [600, 2200, 1800, 500, 100],
    splits: [],
    intervals: [],
    ...overrides,
  };
}

const bikeTarget: DetailTarget = {
  key: "cross-i12345",
  title: "Bicicleta · Ride",
  subtitle: "Entrenamiento cruzado",
  date: "2026-12-05",
  isRun: false,
  fallbackKm: 42.5,
  fallbackSeconds: 5200,
  fallbackHr: 141,
  source: "Garmin",
};

describe("Mapa de recorrido GPS en ActivityDetailDialog", () => {
  it("muestra el mapa OpenStreetMap para actividades subidas con coordenadas (incluida bici de extra)", async () => {
    const detail = makeDetail({
      route: [
        { lat: 40.7128, lng: -4.0059 },
        { lat: 40.725, lng: -4.018 },
        { lat: 40.74, lng: -4.025 },
      ],
    });

    render(
      <ActivityDetailDialog
        target={bikeTarget}
        detail={detail}
        loading={false}
        error=""
        hasApiKey={true}
        onRefresh={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.getByText("Recorrido GPS")).toBeInTheDocument();
    expect(screen.getByText("OpenStreetMap")).toBeInTheDocument();
    expect(screen.getByTestId("activity-route-map")).toBeInTheDocument();

    await waitFor(() => {
      expect(mockPolylineInstance.addTo).toHaveBeenCalled();
    });
  });

  it("oculta el mapa cuando no hay coordenadas GPS (manual, cinta o sin track)", () => {
    render(
      <ActivityDetailDialog
        target={{ ...bikeTarget, source: "manual" }}
        detail={makeDetail({ route: [] })}
        loading={false}
        error=""
        hasApiKey={false}
        onRefresh={vi.fn()}
        onClose={vi.fn()}
      />,
    );

    expect(screen.queryByTestId("activity-route-section")).not.toBeInTheDocument();
    expect(screen.queryByTestId("activity-route-map")).not.toBeInTheDocument();
  });
});
