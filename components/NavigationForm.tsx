"use client";

import { useState, useEffect, useRef } from "react";
import { Navigation, Loader2, LocateFixed, ArrowUpDown, X, Check, MapPin, AlertCircle } from "lucide-react";
import { ALL_CITIES } from "@/lib/cities";

interface NavigationFormProps {
  onSubmit: (source: string, destination: string) => void;
  loading: boolean;
  initialSource?: string;
  initialDestination?: string;
  externalSource?: string;
  gpsSelectionVersion?: number;
  externalGpsNotice?: string | null;
  locating?: boolean;
  onLocateMe?: () => void;
}

export default function NavigationForm({
  onSubmit,
  loading,
  initialSource,
  initialDestination,
  externalSource,
  gpsSelectionVersion = 0,
  externalGpsNotice,
  locating = false,
  onLocateMe,
}: NavigationFormProps) {
  const [source, setSource] = useState(initialSource ?? externalSource ?? "");
  const [destination, setDestination] = useState(initialDestination ?? "");
  const [activeField, setActiveField] = useState<"source" | "destination" | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [appliedGpsSelection, setAppliedGpsSelection] = useState(gpsSelectionVersion);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const sourceInputRef = useRef<HTMLInputElement | null>(null);
  const destinationInputRef = useRef<HTMLInputElement | null>(null);
  if (externalSource && appliedGpsSelection !== gpsSelectionVersion) {
    setAppliedGpsSelection(gpsSelectionVersion);
    setSource(externalSource);
    setValidationError(null);
    setActiveField(null);
  }

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setActiveField(null);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanSource = source.trim();
    const cleanDestination = destination.trim();

    if (!cleanSource || !cleanDestination) {
      setValidationError("Please specify both starting city and destination.");
      return;
    }

    if (cleanSource.toLowerCase() === cleanDestination.toLowerCase()) {
      setValidationError("Starting point and destination cannot be the same.");
      return;
    }

    setValidationError(null);
    setActiveField(null);
    onSubmit(cleanSource, cleanDestination);
  };

  const handleSwap = () => {
    setSource(destination);
    setDestination(source);
    setValidationError(null);
  };

  const selectCity = (city: string, field: "source" | "destination") => {
    if (field === "source") {
      setSource(city);
      setValidationError(null);
      // Auto-advance focus to destination if destination is still empty
      if (!destination.trim()) {
        setActiveField("destination");
        destinationInputRef.current?.focus();
      } else {
        setActiveField(null);
      }
    } else {
      setDestination(city);
      setValidationError(null);
      setActiveField(null);
    }
  };

  const popularLocations = [
    "Delhi",
    "Mumbai",
    "Bangalore",
    "Chennai",
    "Kolkata",
    "Hyderabad",
    "Jaipur",
    "Pune",
    "Ahmedabad",
    "Chandigarh",
    "Dehradun",
    "Goa",
    "Agra",
  ];

  const getFilteredCities = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return popularLocations;
    return ALL_CITIES.filter((c) => c.toLowerCase().includes(q)).slice(0, 8);
  };

  const isSameCity =
    source.trim() &&
    destination.trim() &&
    source.trim().toLowerCase() === destination.trim().toLowerCase();
  const sourceCities = getFilteredCities(source);
  const destinationCities = getFilteredCities(destination);

  return (
    <div
      ref={containerRef}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setActiveField(null);
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && activeField) {
          event.preventDefault();
          const input = activeField === "source" ? sourceInputRef : destinationInputRef;
          input.current?.focus();
          setActiveField(null);
        }
      }}
      className="min-w-0"
    >
      <form onSubmit={handleSubmit} className="space-y-3">
        {/* Origin & Destination inputs with connector */}
        <div className="relative space-y-2">
          {/* Visual connecting line between origin & destination */}
          <div className="absolute left-[19px] top-[26px] bottom-[26px] w-[2px] bg-slate-300/80 dark:bg-slate-700 pointer-events-none" />

          {/* Source Input */}
          <div className="relative">
            <div className="flex items-center relative">
              <div className="absolute left-3.5 flex items-center justify-center z-10 pointer-events-none">
                <div
                  className={`w-3.5 h-3.5 rounded-full border-2 ${
                    source === "Your Location"
                      ? "border-blue-600 bg-blue-100 dark:bg-blue-900/60"
                      : "border-emerald-500 bg-white dark:bg-slate-900"
                  } flex items-center justify-center shadow-sm`}
                >
                  <div
                    className={`w-1.5 h-1.5 rounded-full ${
                      source === "Your Location" ? "bg-blue-600 animate-pulse" : "bg-emerald-500"
                    }`}
                  />
                </div>
              </div>

              <input
                ref={sourceInputRef}
                type="text"
                value={source}
                onChange={(e) => {
                  setSource(e.target.value);
                  setActiveField("source");
                  if (validationError) setValidationError(null);
                }}
                onFocus={() => setActiveField("source")}
                aria-label="Origin"
                placeholder="Origin city"
                autoComplete="off"
                autoCorrect="off"
                spellCheck="false"
                className={`glass-input min-h-11 w-full rounded-xl py-3 pl-10 text-sm font-semibold text-slate-900 placeholder-slate-500 focus:ring-2 focus:ring-emerald-500/35 dark:text-slate-100 dark:placeholder-slate-400 ${source ? "pr-28" : "pr-20"}`}
                disabled={loading}
                required
              />

              <div className="absolute right-1.5 flex items-center gap-1 z-10">
                {source && (
                  <button
                    type="button"
                    onClick={() => {
                      setSource("");
                      sourceInputRef.current?.focus();
                      setActiveField("source");
                    }}
                    disabled={loading}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    aria-label="Clear origin"
                    title="Clear origin"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
                {onLocateMe && (
                  <button
                    type="button"
                    onClick={onLocateMe}
                    disabled={loading || locating}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition border shadow-xs active:scale-95 touch-manipulation min-h-[36px] ${
                      source === "Your Location"
                        ? "bg-blue-600 text-white border-blue-600 shadow-blue-500/25"
                        : "glass-card hover:bg-blue-50 dark:hover:bg-blue-950/70 text-blue-600 dark:text-blue-400 border-blue-200/80 dark:border-blue-900/60"
                    }`}
                    title="Use current GPS location"
                  >
                    {locating ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <LocateFixed className="w-3.5 h-3.5" />
                    )}
                    <span>GPS</span>
                  </button>
                )}
              </div>
            </div>

            {/* Source Autocomplete Dropdown */}
            {activeField === "source" && (
              <div className="relative mt-1.5 glass-panel rounded-2xl shadow-2xl border border-white/70 dark:border-white/10 max-h-40 overflow-y-auto no-scrollbar animate-in fade-in duration-150">
                <div className="p-2 border-b border-slate-200/60 dark:border-slate-700/60 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center justify-between">
                  <span>{source.trim() ? "Matching Cities" : "Popular Origins"}</span>
                </div>
                {onLocateMe && (
                  <button
                    type="button"
                    onClick={() => {
                      onLocateMe();
                      setActiveField(null);
                    }}
                    disabled={loading || locating}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/80 dark:hover:bg-slate-800/80 flex items-center gap-2.5 text-xs font-bold text-blue-600 dark:text-blue-400 border-b border-slate-200/40 dark:border-slate-800/50 min-h-[44px]"
                  >
                    <LocateFixed className="w-4 h-4 flex-shrink-0" />
                    <div className="flex flex-col">
                      <span>Use Your Current Location (GPS)</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 font-normal">
                        Starts navigation from your exact GPS coordinates
                      </span>
                    </div>
                  </button>
                )}
                {sourceCities.length === 0 && (
                  <p className="px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">No matching cities</p>
                )}
                {sourceCities.map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => selectCity(city, "source")}
                    disabled={loading}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200 transition min-h-[44px]"
                  >
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
                      <span>{city}</span>
                    </div>
                    {source.trim().toLowerCase() === city.toLowerCase() && (
                      <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Destination Input */}
          <div className="relative">
            <div className="flex items-center relative">
              <div className="absolute left-3.5 flex items-center justify-center z-10 pointer-events-none">
                <div className="w-3.5 h-3.5 rounded-full border-2 border-red-500 bg-white dark:bg-slate-900 flex items-center justify-center shadow-sm">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
                </div>
              </div>

              <input
                ref={destinationInputRef}
                type="text"
                value={destination}
                onChange={(e) => {
                  setDestination(e.target.value);
                  setActiveField("destination");
                  if (validationError) setValidationError(null);
                }}
                onFocus={() => setActiveField("destination")}
                aria-label="Destination"
                placeholder="Destination city"
                autoComplete="off"
                autoCorrect="off"
                spellCheck="false"
                className={`w-full pl-10 py-3 text-sm font-semibold rounded-xl glass-input text-slate-900 dark:text-slate-100 placeholder-slate-500 dark:placeholder-slate-400 focus:ring-2 focus:ring-emerald-500/35 min-h-11 ${destination ? "pr-24" : "pr-14"}`}
                disabled={loading}
                required
              />

              <div className="absolute right-1 flex items-center">
                {destination && (
                  <button
                    type="button"
                    onClick={() => {
                      setDestination("");
                      destinationInputRef.current?.focus();
                      setActiveField("destination");
                    }}
                    disabled={loading}
                    className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                    aria-label="Clear destination"
                  >
                    <X aria-hidden="true" className="h-4 w-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSwap}
                  disabled={loading || (!source && !destination)}
                  className="flex h-10 w-10 items-center justify-center rounded-lg text-emerald-800 hover:bg-emerald-50 disabled:opacity-40 dark:text-emerald-300 dark:hover:bg-slate-800"
                  aria-label="Swap origin and destination"
                  title="Swap origin and destination"
                >
                  <ArrowUpDown aria-hidden="true" className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Destination Autocomplete Dropdown */}
            {activeField === "destination" && (
              <div className="relative mt-1.5 glass-panel rounded-2xl shadow-2xl border border-white/70 dark:border-white/10 max-h-40 overflow-y-auto no-scrollbar animate-in fade-in duration-150">
                <div className="p-2 border-b border-slate-200/60 dark:border-slate-700/60 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center justify-between">
                  <span>{destination.trim() ? "Matching Destinations" : "Popular Destinations"}</span>
                </div>
                {destinationCities.length === 0 && (
                  <p className="px-3.5 py-2.5 text-xs text-slate-500 dark:text-slate-400">No matching cities</p>
                )}
                {destinationCities.map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => selectCity(city, "destination")}
                    disabled={loading}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 flex items-center justify-between text-xs font-semibold text-slate-800 dark:text-slate-200 transition min-h-[44px]"
                  >
                    <div className="flex items-center gap-2">
                      <MapPin className="w-3.5 h-3.5 text-red-500 flex-shrink-0" />
                      <span>{city}</span>
                    </div>
                    {destination.trim().toLowerCase() === city.toLowerCase() && (
                      <Check className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* GPS status pill notice if active */}
        {externalGpsNotice && (
          <div role="status" className="px-3 py-1.5 rounded-xl glass-card text-xs text-blue-700 dark:text-blue-300 flex items-center gap-1.5 border border-blue-200/80 dark:border-blue-900/60 shadow-xs">
            <LocateFixed className="w-3.5 h-3.5 flex-shrink-0" />
            <span className="font-semibold">{externalGpsNotice}</span>
          </div>
        )}

        {/* Inline Validation Notice */}
        {(validationError || isSameCity) && (
          <div role="alert" className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-400/40 text-amber-800 dark:text-amber-300 text-xs font-medium flex items-center gap-2 animate-in fade-in duration-200">
            <AlertCircle className="w-4 h-4 flex-shrink-0 text-amber-600 dark:text-amber-400" />
            <span>
              {validationError || "Starting city and destination cannot be identical. Please pick a different destination."}
            </span>
          </div>
        )}

        {/* Action Button */}
        <button
          type="submit"
          disabled={loading || !source.trim() || !destination.trim() || Boolean(isSameCity)}
          className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-emerald-300 dark:text-slate-950 dark:hover:bg-emerald-200"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Calculating Highway Route...</span>
            </>
          ) : (
            <>
              <Navigation aria-hidden="true" className="h-4 w-4" />
              <span>Find route</span>
            </>
          )}
        </button>
      </form>

      {/* Quick Select Cities Chips */}
      <div className="mt-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-700/60">
        <div className="flex items-center justify-between mb-1.5">
          <p className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Popular cities
          </p>
        </div>

        <div className="flex gap-1.5 overflow-x-auto overscroll-x-contain pb-1">
          {popularLocations.map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => {
                if (!source.trim()) {
                  selectCity(city, "source");
                } else {
                  selectCity(city, "destination");
                }
              }}
              disabled={loading}
              className="glass-input min-h-10 shrink-0 rounded-lg px-3 text-xs font-semibold text-slate-700 hover:bg-emerald-50 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {city}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
