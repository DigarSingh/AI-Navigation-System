"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Map as LeafletMap, Marker, Polyline } from "leaflet";
import type { RouteData } from "@/app/page";
import {
  Loader2,
  LocateFixed,
  Layers,
  Map as MapIcon,
  Globe,
  Mountain,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
} from "lucide-react";
import { getRouteTollPlazas } from "@/lib/tolls";
import { getRouteAmenities } from "@/lib/amenities";

interface MapViewProps {
  routeData: RouteData | null;
  loading: boolean;
  theme?: "light" | "dark";
  userLocation?: [number, number] | null;
  onLocateMe?: () => void;
  locating?: boolean;
  isNavigating?: boolean;
  isRoutePreview?: boolean;
  activeCarPosition?: [number, number] | null;
  carHeading?: number;
  isMapFollowActive?: boolean;
  onUserFollowChange?: (following: boolean) => void;
}

const tileLayers = {
  streets: {
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri, Maxar, Earthstar Geographics, CNES/Airbus DS",
  },
  terrain: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: "Tiles &copy; Esri &mdash; Sources: USGS, Esri",
  },
};

type MapType = keyof typeof tileLayers;
type Leaflet = typeof import("leaflet");

const minZoom = 0;
const maxZoom = 19;
const navigationZoom = 17;

function routePopup(title: string, ...details: string[]) {
  const popup = document.createElement("div");
  const heading = document.createElement("strong");
  heading.textContent = title;
  popup.append(heading);
  for (const detail of details) {
    const row = document.createElement("div");
    row.textContent = detail;
    popup.append(row);
  }
  return popup;
}

