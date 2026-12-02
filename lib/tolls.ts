import { coordinateAtDistance, nearestRoutePosition, routeDistancesKm } from "./route-overlay-geometry";

export interface TollPlaza {
  id: string;
  name: string;
  coordinate: [number, number];
  highway: string;
  standardFeeInr: number;
  distanceFromStartKm?: number;
}

interface CatalogTollPlaza {
  id: string;
  name: string;
  rawCoordinate: [number, number];
  highway: string;
  standardFeeInr: number;
}

// Major known NHAI Toll Plazas along prime corridors
const KNOWN_TOLL_PLAZAS: CatalogTollPlaza[] = [
  // Delhi - Jaipur (NH 48)
  {
    id: "toll-kherki-daula",
    name: "Kherki Daula Toll Plaza",
    rawCoordinate: [28.4035, 76.9856],
    highway: "NH 48 (Delhi-Gurugram Expy)",
    standardFeeInr: 85,
  },
  {
    id: "toll-shahjahanpur",
    name: "Shahjahanpur Toll Plaza",
    rawCoordinate: [28.0536, 76.4357],
    highway: "NH 48 (Delhi-Jaipur Highway)",
    standardFeeInr: 175,
  },
  {
    id: "toll-manoharpur",
    name: "Manoharpur Toll Plaza",
    rawCoordinate: [27.3023, 75.9524],
    highway: "NH 48",
    standardFeeInr: 105,
  },
  {
    id: "toll-daulatpura",
    name: "Daulatpura Toll Plaza",
    rawCoordinate: [27.0542, 75.8012],
    highway: "NH 48 (Jaipur Bypass)",
    standardFeeInr: 75,
  },

  // Mumbai - Pune Expressway
  {
    id: "toll-khalapur",
    name: "Khalapur Toll Plaza",
    rawCoordinate: [18.8152, 73.2758],
    highway: "Mumbai-Pune Expressway",
    standardFeeInr: 165,
  },
  {
    id: "toll-talegaon",
    name: "Talegaon Toll Plaza",
    rawCoordinate: [18.7324, 73.6821],
    highway: "Mumbai-Pune Expressway",
    standardFeeInr: 155,
  },

  // Delhi - Agra (Yamuna Expressway / NH 19)
  {
    id: "toll-jewar",
    name: "Jewar Toll Plaza",
    rawCoordinate: [28.1256, 77.5524],
    highway: "Yamuna Expressway",
    standardFeeInr: 150,
  },
  {
    id: "toll-mathura",
    name: "Mathura Toll Plaza",
    rawCoordinate: [27.5621, 77.6892],
    highway: "NH 19 (Delhi-Kolkata)",
    standardFeeInr: 140,
  },

  // Bangalore - Chennai (NH 44 / NH 48)
  {
    id: "toll-attibele",
    name: "Attibele Toll Plaza",
    rawCoordinate: [12.7834, 77.7712],
    highway: "NH 44 (Hosur Road)",
    standardFeeInr: 70,
  },
  {
    id: "toll-krishnagiri",
    name: "Krishnagiri Toll Plaza",
    rawCoordinate: [12.5284, 78.2145],
    highway: "NH 44",
    standardFeeInr: 105,
  },
  {
    id: "toll-pallikonda",
    name: "Pallikonda Toll Plaza",
    rawCoordinate: [12.8762, 78.9521],
    highway: "NH 48",
    standardFeeInr: 110,
  },
  {
    id: "toll-chennasamudram",
    name: "Chennasamudram Toll Plaza",
    rawCoordinate: [12.9234, 79.3521],
    highway: "NH 48",
    standardFeeInr: 80,
  },

  // Ahmedabad - Vadodara (NE 1)
  {
    id: "toll-anand",
    name: "Anand Express Toll Plaza",
    rawCoordinate: [22.6521, 72.9842],
    highway: "National Expressway 1",
    standardFeeInr: 125,
  },

  // Delhi - Chandigarh (NH 44)
  {
    id: "toll-murthal",
    name: "Murthal (Sonipat) Toll Plaza",
    rawCoordinate: [29.0234, 77.0854],
    highway: "NH 44 (GT Road)",
    standardFeeInr: 85,
  },
  {
    id: "toll-panipat",
    name: "Panipat Elevated Toll Plaza",
    rawCoordinate: [29.3921, 76.9741],
    highway: "NH 44",
    standardFeeInr: 50,
  },
  {
    id: "toll-karnal",
    name: "Karnal Toll Plaza",
    rawCoordinate: [29.6912, 76.9854],
    highway: "NH 44",
    standardFeeInr: 135,
  },
  {
    id: "toll-ghaggar",
    name: "Ghaggar (Ambala) Toll Plaza",
    rawCoordinate: [30.3421, 76.8124],
    highway: "NH 44",
    standardFeeInr: 90,
  },

  // Pune - Bangalore (NH 48)
  {
    id: "toll-khed-shivapur",
    name: "Khed Shivapur Toll Plaza",
    rawCoordinate: [18.3541, 73.8562],
    highway: "NH 48",
    standardFeeInr: 115,
  },
  {
    id: "toll-anewadi",
    name: "Anewadi (Satara) Toll Plaza",
    rawCoordinate: [17.8214, 73.9852],
    highway: "NH 48",
    standardFeeInr: 95,
  },
  {
    id: "toll-tasawade",
    name: "Tasawade (Karad) Toll Plaza",
    rawCoordinate: [17.2954, 74.2154],
    highway: "NH 48",
    standardFeeInr: 105,
  },
  {
    id: "toll-hattargi",
    name: "Hattargi Toll Plaza",
    rawCoordinate: [16.2145, 74.4521],
    highway: "NH 48",
    standardFeeInr: 95,
  },
];

export function getRouteTollPlazas(
  polyline: [number, number][],
  _totalDistanceKm: number
): TollPlaza[] {
  if (polyline.length < 2) return [];

  const distances = routeDistancesKm(polyline);
  const totalKm = distances[distances.length - 1];
  const matchedPlazas: TollPlaza[] = [];
  const matchedDistances: number[] = [];

  for (const catalogPlaza of KNOWN_TOLL_PLAZAS) {
    const { targetKm, offsetKm } = nearestRoutePosition(catalogPlaza.rawCoordinate, polyline, distances);
    if (offsetKm > 0.5 || targetKm < 0.1 || targetKm > totalKm - 0.1) continue;

    matchedPlazas.push({
      id: catalogPlaza.id,
      name: catalogPlaza.name,
      coordinate: catalogPlaza.rawCoordinate,
      highway: catalogPlaza.highway,
      standardFeeInr: catalogPlaza.standardFeeInr,
      distanceFromStartKm: Math.round(targetKm),
    });
    matchedDistances.push(targetKm);
  }

  // Use clearly labeled sample markers where the catalog has no nearby match.
  const targetSpacingKm = 65;
  for (let k = 1; k * targetSpacingKm < totalKm - 15; k++) {
    const targetKm = k * targetSpacingKm;
    if (matchedDistances.some((position) => Math.abs(position - targetKm) < 25)) continue;

    matchedPlazas.push({
      id: `sample-toll-${targetKm}`,
      name: "Sample toll point",
      coordinate: coordinateAtDistance(polyline, distances, targetKm),
      highway: "Route corridor",
      standardFeeInr: 90 + ((k * 15) % 45),
      distanceFromStartKm: targetKm,
    });
  }

  return matchedPlazas.sort(
    (a, b) => (a.distanceFromStartKm || 0) - (b.distanceFromStartKm || 0)
  );
}
