import { CITY_COORDS, findNearestCity, haversineDistance, isCoordinate, isGpsLocation } from "./cities";

export interface RouteStep {
  instruction: string;
  distance_km: number;
  duration?: string;
  type?: string;
  modifier?: string;
  location?: [number, number];
}

interface RoutePlan {
  path: string[];
  distance: number;
  time: string;
  coordinates: [number, number][];
  geometry: [number, number][];
  geometry_is_approximate: boolean;
  steps: RouteStep[];
}

export interface AlternateRouteDetail extends RoutePlan {
  hours: number;
  method: string;
  osrm_time: string | null;
}

export interface ComputedRoute extends RoutePlan {
  alternate_routes: string[][];
  alternate_route_details: AlternateRouteDetail[];
  prediction_method: string;
  predicted_hours: number;
  ml_estimated_time: string;
  osrm_estimated_time: string | null;
  source: string;
  destination: string;
}

export class RouteInputError extends Error {
  constructor(message: string, public readonly status: 400 | 404) {
    super(message);
  }
}

const CONNECTIONS: [string, string, number][] = [
  // Golden Quadrilateral
  ["Delhi", "Jaipur", 280],
  ["Jaipur", "Ahmedabad", 660],
  ["Ahmedabad", "Mumbai", 526],
  ["Mumbai", "Pune", 148],
  ["Pune", "Hyderabad", 559],
  ["Hyderabad", "Vijayawada", 275],
  ["Vijayawada", "Chennai", 432],
  ["Chennai", "Bangalore", 346],
  ["Bangalore", "Hyderabad", 569],
  ["Delhi", "Agra", 233],
  ["Agra", "Kanpur", 294],
  ["Kanpur", "Lucknow", 83],
  ["Lucknow", "Varanasi", 320],
  ["Varanasi", "Patna", 247],
  ["Patna", "Kolkata", 585],

  // Delhi NCR & North
  ["Delhi", "Ghaziabad", 19],
  ["Delhi", "Faridabad", 28],
  ["Delhi", "Meerut", 72],
  ["Delhi", "Gwalior", 319],
  ["Delhi", "Chandigarh", 243],
  ["Delhi", "Amritsar", 453],
  ["Delhi", "Ludhiana", 313],
  ["Delhi", "Dehradun", 248],
  ["Delhi", "Haridwar", 214],
  ["Chandigarh", "Amritsar", 229],
  ["Chandigarh", "Ludhiana", 98],
  ["Chandigarh", "Shimla", 113],
  ["Amritsar", "Ludhiana", 142],
  ["Amritsar", "Jammu", 210],
  ["Jammu", "Srinagar", 261],
  ["Haridwar", "Rishikesh", 20],
  ["Haridwar", "Dehradun", 52],
  ["Meerut", "Saharanpur", 68],
  ["Meerut", "Moradabad", 87],
  ["Ghaziabad", "Meerut", 60],
  ["Agra", "Gwalior", 119],
  ["Agra", "Jaipur", 239],
  ["Agra", "Jhansi", 231],
  ["Gwalior", "Jhansi", 103],

  // Uttar Pradesh
  ["Lucknow", "Kanpur", 83],
  ["Lucknow", "Allahabad", 200],
  ["Lucknow", "Gorakhpur", 273],
  ["Lucknow", "Bareilly", 252],
  ["Kanpur", "Allahabad", 194],
  ["Varanasi", "Allahabad", 125],
  ["Varanasi", "Gorakhpur", 231],
  ["Gorakhpur", "Patna", 277],
  ["Aligarh", "Agra", 90],
  ["Bareilly", "Moradabad", 84],

  // Rajasthan
  ["Jaipur", "Jodhpur", 337],
  ["Jaipur", "Kota", 241],
  ["Jaipur", "Udaipur", 394],
  ["Jodhpur", "Udaipur", 254],
  ["Kota", "Indore", 294],
  ["Udaipur", "Ahmedabad", 254],

  // Gujarat
  ["Ahmedabad", "Surat", 263],
  ["Ahmedabad", "Vadodara", 110],
  ["Ahmedabad", "Rajkot", 217],
  ["Ahmedabad", "Gandhinagar", 23],
  ["Ahmedabad", "Indore", 423],
  ["Surat", "Vadodara", 151],
  ["Surat", "Mumbai", 281],
  ["Rajkot", "Jamnagar", 89],
  ["Rajkot", "Bhavnagar", 178],
  ["Vadodara", "Anand", 43],

  // Maharashtra
  ["Mumbai", "Pune", 148],
  ["Mumbai", "Nashik", 167],
  ["Mumbai", "Surat", 281],
  ["Mumbai", "Goa", 464],
  ["Pune", "Nashik", 209],
  ["Pune", "Solapur", 250],
  ["Pune", "Kolhapur", 237],
  ["Pune", "Aurangabad", 233],
  ["Pune", "Goa", 450],
  ["Nashik", "Aurangabad", 183],
  ["Nashik", "Indore", 515],
  ["Nashik", "Jalgaon", 180],
  ["Aurangabad", "Jalgaon", 152],
  ["Aurangabad", "Nagpur", 442],
  ["Nagpur", "Hyderabad", 502],
  ["Nagpur", "Indore", 330],
  ["Nagpur", "Bhopal", 353],
  ["Nagpur", "Raipur", 290],
  ["Nagpur", "Jabalpur", 270],
  ["Solapur", "Hyderabad", 309],
  ["Kolhapur", "Goa", 228],

  // Madhya Pradesh
  ["Indore", "Bhopal", 196],
  ["Indore", "Ujjain", 55],
  ["Bhopal", "Jabalpur", 332],
  ["Bhopal", "Gwalior", 423],
  ["Bhopal", "Nagpur", 353],
  ["Bhopal", "Sagar", 172],
  ["Jabalpur", "Sagar", 168],
  ["Jabalpur", "Raipur", 341],
  ["Jabalpur", "Varanasi", 535],
  ["Ujjain", "Ratlam", 94],
  ["Satna", "Allahabad", 128],
  ["Satna", "Jabalpur", 200],

  // Chhattisgarh
  ["Raipur", "Nagpur", 290],
  ["Raipur", "Bilaspur", 118],
  ["Raipur", "Bhubaneswar", 447],
  ["Bilaspur", "Korba", 91],

  // Telangana & Andhra Pradesh
  ["Hyderabad", "Bangalore", 569],
  ["Hyderabad", "Chennai", 626],
  ["Hyderabad", "Pune", 559],
  ["Hyderabad", "Nagpur", 502],
  ["Hyderabad", "Vijayawada", 275],
  ["Hyderabad", "Visakhapatnam", 619],
  ["Hyderabad", "Warangal", 148],
  ["Vijayawada", "Visakhapatnam", 351],
  ["Vijayawada", "Guntur", 33],
  ["Vijayawada", "Tirupati", 274],
  ["Vijayawada", "Rajahmundry", 188],
  ["Visakhapatnam", "Rajahmundry", 193],
  ["Visakhapatnam", "Kakinada", 158],
  ["Guntur", "Nellore", 176],

  // Karnataka
  ["Bangalore", "Chennai", 346],
  ["Bangalore", "Hyderabad", 569],
  ["Bangalore", "Mysore", 144],
  ["Bangalore", "Coimbatore", 362],
  ["Bangalore", "Mangalore", 352],
  ["Bangalore", "Hubli", 410],
  ["Mysore", "Coimbatore", 267],
  ["Mangalore", "Goa", 360],
  ["Hubli", "Belgaum", 102],
  ["Hubli", "Goa", 195],
  ["Belgaum", "Goa", 138],
  ["Gulbarga", "Hyderabad", 220],

  // Tamil Nadu
  ["Chennai", "Bangalore", 346],
  ["Chennai", "Coimbatore", 507],
  ["Chennai", "Madurai", 462],
  ["Chennai", "Tiruchirappalli", 322],
  ["Chennai", "Vellore", 138],
  ["Chennai", "Tirupati", 138],
  ["Coimbatore", "Madurai", 215],
  ["Coimbatore", "Mysore", 267],
  ["Coimbatore", "Kochi", 193],
  ["Coimbatore", "Erode", 88],
  ["Madurai", "Tirunelveli", 151],
  ["Tiruchirappalli", "Madurai", 134],
  ["Tiruchirappalli", "Thanjavur", 59],
  ["Salem", "Coimbatore", 162],
  ["Salem", "Bangalore", 183],

  // Kerala
  ["Kochi", "Thiruvananthapuram", 220],
  ["Kochi", "Coimbatore", 193],
  ["Thiruvananthapuram", "Madurai", 268],

  // West Bengal
  ["Kolkata", "Howrah", 5],
  ["Kolkata", "Patna", 585],
  ["Kolkata", "Ranchi", 424],
  ["Kolkata", "Bhubaneswar", 442],
  ["Kolkata", "Siliguri", 580],
  ["Kolkata", "Durgapur", 169],
  ["Kolkata", "Asansol", 213],
  ["Siliguri", "Guwahati", 407],
  ["Durgapur", "Asansol", 48],

  // Bihar & Jharkhand
  ["Patna", "Kolkata", 585],
  ["Patna", "Varanasi", 247],
  ["Patna", "Ranchi", 333],
  ["Patna", "Muzaffarpur", 70],
  ["Ranchi", "Jamshedpur", 130],
  ["Ranchi", "Dhanbad", 164],
  ["Ranchi", "Bokaro", 107],
  ["Jamshedpur", "Kolkata", 266],
  ["Dhanbad", "Asansol", 114],

  // Odisha
  ["Bhubaneswar", "Kolkata", 442],
  ["Bhubaneswar", "Cuttack", 28],
  ["Bhubaneswar", "Visakhapatnam", 444],
  ["Bhubaneswar", "Rourkela", 344],
  ["Cuttack", "Rourkela", 318],

  // Northeast
  ["Guwahati", "Siliguri", 407],
  ["Guwahati", "Shillong", 103],
  ["Guwahati", "Dibrugarh", 436],
  ["Guwahati", "Imphal", 483],
  ["Guwahati", "Agartala", 599],
  ["Guwahati", "Itanagar", 330],
  ["Dibrugarh", "Itanagar", 145],
  ["Shillong", "Silchar", 314],
  ["Silchar", "Aizawl", 140],
  ["Imphal", "Kohima", 146],
  ["Agartala", "Silchar", 184],
];

