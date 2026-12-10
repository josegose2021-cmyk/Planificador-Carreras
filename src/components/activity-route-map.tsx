import { useEffect, useRef } from "react";
import { MapPin } from "lucide-react";
import type { RoutePoint } from "@/lib/training";

export function ActivityRouteMap({
  route,
  activityName,
}: {
  route: RoutePoint[];
  activityName?: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || route.length < 2 || typeof window === "undefined") return;

    let cancelled = false;
    let mapInstance: { remove: () => void } | null = null;
    let resizeTimer: number | null = null;

    void Promise.all([import("leaflet"), import("leaflet/dist/leaflet.css")])
      .then(([leafletMod]) => {
        if (cancelled || !containerRef.current) return;
        const L = leafletMod.default ?? leafletMod;
        if (typeof L.map !== "function") return;

        const map = L.map(containerRef.current, {
          scrollWheelZoom: false,
          attributionControl: true,
        });
        mapInstance = map;

        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: "&copy; OpenStreetMap",
        }).addTo(map);

        const latLngs = route.map((pt) => [pt.lat, pt.lng] as [number, number]);
        const polyline = L.polyline(latLngs, {
          color: "#f97316",
          weight: 4,
          opacity: 0.95,
          lineJoin: "round",
          lineCap: "round",
        }).addTo(map);

        const start = latLngs[0]!;
        const finish = latLngs[latLngs.length - 1]!;

        L.circleMarker(start, {
          radius: 6,
          color: "#ffffff",
          weight: 2,
          fillColor: "#22c55e",
          fillOpacity: 1,
        })
          .bindTooltip("Inicio")
          .addTo(map);

        L.circleMarker(finish, {
          radius: 6,
          color: "#ffffff",
          weight: 2,
          fillColor: "#ef4444",
          fillOpacity: 1,
        })
          .bindTooltip("Fin")
          .addTo(map);

        const bounds = polyline.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [24, 24] });
        }

        resizeTimer = window.setTimeout(() => {
          if (cancelled) return;
          map.invalidateSize();
          if (bounds.isValid()) {
            map.fitBounds(bounds, { padding: [24, 24] });
          }
        }, 180);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      if (resizeTimer !== null) {
        window.clearTimeout(resizeTimer);
      }
      if (mapInstance) {
        mapInstance.remove();
        mapInstance = null;
      }
    };
  }, [route]);

  if (route.length < 2) return null;

  return (
    <section className="mt-5" data-testid="activity-route-section">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide uppercase text-foreground">
          <MapPin className="size-3.5 text-primary" />
          Recorrido GPS
        </h3>
        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-full bg-emerald-500" />
            Inicio
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block size-2 rounded-full bg-red-500" />
            Fin
          </span>
          <span>OpenStreetMap</span>
        </div>
      </div>
      <div
        ref={containerRef}
        data-testid="activity-route-map"
        aria-label={
          activityName ? `Mapa del recorrido de ${activityName}` : "Mapa del recorrido GPS"
        }
        className="osm-route-map relative z-0 h-60 w-full overflow-hidden rounded-md border border-border bg-background/60 sm:h-72"
      />
    </section>
  );
}
