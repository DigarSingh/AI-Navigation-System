"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import type { Map as LeafletMap, Marker, Polyline } from "leaflet";
import type { RouteData } from "@/app/page";
import {
  Loader2,
  LocateFixed,
  Layers,
  Map as MapIcon,
  Globe,
  Mountain,
  Minus,
  Plus,
  X,
} from "lucide-react";
import { getRouteTollPlazas } from "@/lib/tolls";
import { getRouteAmenities } from "@/lib/amenities";

interface MapViewProps {
  routeData: RouteData | null;
  loading: boolean;
  theme?: "light" | "dark";
  userLocation?: [number, number] | null;
  onLocateMe?: () => void;
  planningPanelRef?: RefObject<HTMLElement | null>;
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
const layerChoices = [
  { type: "streets", name: "Default", Icon: MapIcon },
  { type: "satellite", name: "Satellite", Icon: Globe },
  { type: "terrain", name: "Terrain", Icon: Mountain },
] as const;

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
  planningPanelRef,
  locating = false,
  isNavigating = false,
  isRoutePreview = false,
  activeCarPosition = null,
  carHeading = 0,
  isMapFollowActive = true,
  onUserFollowChange,
}: MapViewProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const controlsRef = useRef<HTMLDivElement>(null);
  const layersButtonRef = useRef<HTMLButtonElement>(null);
  const layersId = useId();
  const [leaflet, setLeaflet] = useState<{ L: Leaflet; map: LeafletMap } | null>(null);
  const [zoom, setZoom] = useState(5);
  const [mapType, setMapType] = useState<MapType>("streets");
  const [showMapTypeMenu, setShowMapTypeMenu] = useState(false);
  const [showTolls, setShowTolls] = useState(true);
  const [showFuel, setShowFuel] = useState(true);
  const [showCng, setShowCng] = useState(true);
  const [showEv, setShowEv] = useState(true);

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
      setLeaflet({ L, map: instance });
    });

    return () => {
      disposed = true;
      resizeObserver?.disconnect();
      map?.remove();
    };
  }, []);

  useEffect(() => {
    if (!showMapTypeMenu) return;

    const closeOutsideControls = (event: PointerEvent) => {
      if (event.target instanceof Node && !controlsRef.current?.contains(event.target)) {
        setShowMapTypeMenu(false);
      }
    };
    document.addEventListener("pointerdown", closeOutsideControls);
    return () => document.removeEventListener("pointerdown", closeOutsideControls);
  }, [showMapTypeMenu]);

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
    const container = map.getContainer();
    const panel = planningPanelRef?.current;
    let fittedWidth = 0;
    let fittedHeight = 0;
    let fittedPadding = 0;
    const updateLayout = () => {
      const { x: width, y: height } = map.getSize();
      const desktop = width >= 1024;
      const mapRect = container.getBoundingClientRect();
      const panelRect = panel?.getBoundingClientRect();
      const panelInset = !desktop && panelRect?.height ? Math.max(0, mapRect.bottom - panelRect.top) : 0;
      container.style.setProperty("--map-attribution-offset", `${panelInset}px`);

      if (!roadPath?.length || width <= 0 || height <= 0) return;
      if (fittedWidth && panelInset > height / 2) return;

      const leftPadding = desktop && panelRect?.width ? Math.max(0, panelRect.right - mapRect.left) + 24 : 24;
      const bottomPadding = desktop ? 40 : Math.min(panelInset + 20, Math.round(height * 0.48));
      if (width === fittedWidth && height === fittedHeight && bottomPadding === fittedPadding) return;
      fittedWidth = width;
      fittedHeight = height;
      fittedPadding = bottomPadding;

      map.fitBounds(L.latLngBounds(roadPath), {
        paddingTopLeft: [leftPadding, desktop ? 32 : 68],
        paddingBottomRight: [24, bottomPadding],
        maxZoom: 14,
        animate: false,
      });
    };

    const panelObserver = new ResizeObserver(updateLayout);
    if (panel) panelObserver.observe(panel);
    map.on("resize", updateLayout);
    updateLayout();
    if (!roadPath?.length && userLocation) map.setView(userLocation, 11);
    return () => {
      panelObserver.disconnect();
      map.off("resize", updateLayout);
      container.style.removeProperty("--map-attribution-offset");
    };
  }, [leaflet, isNavigating, planningPanelRef, roadPath, userLocation]);

  const closeLayers = () => {
    setShowMapTypeMenu(false);
    layersButtonRef.current?.focus();
  };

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

        tollMarker.bindPopup(routePopup(
          plaza.name,
          plaza.highway,
          ...(plaza.distanceFromStartKm == null ? [] : [`Approx. route position: ${plaza.distanceFromStartKm} km`]),
          `Estimated FASTag fee: ₹${plaza.standardFeeInr}`,
        ));

        markers.push(tollMarker);
      });
    }

    overlayData.amenities.forEach((amenity) => {
      if (amenity.type === "fuel" && !showFuel) return;
      if (amenity.type === "cng" && !showCng) return;
      if (amenity.type === "ev" && !showEv) return;

      let badgeHtml = "⛽";
      let badgeClass = "fuel-station-badge";

      if (amenity.type === "cng") {
        badgeHtml = "CNG";
        badgeClass = "cng-station-badge";
      } else if (amenity.type === "ev") {
        badgeHtml = "⚡";
        badgeClass = "ev-station-badge";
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

      amenityMarker.bindPopup(routePopup(
        amenity.name,
        `Approx. route position: ${amenity.distanceFromStartKm} km`,
        ...amenity.facilities,
      ));

      markers.push(amenityMarker);
    });
    return () => { markers.forEach((marker) => marker.remove()); };
  }, [leaflet, overlayData, showTolls, showFuel, showCng, showEv]);

  const overlays = [
    { label: "Estimated tolls", visible: showTolls, setVisible: setShowTolls, color: "bg-amber-500" },
    { label: "Sample fuel stops", visible: showFuel, setVisible: setShowFuel, color: "bg-blue-600" },
    { label: "Sample CNG stops", visible: showCng, setVisible: setShowCng, color: "bg-emerald-600" },
    { label: "Sample EV stops", visible: showEv, setVisible: setShowEv, color: "bg-violet-600" },
  ];
  const controlButton = "h-11 min-w-11 shrink-0 flex items-center justify-center rounded-xl transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-500 disabled:opacity-40 touch-manipulation";
  const controlColor = "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800";

  return (
    <div className={`relative h-full w-full overflow-hidden bg-slate-100 dark:bg-slate-950 ${isNavigating
      ? "[&_.leaflet-bottom.leaflet-right]:bottom-[4.9rem]"
      : "[&_.leaflet-bottom.leaflet-right]:bottom-[max(0px,calc(var(--map-attribution-offset,0px)_-_var(--safe-area-bottom,0px)))]"
    }`}>
      {loading && (
        <div role="status" className="absolute inset-0 z-[1001] flex items-center justify-center bg-white/45 dark:bg-slate-950/60">
          <div className="glass-panel flex items-center gap-3 rounded-2xl px-5 py-4">
            <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-100">Finding route…</span>
          </div>
        </div>
      )}

      <div
        ref={mapRef}
        role="region"
        aria-label="Road map"
        className="h-full w-full"
      />

      <div
        ref={controlsRef}
        role="group"
        aria-label="Map controls"
        onKeyDown={(event) => {
          if (showMapTypeMenu && event.key === "Escape") {
            event.stopPropagation();
            closeLayers();
          }
        }}
        className={`absolute right-[calc(0.75rem+var(--safe-area-right,0px))] z-[1000] ${isNavigating
          ? "bottom-[calc(6rem+var(--safe-area-bottom,0px))]"
          : "top-3 lg:top-auto lg:bottom-7"
        }`}
      >
        <div className="glass-panel flex items-center gap-0.5 rounded-2xl p-0.5 shadow-lg">
          <button
            type="button"
            onClick={() => leaflet?.map.zoomOut(1, { animate: false })}
            disabled={!leaflet || zoom <= minZoom}
            aria-label="Zoom out"
            title="Zoom out"
            className={`${controlButton} ${controlColor}`}
          >
            <Minus aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => leaflet?.map.zoomIn(1, { animate: false })}
            disabled={!leaflet || zoom >= maxZoom}
            aria-label="Zoom in"
            title="Zoom in"
            className={`${controlButton} ${controlColor}`}
          >
            <Plus aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            ref={layersButtonRef}
            type="button"
            onClick={() => setShowMapTypeMenu((open) => !open)}
            aria-label="Change map view"
            aria-expanded={showMapTypeMenu}
            aria-controls={showMapTypeMenu ? layersId : undefined}
            title="Map layers and route overlays"
            className={`${controlButton} ${showMapTypeMenu ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300" : controlColor}`}
          >
            <Layers aria-hidden="true" className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={handleCenterOnUser}
            disabled={isNavigating ? !leaflet || !activeCarPosition : locating}
            className={`${controlButton} gap-1.5 ${needsRecenter
              ? "bg-emerald-700 text-white hover:bg-emerald-800 dark:bg-emerald-400 dark:text-emerald-950 dark:hover:bg-emerald-300 md:px-3"
              : controlColor
            }`}
            title={centerLabel}
            aria-label={centerLabel}
          >
            {locating && !isNavigating ? (
              <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin" />
            ) : (
              <LocateFixed aria-hidden="true" className="h-5 w-5" />
            )}
            {needsRecenter && <span className="hidden whitespace-nowrap text-xs font-bold md:inline">Re-center</span>}
          </button>
        </div>

        {showMapTypeMenu && (
          <section
            id={layersId}
            aria-label="Map layers"
            className={`glass-panel absolute right-0 w-[min(17rem,calc(100vw_-_1.5rem))] overflow-y-auto overscroll-contain rounded-2xl px-3 pb-3 shadow-xl ${isNavigating
              ? "bottom-full mb-2 max-h-[max(4.5rem,calc(100dvh_-_17rem_-_var(--safe-area-top,0px)_-_var(--safe-area-bottom,0px)))]"
              : "top-full mt-2 max-h-[calc(100dvh_-_8rem)] lg:bottom-full lg:top-auto lg:mb-2 lg:mt-0"
            }`}
          >
            <div className="flex min-h-11 items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Map layers</h2>
              <button
                type="button"
                onClick={closeLayers}
                aria-label="Close map layers"
                className={`${controlButton} ${controlColor}`}
              >
                <X aria-hidden="true" className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {layerChoices.map(({ type, name, Icon }) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={mapType === type}
                  onClick={() => {
                    setMapType(type);
                    closeLayers();
                  }}
                  className={`flex min-h-14 flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2 text-xs font-semibold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500 ${mapType === type
                    ? "border-emerald-600/40 bg-emerald-50 text-emerald-800 dark:border-emerald-400/40 dark:bg-emerald-950 dark:text-emerald-300"
                    : "border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  }`}
                >
                  <Icon aria-hidden="true" className="h-4 w-4" />
                  {name}
                </button>
              ))}
            </div>

            {(routeData || userLocation) && (
              <div className="mt-3 border-t border-slate-200 pt-3 dark:border-slate-700">
                <h3 className="mb-2 text-xs font-semibold text-slate-900 dark:text-slate-100">Map legend</h3>
                <ul className="grid grid-cols-2 gap-x-2 gap-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  {routeData && (
                    <>
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-emerald-500" />Start</li>
                      <li className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-red-500" />Destination</li>
                      <li className="col-span-2 flex items-center gap-2">
                        <span className="h-1 w-4 rounded-full" style={{ background: routeColor }} />
                        {routeIsApproximate ? "Approximate route" : "Highway route"}
                      </li>
                    </>
                  )}
                  {userLocation && !isNavigating && (
                    <li className="col-span-2 flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-blue-500" />Your location</li>
                  )}
                </ul>
              </div>
            )}

            {routeData && (
              <div className="mt-3 border-t border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Route overlays</h3>
                  <button
                    type="button"
                    onClick={toggleAllAmenities}
                    className="min-h-11 rounded-md px-1.5 text-xs font-semibold text-emerald-700 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-500 dark:text-emerald-300"
                  >
                    {overlays.some(({ visible }) => visible) ? "Hide all" : "Show all"}
                  </button>
                </div>
                {overlays.map(({ label, visible, setVisible, color }) => (
                  <label key={label} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800">
                    <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${color}`} />
                    <span className="flex-1">{label}</span>
                    <input
                      type="checkbox"
                      checked={visible}
                      onChange={(event) => setVisible(event.target.checked)}
                      className="h-4 w-4 accent-emerald-700 dark:accent-emerald-400"
                    />
                  </label>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
