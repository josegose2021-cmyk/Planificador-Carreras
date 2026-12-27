import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SUB4_PROFILE, JOSE_2027_MILESTONES, START } from "@/lib/training";

const firebaseAuthState = vi.hoisted(() => ({
  user: null as null | {
    uid: string;
    email: string;
    emailVerified: boolean;
    displayName: string;
    photoURL: null;
  },
  authReady: true,
}));

const cloudMocks = vi.hoisted(() => ({
  ensureUserProfile: vi.fn(async () => {}),
  loadCloudState: vi.fn(),
  seedMissingLocalStateToCloud: vi.fn(async () => 0),
  subscribeCloudState: vi.fn(),
  saveSessionResultToCloud: vi.fn(async () => {}),
  saveActivityDetailToCloud: vi.fn(async () => {}),
  saveSessionMoveToCloud: vi.fn(async () => {}),
  saveExtraSessionToCloud: vi.fn(async () => {}),
  saveActivityAssignmentToCloud: vi.fn(async () => {}),
  saveSyncedBatchToCloud: vi.fn(async () => {}),
}));

vi.mock("@/components/firebase-provider", () => ({
  useFirebaseAuth: () => ({
    user: firebaseAuthState.user,
    authReady: firebaseAuthState.authReady,
    authBusy: false,
    authError: "",
    signInWithGoogle: vi.fn(),
    signOutUser: vi.fn(),
    clearAuthError: vi.fn(),
  }),
}));

vi.mock("@/lib/cloud-sync", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cloud-sync")>();
  return {
    ...actual,
    ensureUserProfile: cloudMocks.ensureUserProfile,
    loadCloudState: cloudMocks.loadCloudState,
    seedMissingLocalStateToCloud: cloudMocks.seedMissingLocalStateToCloud,
    subscribeCloudState: cloudMocks.subscribeCloudState,
    saveSessionResultToCloud: cloudMocks.saveSessionResultToCloud,
    saveActivityDetailToCloud: cloudMocks.saveActivityDetailToCloud,
    saveSessionMoveToCloud: cloudMocks.saveSessionMoveToCloud,
    saveExtraSessionToCloud: cloudMocks.saveExtraSessionToCloud,
    saveActivityAssignmentToCloud: cloudMocks.saveActivityAssignmentToCloud,
    saveSyncedBatchToCloud: cloudMocks.saveSyncedBatchToCloud,
  };
});

import { Route as IndexRoute } from "@/routes/index";

const OUT_OF_PLAN_ACTIVITY = {
  id: "garmin-unplanned-901",
  start_date_local: "2026-12-01T07:45:00",
  type: "Run",
  name: "Rodaje improvisado",
  distance: 9200,
  moving_time: 3120,
  average_heartrate: 147,
};

async function flushMicrotasks(rounds = 6) {
  for (let i = 0; i < rounds; i += 1) {
    await Promise.resolve();
  }
}