export default function MapView({
  routeData,
  loading,
  theme = "light",
  userLocation = null,
  onLocateMe,
  locating = false,
  isNavigating = false,
  isRoutePreview = false,
  activeCarPosition = null,
  carHeading = 0,
  isMapFollowActive = true,
  onUserFollowChange,
}: MapViewProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const [leaflet, setLeaflet] = useState<{ L: Leaflet; map: LeafletMap } | null>(null);
  const [zoom, setZoom] = useState(5);
  const [mapType, setMapType] = useState<MapType>("streets");
  const [showMapTypeMenu, setShowMapTypeMenu] = useState(false);
  const [showTolls, setShowTolls] = useState(true);
  const [showFuel, setShowFuel] = useState(true);
  const [showCng, setShowCng] = useState(true);
  const [showEv, setShowEv] = useState(true);
  const [isLegendCollapsed, setIsLegendCollapsed] = useState(false);

  const zoomingRef = useRef(false);
  const polylineRef = useRef<Polyline | null>(null);
  const userMarkerRef = useRef<Marker | null>(null);
  const navCarMarkerRef = useRef<Marker | null>(null);
  const previousHeadingRef = useRef(0);

  const roadPath =
    routeData?.geometry && routeData.geometry.length >= 2
      ? routeData.geometry
      : routeData?.coordinates;
  const distance = routeData?.distance ?? 0;
  const routeIsApproximate = routeData?.geometry_is_approximate ?? false;
  const routeColor = mapType === "satellite" ? "#38bdf8" : theme === "dark" ? "#60a5fa" : "#2563eb";
  const needsRecenter = isNavigating && !isMapFollowActive;
  const centerLabel = isNavigating
    ? isRoutePreview ? "Re-center on route" : "Re-center on vehicle"
    : userLocation ? "Center map on your location" : "Locate your position";
  const overlayData = useMemo(() => ({
    tolls: roadPath ? getRouteTollPlazas(roadPath, distance) : [],
    amenities: roadPath ? getRouteAmenities(roadPath, distance) : [],
  }), [roadPath, distance]);

  useEffect(() => {
    const container = mapRef.current;
    if (!container) return;
    let disposed = false;
    let map: LeafletMap | undefined;
    let resizeObserver: ResizeObserver | undefined;

    import("leaflet").then((L) => {
      if (disposed) return;
      const instance = L.map(container, { zoomControl: false, minZoom, maxZoom })
        .setView([22.5, 79.5], 5);
      map = instance;

      instance.on("zoomstart", () => {
        zoomingRef.current = true;
      });
      instance.on("zoomend", () => {
        zoomingRef.current = false;
        setZoom(instance.getZoom());
      });

      resizeObserver = new ResizeObserver(() => instance.invalidateSize());
      resizeObserver.observe(container);
      setIsLegendCollapsed(window.matchMedia("(max-width: 639px)").matches);
      setLeaflet({ L, map: instance });
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      map?.remove();
    };
  }, []);

  useEffect(() => {
    if (!leaflet) return;
    const { L, map } = leaflet;
    const { url, attribution } = tileLayers[mapType];
    const layer = L.tileLayer(url, { attribution, maxZoom }).addTo(map);
    map.getPane("tilePane")?.classList.toggle("filter-streets", mapType === "streets");
    return () => { layer.remove(); };
  }, [leaflet, mapType]);

  useEffect(() => {
    if (!leaflet || !isNavigating) return;
    const { map } = leaflet;
    const container = map.getContainer();
    const pauseFollowing = () => onUserFollowChange?.(false);
    const pauseForKeyboardPan = (event: KeyboardEvent) => {
      if (event.target === container && !event.altKey && !event.ctrlKey && !event.metaKey &&
          ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
        if (isMapFollowActive && !zoomingRef.current) map.stop();
        pauseFollowing();
      }
    };
    map.on("dragstart", pauseFollowing);
    container.addEventListener("keydown", pauseForKeyboardPan);
    return () => {
      map.off("dragstart", pauseFollowing);
      container.removeEventListener("keydown", pauseForKeyboardPan);
    };
  }, [leaflet, isNavigating, isMapFollowActive, onUserFollowChange]);

  useEffect(() => {
    if (!leaflet || !userLocation || isNavigating) return;
    const { L, map } = leaflet;
    const userMarker = L.marker(userLocation, {
      icon: L.divIcon({
        className: "gmaps-location-marker",
        html: `
          <div class="gmaps-location-pulse" style="position: absolute; top: -8px; left: -8px; width: 40px; height: 40px; border-radius: 50%; background: rgba(66, 133, 244, 0.45); pointer-events: none;"></div>
          <div class="gmaps-location-dot" style="position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background-color: #1a73e8; border: 3px solid #ffffff; box-shadow: 0 2px 6px rgba(0,0,0,0.45);"></div>
        `,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        popupAnchor: [0, -14],
      }),
      zIndexOffset: 1500,
    }).addTo(map);

    userMarker.bindPopup(routePopup("Your location", userLocation.map((coordinate) => coordinate.toFixed(4)).join(", ")));
    userMarkerRef.current = userMarker;

    return () => {
      userMarker.remove();
      userMarkerRef.current = null;
    };
  }, [leaflet, userLocation, isNavigating]);

  const handleCenterOnUser = () => {
    const map = leaflet?.map;
    if (isNavigating) {
      if (!activeCarPosition || !map) return;
      map.panTo(activeCarPosition, { animate: false });
      onUserFollowChange?.(true);
    } else if (userLocation && map) {
      map.setView(userLocation, 11);
      userMarkerRef.current?.openPopup();
    } else {
      onLocateMe?.();
    }
  };

  useEffect(() => {
    if (!leaflet) return;
    const { L, map } = leaflet;

    if (!isNavigating || !activeCarPosition) {
      navCarMarkerRef.current?.remove();
      navCarMarkerRef.current = null;
      return;
    }

    const marker = navCarMarkerRef.current;
    if (marker) {
      marker.setLatLng(activeCarPosition);
      const previous = previousHeadingRef.current;
      const rotation = previous + ((carHeading - (previous % 360) + 540) % 360) - 180;
      const rotator = marker.getElement()?.querySelector<HTMLElement>(".nav-car-rotator");
      if (rotator) rotator.style.transform = `rotate(${rotation}deg)`;
      previousHeadingRef.current = rotation;

      // Leaflet owns the camera during zoom gestures. GPS updates only pan the map.
      if (isMapFollowActive && !zoomingRef.current) {
        const vehicle = map.latLngToContainerPoint(activeCarPosition);
        if (vehicle.distanceTo(map.getSize().divideBy(2)) > 1) {
          map.panTo(activeCarPosition, { animate: true, duration: 0.35, noMoveStart: true });
        }
      }
      return;
    }

    previousHeadingRef.current = carHeading;
    navCarMarkerRef.current = L.marker(activeCarPosition, {
      icon: L.divIcon({
        className: "nav-car-icon-wrapper",
        html: `
          <div class="nav-car-rotator" style="transform: rotate(${carHeading}deg); transition: transform 0.25s cubic-bezier(0.4, 0, 0.2, 1); width: 44px; height: 44px; position: relative;">
            <div class="nav-vehicle-beam"></div>
            <div class="nav-vehicle-indicator">
              <div class="nav-vehicle-chevron"></div>
            </div>
          </div>
        `,
        iconSize: [44, 44],
        iconAnchor: [22, 22],
      }),
      zIndexOffset: 2500,
    }).addTo(map);

    map.invalidateSize();
    map.setView(activeCarPosition, navigationZoom, { animate: false });
  }, [leaflet, isNavigating, activeCarPosition, carHeading, isMapFollowActive, zoom]);

  useEffect(() => {
    if (!leaflet || !routeData || !roadPath?.length) return;
    const { L, map } = leaflet;

    const markers = routeData.coordinates.map((coord, index) => {
      const isStart = index === 0;
      const isDestination = index === routeData.coordinates.length - 1;
      const color = isStart ? "green" : isDestination ? "red" : "blue";
      const icon = L.icon({
        iconUrl: `https://raw.githubusercontent.com/pointhi/leaflet-color-markers/master/img/marker-icon-2x-${color}.png`,
        shadowUrl: "https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png",
        iconSize: [25, 41],
        iconAnchor: [12, 41],
        popupAnchor: [1, -34],
        shadowSize: [41, 41],
      });
      const label = isStart ? "Starting point" : isDestination ? "Destination" : `Via point ${index}`;
      return L.marker(coord, { icon })
        .bindPopup(routePopup(routeData.path[index] || label, label))
        .addTo(map);
    });

    const polyline = L.polyline(roadPath, {
      weight: 6,
      opacity: 0.95,
      dashArray: routeIsApproximate ? "9 10" : undefined,
    }).bindPopup(routePopup(
      routeIsApproximate ? "Approximate route" : "Route details",
      `Distance: ${routeData.distance.toFixed(2)} km`,
      `Est. travel time: ${routeData.time}`,
      `Connected cities: ${routeData.path.length}`,
    )).addTo(map);
    polylineRef.current = polyline;

    return () => {
      markers.forEach((marker) => marker.remove());
      polyline.remove();
      polylineRef.current = null;
    };
  }, [leaflet, routeData, roadPath, routeIsApproximate]);

  useEffect(() => {
    polylineRef.current?.setStyle({ color: routeColor });
  }, [leaflet, routeData, routeColor]);

  useEffect(() => {
    if (!leaflet || isNavigating) return;
    const { L, map } = leaflet;

    if (roadPath?.length) {
      map.invalidateSize();
      const desktop = window.matchMedia("(min-width: 640px)").matches;
      map.fitBounds(L.latLngBounds(roadPath), {
        // Account for the route sidebar on desktop and the bottom sheet on phones.
        paddingTopLeft: [desktop ? 450 : 24, 40],
        paddingBottomRight: [24, desktop ? 40 : 100],
        maxZoom: 14,
        animate: false,
      });
    } else if (userLocation) {
      map.setView(userLocation, 11);
    }
  }, [leaflet, isNavigating, roadPath, userLocation]);

  const toggleAllAmenities = () => {
    const show = !(showTolls || showFuel || showCng || showEv);
    setShowTolls(show);
    setShowFuel(show);
    setShowCng(show);
    setShowEv(show);
  };

  useEffect(() => {
    if (!leaflet) return;
    const { L, map } = leaflet;
    const markers: Marker[] = [];

    // Render the enabled toll estimates and sample stops.
    if (showTolls) {
      const tollIcon = L.divIcon({
        className: "nhai-toll-icon-wrapper",
        html: `<div class="nhai-toll-badge" title="Estimated toll">₹</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
        popupAnchor: [0, -14],
      });

      overlayData.tolls.forEach((plaza) => {
        const tollMarker = L.marker(plaza.coordinate, {
          icon: tollIcon,
          zIndexOffset: 800,
        }).addTo(map);

        tollMarker.bindPopup(`
          <div style="font-family: sans-serif; padding: 3px; min-width: 175px;">
            <div style="font-weight: 800; font-size: 13px; color: #b45309; display: flex; align-items: center; gap: 4px;">
              <span>🟡</span> ${plaza.name}
            </div>
            <div style="font-size: 11px; color: #64748b; margin-top: 3px;">
              Corridor: <strong>${plaza.highway}</strong>
            </div>
            ${
              plaza.distanceFromStartKm
                ? `<div style="font-size: 10px; color: #94a3b8; margin-top: 1px;">Route location: ~${plaza.distanceFromStartKm} km along highway</div>`
                : ""
            }
            <div style="font-size: 11px; font-weight: 700; color: #0f172a; margin-top: 4px; border-top: 1px dashed #cbd5e1; padding-top: 3px;">
              Estimated FASTag fee: ₹${plaza.standardFeeInr}
            </div>
          </div>
        `);

        markers.push(tollMarker);
      });
    }

    overlayData.amenities.forEach((amenity) => {
      if (amenity.type === "fuel" && !showFuel) return;
      if (amenity.type === "cng" && !showCng) return;
      if (amenity.type === "ev" && !showEv) return;

      let badgeHtml = "⛽";
      let badgeClass = "fuel-station-badge";
      let headerColor = "#1d4ed8";

      if (amenity.type === "cng") {
        badgeHtml = "CNG";
        badgeClass = "cng-station-badge";
        headerColor = "#15803d";
      } else if (amenity.type === "ev") {
        badgeHtml = "⚡";
        badgeClass = "ev-station-badge";
        headerColor = "#6d28d9";
      }

      const icon = L.divIcon({
        className: "amenity-icon-wrapper",
        html: `<div class="${badgeClass}" title="${amenity.name}">${badgeHtml}</div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        popupAnchor: [0, -14],
      });

      const amenityMarker = L.marker(amenity.coordinate, {
        icon,
        zIndexOffset: 700,
      }).addTo(map);

      amenityMarker.bindPopup(`
        <div style="font-family: sans-serif; padding: 3px; min-width: 185px;">
          <div style="font-weight: 800; font-size: 13px; color: ${headerColor}; display: flex; align-items: center; gap: 4px;">
            <span>${amenity.type === "fuel" ? "⛽" : amenity.type === "cng" ? "🟢" : "⚡"}</span> ${amenity.name}
          </div>
          <div style="font-size: 11px; color: #64748b; margin-top: 2px;">
            Approx. route position: ${amenity.distanceFromStartKm} km
          </div>
          <div style="font-size: 10px; color: #475569; margin-top: 4px; border-top: 1px dashed #cbd5e1; padding-top: 3px; line-height: 1.4;">
            ${amenity.facilities.map((f) => `<div>• ${f}</div>`).join("")}
          </div>
        </div>
      `);

      markers.push(amenityMarker);
    });
    return () => { markers.forEach((marker) => marker.remove()); };
  }, [leaflet, overlayData, showTolls, showFuel, showCng, showEv]);

  return (
    <div className="relative w-full h-full bg-slate-100 dark:bg-slate-950 overflow-hidden">
      {/* Loading Overlay */}
      {loading && (
        <div className="absolute inset-0 bg-white/60 dark:bg-slate-900/60 backdrop-blur-md z-[1000] flex items-center justify-center">
          <div className="glass-panel p-6 rounded-2xl flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
            <p className="text-sm font-bold text-gray-700 dark:text-gray-200">
              Calculating fastest highway route...
            </p>
          </div>
        </div>
      )}

      {/* Initial Map Prompt */}
      {!routeData && !loading && (
        <div className="absolute top-6 left-1/2 transform -translate-x-1/2 z-[1000] pointer-events-none max-w-md w-full px-4">
          <div className="glass-panel rounded-2xl p-4 text-center pointer-events-auto">
            <p className="text-sm font-bold text-gray-800 dark:text-gray-100 mb-1">
              Select Route or Use Live Location
            </p>
            <p className="text-xs text-gray-600 dark:text-gray-300 mb-3">
              Choose starting & destination cities across our 105-city Indian highway network.
            </p>
            <div className="glass-card rounded-xl p-2.5 text-left text-[11px] text-gray-600 dark:text-gray-400 space-y-1">
              <p className="font-bold text-gray-700 dark:text-gray-200">Network Highlights:</p>
              <p>• 105 Indian cities connected across 161 national highway corridors</p>
              <p>• Sample fuel, CNG and EV stops along the route</p>
              <p>• Estimated tolls for supported routes</p>
            </div>
          </div>
        </div>
      )}

      <div ref={mapRef} className="w-full h-full" />

      {/* Map Legend (Top-Right) with Interactive Show/Hide Toggles */}
      <div
        className={`absolute ${
          isNavigating
            ? "top-36 max-h-[max(3.25rem,calc(100%_-_19rem))] overflow-y-auto sm:top-44 sm:max-h-[max(3.25rem,calc(100%_-_20.5rem))] xl:top-4 xl:max-h-none"
            : "top-3 sm:top-4"
        } right-3 sm:right-4 glass-panel rounded-2xl p-2.5 sm:p-3 z-[1000] text-xs max-w-[210px] sm:max-w-[245px] transition-all shadow-2xl`}
      >
        {/* Header with Minimize/Collapse Toggle */}
        <div className="flex items-center justify-between gap-2 mb-2 pb-1.5 border-b border-slate-200/60 dark:border-slate-700/60">
          <span className="font-bold text-gray-800 dark:text-gray-200 text-[11px] uppercase tracking-wider">
            Map Legend
          </span>
          <button
            type="button"
            onClick={() => setIsLegendCollapsed(!isLegendCollapsed)}
            className="p-1 rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-700/60 text-slate-500 transition"
            title={isLegendCollapsed ? "Expand legend" : "Collapse legend"}
          >
            {isLegendCollapsed ? (
              <ChevronDown className="w-3.5 h-3.5" />
            ) : (
              <ChevronUp className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

          {!isLegendCollapsed && (
            <div className="space-y-1.5">
                {userLocation && !isNavigating && (
                  <div className="flex items-center gap-2 py-0.5">
                    <div className="w-3 h-3 rounded-full bg-blue-600 ring-2 ring-white shadow-sm flex-shrink-0"></div>
                    <span className="font-semibold text-blue-600 dark:text-blue-400">Your Location</span>
                  </div>
                )}
                <div className="flex items-center gap-2 py-0.5">
                  <div className="w-2.5 h-2.5 bg-green-500 rounded-full flex-shrink-0"></div>
                  <span className="font-medium text-gray-700 dark:text-gray-300">Start Point</span>
                </div>
                <div className="flex items-center gap-2 py-0.5">
                  <div className="w-2.5 h-2.5 bg-red-500 rounded-full flex-shrink-0"></div>
                  <span className="font-medium text-gray-700 dark:text-gray-300">Destination</span>
                </div>

                {/* Highway Route */}
                <div className="flex items-center gap-2 py-0.5">
                  <div className="w-5 h-1.5 bg-blue-600 dark:bg-blue-400 rounded-full flex-shrink-0"></div>
                  <span className="font-medium text-gray-700 dark:text-gray-300">
                    {routeIsApproximate ? "Approximate Route" : "Highway Route"}
                  </span>
                </div>

              {/* Interactive Amenities Toggle Section (Allows Hiding to reveal clean route) */}
              {routeData && (
                <div className="pt-2 border-t border-slate-200/60 dark:border-slate-700/60">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                      Route Overlays
                    </span>
                    <button
                      type="button"
                      onClick={toggleAllAmenities}
                      className="text-[10px] font-bold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      {showTolls || showFuel || showCng || showEv ? "Hide All" : "Show All"}
                    </button>
                  </div>

                  {/* NHAI Toll Plaza Toggle */}
                  <label className="flex items-center justify-between gap-2 p-1 rounded-lg hover:bg-slate-100/60 dark:hover:bg-slate-800/60 cursor-pointer select-none">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full bg-amber-500 text-white text-[10px] font-black flex items-center justify-center flex-shrink-0 shadow-sm">
                        ₹
                      </div>
                      <span className="text-gray-700 dark:text-gray-300 font-medium">Estimated Toll</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={showTolls}
                      onChange={(e) => setShowTolls(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-0 cursor-pointer accent-blue-600"
                    />
                  </label>

                  {/* Fuel Station Toggle */}
                  <label className="flex items-center justify-between gap-2 p-1 rounded-lg hover:bg-slate-100/60 dark:hover:bg-slate-800/60 cursor-pointer select-none">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full bg-blue-600 text-white text-[9px] flex items-center justify-center flex-shrink-0 shadow-sm">
                        ⛽
                      </div>
                      <span className="text-gray-700 dark:text-gray-300 font-medium">Sample Fuel Stops</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={showFuel}
                      onChange={(e) => setShowFuel(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-0 cursor-pointer accent-blue-600"
                    />
                  </label>

                  {/* Gas Station (CNG) Toggle */}
                  <label className="flex items-center justify-between gap-2 p-1 rounded-lg hover:bg-slate-100/60 dark:hover:bg-slate-800/60 cursor-pointer select-none">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[7.5px] font-black flex items-center justify-center flex-shrink-0 shadow-sm">
                        CNG
                      </div>
                      <span className="text-gray-700 dark:text-gray-300 font-medium">Sample CNG Stops</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={showCng}
                      onChange={(e) => setShowCng(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-0 cursor-pointer accent-blue-600"
                    />
                  </label>

                  {/* EV Fast Charger Toggle */}
                  <label className="flex items-center justify-between gap-2 p-1 rounded-lg hover:bg-slate-100/60 dark:hover:bg-slate-800/60 cursor-pointer select-none">
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 rounded-full bg-purple-600 text-white text-[9px] flex items-center justify-center flex-shrink-0 shadow-sm">
                        ⚡
                      </div>
                      <span className="text-gray-700 dark:text-gray-300 font-medium">Sample EV Stops</span>
                    </div>
                    <input
                      type="checkbox"
                      checked={showEv}
                      onChange={(e) => setShowEv(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-blue-600 focus:ring-0 cursor-pointer accent-blue-600"
                    />
                  </label>
                </div>
              )}
            </div>
          )}
        </div>

      {/* Floating map controls above the navigation status bar. */}
      <div
        className={`absolute ${
          isNavigating
            ? "bottom-24 flex-row items-center"
            : routeData
            ? "bottom-28 sm:bottom-6 flex-col items-end"
            : "bottom-6 flex-col items-end"
        } right-3 sm:right-4 z-[1000] flex gap-2.5 sm:gap-3 pointer-events-auto`}
      >
          <div className="glass-panel flex rounded-2xl overflow-hidden">
            <button
              type="button"
              onClick={() => leaflet?.map.zoomOut(1, { animate: false })}
              disabled={!leaflet || zoom <= minZoom}
              aria-label="Zoom out"
              title="Zoom out"
              className="w-12 h-12 flex items-center justify-center border-r border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 focus-visible:outline focus-visible:-outline-offset-2 touch-manipulation"
            >
              <Minus className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => leaflet?.map.zoomIn(1, { animate: false })}
              disabled={!leaflet || zoom >= maxZoom}
              aria-label="Zoom in"
              title="Zoom in"
              className="w-12 h-12 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 disabled:opacity-40 focus-visible:outline focus-visible:-outline-offset-2 touch-manipulation"
            >
              <Plus className="w-5 h-5" />
            </button>
          </div>
          {/* Map Type (Layers) Quick Selector Button */}
          <div className="relative">
            {showMapTypeMenu && (
              <div className={`absolute ${isNavigating ? "bottom-14 -right-14" : "bottom-0 right-14"} glass-panel rounded-2xl p-2.5 shadow-2xl flex items-center gap-2 border border-white/60 dark:border-white/10 z-[1001] animate-in fade-in slide-in-from-right-4 duration-200 whitespace-nowrap`}>
                <button
                  type="button"
                  onClick={() => {
                    setMapType("streets");
                    setShowMapTypeMenu(false);
                  }}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl text-[11px] font-bold transition ${
                    mapType === "streets"
                      ? "bg-blue-600 text-white shadow-md ring-2 ring-blue-400"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <div className="w-12 h-10 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 flex items-center justify-center bg-slate-200 dark:bg-slate-700">
                    <MapIcon className="w-5 h-5 text-blue-500" />
                  </div>
                  <span>Default</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMapType("satellite");
                    setShowMapTypeMenu(false);
                  }}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl text-[11px] font-bold transition ${
                    mapType === "satellite"
                      ? "bg-blue-600 text-white shadow-md ring-2 ring-blue-400"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <div className="w-12 h-10 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 flex items-center justify-center bg-emerald-950 text-emerald-300">
                    <Globe className="w-5 h-5" />
                  </div>
                  <span>Satellite</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMapType("terrain");
                    setShowMapTypeMenu(false);
                  }}
                  className={`flex flex-col items-center gap-1.5 p-2 rounded-xl text-[11px] font-bold transition ${
                    mapType === "terrain"
                      ? "bg-blue-600 text-white shadow-md ring-2 ring-blue-400"
                      : "hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  <div className="w-12 h-10 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700 flex items-center justify-center bg-amber-950 text-amber-300">
                    <Mountain className="w-5 h-5" />
                  </div>
                  <span>Terrain</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowMapTypeMenu(!showMapTypeMenu)}
              aria-label="Change map view"
              aria-expanded={showMapTypeMenu}
              className="w-12 h-12 rounded-2xl glass-panel hover:bg-white dark:hover:bg-slate-800 text-gray-700 dark:text-gray-200 shadow-2xl flex items-center justify-center transition transform active:scale-95 border border-white/60 dark:border-white/10 group"
              title="Change Map View (Default, Satellite, Terrain)"
            >
              <Layers className="w-5 h-5 text-blue-600 dark:text-blue-400 group-hover:rotate-12 transition-transform" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleCenterOnUser}
            disabled={isNavigating ? !leaflet || !activeCarPosition : locating}
            className={`h-12 shrink-0 rounded-2xl shadow-2xl flex items-center justify-center gap-2 transition active:scale-95 disabled:opacity-50 touch-manipulation focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-500 ${
              needsRecenter
                ? "w-12 md:w-auto md:px-3 bg-slate-900 text-white hover:bg-slate-800 border border-emerald-400/60"
                : "w-12 glass-panel hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
            }`}
            title={centerLabel}
            aria-label={centerLabel}
          >
            {locating && !isNavigating ? (
              <Loader2 className="w-5 h-5 text-blue-600 dark:text-blue-400 animate-spin" />
            ) : (
              <LocateFixed aria-hidden="true" className={`w-5 h-5 ${needsRecenter ? "text-emerald-300" : isNavigating || userLocation ? "text-blue-600 dark:text-blue-400" : ""}`} />
            )}
            {needsRecenter && <span className="hidden md:inline text-xs font-bold whitespace-nowrap">Re-center</span>}
          </button>
        </div>
    </div>
  );
}
