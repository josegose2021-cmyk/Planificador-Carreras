import { describe, expect, it } from "vitest";
import {
  parseCrossTrainingDoc,
  parseRaceDayStrategyDoc,
  parseRunnerProfileDoc,
  parseSessionResultDoc,
  toCrossTrainingFields,
  toRaceDayStrategyFields,
  toRunnerProfileFields,
  toSessionResultFields,
} from "@/lib/cloud-sync";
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

  it("preserves modality, elevationGain, age, and customMilestones on round-trip", () => {
    const trailProfile: RunnerProfile = {
      name: "Elena Trail",
      raceName: "Ultra Pirineu",
      raceDate: "2027-10-02",
      modality: "long-trail",
      elevationGain: 2600,
      age: 34,
      experience: "experienced",
      recentDistance: "hm",
      recentTime: "1:38:00",
      targetTime: "06:30:00",
      thresholdHr: 174,
      totalWeeks: 20,
      sessionsPerWeek: 4,
      trainingDays: [0, 2, 4, 6],
      customMilestones: [
        {
          id: "m-test-1",
          name: "Trail Cercedilla",
          date: "2027-08-22",
          distanceKm: 24,
          priority: "B",
        },
      ],
      isExamplePlan: false,
      createdAt: "2027-01-10T09:00:00.000Z",
    };

    const doc = toRunnerProfileFields("user-trail", trailProfile);
    expect(doc.modality).toBe("long-trail");
    expect(doc.elevationGain).toBe(2600);
    expect(doc.age).toBe(34);
    expect(doc.customMilestones).toEqual(trailProfile.customMilestones);

    const parsed = parseRunnerProfileDoc(doc);
    expect(parsed).toEqual(trailProfile);
  });

  it("returns null when parsing a document with an invalid raceDate", () => {
    expect(parseRunnerProfileDoc({ name: "Luis", raceDate: "invalid" })).toBeNull();
  });

  it("serializes and parses race day strategy preserving gels >= 1", () => {
    const fields = toRaceDayStrategyFields("user-1", {
      targetTime: "01:42:00",
      strategy: "negative",
      gels: 1,
    });
    expect(fields.ownerId).toBe("user-1");
    expect(fields.strategyId).toBe("current");
    expect(fields.gels).toBe(1);
    expect(fields.strategy).toBe("negative");

    expect(parseRaceDayStrategyDoc(fields)).toEqual({
      targetTime: "01:42:00",
      strategy: "negative",
      gels: 1,
    });

    const clamped = toRaceDayStrategyFields("user-1", {
      targetTime: "03:55:00",
      strategy: "constant",
      gels: 0,
    });
    expect(clamped.gels).toBe(1);
  });

  it("serializes, clamps to 500 chars, and parses optional notes on sessionResults and crossTrainings", () => {
    const longNote = `  ${"x".repeat(520)}  `;
    const resultFields = toSessionResultFields("u1", "w1-s1", {
      km: 10,
      seconds: 3000,
      hr: 148,
      cadence: 174,
      zones: [300, 2000, 700, 0, 0],
      completed: true,
      source: "Garmin",
      notes: longNote,
    });
    expect(resultFields.notes?.length).toBe(500);
    expect(parseSessionResultDoc(resultFields).notes?.length).toBe(500);

    const blankNotesResult = toSessionResultFields("u1", "w1-s2", {
      km: 8,
      seconds: 2500,
      hr: 142,
      cadence: 172,
      zones: [],
      completed: true,
      source: "manual",
      notes: "   ",
    });
    expect("notes" in blankNotesResult).toBe(false);
    expect(parseSessionResultDoc(blankNotesResult).notes).toBeUndefined();

    const crossFields = toCrossTrainingFields("u1", {
      id: "cross-1",
      date: "2026-12-02",
      category: "gym",
      type: "Strength",
      seconds: 2700,
      km: 0,
      hr: 118,
      calories: 320,
      source: "manual",
      notes: "  Buena sesión de fuerza con 6x80m progresivos  ",
    });
    expect(crossFields?.notes).toBe("Buena sesión de fuerza con 6x80m progresivos");
    expect(parseCrossTrainingDoc("cross-1", crossFields!).notes).toBe(
      "Buena sesión de fuerza con 6x80m progresivos",
    );
  });

  it("serializes, clamps, and parses optional thresholdHr on sessionResults", () => {
    const withThreshold = toSessionResultFields("u1", "w1-s1", {
      km: 12,
      seconds: 3600,
      hr: 152,
      cadence: 175,
      zones: [300, 2100, 1200, 0, 0],
      completed: true,
      source: "Garmin",
      thresholdHr: 178,
    });
    expect(withThreshold.thresholdHr).toBe(178);
    expect(parseSessionResultDoc(withThreshold).thresholdHr).toBe(178);

    const clamped = toSessionResultFields("u1", "w1-s2", {
      km: 8,
      seconds: 2400,
      hr: 140,
      cadence: 170,
      zones: [],
      completed: true,
      source: "manual",
      thresholdHr: 290,
    });
    expect(clamped.thresholdHr).toBe(230);
    expect(parseSessionResultDoc(clamped).thresholdHr).toBe(230);

    const withoutThreshold = toSessionResultFields("u1", "w1-s3", {
      km: 8,
      seconds: 2400,
      hr: 140,
      cadence: 170,
      zones: [],
      completed: true,
      source: "manual",
    });
    expect("thresholdHr" in withoutThreshold).toBe(false);
    expect(parseSessionResultDoc(withoutThreshold).thresholdHr).toBeUndefined();
  });
});