describe("Persistencia de asignación de entrenamientos fuera de plan", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T10:00:00Z"));
    if (!("ResizeObserver" in globalThis)) {
      globalThis.ResizeObserver = class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      };
    }
    localStorage.clear();
    firebaseAuthState.user = null;
    firebaseAuthState.authReady = true;
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("en modo local no vuelve a preguntar tras asignar una carrera que sustituye a otra y recargar", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [OUT_OF_PLAN_ACTIVITY],
    });
    vi.stubGlobal("fetch", fetchMock);

    localStorage.setItem(
      "sub4-profile",
      JSON.stringify({ ...DEFAULT_SUB4_PROFILE, name: "Lucía", startDate: START }),
    );
    localStorage.setItem("sub4-athlete", "ath-local");
    localStorage.setItem("sub4-key", "secret-key");

    const Dashboard = IndexRoute.options.component!;
    const firstRender = render(<Dashboard />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
      await flushMicrotasks();
    });

    expect(screen.getByText(/Entrenamiento fuera de fecha del plan/i)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Sí, sustituye a un entrenamiento planeado/i }),
      );
      await flushMicrotasks();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Sustituir y quitar planificada/i }));
      await flushMicrotasks();
    });

    expect(screen.queryByText(/Entrenamiento fuera de fecha del plan/i)).not.toBeInTheDocument();
    const savedInbox = JSON.parse(localStorage.getItem("sub4-inbox") || "{}");
    expect(savedInbox.assignments["garmin-unplanned-901"]).toBeTruthy();
    expect(savedInbox.pending).toEqual([]);

    firstRender.unmount();

    // Segunda carga simulando recarga de página + autosincronización automática
    Object.defineProperty(document, "visibilityState", {
      value: "visible",
      configurable: true,
    });
    render(<Dashboard />);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
      await flushMicrotasks();
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Entrenamiento fuera de fecha del plan/i)).not.toBeInTheDocument();
  });

  it("en modo nube (josegose2021@gmail.com) conserva la sustitución incluso con snapshots diferidos y tras recargar", async () => {
    firebaseAuthState.user = {
      uid: "jose-uid-123",
      email: "josegose2021@gmail.com",
      emailVerified: true,
      displayName: "Jose",
      photoURL: null,
    };

    let liveCallbacks: Parameters<typeof import("@/lib/cloud-sync").subscribeCloudState>[1] | null =
      null;

    cloudMocks.loadCloudState.mockResolvedValue({
      runnerProfile: {
        ...DEFAULT_SUB4_PROFILE,
        name: "Jose",
        startDate: START,
        raceDate: "2027-04-25",
        totalWeeks: 21,
        milestones: JOSE_2027_MILESTONES,
      },
      results: {},
      moves: {},
      typeOverrides: {},
      planOverrides: {},
      garminRunTypes: {},
      crossTrainings: [],
      extras: [],
      assignments: {},
      activityDetails: {},
      coachAnalyses: {},
      settings: { athleteId: "i12345", intervalsKey: "key-jose", lastSync: "" },
      shoes: [],
      shoeAssignments: {},
      raceDayStrategy: null,
    });

    cloudMocks.subscribeCloudState.mockImplementation((_uid, callbacks) => {
      liveCallbacks = callbacks;
      return () => {};
    });

    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [OUT_OF_PLAN_ACTIVITY],
    });
    vi.stubGlobal("fetch", fetchMock);

    const Dashboard = IndexRoute.options.component!;
    const firstRender = render(<Dashboard />);

    await act(async () => {
      await flushMicrotasks(12);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
      await flushMicrotasks(12);
    });

    expect(screen.getByText(/Entrenamiento fuera de fecha del plan/i)).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", { name: /Sí, sustituye a un entrenamiento planeado/i }),
      );
      await flushMicrotasks();
    });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: /Sustituir y quitar planificada/i }));
      // Simular snapshot vacío/tardío de Firestore justo tras asignar
      liveCallbacks?.onAssignments({});
      liveCallbacks?.onExtras([]);
      await flushMicrotasks();
    });

    expect(cloudMocks.saveActivityAssignmentToCloud).toHaveBeenCalledWith(
      "jose-uid-123",
      "garmin-unplanned-901",
      expect.any(String),
    );
    expect(screen.queryByText(/Entrenamiento fuera de fecha del plan/i)).not.toBeInTheDocument();

    const persistedInbox = JSON.parse(localStorage.getItem("sub4-inbox") || "{}");
    const assignedId = persistedInbox.assignments["garmin-unplanned-901"];
    expect(assignedId).toBeTruthy();

    firstRender.unmount();

    // Segunda carga simulando nueva apertura de página con la asignación ya en nube
    cloudMocks.loadCloudState.mockResolvedValue({
      runnerProfile: {
        ...DEFAULT_SUB4_PROFILE,
        name: "Jose",
        startDate: START,
        raceDate: "2027-04-25",
        totalWeeks: 21,
        milestones: JOSE_2027_MILESTONES,
      },
      results: {},
      moves: { [assignedId]: "2026-12-01" },
      typeOverrides: {},
      planOverrides: {},
      garminRunTypes: {},
      crossTrainings: [],
      extras: [],
      assignments: { "garmin-unplanned-901": assignedId },
      activityDetails: {},
      coachAnalyses: {},
      settings: { athleteId: "i12345", intervalsKey: "key-jose", lastSync: "" },
      shoes: [],
      shoeAssignments: {},
      raceDayStrategy: null,
    });

    render(<Dashboard />);

    await act(async () => {
      await flushMicrotasks(12);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
      await flushMicrotasks(12);
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.queryByText(/Entrenamiento fuera de fecha del plan/i)).not.toBeInTheDocument();
  });
});
