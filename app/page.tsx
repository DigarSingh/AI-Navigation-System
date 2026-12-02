"use client";

import { useState, useEffect, useRef } from "react";
import NavigationForm from "@/components/NavigationForm";
import MapView from "@/components/MapView";
import RouteDetails from "@/components/RouteDetails";
import NavigationHUD from "@/components/NavigationHUD";
import { CITY_COORDS, findNearestCity, isCoordinate, isGpsLocation } from "@/lib/cities";
import { bearing, canNavigateRoute, createRouteTracker, distanceMeters, smoothBearing } from "@/lib/navigation";
import type { RouteProgress } from "@/lib/navigation";
import { createOffRouteConfirmation } from "@/lib/rerouting";
import { readTheme, SYSTEM_DARK_QUERY, THEME_STORAGE_KEY } from "@/lib/theme";
import type { Theme } from "@/lib/theme";
import {
  ArrowRight,
  Compass,
  Sun,
  Moon,
  Map as MapIcon,
  ChevronDown,
  ChevronUp,
  Navigation,
} from "lucide-react";

export interface AlternateRouteDetail {
  path: string[];
  distance: number;
  time: string;
  hours: number;
  method: string;
  osrm_time?: string | null;
  coordinates?: [number, number][];
  geometry?: [number, number][];
  geometry_is_approximate?: boolean;
  steps?: RouteStep[];
}

export interface RouteStep {
  instruction: string;
  distance_km: number;
  duration?: string;
  type?: string;
  modifier?: string;
  location?: [number, number];
}

export interface RouteData {
  path: string[];
  distance: number;
  time: string;
  coordinates: [number, number][];
  geometry?: [number, number][];
  geometry_is_approximate?: boolean;
  steps?: RouteStep[];
  alternate_routes?: string[][];
  alternate_route_details?: AlternateRouteDetail[];
  prediction_method?: string;
  predicted_hours?: number;
  ml_estimated_time?: string;
  osrm_estimated_time?: string | null;
  source?: string;
  destination?: string;
}

const GPS_LOCATION = "Your Location";
const MAX_GUIDANCE_ACCURACY_METERS = 60;
const MAX_REROUTE_FIX_AGE_MS = 10000;
const REROUTE_TIMEOUT_MS = 12000;
const REROUTE_COOLDOWN_MS = 8000;
const REROUTE_RETRY_MS = 30000;

type Coordinate = [number, number];
type RouteRequest = { source: string; destination: string; userCoord?: Coordinate; destinationCoord?: Coordinate };

async function requestRoute(body: RouteRequest, signal: AbortSignal): Promise<RouteData> {
  const response = await fetch("/api/shortest-path", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.path?.length || !data?.coordinates?.length) {
    throw new Error(data?.error || "The route service could not return a route. Try again.");
  }
  return data;
}

function routeSteps(route: RouteData): RouteStep[] {
  if (route.steps?.length) return route.steps;

  return route.path.map((city, index) => ({
    instruction: index === 0 ? `Depart from ${city}` :
      index === route.path.length - 1 ? `Arrive in ${city}` : `Continue through ${city}`,
    distance_km: 0,
    location: route.coordinates[index],
  }));
}

function applyThemeClass(theme: Theme) {
  document.documentElement.classList.toggle("dark", theme === "dark");
}