// Build adjacency map
const ADJACENCY = new Map<string, Array<{ to: string; distance: number }>>();
for (const [c1, c2, dist] of CONNECTIONS) {
  if (!ADJACENCY.has(c1)) ADJACENCY.set(c1, []);
  if (!ADJACENCY.has(c2)) ADJACENCY.set(c2, []);
  ADJACENCY.get(c1)!.push({ to: c2, distance: dist });
  ADJACENCY.get(c2)!.push({ to: c1, distance: dist });
}

export function formatDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours === 0) return `${minutes} min`;
  if (minutes === 0) return `${hours} hr`;
  return `${hours} hr ${minutes} min`;
}

/**
 * Standard Dijkstra shortest path implementation
 */
export function dijkstra(
  source: string,
  target: string,
  excludedEdges: Set<string> = new Set()
): { path: string[]; distance: number } | null {
  if (!ADJACENCY.has(source) || !ADJACENCY.has(target)) return null;

  const distances = new Map<string, number>();
  const previous = new Map<string, string | null>();
  const unvisited = new Set<string>();

  for (const city of Object.keys(CITY_COORDS)) {
    distances.set(city, Infinity);
    previous.set(city, null);
    unvisited.add(city);
  }

  distances.set(source, 0);

  while (unvisited.size > 0) {
    let currentCity: string | null = null;
    let minDistance = Infinity;

    unvisited.forEach((city) => {
      const dist = distances.get(city) ?? Infinity;
      if (dist < minDistance) {
        minDistance = dist;
        currentCity = city;
      }
    });

    if (!currentCity || minDistance === Infinity) break;
    if (currentCity === target) break;

    unvisited.delete(currentCity);

    const neighbors = ADJACENCY.get(currentCity) || [];
    for (const edge of neighbors) {
      if (!unvisited.has(edge.to)) continue;

      const edgeKey = [currentCity, edge.to].sort().join("-");
      if (excludedEdges.has(edgeKey)) continue;

      const alt = minDistance + edge.distance;
      if (alt < (distances.get(edge.to) ?? Infinity)) {
        distances.set(edge.to, alt);
        previous.set(edge.to, currentCity);
      }
    }
  }

  const distance = distances.get(target) ?? Infinity;
  if (!Number.isFinite(distance)) return null;

  const path: string[] = [];
  let curr: string | null = target;
  while (curr !== null) {
    path.unshift(curr);
    curr = previous.get(curr) || null;
  }

  return { path, distance };
}

