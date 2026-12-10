import { describe, expect, it } from "vitest";
import { parseRunnerProfileDoc, toRunnerProfileFields } from "@/lib/cloud-sync";
import { DEFAULT_SUB4_PROFILE, type RunnerProfile } from "@/lib/training";

describe("cloud runner profile serialization", () => {
  it("serializes and parses a custom runner profile preserving name and plan settings", () => {
    const profile: RunnerProfile = {
      name: "Carlos Gómez",
      raceName: "Maratón de Valencia",
      raceDate: "2026-12-06",
      experience: "beginner",
      recentDistance: "hm",
      recentTime: "1:45:00",
      targetTime: "03:45:00",
      thresholdHr: 171,
      totalWeeks: 16,
      sessionsPerWeek: 3,
      trainingDays: [0, 2, 5],
      isExamplePlan: false,
      createdAt: "2026-08-01T10:00:00.000Z",
    };

    const doc = toRunnerProfileFields("user-123", profile);
    expect(doc.ownerId).toBe("user-123");
    expect(doc.profileId).toBe("current");
    expect(doc.name).toBe("Carlos Gómez");
    expect(doc.raceName).toBe("Maratón de Valencia");
    expect(doc.recentDistance).toBe("hm");
    expect(doc.trainingDays).toEqual([0, 2, 5]);
    expect(doc.isExamplePlan).toBe(false);

    const parsed = parseRunnerProfileDoc(doc);
    expect(parsed).toEqual(profile);
  });

  it("clamps out-of-range values and strips invalid fields to match Firestore rules", () => {
    const doc = toRunnerProfileFields("u1", {
      name: "  Ana ".repeat(40),
      raceDate: "not-a-date",
      experience: "intermediate",
      targetTime: "04:00:00",
      thresholdHr: 999,
      totalWeeks: 50,
      sessionsPerWeek: 4,
      trainingDays: [6, 0, 99, -1, 0] as RunnerProfile["trainingDays"],
      isExamplePlan: true,
    });

    expect(doc.name.length).toBeLessThanOrEqual(80);
    expect(doc.raceDate).toBe(DEFAULT_SUB4_PROFILE.raceDate);
    expect(doc.thresholdHr).toBe(230);
    expect(doc.totalWeeks).toBe(24);
    expect(doc.trainingDays).toEqual([0, 6]);
    expect(doc.recentDistance).toBe("");
    expect(doc.isExamplePlan).toBe(true);
  });

  it("returns null when parsing a document with an invalid raceDate", () => {
    expect(parseRunnerProfileDoc({ name: "Luis", raceDate: "invalid" })).toBeNull();
  });
});
