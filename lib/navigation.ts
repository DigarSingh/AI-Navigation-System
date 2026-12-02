import type { RouteData, RouteStep } from "@/app/page";

type Coordinate = [number, number];

export interface RouteProgress {
  stepIndex: number;
  remainingFraction: number;
  distanceToManeuverKm: number;
  arrived: boolean;
}

export function canNavigateRoute(route: RouteData) {
  return !route.geometry_is_approximate && (route.geometry?.length ?? 0) >= 2 &&
    Boolean(route.steps && route.steps.length >= 2 && route.steps.every((step) => step.location));
}

export function bearing([lat1, lon1]: Coordinate, [lat2, lon2]: Coordinate) {
  const radians = Math.PI / 180;
  const deltaLongitude = (lon2 - lon1) * radians;
  const fromLatitude = lat1 * radians;
  const toLatitude = lat2 * radians;
  const y = Math.sin(deltaLongitude) * Math.cos(toLatitude);
  const x = Math.cos(fromLatitude) * Math.sin(toLatitude) -
    Math.sin(fromLatitude) * Math.cos(toLatitude) * Math.cos(deltaLongitude);
  return (Math.atan2(y, x) / radians + 360) % 360;
}

export function smoothBearing(current: number, target: number) {
  const change = (target - current + 540) % 360 - 180;
  return (current + change * 0.35 + 360) % 360;
}

export function distanceMeters([lat1, lon1]: Coordinate, [lat2, lon2]: Coordinate) {
  const radians = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * radians / 2) ** 2 +
    Math.cos(lat1 * radians) * Math.cos(lat2 * radians) *
    Math.sin((lon2 - lon1) * radians / 2) ** 2;
  return 12_742_000 * Math.asin(Math.sqrt(Math.min(1, a)));
}

export function createRouteTracker(geometry: Coordinate[], steps: RouteStep[]) {
  const routeVertices = new Map<string, number[]>();
  let totalMeters = 0;
  const segments = geometry.slice(1).map((end, index) => {
    const start = geometry[index];
    const vertex = start.join(",");
    const distances = routeVertices.get(vertex) ?? [];
    distances.push(totalMeters);
    routeVertices.set(vertex, distances);
    const length = distanceMeters(start, end);
    totalMeters += length;
    return { start, end, length };
  });
  const totalStepMeters = steps.reduce((sum, step) => sum + step.distance_km * 1000, 0);
  if (!totalMeters || !totalStepMeters) return null;

  let stepDistance = 0;
  let previousManeuver = 0;
  const maneuverMeters = steps.map((step, index) => {
    const estimated = stepDistance * totalMeters / totalStepMeters;
    stepDistance += step.distance_km * 1000;
    if (index === steps.length - 1) return totalMeters;
    const candidates = routeVertices.get(step.location?.join(",") ?? "") ?? [];
    const matchingVertex = candidates.reduce<number | undefined>((closest, candidate) => {
      if (candidate < previousManeuver) return closest;
      if (closest === undefined || Math.abs(candidate - estimated) < Math.abs(closest - estimated)) {
        return candidate;
      }
      return closest;
    }, undefined);
    previousManeuver = matchingVertex ?? Math.max(previousManeuver, estimated);
    return previousManeuver;
  });
  let furthestMeters = 0;
  let lastFix: Coordinate | null = null;

  return (position: Coordinate, accuracy: number): RouteProgress | null => {
    const [latitude, longitude] = position;
    const metersPerLatitude = 111_195;
    const metersPerLongitude = metersPerLatitude * Math.cos(latitude * Math.PI / 180);
    const travelAllowance = lastFix
      ? distanceMeters(lastFix, position) * 1.5 + Math.max(30, accuracy * 2)
      : 0;
    let closestDistanceSquared = Infinity;
    let closestProgress = 0;
    let nearbyDistanceSquared = Infinity;
    let nearbyProgress = 0;
    let traveled = 0;

    for (const { start, end, length } of segments) {
      const x = (start[1] - longitude) * metersPerLongitude;
      const y = (start[0] - latitude) * metersPerLatitude;
      const dx = (end[1] - start[1]) * metersPerLongitude;
      const dy = (end[0] - start[0]) * metersPerLatitude;
      const squaredLength = dx * dx + dy * dy;
      const fraction = squaredLength ? Math.max(0, Math.min(1, -(x * dx + y * dy) / squaredLength)) : 0;
      const distanceSquared = (x + fraction * dx) ** 2 + (y + fraction * dy) ** 2;
      const progress = traveled + fraction * length;

      if (distanceSquared < closestDistanceSquared) {
        closestDistanceSquared = distanceSquared;
        closestProgress = progress;
      }
      if (lastFix && Math.abs(progress - furthestMeters) <= travelAllowance && distanceSquared < nearbyDistanceSquared) {
        nearbyDistanceSquared = distanceSquared;
        nearbyProgress = progress;
      }
      traveled += length;
    }

    const offRouteDistanceSquared = Math.max(60, accuracy * 2) ** 2;
    if (closestDistanceSquared > offRouteDistanceSquared) return null;

    // When roads are closer than the GPS uncertainty, prefer the section consistent with recent travel.
    const nearbyThreshold = Math.sqrt(closestDistanceSquared) + Math.min(accuracy, 20);
    if (nearbyDistanceSquared <= Math.min(offRouteDistanceSquared, nearbyThreshold ** 2)) {
      closestProgress = nearbyProgress;
    }
    lastFix = position;
    furthestMeters = Math.max(furthestMeters, closestProgress);
    let stepIndex = maneuverMeters.findIndex((meters) => meters > furthestMeters + 8);
    if (stepIndex === -1) stepIndex = steps.length - 1;

    const remainingMeters = totalMeters - furthestMeters;
    return {
      stepIndex,
      remainingFraction: remainingMeters / totalMeters,
      distanceToManeuverKm: Math.max(0, maneuverMeters[stepIndex] - furthestMeters) / 1000,
      arrived: remainingMeters <= 20 && distanceMeters(position, geometry[geometry.length - 1]) <= 30,
    };
  };
}
