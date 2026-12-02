"use client";

import { useEffect, useState } from "react";
import {
  CornerUpRight,
  CornerUpLeft,
  ArrowUp,
  MapPin,
  Volume2,
  VolumeX,
  SkipForward,
  SkipBack,
  X,
  AlertTriangle,
  Loader2,
  Pause,
} from "lucide-react";
import type { RouteStep } from "@/app/page";

interface NavigationHUDProps {
  steps: RouteStep[];
  currentStepIndex: number;
  remainingDistanceKm: number;
  estimatedTime: string;
  voiceEnabled: boolean;
  currentSpeedKmh: number | null;
  speedStatus?: "sensor" | "calculated" | "unavailable";
  gpsLost?: boolean;
  gpsAccuracyMeters?: number | null;
  weakGps?: boolean;
  isRoutePreview?: boolean;
  isManeuverPreview?: boolean;
  isOffRoute?: boolean;
  reroutingStatus?: "idle" | "requesting" | "failed";
  arrived?: boolean;
  distanceToManeuverKm?: number;
  remainingMinutes?: number;
  onToggleVoice: () => void;
  onNextStep: () => void;
  onPrevStep: () => void;
  onExitNavigation: () => void;
}

const controlClass = "inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-40 touch-manipulation dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 dark:focus-visible:outline-emerald-300";

const reroutingMessages = {
  idle: "Checking your position before rerouting.",
  requesting: "Finding a new route…",
  failed: "Couldn’t find a new route. Return to the highlighted road if possible.",
};

function ManeuverIcon({ step, className }: { step: RouteStep; className: string }) {
  const modifier = step.modifier?.toLowerCase() ?? "";
  const type = step.type?.toLowerCase() ?? "";
  const Icon = type === "arrive" ? MapPin
    : modifier.includes("right") || type.includes("right") ? CornerUpRight
    : modifier.includes("left") || type.includes("left") ? CornerUpLeft
    : ArrowUp;
  return <Icon aria-hidden="true" className={className} />;
}

