import { coordinateAtDistance, routeDistancesKm } from "./route-overlay-geometry";

export type AmenityType = "fuel" | "cng" | "ev";

export interface HighwayAmenity {
  id: string;
  name: string;
  type: AmenityType;
  brand: string;
  coordinate: [number, number];
  distanceFromStartKm: number;
  highway: string;
  facilities: string[];
}

const SAMPLE_STOPS = [
  { type: "fuel", name: "Sample fuel stop", firstKm: 35, intervalKm: 35 },
  { type: "cng", name: "Sample CNG stop", firstKm: 55, intervalKm: 55 },
  { type: "ev", name: "Sample EV charging stop", firstKm: 45, intervalKm: 45 },
] as const;

export function getRouteAmenities(
  polyline: [number, number][],
  _totalDistanceKm: number
): HighwayAmenity[] {
  if (polyline.length < 2) return [];

  const distances = routeDistancesKm(polyline);
  const totalKm = distances[distances.length - 1];
  const amenities: HighwayAmenity[] = [];

  for (const { type, name, firstKm, intervalKm } of SAMPLE_STOPS) {
    for (let km = firstKm; km < totalKm - 10; km += intervalKm) {
      if (amenities.some((stop) => Math.abs(stop.distanceFromStartKm - km) < 4)) continue;

      amenities.push({
        id: `${type}-${km}`,
        name,
        type,
        brand: "Sample planning point",
        coordinate: coordinateAtDistance(polyline, distances, km),
        distanceFromStartKm: km,
        highway: "Route corridor",
        facilities: ["Illustrative planning marker. Confirm a station near this point before traveling."],
      });
    }
  }

  return amenities.sort((a, b) => a.distanceFromStartKm - b.distanceFromStartKm);
}
