import { distanceMeters } from "./navigation";

type Coordinate = [number, number];

export function routeDistancesKm(polyline: Coordinate[]) {
  const distances = [0];
  for (let index = 1; index < polyline.length; index++) {
    distances.push(distances[index - 1] + distanceMeters(polyline[index - 1], polyline[index]) / 1000);
  }
  return distances;
}

export function coordinateAtDistance(
  polyline: Coordinate[], distances: number[], targetKm: number
): Coordinate {
  let left = 1;
  let right = distances.length - 1;

  while (left < right) {
    const middle = Math.floor((left + right) / 2);
    if (distances[middle] < targetKm) left = middle + 1;
    else right = middle;
  }

  const startKm = distances[left - 1];
  const lengthKm = distances[left] - startKm;
  const fraction = lengthKm ? (targetKm - startKm) / lengthKm : 0;
  const [startLat, startLon] = polyline[left - 1];
  const [endLat, endLon] = polyline[left];
  return [startLat + (endLat - startLat) * fraction, startLon + (endLon - startLon) * fraction];
}

export function nearestRoutePosition(
  point: Coordinate, polyline: Coordinate[], distances: number[]
) {
  const kmPerLatitude = 111.195;
  const kmPerLongitude = kmPerLatitude * Math.cos(point[0] * Math.PI / 180);
  let closestOffsetSquared = Infinity;
  let targetKm = 0;

  for (let index = 1; index < polyline.length; index++) {
    const [start, end] = [polyline[index - 1], polyline[index]];
    const x = (start[1] - point[1]) * kmPerLongitude;
    const y = (start[0] - point[0]) * kmPerLatitude;
    const dx = (end[1] - start[1]) * kmPerLongitude;
    const dy = (end[0] - start[0]) * kmPerLatitude;
    const lengthSquared = dx * dx + dy * dy;
    const fraction = lengthSquared ? Math.max(0, Math.min(1, -(x * dx + y * dy) / lengthSquared)) : 0;
    const offsetSquared = (x + fraction * dx) ** 2 + (y + fraction * dy) ** 2;

    if (offsetSquared < closestOffsetSquared) {
      closestOffsetSquared = offsetSquared;
      targetKm = distances[index - 1] + fraction * (distances[index] - distances[index - 1]);
    }
  }

  return { targetKm, offsetKm: Math.sqrt(closestOffsetSquared) };
}