function formatDistance(km: number) {
  if (km <= 0) return "Now";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export default function NavigationHUD({
  steps,
  currentStepIndex,
  remainingDistanceKm,
  estimatedTime,
  voiceEnabled,
  currentSpeedKmh,
  speedStatus = "sensor",
  gpsLost = false,
  gpsAccuracyMeters,
  weakGps = false,
  isRoutePreview = false,
  isManeuverPreview = false,
  isOffRoute = false,
  reroutingStatus = "idle",
  arrived = false,
  distanceToManeuverKm,
  remainingMinutes,
  onToggleVoice,
  onNextStep,
  onPrevStep,
  onExitNavigation,
}: NavigationHUDProps) {
  const [clock, setClock] = useState(Date.now);
  const showRerouting = isOffRoute && !isRoutePreview && !arrived && !gpsLost && gpsAccuracyMeters != null && !weakGps;
  const pauseNotice = isRoutePreview || arrived ? null
    : gpsLost ? "GPS signal unavailable."
    : gpsAccuracyMeters == null ? "Waiting for a GPS fix."
    : weakGps ? `Low GPS accuracy (±${Math.round(gpsAccuracyMeters)} m).`
    : showRerouting ? reroutingMessages[reroutingStatus]
    : null;
  const guidancePaused = pauseNotice !== null;
  const showArrivalTime = !isRoutePreview && !guidancePaused && !arrived && remainingMinutes !== undefined;
  useEffect(() => {
    if (isRoutePreview || arrived) return;
    const timer = window.setInterval(() => setClock(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [isRoutePreview, arrived]);

  const currentStep = steps[currentStepIndex] || {
    instruction: "Proceed along route",
    distance_km: 0,
    type: "continue",
    modifier: "straight",
  };

  const nextStep = arrived || guidancePaused ? null : steps[currentStepIndex + 1];
  const minutes = Math.max(0, Math.round(remainingMinutes ?? 0));
  const remainingTime = remainingMinutes === undefined
    ? estimatedTime
    : minutes >= 60
    ? `${Math.floor(minutes / 60)}h ${minutes % 60}m`
    : `${minutes} min`;
  const arrivalTime = showArrivalTime
    ? new Date(clock + remainingMinutes * 60_000)
      .toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : null;

  const guidanceTitle = arrived ? "Arrived"
    : showRerouting ? "Off route"
    : guidancePaused ? "Guidance paused"
    : isRoutePreview ? "Route preview"
    : isManeuverPreview ? "Maneuver preview"
    : formatDistance(distanceToManeuverKm ?? currentStep.distance_km);
  const speed = !gpsLost && !weakGps ? currentSpeedKmh : null;

  return (
    <>
      <section
        aria-label="Navigation guidance"
        className="glass-panel fixed left-[calc(0.5rem+var(--safe-area-left,0px))] right-[calc(0.5rem+var(--safe-area-right,0px))] top-[calc(0.5rem+var(--safe-area-top,0px))] z-[1200] mx-auto max-w-[34rem] rounded-2xl"
      >
        <div className="flex items-center gap-2.5 p-2.5 sm:gap-3 sm:p-3 [@media(max-height:480px)]:py-2">
          <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl sm:h-12 sm:w-12 ${guidancePaused
            ? "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300"
            : "bg-emerald-700 text-white dark:bg-emerald-300 dark:text-emerald-950"}`}>
            {showRerouting && reroutingStatus === "requesting"
              ? <Loader2 aria-hidden="true" className="h-6 w-6 motion-safe:animate-spin" />
              : guidancePaused
              ? <Pause aria-hidden="true" className="h-6 w-6" />
              : <ManeuverIcon step={currentStep} className="h-7 w-7" />}
          </div>

          <div className="min-w-0 flex-1">
            <div className="mb-0.5 flex items-center gap-2">
              <span className="text-lg font-bold leading-tight tracking-tight text-emerald-800 tabular-nums dark:text-emerald-300 sm:text-xl">
                {guidanceTitle}
              </span>
              {steps.length > 0 && !arrived && !guidancePaused && (
                <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  <span className="sr-only">Maneuver {currentStepIndex + 1} of {steps.length}</span>
                  <span aria-hidden="true">{currentStepIndex + 1}/{steps.length}</span>
                </span>
              )}
            </div>
            <p role={guidancePaused ? "status" : undefined} className="line-clamp-3 break-words text-sm font-semibold leading-tight text-slate-900 dark:text-slate-100 sm:line-clamp-2 sm:leading-snug">
              {arrived ? "You have reached your destination." : pauseNotice ?? currentStep.instruction}
            </p>
          </div>

          {!isRoutePreview && (
            <button
              type="button"
              onClick={onToggleVoice}
              className={controlClass}
              title={voiceEnabled ? "Mute voice guidance" : "Enable voice guidance"}
              aria-label={voiceEnabled ? "Mute voice guidance" : "Enable voice guidance"}
            >
              {voiceEnabled ? <Volume2 aria-hidden="true" className="h-5 w-5" /> : <VolumeX aria-hidden="true" className="h-5 w-5" />}
            </button>
          )}
        </div>

        {isRoutePreview && (
          <div role="status" className="flex items-center gap-2 border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium leading-tight text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/80 dark:text-amber-200">
            <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            <span>Road directions unavailable. Previewing the highway route.</span>
          </div>
        )}
        {nextStep && (
          <div className="flex items-center gap-2 rounded-b-2xl border-t border-slate-200 bg-slate-50 px-3 py-1.5 text-xs leading-tight text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
            <span className="shrink-0 font-semibold">Next</span>
            <ManeuverIcon step={nextStep} className="h-3.5 w-3.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
            <span className="truncate">{nextStep.instruction}</span>
          </div>
        )}
      </section>

      {!isRoutePreview && (
        <section aria-label="Current speed" className="glass-panel fixed bottom-[calc(6rem+var(--safe-area-bottom,0px))] left-[calc(0.5rem+var(--safe-area-left,0px))] z-[1200] flex min-h-12 w-14 flex-col items-center justify-center rounded-2xl px-1 py-1.5 sm:left-[calc(1rem+var(--safe-area-left,0px))] sm:min-h-[3.5rem] sm:w-16">
          <span className="text-lg font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white sm:text-xl">
            {speed === null ? <><span className="sr-only">Speed unavailable</span><span aria-hidden="true">—</span></> : speed}
          </span>
          <span className="mt-0.5 text-[10px] font-medium leading-tight text-slate-600 dark:text-slate-300">
            km/h
          </span>
          {speed !== null && speedStatus === "calculated" && (
            <span className="text-[9px] font-medium text-slate-600 dark:text-slate-300">Estimated</span>
          )}
        </section>
      )}

      <section aria-label="Trip progress" className="glass-panel fixed bottom-[calc(0.5rem+var(--safe-area-bottom,0px))] left-[calc(0.5rem+var(--safe-area-left,0px))] right-[calc(0.5rem+var(--safe-area-right,0px))] z-[1200] mx-auto flex max-w-[34rem] items-center justify-between gap-1.5 rounded-2xl p-2 sm:gap-3 sm:p-2.5">
        <div className="min-w-0 pl-0.5 sm:pl-1">
          <dl className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 tabular-nums">
            <div>
              <dt className="sr-only">Remaining time</dt>
              <dd className="whitespace-nowrap text-sm font-bold leading-tight text-emerald-800 dark:text-emerald-300 sm:text-xl">{remainingTime}</dd>
            </div>
            <div>
              <dt className="sr-only">Remaining distance</dt>
              <dd className="whitespace-nowrap text-xs font-semibold leading-tight text-slate-700 dark:text-slate-200 sm:text-base">{remainingDistanceKm.toFixed(1)} km</dd>
            </div>
          </dl>
          {arrivalTime && (
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1 text-[11px] leading-tight text-slate-600 dark:text-slate-300 sm:text-xs">
              <span className="whitespace-nowrap">ETA <strong className="font-semibold text-slate-900 dark:text-white">{arrivalTime}</strong></span>
              {!gpsLost && gpsAccuracyMeters != null && (
                <span className="hidden sm:inline">· ±{Math.round(gpsAccuracyMeters)} m</span>
              )}
            </p>
          )}
          {guidancePaused && (
            <p className="mt-0.5 text-[11px] leading-tight text-slate-600 dark:text-slate-300 sm:text-xs">
              Route estimate
            </p>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onPrevStep}
            disabled={currentStepIndex === 0 || arrived || guidancePaused}
            className={controlClass}
            title="Previous maneuver"
            aria-label="Previous maneuver"
          >
            <SkipBack aria-hidden="true" className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onNextStep}
            disabled={currentStepIndex >= steps.length - 1 || arrived || guidancePaused}
            className={controlClass}
            title="Next maneuver"
            aria-label="Next maneuver"
          >
            <SkipForward aria-hidden="true" className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onExitNavigation}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 touch-manipulation dark:border-red-900 dark:bg-red-950 dark:text-red-200 dark:hover:bg-red-900 dark:focus-visible:outline-red-300 sm:w-auto sm:px-3"
            title="Exit navigation mode"
            aria-label="Exit navigation mode"
          >
            <X aria-hidden="true" className="h-4 w-4" />
            <span className="hidden sm:inline">Exit</span>
          </button>
        </div>
      </section>
    </>
  );
}