type Coordinate = [number, number];
type GraphRoute = NonNullable<ReturnType<typeof dijkstra>>;

const CITY_NAMES = new Map(Object.keys(CITY_COORDS).map((city) => [city.toLowerCase(), city]));
const DEMO_OSRM = "https://router.project-osrm.org";
const OSRM_BASE = (process.env.OSRM_URL?.trim() || DEMO_OSRM).replace(/\/+$/, "");

function getEndpoint(input: string, role: "Source" | "Destination", userCoord?: Coordinate) {
  const name = input.trim();
  if (isGpsLocation(name)) {
    if (!isCoordinate(userCoord)) {
      throw new RouteInputError("A valid GPS location is required", 400);
    }
    return { city: findNearestCity(...userCoord).city, gps: userCoord };
  }

  const city = CITY_NAMES.get(name.toLowerCase());
  if (!city) throw new RouteInputError(`${role} city '${name}' not found in network`, 404);
  return { city };
}

interface OsrmStep {
  distance: number;
  duration: number;
  name?: string;
  ref?: string;
  maneuver: { type: string; modifier?: string; location: Coordinate; exit?: number };
}

interface OsrmRoute {
  distance: number;
  duration: number;
  geometry: { coordinates: Coordinate[] };
  legs: { steps: OsrmStep[] }[];
}

