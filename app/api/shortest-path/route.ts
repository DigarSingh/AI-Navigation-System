import { NextRequest, NextResponse } from "next/server";
import { isCoordinate, isGpsLocation } from "@/lib/cities";
import { computeDijkstraRoute, RouteInputError } from "@/lib/dijkstra";

function isRoutePlan(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;

  const route = data as Record<string, unknown>;
  return typeof route.distance === "number" && Number.isFinite(route.distance) &&
    route.distance >= 0 && typeof route.time === "string" &&
    Array.isArray(route.path) && route.path.length >= 2 &&
    route.path.every((city) => typeof city === "string") &&
    Array.isArray(route.coordinates) && route.coordinates.length === route.path.length &&
    route.coordinates.every(isCoordinate) &&
    Array.isArray(route.geometry) && route.geometry.length >= 2 &&
    route.geometry.every(isCoordinate) && typeof route.geometry_is_approximate === "boolean" &&
    Array.isArray(route.steps) && route.steps.length >= 2 && route.steps.every((step: unknown) => {
      if (!step || typeof step !== "object") return false;
      const maneuver = step as Record<string, unknown>;
      return typeof maneuver.instruction === "string" && typeof maneuver.type === "string" &&
        typeof maneuver.distance_km === "number" && Number.isFinite(maneuver.distance_km) &&
        maneuver.distance_km >= 0 && isCoordinate(maneuver.location);
    });
}

function isRoutePayload(data: unknown): boolean {
  if (!isRoutePlan(data)) return false;

  const route = data as Record<string, unknown>;
  return Array.isArray(route.alternate_route_details) && route.alternate_route_details.every(isRoutePlan);
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON request body" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Invalid request body: object required" }, { status: 400 });
  }

  const { source, destination, userCoord } = body as Record<string, unknown>;
  if (typeof source !== "string" || typeof destination !== "string" || !source.trim() || !destination.trim()) {
    return NextResponse.json({ error: "Source and destination must be non-empty strings" }, { status: 400 });
  }

  const originIsGps = isGpsLocation(source);
  const destinationIsGps = isGpsLocation(destination);
  if (source.trim().toLowerCase() === destination.trim().toLowerCase() || (originIsGps && destinationIsGps)) {
    return NextResponse.json({ error: "Source and destination cannot be the same" }, { status: 400 });
  }

  if ((userCoord !== undefined || originIsGps || destinationIsGps) && !isCoordinate(userCoord)) {
    return NextResponse.json({ error: "A valid GPS location is required" }, { status: 400 });
  }
  const coordinate = isCoordinate(userCoord) ? userCoord : undefined;

  const flaskUrl = process.env.FLASK_API_URL?.trim() ||
    (process.env.NODE_ENV === "development" ? "http://127.0.0.1:5000" : undefined);

  if (flaskUrl) {
    try {
      const response = await fetch(`${flaskUrl.replace(/\/+$/, "")}/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: source.trim(), destination: destination.trim(), user_coord: coordinate }),
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (response.ok) {
        const data: unknown = await response.json();
        if (isRoutePayload(data)) return NextResponse.json(data);
      }
    } catch {
      // Continue with the built-in router if Flask is unavailable.
    }
  }

  try {
    const route = await computeDijkstraRoute(source, destination, coordinate);
    return NextResponse.json(route);
  } catch (error) {
    if (error instanceof RouteInputError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("Route computation failed", error);
    return NextResponse.json({ error: "Unable to compute a route" }, { status: 500 });
  }
}
