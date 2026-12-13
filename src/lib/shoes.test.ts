import { describe, expect, it } from "vitest";
import {
  computeShoeKilometers,
  DEFAULT_SHOES,
  isLegacyDefaultShoes,
  resolveShoeForSession,
  type Shoe,
} from "./shoes";

const joseShoes: Shoe[] = [
  {
    id: "hoka-2025",
    name: "Hoka Clifton 9 2025",
    initialKm: 120,
    limitKm: 750,
    usageType: "daily",
  },
  { id: "hoka-2026", name: "Clifton 10_2026", initialKm: 0, limitKm: 750, usageType: "daily" },
  { id: "trabuco", name: "Asics Trabuco", initialKm: 50, limitKm: 750, usageType: "trail" },
];

describe("Reglas de zapatillas automáticas", () => {
  it("asigna Hoka 2025 lunes/miércoles, Hoka 2026 suaves/largas y Trabuco trail solo en joseMode", () => {
    // Lunes (2026-11-30) -> Hoka 2025
    expect(
      resolveShoeForSession(
        "w1-s1",
        8,
        false,
        joseShoes,
        {},
        {
          date: "2026-11-30",
          type: "Carrera Grupo",
          joseMode: true,
        },
      )?.id,
    ).toBe("hoka-2025");

    // Miércoles (2026-12-02) -> Hoka 2025
    expect(
      resolveShoeForSession(
        "w1-s2",
        8,
        false,
        joseShoes,
        {},
        {
          date: "2026-12-02",
          type: "Carrera Grupo",
          joseMode: true,
        },
      )?.id,
    ).toBe("hoka-2025");

    // Jueves suave (2026-12-03) -> Hoka 2026
    expect(
      resolveShoeForSession(
        "w1-s3",
        8,
        false,
        joseShoes,
        {},
        {
          date: "2026-12-03",
          type: "Carrera Suave",
          joseMode: true,
        },
      )?.id,
    ).toBe("hoka-2026");

    // Sábado tirada larga (2026-12-05) -> Hoka 2026
    expect(
      resolveShoeForSession(
        "w1-s4",
        18,
        false,
        joseShoes,
        {},
        {
          date: "2026-12-05",
          type: "Tirada Larga",
          joseMode: true,
        },
      )?.id,
    ).toBe("hoka-2026");

    // Trail (p.ej. Trail de Quiroga) -> Trabuco
    expect(
      resolveShoeForSession(
        "w12-s4",
        19,
        true,
        joseShoes,
        {},
        {
          date: "2027-02-20",
          type: "Trail",
          joseMode: true,
        },
      )?.id,
    ).toBe("trabuco");

    // Sobrescritura manual prevalece sobre la regla automática
    expect(
      resolveShoeForSession(
        "w1-s1",
        8,
        false,
        joseShoes,
        { "w1-s1": "hoka-2026" },
        { date: "2026-11-30", type: "Carrera Grupo", joseMode: true },
      )?.id,
    ).toBe("hoka-2026");

    // Otros usuarios (joseMode: false) mantienen la resolución estándar por usageType
    expect(
      resolveShoeForSession(
        "w1-s1",
        8,
        false,
        joseShoes,
        {},
        {
          date: "2026-11-30",
          type: "Carrera Grupo",
          joseMode: false,
        },
      )?.id,
    ).toBe("hoka-2025");
  });

  it("acumula kilómetros registrados por par sin duplicar initialKm", () => {
    const sessions = [
      { id: "w1-s1", date: "2026-11-30", type: "Carrera Grupo", km: 8, goal: "Series" },
      { id: "w1-s3", date: "2026-12-03", type: "Carrera Suave", km: 8, goal: "Suave" },
      { id: "w1-s4", date: "2026-12-05", type: "Tirada Larga", km: 18, goal: "Larga" },
      { id: "w12-s4", date: "2027-02-20", type: "Trail", km: 19, goal: "Trail de Quiroga" },
    ];
    const results = {
      "w1-s1": { completed: true, km: 8.5 },
      "w1-s3": { completed: true, km: 8.2 },
      "w1-s4": { completed: true, km: 18.4 },
      "w12-s4": { completed: true, km: 19.3 },
    };

    const kmMap = computeShoeKilometers(joseShoes, sessions, results, {}, { joseMode: true });
    expect(kmMap.get("hoka-2025")).toBeCloseTo(8.5);
    expect(kmMap.get("hoka-2026")).toBeCloseTo(26.6);
    expect(kmMap.get("trabuco")).toBeCloseTo(19.3);
  });

  it("detecta únicamente el conjunto heredado DEFAULT_SHOES", () => {
    expect(isLegacyDefaultShoes(DEFAULT_SHOES)).toBe(true);
    expect(isLegacyDefaultShoes([])).toBe(false);
    expect(isLegacyDefaultShoes(joseShoes)).toBe(false);
    expect(isLegacyDefaultShoes([{ ...DEFAULT_SHOES[0]!, initialKm: 12 }, DEFAULT_SHOES[1]!])).toBe(
      false,
    );
  });
});