function toMapCoordinate([longitude, latitude]: Coordinate): Coordinate {
  return [latitude, longitude];
}

function describeManeuver(step: OsrmStep): string {
  const { type, modifier, exit } = step.maneuver;
  const road = step.name || step.ref;
  const onRoad = road ? ` on ${road}` : "";
  const direction = modifier && modifier !== "straight" ? ` ${modifier}` : "";

  switch (type) {
    case "depart":
      return `Depart${onRoad}`;
    case "arrive":
      return "Arrive at destination";
    case "turn":
    case "end of road":
      return modifier === "uturn" ? `Make a U-turn${onRoad}` : `Turn${direction}${onRoad}`;
    case "fork":
      return `Keep${direction}${onRoad}`;
    case "merge":
      return `Merge${direction}${onRoad}`;
    case "on ramp":
      return `Take the ramp${direction}${onRoad}`;
    case "off ramp":
      return `Take the exit${direction}${onRoad}`;
    case "roundabout":
    case "rotary":
    case "roundabout turn":
      return exit
        ? `At the roundabout, take exit ${exit}${onRoad}`
        : `Enter the roundabout${onRoad}`;
    case "exit roundabout":
    case "exit rotary":
      return `Exit the roundabout${onRoad}`;
    default:
      return `Continue${direction}${onRoad}`;
  }
}

