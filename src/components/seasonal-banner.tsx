import { useEffect, useState } from "react";
import { Flower2, Leaf, Snowflake, Sun, TreePine } from "lucide-react";
import christmasPhoto from "@/assets/images/banner_christmas_1797894068322.jpg";
import winterPhoto from "@/assets/images/banner_winter_1797894067713.jpg";
import springPhoto from "@/assets/images/banner_spring_1797894068366.jpg";
import summerPhoto from "@/assets/images/banner_summer_1797894069664.jpg";
import autumnPhoto from "@/assets/images/banner_autumn_1797894069264.jpg";
import type { SeasonThemeKey, SeasonalThemeInfo } from "@/lib/training";

export const SEASONAL_PHOTOS: Record<SeasonThemeKey, string> = {
  christmas: christmasPhoto,
  winter: winterPhoto,
  spring: springPhoto,
  summer: summerPhoto,
  autumn: autumnPhoto,
};

const OBJECT_POSITIONS: Record<SeasonThemeKey, string> = {
  christmas: "center 48%",
  winter: "center 45%",
  spring: "center 45%",
  summer: "center 50%",
  autumn: "center 45%",
};

export function SeasonalBannerPhoto({ season }: { season: SeasonalThemeInfo }) {
  const [failed, setFailed] = useState(false);
  const src = SEASONAL_PHOTOS[season.key];

  useEffect(() => {
    setFailed(false);
  }, [src]);

  return (
    <>
      <div className={`seasonal-fallback seasonal-fallback-${season.key}`} aria-hidden="true" />
      {!failed && (
        <img
          src={src}
          alt={season.alt}
          referrerPolicy="no-referrer"
          data-testid="seasonal-banner-img"
          style={{ objectPosition: OBJECT_POSITIONS[season.key] }}
          onError={() => setFailed(true)}
        />
      )}
    </>
  );
}

const CHRISTMAS_SPARKS = [
  { left: "12%", delay: "0s", duration: "11s", size: 3, warm: true },
  { left: "28%", delay: "2.4s", duration: "13s", size: 2.5, warm: false },
  { left: "46%", delay: "1.1s", duration: "12s", size: 3.5, warm: true },
  { left: "61%", delay: "3.8s", duration: "10s", size: 2.5, warm: false },
  { left: "77%", delay: "0.7s", duration: "14s", size: 3, warm: true },
  { left: "89%", delay: "4.2s", duration: "11.5s", size: 2.5, warm: false },
];

const WINTER_FLAKES = [
  { left: "10%", delay: "0s", duration: "10s", size: 3 },
  { left: "24%", delay: "3.1s", duration: "12s", size: 2.5 },
  { left: "39%", delay: "1.4s", duration: "9.5s", size: 3.5 },
  { left: "54%", delay: "4.5s", duration: "11.5s", size: 2.5 },
  { left: "69%", delay: "2.2s", duration: "10.5s", size: 3 },
  { left: "82%", delay: "0.8s", duration: "13s", size: 2.5 },
  { left: "93%", delay: "3.7s", duration: "11s", size: 3 },
];

const SPRING_PETALS = [
  { left: "16%", delay: "0s", duration: "12s" },
  { left: "34%", delay: "2.8s", duration: "14s" },
  { left: "53%", delay: "1.2s", duration: "11s" },
  { left: "71%", delay: "3.6s", duration: "13.5s" },
  { left: "86%", delay: "0.6s", duration: "12.5s" },
];

const AUTUMN_LEAVES = [
  { left: "14%", delay: "0.4s", duration: "13s" },
  { left: "31%", delay: "3.2s", duration: "11.5s" },
  { left: "49%", delay: "1.5s", duration: "14s" },
  { left: "68%", delay: "4.1s", duration: "12s" },
  { left: "85%", delay: "2.1s", duration: "13.5s" },
];

export function SeasonalAmbientOverlay({ season }: { season: SeasonThemeKey }) {
  return (
    <div
      className={`seasonal-ambient seasonal-ambient-${season}`}
      data-testid="seasonal-ambient-layer"
      aria-hidden="true"
    >
      {season === "christmas" && (
        <>
          <div className="seasonal-christmas-glow" />
          <svg
            className="seasonal-christmas-stars"
            viewBox="0 0 1200 252"
            preserveAspectRatio="none"
          >
            <path
              d="M660 28 L662 34 L668 36 L662 38 L660 44 L658 38 L652 36 L658 34 Z"
              className="seasonal-twinkle-star"
            />
            <path
              d="M895 46 L896.8 51 L902 52.8 L896.8 54.5 L895 59.5 L893.2 54.5 L888 52.8 L893.2 51 Z"
              className="seasonal-twinkle-star seasonal-twinkle-delay"
            />
            <path
              d="M1040 24 L1041.5 28 L1045.5 29.5 L1041.5 31 L1040 35 L1038.5 31 L1034.5 29.5 L1038.5 28 Z"
              className="seasonal-twinkle-star"
            />
          </svg>
          {CHRISTMAS_SPARKS.map((p, idx) => (
            <span
              key={idx}
              className={`seasonal-particle ${p.warm ? "seasonal-particle-gold" : "seasonal-particle-snow"}`}
              style={{
                left: p.left,
                width: `${p.size}px`,
                height: `${p.size}px`,
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
            />
          ))}
        </>
      )}

      {season === "winter" && (
        <>
          <div className="seasonal-winter-frost" />
          {WINTER_FLAKES.map((f, idx) => (
            <span
              key={idx}
              className="seasonal-particle seasonal-particle-snow"
              style={{
                left: f.left,
                width: `${f.size}px`,
                height: `${f.size}px`,
                animationDelay: f.delay,
                animationDuration: f.duration,
              }}
            />
          ))}
        </>
      )}

      {season === "spring" && (
        <>
          <div className="seasonal-spring-glow" />
          {SPRING_PETALS.map((p, idx) => (
            <span
              key={idx}
              className="seasonal-particle seasonal-particle-petal"
              style={{
                left: p.left,
                animationDelay: p.delay,
                animationDuration: p.duration,
              }}
            />
          ))}
        </>
      )}

      {season === "summer" && <div className="seasonal-summer-glow" />}

      {season === "autumn" && (
        <>
          <div className="seasonal-autumn-glow" />
          {AUTUMN_LEAVES.map((l, idx) => (
            <span
              key={idx}
              className="seasonal-particle seasonal-particle-leaf"
              style={{
                left: l.left,
                animationDelay: l.delay,
                animationDuration: l.duration,
              }}
            />
          ))}
        </>
      )}
    </div>
  );
}

const SEASON_ICONS = {
  christmas: TreePine,
  winter: Snowflake,
  spring: Flower2,
  summer: Sun,
  autumn: Leaf,
} as const;

export function SeasonalDetailsItem({ season }: { season: SeasonalThemeInfo }) {
  const Icon = SEASON_ICONS[season.key];
  return (
    <span data-testid="hero-season-tag" title={season.ambientNote}>
      <Icon />
      {season.label} · {season.ambientNote}
    </span>
  );
}