export default function Home() {
  const [optimalRouteData, setOptimalRouteData] = useState<RouteData | null>(null);
  const [displayedRouteData, setDisplayedRouteData] = useState<RouteData | null>(null);
  const [isAlternateSelected, setIsAlternateSelected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>("light");

  // GPS real-time user location state
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [formValues, setFormValues] = useState({ source: "", destination: "" });
  const [gpsSelectionVersion, setGpsSelectionVersion] = useState(0);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  // Mobile drawer / sheet visibility toggle
  const [isMobilePanelOpen, setIsMobilePanelOpen] = useState(true);

  // Turn-by-Turn Live GPS Navigation Mode state
  const [isNavigating, setIsNavigating] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [progress, setProgress] = useState<RouteProgress | null>(null);
  const [isOffRoute, setIsOffRoute] = useState(false);
  const [reroutingStatus, setReroutingStatus] = useState<"idle" | "requesting" | "failed">("idle");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [activeCarPosition, setActiveCarPosition] = useState<[number, number] | null>(null);
  const [carHeading, setCarHeading] = useState(0);
  const [currentSpeedKmh, setCurrentSpeedKmh] = useState<number | null>(null);
  const [speedStatus, setSpeedStatus] = useState<"sensor" | "calculated" | "unavailable">("unavailable");
  const [gpsLost, setGpsLost] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState<number | null>(null);
  const [isMapFollowActive, setIsMapFollowActive] = useState(true);

  const watchIdRef = useRef<number | null>(null);
  const gpsRequestRef = useRef(0);
  const voiceEnabledRef = useRef(true);
  const routeRequestRef = useRef<AbortController | null>(null);
  const rerouteRequestRef = useRef<AbortController | null>(null);
  const planningPanelRef = useRef<HTMLElement | null>(null);
  const sessionThemeRef = useRef<Theme | null>(null);

  const steps = displayedRouteData ? routeSteps(displayedRouteData) : [];
  const isRoutePreview = Boolean(displayedRouteData && !canNavigateRoute(displayedRouteData));

  useEffect(() => {
    const systemTheme = window.matchMedia(SYSTEM_DARK_QUERY);
    const syncTheme = () => {
      const nextTheme = sessionThemeRef.current ?? readTheme() ?? (systemTheme.matches ? "dark" : "light");
      setTheme(nextTheme);
      applyThemeClass(nextTheme);
    };
    const syncStoredTheme = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY && event.key !== null) return;
      sessionThemeRef.current = null;
      syncTheme();
    };
    const themeFrame = window.requestAnimationFrame(syncTheme);
    systemTheme.addEventListener("change", syncTheme);
    window.addEventListener("storage", syncStoredTheme);

    return () => {
      window.cancelAnimationFrame(themeFrame);
      systemTheme.removeEventListener("change", syncTheme);
      window.removeEventListener("storage", syncStoredTheme);
      gpsRequestRef.current += 1;
      routeRequestRef.current?.abort();
      const reroute = rerouteRequestRef.current;
      rerouteRequestRef.current = null;
      reroute?.abort();
      const watchId = watchIdRef.current;
      watchIdRef.current = null;
      if (watchId !== null) navigator.geolocation?.clearWatch(watchId);
      window.speechSynthesis?.cancel();
    };
  }, []);

  const toggleTheme = () => {
    const nextTheme = document.documentElement.classList.contains("dark") ? "light" : "dark";
    sessionThemeRef.current = nextTheme;
    setTheme(nextTheme);
    applyThemeClass(nextTheme);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
    } catch {
      // Keep the theme for this session when storage is blocked.
    }
  };

  // Web Speech API - Voice Guidance
  const speakInstruction = (text: string) => {
    if (!voiceEnabledRef.current || !("speechSynthesis" in window)) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.lang = "en-IN";
      window.speechSynthesis.speak(utterance);
    } catch (e) {
      console.warn("Speech synthesis error:", e);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setGpsNotice("Device location requires a browser with geolocation on HTTPS or localhost.");
      return;
    }

    const requestId = ++gpsRequestRef.current;
    setLocating(true);
    setGpsNotice("Acquiring device location…");

    const onSuccess = ({ coords }: GeolocationPosition) => {
      if (requestId !== gpsRequestRef.current) return;
      const { latitude, longitude } = coords;
      const nearest = findNearestCity(latitude, longitude);
      setUserLocation([latitude, longitude]);
      setFormValues((values) => ({ ...values, source: GPS_LOCATION }));
      setGpsSelectionVersion((version) => version + 1);
      setGpsNotice(`GPS location acquired near ${nearest.city}.`);
      setLocating(false);
    };
    const onError = (positionError: GeolocationPositionError) => {
      if (requestId !== gpsRequestRef.current) return;
      setGpsNotice(positionError.code === positionError.PERMISSION_DENIED
        ? "Allow location access in your browser and try again."
        : "Could not acquire device location. Check your device settings and try again.");
      setLocating(false);
    };

    navigator.geolocation.getCurrentPosition(onSuccess, (positionError) => {
      if (requestId !== gpsRequestRef.current) return;
      if (positionError.code === positionError.PERMISSION_DENIED) {
        onError(positionError);
        return;
      }
      navigator.geolocation.getCurrentPosition(onSuccess, onError, {
        enableHighAccuracy: false, timeout: 10_000, maximumAge: 30_000,
      });
    }, { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 });
  };

  const stopNavigationWatch = () => {
    const reroute = rerouteRequestRef.current;
    rerouteRequestRef.current = null;
    reroute?.abort();
    if (watchIdRef.current !== null) {
      navigator.geolocation?.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  };

  const handleStartNavigation = () => {
    if (!displayedRouteData || loading) return;
    const geometry = displayedRouteData.geometry?.length
      ? displayedRouteData.geometry : displayedRouteData.coordinates;
    const start = geometry[0];
    if (!start) return;

    stopNavigationWatch();
    setIsNavigating(true);
    setCurrentStepIndex(0);
    setIsMobilePanelOpen(false);
    setIsMapFollowActive(true);
    setProgress(null);
    setIsOffRoute(false);
    setReroutingStatus("idle");
    setGpsLost(false);
    setGpsAccuracy(null);
    setCurrentSpeedKmh(null);
    setSpeedStatus("unavailable");
    setActiveCarPosition(start);
    setCarHeading(geometry[1] ? bearing(start, geometry[1]) : 0);

    if (isRoutePreview) return;
    if (!navigator.geolocation) {
      setGpsLost(true);
      return;
    }

    const destination = displayedRouteData.path.at(-1) ?? displayedRouteData.destination;
    const destinationCoord = destination && isGpsLocation(destination) ? displayedRouteData.coordinates.at(-1) : undefined;
    const confirmation = createOffRouteConfirmation();
    let track = createRouteTracker(geometry, steps);
    let activeSteps = steps;
    let previous: { position: [number, number]; timestamp: number } | null = null;
    let latestOffRouteFix: { position: Coordinate; accuracy: number; timestamp: number } | null = null;
    let lastGpsTimestamp = -Infinity;
    let nextRerouteAt = 0;
    let announcedStep = -1;
    let arrivalAnnounced = false;
    const pauseVoiceGuidance = () => {
      if (announcedStep < 0 || arrivalAnnounced) return;
      announcedStep = -1;
      window.speechSynthesis?.cancel();
    };

    const clearOffRouteConfirmation = () => {
      confirmation.reset();
      latestOffRouteFix = null;
      const request = rerouteRequestRef.current;
      rerouteRequestRef.current = null;
      request?.abort();
      setReroutingStatus("idle");
    };

    const updateProgress = (next: RouteProgress, replacedRoute = false) => {
      setProgress(next);
      setCurrentStepIndex(next.stepIndex);

      if (next.arrived) {
        arrivalAnnounced = true;
        speakInstruction("You have arrived at your destination.");
      } else if (next.stepIndex !== announcedStep || replacedRoute) {
        announcedStep = next.stepIndex;
        const step = activeSteps[next.stepIndex];
        const instruction = step.type !== "arrive" ? step.instruction : "";
        if (replacedRoute) speakInstruction(`New route found. ${instruction}`.trim());
        else if (instruction) speakInstruction(instruction);
      }
    };

    const rerouteFrom = async (position: Coordinate) => {
      if (!destination || rerouteRequestRef.current || Date.now() < nextRerouteAt) return;

      const request = new AbortController();
      rerouteRequestRef.current = request;
      nextRerouteAt = Date.now() + REROUTE_COOLDOWN_MS;
      setReroutingStatus("requesting");
      const timeout = window.setTimeout(() => request.abort(), REROUTE_TIMEOUT_MS);

      try {
        const route = await requestRoute({ source: GPS_LOCATION, destination, userCoord: position, destinationCoord }, request.signal);
        if (rerouteRequestRef.current !== request || !latestOffRouteFix) return;

        const updatedDestination = route.path.at(-1);
        const updatedCoordinate = route.coordinates.at(-1);
        const sameDestination = destinationCoord
          ? Boolean(updatedDestination && isGpsLocation(updatedDestination) && isCoordinate(updatedCoordinate) &&
            distanceMeters(destinationCoord, updatedCoordinate) < 1)
          : updatedDestination?.toLowerCase() === destination.toLowerCase();
        if (request.signal.aborted || !canNavigateRoute(route) || !sameDestination) {
          throw new Error("Road directions unavailable for the replacement route.");
        }

        const replacementSteps = routeSteps(route);
        const replacementTrack = createRouteTracker(route.geometry ?? [], replacementSteps);
        const next = replacementTrack?.(latestOffRouteFix.position, latestOffRouteFix.accuracy);
        if (!replacementTrack || !next || Date.now() - latestOffRouteFix.timestamp > MAX_REROUTE_FIX_AGE_MS) {
          throw new Error("The replacement route does not match the latest position.");
        }

        track = replacementTrack;
        activeSteps = replacementSteps;
        confirmation.reset();
        latestOffRouteFix = null;
        setOptimalRouteData(route);
        setDisplayedRouteData(route);
        setIsAlternateSelected(false);
        setIsOffRoute(false);
        setReroutingStatus("idle");
        updateProgress(next, true);
      } catch {
        if (rerouteRequestRef.current !== request) return;
        nextRerouteAt = Date.now() + REROUTE_RETRY_MS;
        setReroutingStatus("failed");
      } finally {
        window.clearTimeout(timeout);
        if (rerouteRequestRef.current === request) rerouteRequestRef.current = null;
      }
    };

    const watchId = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        if (watchIdRef.current !== watchId || !Number.isFinite(timestamp) || timestamp <= lastGpsTimestamp) return;
        lastGpsTimestamp = timestamp;
        const position: [number, number] = [coords.latitude, coords.longitude];
        setGpsAccuracy(coords.accuracy);
        setGpsLost(false);
        if (coords.accuracy > MAX_GUIDANCE_ACCURACY_METERS) {
          clearOffRouteConfirmation();
          previous = null;
          setCurrentSpeedKmh(null);
          setSpeedStatus("unavailable");
          pauseVoiceGuidance();
          return;
        }
        setActiveCarPosition(position);

        const displacement = previous ? distanceMeters(previous.position, position) : 0;
        const seconds = previous ? (timestamp - previous.timestamp) / 1000 : 0;
        const reliableDisplacement = displacement >= Math.max(3, coords.accuracy / 2);
        const sensorSpeed = coords.speed;
        if (sensorSpeed !== null && Number.isFinite(sensorSpeed) && sensorSpeed >= 0) {
          setCurrentSpeedKmh(sensorSpeed < 0.5 ? 0 : Math.round(sensorSpeed * 3.6));
          setSpeedStatus("sensor");
        } else if (seconds >= 1 && seconds < 30 && coords.accuracy <= 40) {
          setCurrentSpeedKmh(reliableDisplacement ? Math.round(displacement / seconds * 3.6) : 0);
          setSpeedStatus("calculated");
        } else if (seconds <= 0 || seconds >= 30 || coords.accuracy > 40) {
          setCurrentSpeedKmh(null);
          setSpeedStatus("unavailable");
        }

        const heading = coords.heading;
        if (heading !== null && Number.isFinite(heading) && heading >= 0 && (sensorSpeed ?? 0) > 0.8) {
          setCarHeading((current) => smoothBearing(current, heading));
        } else if (previous && reliableDisplacement) {
          const target = bearing(previous.position, position);
          setCarHeading((current) => smoothBearing(current, target));
        }
        if (!previous || seconds >= 1) previous = { position, timestamp };

        if (!track || arrivalAnnounced) return;
        const next = track(position, coords.accuracy);
        setIsOffRoute(!next);
        if (!next) {
          pauseVoiceGuidance();
          if (Date.now() - timestamp <= MAX_REROUTE_FIX_AGE_MS) {
            latestOffRouteFix = { position, accuracy: coords.accuracy, timestamp };
            if (confirmation.observe(timestamp)) void rerouteFrom(position);
          } else {
            clearOffRouteConfirmation();
          }
          return;
        }
        clearOffRouteConfirmation();
        updateProgress(next);
      },
      () => {
        if (watchIdRef.current !== watchId) return;
        clearOffRouteConfirmation();
        previous = null;
        setGpsLost(true);
        setCurrentSpeedKmh(null);
        setSpeedStatus("unavailable");
        pauseVoiceGuidance();
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 1000 }
    );
    watchIdRef.current = watchId;
  };

  const handleExitNavigation = () => {
    stopNavigationWatch();
    window.speechSynthesis?.cancel();
    setIsNavigating(false);
  };

  const showStep = (index: number) => {
    const step = steps[index];
    if (!step) return;
    setCurrentStepIndex(index);
    if (watchIdRef.current === null) {
      if (!isRoutePreview) speakInstruction(step.instruction);
      if (step.location) {
        setActiveCarPosition(step.location);
        const nextLocation = steps[index + 1]?.location;
        if (nextLocation) setCarHeading(bearing(step.location, nextLocation));
      }
    }
  };

  const handleToggleVoice = () => {
    voiceEnabledRef.current = !voiceEnabledRef.current;
    setVoiceEnabled(voiceEnabledRef.current);
    if (!voiceEnabledRef.current) window.speechSynthesis?.cancel();
  };

  const handleFindRoute = async (source: string, destination: string) => {
    routeRequestRef.current?.abort();
    const controller = new AbortController();
    routeRequestRef.current = controller;
    setFormValues({ source, destination });
    setLoading(true);
    setError(null);

    try {
      const bodyPayload: RouteRequest = {
        source, destination,
      };
      if (isGpsLocation(source) || isGpsLocation(destination)) {
        if (!userLocation) throw new Error("Use the GPS button to select your current location first.");
        bodyPayload.userCoord = userLocation;
      }

      const data = await requestRoute(bodyPayload, controller.signal);
      if (controller.signal.aborted) return;

      setIsAlternateSelected(false);
      setOptimalRouteData(data);
      setDisplayedRouteData(data);
      // On mobile, collapse details panel after finding route so map & route are immediately visible
      setIsMobilePanelOpen(false);
    } catch (err) {
      if (!controller.signal.aborted) {
        setError(err instanceof Error ? err.message : "Failed to find a route.");
      }
    } finally {
      if (routeRequestRef.current === controller) {
        routeRequestRef.current = null;
        setLoading(false);
      }
    }
  };

  const handleSelectAlternate = (alt: AlternateRouteDetail) => {
    if (!optimalRouteData) return;

    const coordinates = alt.coordinates ?? alt.path.map((city, index) => {
      if (isGpsLocation(city)) {
        const originalIndex = index === 0 ? 0 : optimalRouteData.coordinates.length - 1;
        return optimalRouteData.coordinates[originalIndex];
      }
      return CITY_COORDS[city];
    });
    if (coordinates.some((coordinate) => !coordinate)) return;

    setDisplayedRouteData({
      ...optimalRouteData,
      path: alt.path,
      distance: alt.distance,
      time: alt.time,
      coordinates,
      geometry: alt.geometry ?? coordinates,
      geometry_is_approximate: alt.geometry_is_approximate ?? !alt.steps?.length,
      steps: alt.steps,
      predicted_hours: alt.hours,
      ml_estimated_time: alt.method === "ml_random_forest" ? alt.time : undefined,
      osrm_estimated_time: alt.osrm_time,
      prediction_method: alt.method,
    });
    setIsAlternateSelected(true);
  };

  const handleResetToOptimal = () => {
    if (!optimalRouteData) return;
    setDisplayedRouteData(optimalRouteData);
    setIsAlternateSelected(false);
  };

  const themeAction = theme === "light" ? "Dark" : "Light";
  const routeStart = displayedRouteData?.path[0];
  const routeEnd = displayedRouteData?.path.at(-1);

  return (
    <main className="h-[100dvh] w-full flex flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {!isNavigating && (
        <header className="relative z-30 flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white pt-[var(--safe-area-top)] pl-[max(0.75rem,var(--safe-area-left))] pr-[max(0.75rem,var(--safe-area-right))] dark:border-slate-800 dark:bg-slate-950 lg:px-6">
          <div className="flex h-14 min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white dark:bg-blue-400 dark:text-slate-950">
              <Compass aria-hidden="true" className="h-5 w-5" />
            </div>
            <span className="truncate text-lg font-bold tracking-tight">NavIndia</span>
          </div>
          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${themeAction.toLowerCase()} mode`}
            aria-label={`Switch to ${themeAction.toLowerCase()} mode`}
            className="glass-input inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Moon aria-hidden="true" className="h-4 w-4 dark:hidden" />
            <Sun aria-hidden="true" className="hidden h-4 w-4 text-amber-300 dark:block" />
            <span className="dark:hidden">Dark</span>
            <span className="hidden dark:inline">Light</span>
          </button>
        </header>
      )}

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div className="absolute inset-0">
          <MapView
            routeData={displayedRouteData}
            loading={loading}
            theme={theme}
            userLocation={userLocation}
            onLocateMe={handleLocateMe}
            locating={locating}
            isNavigating={isNavigating}
            isRoutePreview={isRoutePreview}
            activeCarPosition={activeCarPosition}
            carHeading={carHeading}
            isMapFollowActive={isMapFollowActive}
            onUserFollowChange={setIsMapFollowActive}
            planningPanelRef={planningPanelRef}
          />
        </div>

        {!isNavigating && (
          <aside
            ref={planningPanelRef}
            aria-label="Route planner"
            className="glass-panel absolute bottom-[max(0.5rem,var(--safe-area-bottom))] left-[max(0.5rem,var(--safe-area-left))] right-[max(0.5rem,var(--safe-area-right))] z-20 mx-auto flex max-h-[min(74%,34rem)] max-w-xl flex-col overflow-hidden rounded-2xl md:max-h-[min(70%,41rem)] md:max-w-2xl lg:top-4 lg:left-4 lg:right-auto lg:bottom-4 lg:mx-0 lg:w-[22rem] lg:max-h-none lg:max-w-none xl:w-[25rem]"
          >
            <section id="route-planner" className={`min-h-0 flex-col lg:flex ${isMobilePanelOpen ? "flex" : "hidden"}`}>
              <div className="flex min-h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 px-3.5 dark:border-slate-700 sm:px-5">
                <h1 className="text-base font-bold tracking-tight sm:text-lg">
                  {displayedRouteData ? "Route details" : "Plan a route"}
                </h1>
                <button
                  type="button"
                  onClick={() => setIsMobilePanelOpen(false)}
                  aria-expanded="true"
                  aria-controls="route-planner"
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-slate-800 lg:hidden"
                >
                  <MapIcon aria-hidden="true" className="h-4 w-4" />
                  <span>View map</span>
                  <ChevronDown aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>

              <div className="min-h-0 overflow-y-auto overscroll-contain px-3.5 py-3 sm:px-5 sm:py-4">
                <NavigationForm
                  onSubmit={handleFindRoute}
                  loading={loading}
                  externalSource={gpsSelectionVersion ? GPS_LOCATION : undefined}
                  initialSource={formValues.source}
                  initialDestination={formValues.destination}
                  gpsSelectionVersion={gpsSelectionVersion}
                  externalGpsNotice={gpsNotice}
                  locating={locating}
                  onLocateMe={handleLocateMe}
                />
                {error && (
                  <p role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-200">
                    {error}
                  </p>
                )}
                {displayedRouteData && optimalRouteData && (
                  <RouteDetails
                    routeData={displayedRouteData}
                    onSelectAlternateRoute={handleSelectAlternate}
                    onResetToOptimal={handleResetToOptimal}
                    isAlternateSelected={isAlternateSelected}
                    onStartNavigation={loading ? undefined : handleStartNavigation}
                  />
                )}
              </div>
            </section>

            {!isMobilePanelOpen && (
              displayedRouteData ? (
                <div className="grid gap-3 p-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:px-4 lg:hidden">
                  <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-1.5 text-sm font-bold">
                      <span className="truncate" title={routeStart}>{routeStart}</span>
                      <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-500 dark:text-slate-400" />
                      <span className="truncate" title={routeEnd}>{routeEnd}</span>
                    </div>
                    <p className="mt-0.5 text-xs font-semibold tabular-nums text-slate-600 dark:text-slate-300">
                      {displayedRouteData.distance.toFixed(1)} km · {displayedRouteData.time}
                    </p>
                  </div>
                  <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                    <button
                      type="button"
                      onClick={handleStartNavigation}
                      disabled={loading}
                      className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-emerald-800 px-3 text-sm font-bold text-white hover:bg-emerald-900 disabled:opacity-60 dark:bg-emerald-300 dark:text-slate-950 dark:hover:bg-emerald-200"
                    >
                      <Navigation aria-hidden="true" className="h-4 w-4 shrink-0" />
                      {isRoutePreview ? "Preview Route" : "Start Navigation"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMobilePanelOpen(true)}
                      aria-expanded="false"
                      aria-controls="route-planner"
                      className="glass-input inline-flex min-h-11 items-center justify-center gap-1 rounded-xl px-3 text-sm font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Details
                      <ChevronUp aria-hidden="true" className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setIsMobilePanelOpen(true)}
                  aria-expanded="false"
                  aria-controls="route-planner"
                  className="flex min-h-12 items-center justify-between gap-2 px-4 text-sm font-bold text-emerald-800 dark:text-emerald-300 lg:hidden"
                >
                  <span>Plan a route</span>
                  <ChevronUp aria-hidden="true" className="h-5 w-5" />
                </button>
              )
            )}
          </aside>
        )}

        {isNavigating && displayedRouteData && (
          <NavigationHUD
            steps={steps}
            currentStepIndex={currentStepIndex}
            remainingDistanceKm={displayedRouteData.distance * (progress?.remainingFraction ?? 1)}
            distanceToManeuverKm={progress?.stepIndex === currentStepIndex ? progress.distanceToManeuverKm : undefined}
            remainingMinutes={displayedRouteData.predicted_hours === undefined ? undefined :
              displayedRouteData.predicted_hours * 60 * (progress?.remainingFraction ?? 1)}
            estimatedTime={displayedRouteData.time}
            isRoutePreview={isRoutePreview}
            isManeuverPreview={!!progress && progress.stepIndex !== currentStepIndex}
            isOffRoute={isOffRoute}
            reroutingStatus={reroutingStatus}
            arrived={progress?.arrived}
            voiceEnabled={voiceEnabled}
            currentSpeedKmh={currentSpeedKmh}
            speedStatus={speedStatus}
            gpsLost={gpsLost}
            gpsAccuracyMeters={gpsAccuracy}
            weakGps={(gpsAccuracy ?? 0) > MAX_GUIDANCE_ACCURACY_METERS}
            onToggleVoice={handleToggleVoice}
            onNextStep={() => showStep(currentStepIndex + 1)}
            onPrevStep={() => showStep(currentStepIndex - 1)}
            onExitNavigation={handleExitNavigation}
          />
        )}
      </div>
    </main>
  );
}