async function fetchRoadRoute(coordinates: Coordinate[]) {
  const waypoints = coordinates.map(([lat, lon]) => `${lon},${lat}`).join(";");
  const options = `overview=full&geometries=geojson&steps=true&generate_hints=false&waypoints=0;${coordinates.length - 1}`;
  try {
    const response = await fetch(`${OSRM_BASE}/route/v1/driving/${waypoints}?${options}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
      headers: { "User-Agent": "NavIndia/1.0" },
    });
    if (!response.ok) return null;

    const data: { code?: string; routes?: OsrmRoute[] } = await response.json();
    const route = data.routes?.[0];
    if (data.code !== "Ok" || !route || !Number.isFinite(route.distance) ||
        route.distance <= 0 || !Number.isFinite(route.duration) || route.duration <= 0) return null;

    const geometry = route.geometry.coordinates.map(toMapCoordinate);
    if (geometry.length < 2 || !geometry.every(isCoordinate)) return null;

    const steps = route.legs.flatMap((leg) => leg.steps.map((step): RouteStep => ({
      instruction: describeManeuver(step),
      distance_km: Number((step.distance / 1000).toFixed(4)),
      duration: formatDuration(step.duration),
      type: step.maneuver.type,
      modifier: step.maneuver.modifier,
      location: toMapCoordinate(step.maneuver.location),
    })));
    if (steps.length < 2 || steps[0]?.type !== "depart" || steps.at(-1)?.type !== "arrive" ||
        !steps.every((step) => isCoordinate(step.location) && Number.isFinite(step.distance_km) &&
          step.distance_km >= 0)) return null;

    return { geometry, steps, distanceKm: route.distance / 1000, seconds: route.duration };
  } catch {
    return null;
  }
}

function sameCoordinate([latA, lonA]: Coordinate, [latB, lonB]: Coordinate) {
  return latA === latB && lonA === lonB;
}

async function planRoute(
  route: GraphRoute,
  originGps?: Coordinate,
  destinationGps?: Coordinate,
  requestRoadGeometry = true
) {
  const path = [...route.path];
  const coordinates = path.map((city) => CITY_COORDS[city]);
  const legDistances = path.slice(1).map((city, index) =>
    ADJACENCY.get(path[index])!.find((edge) => edge.to === city)!.distance
  );

  if (originGps) {
    if (!sameCoordinate(originGps, coordinates[0])) {
      legDistances.unshift(haversineDistance(...originGps, ...coordinates[0]));
      path.unshift("Your Location");
      coordinates.unshift(originGps);
    } else {
      path[0] = "Your Location";
    }
  }
  if (destinationGps) {
    const last = coordinates.length - 1;
    if (!sameCoordinate(destinationGps, coordinates[last])) {
      legDistances.push(haversineDistance(...coordinates[last], ...destinationGps));
      path.push("Your Location");
      coordinates.push(destinationGps);
    } else {
      path[last] = "Your Location";
    }
  }

  if (requestRoadGeometry) {
    // Route from the exact GPS endpoint without a detour through its nearest city center.
    const roadPath = route.path.length === 1 ? [path[0], path[path.length - 1]] : [...route.path];
    const roadCoordinates = route.path.length === 1
      ? [coordinates[0], coordinates[coordinates.length - 1]]
      : route.path.map((city) => CITY_COORDS[city]);
    if (originGps) {
      roadPath[0] = "Your Location";
      roadCoordinates[0] = originGps;
    }
    if (destinationGps) {
      roadPath[roadPath.length - 1] = "Your Location";
      roadCoordinates[roadCoordinates.length - 1] = destinationGps;
    }

    const road = await fetchRoadRoute(roadCoordinates);
    if (road) {
      const estimatedSeconds = road.seconds * 1.1;
      return {
        path: roadPath,
        coordinates: roadCoordinates,
        geometry: road.geometry,
        geometry_is_approximate: false,
        distance: Number(road.distanceKm.toFixed(2)),
        time: formatDuration(estimatedSeconds),
        steps: road.steps,
        hours: Number((estimatedSeconds / 3600).toFixed(2)),
        method: "real_road_network",
        osrm_time: formatDuration(road.seconds),
      };
    }
  }

  const distance = legDistances.reduce((sum, length) => sum + length, 0);
  const hours = distance / 70;
  const steps: RouteStep[] = path.map((city, index) => {
    const isDestination = index === path.length - 1;
    const label = city === "Your Location" ? "your location" : city;
    return {
      instruction: index === 0 ? `Depart from ${label}` : isDestination
        ? `Arrive at ${label}`
        : `Continue through ${label}`,
      distance_km: Number((legDistances[index] ?? 0).toFixed(4)),
      location: coordinates[index],
      type: index === 0 ? "depart" : isDestination ? "arrive" : "continue",
    };
  });

  return {
    path,
    coordinates,
    geometry: coordinates,
    geometry_is_approximate: true,
    distance: Number(distance.toFixed(2)),
    time: formatDuration(hours * 3600),
    steps,
    hours: Number(hours.toFixed(2)),
    method: "highway_dijkstra",
    osrm_time: null,
  };
}

function findAlternate(route: GraphRoute): GraphRoute | null {
  let best: GraphRoute | null = null;
  const source = route.path[0];
  const destination = route.path[route.path.length - 1];
  for (let index = 1; index < route.path.length; index++) {
    const excluded = [route.path[index - 1], route.path[index]].sort().join("-");
    const candidate = dijkstra(source, destination, new Set([excluded]));
    if (candidate && (!best || candidate.distance < best.distance)) best = candidate;
  }
  return best;
}

export async function computeDijkstraRoute(
  sourceInput: string,
  destinationInput: string,
  sourceCoord?: Coordinate,
  destinationCoord = sourceCoord
): Promise<ComputedRoute> {
  const origin = getEndpoint(sourceInput, "Source", sourceCoord);
  const target = getEndpoint(destinationInput, "Destination", destinationCoord);
  if (sameCoordinate(origin.gps ?? CITY_COORDS[origin.city], target.gps ?? CITY_COORDS[target.city])) {
    throw new RouteInputError("Source and destination cannot be the same", 400);
  }

  const primary = dijkstra(origin.city, target.city);
  if (!primary) {
    throw new RouteInputError(`No connected highway route found between ${origin.city} and ${target.city}`, 404);
  }

  const alternate = findAlternate(primary);
  const [main, alternative] = await Promise.all([
    planRoute(primary, origin.gps, target.gps),
    alternate && planRoute(alternate, origin.gps, target.gps, OSRM_BASE !== DEMO_OSRM),
  ]);

  const { method, hours, osrm_time, ...plan } = main;
  return {
    ...plan,
    alternate_routes: alternative ? [alternative.path] : [],
    alternate_route_details: alternative ? [alternative] : [],
    prediction_method: method,
    predicted_hours: hours,
    ml_estimated_time: formatDuration((plan.distance / 70) * 3600),
    osrm_estimated_time: osrm_time,
    source: origin.city,
    destination: target.city,
  };
}
