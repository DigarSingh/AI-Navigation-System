"use client";

import { useState, useEffect, useRef } from "react";
import NavigationForm from "@/components/NavigationForm";
import MapView from "@/components/MapView";
import RouteDetails from "@/components/RouteDetails";
import NavigationHUD from "@/components/NavigationHUD";
import { CITY_COORDS, findNearestCity, isGpsLocation } from "@/lib/cities";
import { bearing, canNavigateRoute, createRouteTracker, distanceMeters, smoothBearing } from "@/lib/navigation";
import type { RouteProgress } from "@/lib/navigation";
import {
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

function routeSteps(route: RouteData): RouteStep[] {
  if (route.steps?.length) return route.steps;

  return route.path.map((city, index) => ({
    instruction: index === 0 ? `Depart from ${city}` :
      index === route.path.length - 1 ? `Arrive in ${city}` : `Continue through ${city}`,
    distance_km: 0,
    location: route.coordinates[index],
  }));
}

function applyThemeClass(theme: "light" | "dark") {
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.body.classList.toggle("dark", theme === "dark");
}

export default function Home() {
  const [optimalRouteData, setOptimalRouteData] = useState<RouteData | null>(null);
  const [displayedRouteData, setDisplayedRouteData] = useState<RouteData | null>(null);
  const [isAlternateSelected, setIsAlternateSelected] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  // GPS real-time user location state
  const [userLocation, setUserLocation] = useState<[number, number] | null>(null);
  const [locating, setLocating] = useState(false);
  const [formValues, setFormValues] = useState({ source: "", destination: "" });
  const [gpsSelectionVersion, setGpsSelectionVersion] = useState(0);
  const [gpsNotice, setGpsNotice] = useState<string | null>(null);

  // Mobile drawer / sheet visibility toggle
  const [isMobilePanelOpen, setIsMobilePanelOpen] = useState(false);

  // Turn-by-Turn Live GPS Navigation Mode state
  const [isNavigating, setIsNavigating] = useState(false);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [progress, setProgress] = useState<RouteProgress | null>(null);
  const [isOffRoute, setIsOffRoute] = useState(false);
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
  const touchStartYRef = useRef<number | null>(null);

  const steps = displayedRouteData ? routeSteps(displayedRouteData) : [];
  const isRoutePreview = Boolean(displayedRouteData && !canNavigateRoute(displayedRouteData));

  useEffect(() => {
    const themeFrame = window.requestAnimationFrame(() => {
      const savedTheme = localStorage.getItem("ai_nav_theme");
      const systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
      const initialTheme = savedTheme === "dark" || savedTheme === "light"
        ? savedTheme : systemPrefersDark ? "dark" : "light";
      setTheme(initialTheme);
      applyThemeClass(initialTheme);
    });

    return () => {
      window.cancelAnimationFrame(themeFrame);
      gpsRequestRef.current += 1;
      routeRequestRef.current?.abort();
      if (watchIdRef.current !== null) navigator.geolocation?.clearWatch(watchIdRef.current);
      window.speechSynthesis?.cancel();
    };
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    localStorage.setItem("ai_nav_theme", nextTheme);
    applyThemeClass(nextTheme);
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

    const track = createRouteTracker(geometry, steps);
    let previous: { position: [number, number]; timestamp: number } | null = null;
    let announcedStep = -1;
    let arrivalAnnounced = false;
    const pauseVoiceGuidance = () => {
      if (announcedStep < 0 || arrivalAnnounced) return;
      announcedStep = -1;
      window.speechSynthesis?.cancel();
    };
    const watchId = navigator.geolocation.watchPosition(
      ({ coords, timestamp }) => {
        if (watchIdRef.current !== watchId) return;
        const position: [number, number] = [coords.latitude, coords.longitude];
        setGpsAccuracy(coords.accuracy);
        setGpsLost(false);
        if (coords.accuracy > MAX_GUIDANCE_ACCURACY_METERS) {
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
          return;
        }
        setProgress(next);
        setCurrentStepIndex(next.stepIndex);

        if (next.stepIndex !== announcedStep) {
          announcedStep = next.stepIndex;
          if (!next.arrived && steps[next.stepIndex].type !== "arrive") {
            speakInstruction(steps[next.stepIndex].instruction);
          }
        }
        if (next.arrived) {
          arrivalAnnounced = true;
          speakInstruction("You have arrived at your destination.");
        }
      },
      () => {
        if (watchIdRef.current !== watchId) return;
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
      const bodyPayload: { source: string; destination: string; userCoord?: [number, number] } = {
        source, destination,
      };
      if (isGpsLocation(source) || isGpsLocation(destination)) {
        if (!userLocation) throw new Error("Use the GPS button to select your current location first.");
        bodyPayload.userCoord = userLocation;
      }

      const response = await fetch("/api/shortest-path", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(bodyPayload),
        signal: controller.signal,
      });

      const data = await response.json().catch(() => null);
      if (controller.signal.aborted) return;

      if (!response.ok || !data?.path?.length || !data?.coordinates?.length) {
        throw new Error(data?.error || "The route service could not return a route. Try again.");
      }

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

  // Swipe gesture handlers for mobile bottom sheet
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const touchEndY = e.changedTouches[0].clientY;
    const deltaY = touchEndY - touchStartYRef.current;
    touchStartYRef.current = null;

    if (deltaY < -40) {
      // Swiped UP -> expand bottom sheet
      setIsMobilePanelOpen(true);
    } else if (deltaY > 40) {
      // Swiped DOWN -> collapse bottom sheet
      setIsMobilePanelOpen(false);
    }
  };

  return (
    <div className={theme === "dark" ? "dark" : ""}>
      <main className="h-screen h-[100dvh] w-screen flex flex-col overflow-hidden bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors font-sans relative">
        {/* Ambient background glow orbs for glassmorphism reflections */}
        <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-500/10 dark:bg-blue-600/15 rounded-full blur-3xl pointer-events-none -z-10" />
        <div className="absolute bottom-10 right-1/4 w-96 h-96 bg-indigo-500/10 dark:bg-indigo-600/15 rounded-full blur-3xl pointer-events-none -z-10" />

        {/* Top Floating Glass Header / Navbar - Hidden during live route navigation */}
        {!isNavigating && (
          <header className="h-14 sm:h-16 px-3 sm:px-6 flex items-center justify-between z-30 transition-all flex-shrink-0 glass-panel border-b border-white/50 dark:border-white/10 shadow-sm animate-in fade-in duration-200">
            <div className="flex items-center gap-2.5 sm:gap-3">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white shadow-md shadow-blue-500/25">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-black text-lg tracking-tight bg-gradient-to-r from-slate-900 to-slate-700 dark:from-white dark:to-slate-300 bg-clip-text text-transparent">
                    NavIndia
                  </span>
                  <span className="hidden sm:inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full glass-card text-blue-700 dark:text-blue-300 border border-blue-200/60 dark:border-blue-900/60">
                    NHAI Highway Network
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* GPS live indicator badge - Click to detect device GPS */}
              <button
                type="button"
                onClick={handleLocateMe}
                disabled={locating}
                className="hidden md:flex items-center gap-2 text-xs font-bold px-3 py-1.5 rounded-full glass-card hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 border border-white/60 dark:border-white/10 shadow-xs transition cursor-pointer min-h-[36px]"
                title="Detect automatically using device GPS"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    locating
                      ? "bg-amber-500 animate-ping"
                      : userLocation
                      ? "bg-blue-500 animate-pulse"
                      : "bg-emerald-500"
                  }`}
                />
                <span>
                  {locating
                    ? "Acquiring GPS..."
                    : userLocation
                    ? "GPS Active"
                    : "Detect Device GPS"}
                </span>
              </button>

              {/* Dark / Light Mode Switcher */}
              <button
                type="button"
                onClick={toggleTheme}
                className="flex items-center gap-1.5 sm:gap-2 px-3 py-1.5 rounded-xl glass-card hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold transition shadow-xs border border-white/60 dark:border-white/10 min-h-[40px] touch-manipulation cursor-pointer"
                title={`Switch to ${theme === "light" ? "Dark" : "Light"} mode`}
                aria-label={`Switch to ${theme === "light" ? "Dark" : "Light"} mode`}
              >
                {theme === "light" ? (
                  <>
                    <Moon className="w-3.5 h-3.5 text-slate-700" />
                    <span>Dark</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                    <span>Light</span>
                  </>
                )}
              </button>
            </div>
          </header>
        )}

        {/* Main Application Canvas */}
        <div className="flex-1 w-full h-full relative overflow-hidden">
          {/* Full-Screen Map Canvas */}
          <div className="absolute inset-0 z-0">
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
            />
          </div>

          {/* Desktop Permanent Floating Sidebar Card */}
          {!isNavigating && (
            <aside className="hidden sm:flex absolute z-20 top-4 left-4 bottom-4 w-[420px] flex-col glass-panel shadow-[0_25px_60px_-15px_rgba(0,0,0,0.35)] rounded-3xl overflow-y-auto no-scrollbar border border-white/60 dark:border-white/10 transition-all">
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
                <div className="mx-3 mb-2 p-3.5 rounded-2xl glass-card border border-red-300/80 dark:border-red-900/60 text-red-900 dark:text-red-200 text-xs shadow-sm">
                  <p className="font-bold mb-1">Route Planning Notice</p>
                  <p className="font-medium">{error}</p>
                </div>
              )}

              {displayedRouteData && optimalRouteData && (
                <div className="flex-1">
                  <RouteDetails
                    routeData={displayedRouteData}
                    onSelectAlternateRoute={handleSelectAlternate}
                    onResetToOptimal={handleResetToOptimal}
                    isAlternateSelected={isAlternateSelected}
                    onStartNavigation={loading ? undefined : handleStartNavigation}
                  />
                </div>
              )}
            </aside>
          )}

          {/* Mobile View: 1. Initial State (No Route Yet) - Sleek Floating Input Card */}
          {!isNavigating && !displayedRouteData && (
            <div className="sm:hidden absolute top-2 left-2 right-2 z-20 max-h-[85vh] overflow-y-auto no-scrollbar animate-in fade-in duration-200">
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
                <div className="mx-2.5 p-3 rounded-2xl glass-card border border-red-300/80 dark:border-red-900/60 text-red-900 dark:text-red-200 text-xs shadow-sm">
                  <p className="font-bold mb-1">Route Planning Notice</p>
                  <p className="font-medium">{error}</p>
                </div>
              )}
            </div>
          )}

          {/* Mobile View: 2. Route Found - Polished Mobile Bottom Sheet (Collapsed Peek or Expanded) */}
          {!isNavigating && displayedRouteData && optimalRouteData && (
            <div className="sm:hidden">
              {/* COLLAPSED BOTTOM PEEK SHEET */}
              {!isMobilePanelOpen && (
                <div
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                  className="absolute bottom-2 left-2 right-2 z-30 glass-panel rounded-2xl p-2.5 shadow-2xl border border-white/60 dark:border-white/10 animate-in slide-in-from-bottom-3 duration-200"
                >
                  {/* Touch Drag Handle */}
                  <div
                    onClick={() => setIsMobilePanelOpen(true)}
                    className="w-12 h-1.5 rounded-full bg-slate-400/60 dark:bg-slate-500 mx-auto mb-2 cursor-pointer touch-manipulation"
                    title="Swipe or tap to open details"
                  />

                  {/* Route Summary Row */}
                  <div
                    onClick={() => setIsMobilePanelOpen(true)}
                    className="flex items-center justify-between gap-2 mb-2 px-1 cursor-pointer"
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold truncate max-w-[110px] text-slate-900 dark:text-white">
                        {displayedRouteData.path[0]}
                      </span>
                      <span className="text-slate-400 text-xs">➔</span>
                      <span className="text-xs font-bold truncate max-w-[110px] text-slate-900 dark:text-white">
                        {displayedRouteData.path[displayedRouteData.path.length - 1]}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <span className="text-xs font-black text-emerald-600 dark:text-emerald-400">
                        {displayedRouteData.time}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500">
                        &bull; {displayedRouteData.distance.toFixed(0)} km
                      </span>
                    </div>
                  </div>

                  {/* Actions Row */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleStartNavigation}
                      disabled={loading}
                      className="flex-1 py-3 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 active:from-emerald-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/30 touch-manipulation min-h-[46px]"
                    >
                      <Navigation className="w-4 h-4 fill-white" />
                      <span>{isRoutePreview ? "Preview Route" : "Start Navigation"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsMobilePanelOpen(true)}
                      className="py-3 px-3.5 rounded-xl glass-card hover:bg-white dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-1 border border-white/60 dark:border-white/10 shadow-xs touch-manipulation min-h-[46px]"
                    >
                      <span>Details</span>
                      <ChevronUp className="w-4 h-4 text-slate-500" />
                    </button>
                  </div>
                </div>
              )}

              {/* EXPANDED FULL BOTTOM SHEET */}
              <div
                className={`absolute bottom-0 left-0 right-0 z-30 glass-panel rounded-t-3xl max-h-[82vh] h-[82vh] border-t border-white/70 dark:border-white/10 shadow-2xl flex-col transition-all duration-300 animate-in slide-in-from-bottom duration-250 ${isMobilePanelOpen ? "flex" : "hidden"}`}
              >
                  {/* Sheet Header with Drag Handle */}
                  <div onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd} className="px-4 pt-2.5 pb-2 border-b border-white/40 dark:border-white/10 flex flex-col flex-shrink-0">
                    <div
                      onClick={() => setIsMobilePanelOpen(false)}
                      className="w-12 h-1.5 rounded-full bg-slate-400/60 dark:bg-slate-500 mx-auto mb-2 cursor-pointer touch-manipulation"
                    />
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-200">
                        Route Details &amp; Guidance
                      </span>
                      <button
                        type="button"
                        onClick={() => setIsMobilePanelOpen(false)}
                        className="flex items-center gap-1 text-xs font-bold text-blue-600 dark:text-blue-400 px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 touch-manipulation min-h-[40px]"
                      >
                        <MapIcon className="w-3.5 h-3.5" />
                        <span>View Map</span>
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Sheet Scrollable Body */}
                  <div className="flex-1 overflow-y-auto no-scrollbar pb-6">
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
                      <div className="mx-3 my-2 p-3 rounded-2xl glass-card border border-red-300/80 dark:border-red-900/60 text-red-900 dark:text-red-200 text-xs shadow-sm">
                        <p className="font-bold mb-1">Route Planning Notice</p>
                        <p className="font-medium">{error}</p>
                      </div>
                    )}

                    <RouteDetails
                      routeData={displayedRouteData}
                      onSelectAlternateRoute={handleSelectAlternate}
                      onResetToOptimal={handleResetToOptimal}
                      isAlternateSelected={isAlternateSelected}
                      onStartNavigation={loading ? undefined : handleStartNavigation}
                    />
                  </div>
              </div>
            </div>
          )}

          {/* Google Maps Turn-by-Turn Navigation HUD Overlay */}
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
    </div>
  );
}
