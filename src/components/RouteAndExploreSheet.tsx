import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpDown,
  Bookmark,
  Briefcase,
  Car,
  ChevronDown,
  ChevronUp,
  Clock,
  CloudDownload,
  CloudSun,
  Crosshair,
  Edit3,
  History,
  Home,
  Link2,
  Loader2,
  MapPin,
  Navigation,
  Share2,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { searchIraqPlaces } from '../services/geoApi';
import type {
  DestinationWeather,
  FuelPreferences,
  LatLng,
  POICategory,
  ParkedCarLocation,
  PlaceResult,
  RoadAlert,
  RouteOption,
  SavedPlace,
  SavedPlaceSlot,
} from '../types/darb';
import {
  IRAQ_CENTER,
  buildWhatsAppShareUrl,
  countAlertsAlongRoute,
  formatArrivalTimeAr,
  formatDistanceAr,
  formatDurationAr,
  haversineDistanceMeters,
} from '../utils/navigation';
import { FuelCostWidget } from './FuelCostWidget';
import { ManeuverIcon } from './ManeuverIcon';

interface RouteAndExploreSheetProps {
  mode: 'explore' | 'place' | 'route';
  savedPlaces: SavedPlace[];
  recentPlaces: PlaceResult[];
  alerts: RoadAlert[];
  userLocation: LatLng | null;
  selectedPin: PlaceResult | null;
  activePOI: POICategory | null;
  poiResults: PlaceResult[];
  isLoadingPOI: boolean;
  hasOrigin: boolean;
  originLabel: string;
  isPickingOrigin: boolean;
  destinationLabel: string;
  routes: RouteOption[];
  activeRouteIndex: number;
  isRouting: boolean;
  routeError: string | null;
  destinationWeather: DestinationWeather | null;
  fuelPreferences: FuelPreferences;
  parkedCar: ParkedCarLocation | null;
  currentShareLabel: string;
  currentMapCenter: LatLng;
  queuedReportsCount: number;
  onChangeFuelPreferences: (next: FuelPreferences) => void;
  onParkCar: () => void;
  onUpdateParkedCarNote: (note: string) => void;
  onRouteToParkedCar: () => void;
  onClearParkedCar: () => void;
  onSelectSavedOrRecent: (place: { name: string; subtitle: string; lat: number; lng: number }) => void;
  onEditSavedSlot: (slot: SavedPlaceSlot) => void;
  onClearRecent: () => void;
  onRouteToSelectedPin: () => void;
  onSetSelectedAsOrigin: () => void;
  onSaveSelectedPinAs: (slot: SavedPlaceSlot) => void;
  onClosePlaceOrRoute: () => void;
  onSelectCustomOrigin: (origin: { lat: number; lng: number; label: string }) => void;
  onStartPickOriginFromMap: () => void;
  onCancelPickOriginFromMap: () => void;
  onSwapOriginDestination: () => void;
  onSelectRouteIndex: (idx: number) => void;
  onStartNavigation: () => void;
  onOpenOfflineRouteSave: () => void;
  onOpenVoiceSettings: () => void;
  onOpenImportPlace: () => void;
  onClearPOI: () => void;
  onSelectPOIFromList: (poi: PlaceResult) => void;
}

const POI_LABELS: Record<POICategory, string> = {
  fuel: 'محطات الوقود القريبة',
  hospital: 'المستشفيات والمراكز الصحية',
  restaurant: 'المطاعم القريبة',
  mosque: 'المساجد والجوامع القريبة',
  parking: 'مواقف السيارات القريبة',
};

export const RouteAndExploreSheet: React.FC<RouteAndExploreSheetProps> = ({
  mode,
  savedPlaces,
  recentPlaces,
  alerts,
  userLocation,
  selectedPin,
  activePOI,
  poiResults,
  isLoadingPOI,
  hasOrigin,
  originLabel,
  isPickingOrigin,
  destinationLabel,
  routes,
  activeRouteIndex,
  isRouting,
  routeError,
  destinationWeather,
  fuelPreferences,
  parkedCar,
  currentShareLabel,
  currentMapCenter,
  queuedReportsCount,
  onChangeFuelPreferences,
  onParkCar,
  onUpdateParkedCarNote,
  onRouteToParkedCar,
  onClearParkedCar,
  onSelectSavedOrRecent,
  onEditSavedSlot,
  onClearRecent,
  onRouteToSelectedPin,
  onSetSelectedAsOrigin,
  onSaveSelectedPinAs,
  onClosePlaceOrRoute,
  onSelectCustomOrigin,
  onStartPickOriginFromMap,
  onCancelPickOriginFromMap,
  onSwapOriginDestination,
  onSelectRouteIndex,
  onStartNavigation,
  onOpenOfflineRouteSave,
  onOpenVoiceSettings,
  onOpenImportPlace,
  onClearPOI,
  onSelectPOIFromList,
}) => {
  const [isExpandedMobile, setIsExpandedMobile] = useState(false);
  const [showStepsList, setShowStepsList] = useState(true);
  const [isEditingOrigin, setIsEditingOrigin] = useState(false);
  const [originQuery, setOriginQuery] = useState('');
  const [originResults, setOriginResults] = useState<PlaceResult[]>([]);
  const [isSearchingOrigin, setIsSearchingOrigin] = useState(false);

  // Keep the map open in explore mode; expand only when place or route details are needed.
  useEffect(() => {
    setIsExpandedMobile(mode !== 'explore');
  }, [mode]);

  useEffect(() => {
    if (mode !== 'route') {
      setIsEditingOrigin(false);
      setOriginQuery('');
      setOriginResults([]);
      return;
    }
  }, [mode]);

  useEffect(() => {
    const trimmed = originQuery.trim();
    if (!isEditingOrigin || trimmed.length < 2) {
      setOriginResults([]);
      setIsSearchingOrigin(false);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearchingOrigin(true);
      try {
        const res = await searchIraqPlaces(trimmed, ctrl.signal);
        setOriginResults(res.results);
      } catch {
        // Ignore abort / network errors during autocomplete typing
      } finally {
        setIsSearchingOrigin(false);
      }
    }, 320);

    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [originQuery, isEditingOrigin]);

  const homePlace = savedPlaces.find((p) => p.slot === 'home');
  const workPlace = savedPlaces.find((p) => p.slot === 'work');
  const favoritePlaces = savedPlaces.filter((p) => p.slot === 'favorite');

  const activeRoute = routes[activeRouteIndex] ?? routes[0];
  const alertCounts = useMemo(
    () => (activeRoute ? countAlertsAlongRoute(activeRoute.coordinates, alerts) : null),
    [activeRoute, alerts]
  );

  return (
    <aside
      aria-label="لوحة الوجهات والمسارات"
      className={`fixed z-20 transition-all duration-200 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-900 dark:text-slate-100 shadow-2xl border border-slate-200 dark:border-slate-700
        bottom-0 inset-x-0 rounded-t-3xl lg:rounded-3xl
        lg:top-[168px] lg:right-4 lg:left-auto lg:bottom-auto lg:w-[420px] lg:max-h-[calc(100vh-188px)]
        flex flex-col overflow-hidden`}
    >
      {/* Mobile Drag / Collapse Handle */}
      <button
        type="button"
        onClick={() => setIsExpandedMobile((v) => !v)}
        aria-label={isExpandedMobile ? 'طي اللوحة السفلية' : 'توسيع اللوحة السفلية'}
        aria-expanded={isExpandedMobile}
        className="lg:hidden w-full pt-2.5 pb-1.5 flex flex-col items-center justify-center gap-1 shrink-0"
      >
        <span className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
      </button>

      {/* Scrollable Content */}
      <div
        className={`flex-1 overflow-y-auto px-4 pb-5 pt-1 lg:pt-4 flex flex-col gap-4 ${
          isExpandedMobile ? 'max-h-[36vh] lg:max-h-none' : 'max-h-[68px] overflow-hidden lg:max-h-none'
        }`}
      >
        {/* MODE 1: ROUTE PREVIEW */}
        {mode === 'route' && (
          <div className="flex flex-col gap-3.5">
            {/* Origin & Destination Compact Header */}
            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-800/80 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700">
              <button
                type="button"
                onClick={onClosePlaceOrRoute}
                aria-label="رجوع إلى البحث"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 shrink-0"
              >
                <ArrowRight className="w-5 h-5" />
              </button>

              <div className="flex-1 min-w-0 flex flex-col gap-1.5 relative">
                <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] shrink-0" />
                  <input
                    type="search"
                    data-testid="route-origin-input"
                    aria-label="نقطة الانطلاق"
                    value={isEditingOrigin ? originQuery : originLabel}
                    placeholder="حدد نقطة الانطلاق من الخريطة أو البحث"
                    onFocus={() => {
                      setIsEditingOrigin(true);
                      setOriginQuery(originLabel);
                    }}
                    onChange={(e) => {
                      setIsEditingOrigin(true);
                      setOriginQuery(e.target.value);
                    }}
                    className="flex-1 min-w-0 bg-transparent border-0 focus:outline-none text-xs font-medium text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
                  />
                  {isSearchingOrigin && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0D9488] shrink-0" />
                  )}
                  <button
                    type="button"
                    onClick={isPickingOrigin ? onCancelPickOriginFromMap : onStartPickOriginFromMap}
                    aria-label="اختر من الخريطة"
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                      isPickingOrigin
                        ? 'bg-[#0D9488] text-white'
                        : 'bg-teal-50 dark:bg-teal-950/60 text-[#0D9488] dark:text-[#6BD8CB] hover:bg-teal-100 dark:hover:bg-teal-900'
                    }`}
                  >
                    {isPickingOrigin ? 'اضغط الخريطة...' : 'اختر من الخريطة'}
                  </button>
                </div>

                {/* Origin Autocomplete Dropdown */}
                {isEditingOrigin && originResults.length > 0 && (
                  <div
                    role="listbox"
                    aria-label="نتائج البحث عن نقطة الانطلاق"
                    className="absolute top-11 inset-x-0 z-30 rounded-xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-700 max-h-44 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800"
                  >
                    {originResults.map((item) => (
                      <button
                        key={`orig-${item.id}`}
                        type="button"
                        onClick={() => {
                          setIsEditingOrigin(false);
                          setOriginQuery('');
                          setOriginResults([]);
                          onSelectCustomOrigin({
                            lat: item.lat,
                            lng: item.lng,
                            label: item.name,
                          });
                        }}
                        className="w-full px-3 py-2 text-right flex items-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {item.name}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">{item.subtitle}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-700">
                  <MapPin className="w-3.5 h-3.5 text-[#0D9488] shrink-0" aria-hidden="true" />
                  <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                    {destinationLabel}
                  </span>
                </div>
              </div>

              <button
                type="button"
                disabled={!hasOrigin}
                onClick={onSwapOriginDestination}
                aria-label="تبديل نقطة الانطلاق والوجهة"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700 disabled:opacity-35 shrink-0"
              >
                <ArrowUpDown className="w-4 h-4" />
              </button>
            </div>

            {/* Missing Origin Prompt when GPS & Iraq IP are unavailable */}
            {!hasOrigin && !isRouting && (
              <div
                data-testid="missing-origin-prompt"
                className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex flex-col gap-2.5"
              >
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200 leading-relaxed">
                  لم يتم تحديد موقعك تلقائياً. حدد نقطة الانطلاق من الخريطة أو ابحث عنها أعلاه لحساب المسار.
                </p>
                <button
                  type="button"
                  onClick={isPickingOrigin ? onCancelPickOriginFromMap : onStartPickOriginFromMap}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-[#008378] text-white font-display font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <Crosshair className="w-4 h-4" aria-hidden="true" />
                  <span>{isPickingOrigin ? 'إلغاء التحديد من الخريطة' : 'اختر من الخريطة'}</span>
                </button>
              </div>
            )}

            {/* Loading / Error State */}
            {isRouting && (
              <div className="py-6 flex flex-col items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin text-[#0D9488]" />
                <span>جاري حساب أفضل مسار عبر شوارع العراق...</span>
              </div>
            )}

            {!isRouting && routeError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 text-sm font-medium">
                {routeError}
              </div>
            )}

            {/* Route Summary & Alternatives */}
            {!isRouting && activeRoute && (
              <>
                <div className="flex items-baseline justify-between">
                  <div className="flex items-baseline gap-2">
                    <span className="font-display font-extrabold text-2xl text-[#0D9488] dark:text-[#6BD8CB] tabular-nums">
                      {formatDurationAr(activeRoute.durationSeconds)}
                    </span>
                    <span className="text-sm font-medium text-slate-500 dark:text-slate-400 tabular-nums">
                      ({formatDistanceAr(activeRoute.distanceMeters)})
                    </span>
                  </div>
                  <span className="text-xs font-bold text-slate-700 dark:text-slate-300 tabular-nums">
                    وصول {formatArrivalTimeAr(activeRoute.durationSeconds)}
                  </span>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {activeRoute.summary}
                </p>

                {/* Live Destination Weather Pill */}
                {destinationWeather && (
                  <div
                    data-testid="destination-weather-pill"
                    className="inline-flex self-start items-center gap-1.5 px-3 py-1.5 rounded-full bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-xs font-bold tabular-nums"
                  >
                    <CloudSun className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" aria-hidden="true" />
                    <span>
                      {destinationWeather.temperatureC}°C • رياح {destinationWeather.windSpeedKmh} كم/س · {destinationWeather.conditionAr}
                    </span>
                  </div>
                )}

                {/* Iraqi Trip Fuel Cost Calculator */}
                <FuelCostWidget
                  distanceMeters={activeRoute.distanceMeters}
                  preferences={fuelPreferences}
                  onChangePreferences={onChangeFuelPreferences}
                />

                {/* Alternative routes selector */}
                {routes.length > 1 && (
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
                    {routes.map((r, idx) => {
                      const selected = idx === activeRouteIndex;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => onSelectRouteIndex(idx)}
                          className={`px-3 py-2 rounded-xl border text-right shrink-0 transition-colors ${
                            selected
                              ? 'bg-teal-50 dark:bg-teal-950/50 border-[#0D9488] text-[#0D9488] dark:text-[#6BD8CB]'
                              : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          <div className="text-xs font-bold tabular-nums">
                            {formatDurationAr(r.durationSeconds)}
                          </div>
                          <div className="text-[11px] opacity-80 tabular-nums">
                            {formatDistanceAr(r.distanceMeters)}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                {/* Route Road Alerts Indicator */}
                {alertCounts && alertCounts.total > 0 && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold">
                    <AlertTriangle className="w-4 h-4 text-[#F59E0B] shrink-0" aria-hidden="true" />
                    <span>
                      {alertCounts.checkpoints > 0
                        ? `${alertCounts.checkpoints} سيطرة متوقعة على المسار`
                        : `${alertCounts.total} تنبيه طريق على هذا المسار`}
                    </span>
                  </div>
                )}

                {/* Start Navigation Primary CTA + Save Route Offline */}
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={onStartNavigation}
                    className="w-full py-3.5 px-5 rounded-xl bg-[#0D9488] hover:bg-[#008378] text-white font-display font-bold text-base shadow-md flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
                  >
                    <Navigation className="w-5 h-5" aria-hidden="true" />
                    <span>بدء الملاحة</span>
                  </button>

                  <button
                    type="button"
                    onClick={onOpenOfflineRouteSave}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#0F172A] hover:bg-slate-800 text-[#6BD8CB] border border-slate-700 font-display font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                  >
                    <CloudDownload className="w-4 h-4" aria-hidden="true" />
                    <span>حفظ المسار أوفلاين</span>
                  </button>
                </div>

                {/* Step-by-step Arabic Turn-by-Turn Directions */}
                <div className="border-t border-slate-200 dark:border-slate-700 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowStepsList((v) => !v)}
                    aria-expanded={showStepsList}
                    className="w-full flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-200 py-1"
                  >
                    <span>خطوات المسار ({activeRoute.steps.length})</span>
                    {showStepsList ? (
                      <ChevronUp className="w-4 h-4" />
                    ) : (
                      <ChevronDown className="w-4 h-4" />
                    )}
                  </button>

                  {showStepsList && (
                    <ol className="mt-2 flex flex-col divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto pr-0.5">
                      {activeRoute.steps.map((step) => (
                        <li key={step.id} className="py-2.5 flex items-start gap-3">
                          <div className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-[#0D9488] dark:text-[#6BD8CB] flex items-center justify-center shrink-0">
                            <ManeuverIcon kind={step.icon} className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 leading-relaxed">
                              {step.instruction}
                            </p>
                            {step.distanceMeters > 0 && (
                              <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                                {formatDistanceAr(step.distanceMeters)} · {formatDurationAr(step.durationSeconds)}
                              </span>
                            )}
                          </div>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* MODE 2: PIN / PLACE PREVIEW */}
        {mode === 'place' && selectedPin && (
          <div className="flex flex-col gap-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0D9488] flex items-center justify-center shrink-0">
                  <MapPin className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                    {selectedPin.name}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {selectedPin.subtitle}
                  </p>
                  <p className="text-[11px] text-slate-400 dark:text-slate-500 tabular-nums mt-0.5">
                    {selectedPin.lat.toFixed(4)}, {selectedPin.lng.toFixed(4)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClosePlaceOrRoute}
                aria-label="إغلاق تفاصيل الموقع"
                className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onRouteToSelectedPin}
                className="col-span-2 py-3 px-4 rounded-xl bg-[#0D9488] hover:bg-[#008378] text-white font-display font-bold text-sm shadow-md flex items-center justify-center gap-2 transition-colors"
              >
                <Navigation className="w-4 h-4" aria-hidden="true" />
                <span>الاتجاهات إلى هنا</span>
              </button>

              <button
                type="button"
                onClick={onSetSelectedAsOrigin}
                className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Clock className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
                <span>كنقطة انطلاق</span>
              </button>

              <button
                type="button"
                onClick={() => onSaveSelectedPinAs('favorite')}
                className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                <span>حفظ بالمفضلة</span>
              </button>

              <button
                type="button"
                onClick={() => onSaveSelectedPinAs('home')}
                className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Home className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                <span>تعيين كمنزل</span>
              </button>

              <button
                type="button"
                onClick={() => onSaveSelectedPinAs('work')}
                className="py-2 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Briefcase className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                <span>تعيين كعمل</span>
              </button>

              <a
                href={buildWhatsAppShareUrl({
                  label: `${selectedPin.name} (${selectedPin.subtitle})`,
                  lat: selectedPin.lat,
                  lng: selectedPin.lng,
                })}
                target="_blank"
                rel="noopener noreferrer"
                className="col-span-2 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>مشاركة واتساب</span>
              </a>
            </div>
          </div>
        )}

        {/* MODE 3: EXPLORE (Saved Places, POIs, Recent Destinations) */}
        {mode === 'explore' && (
          <div className="flex flex-col gap-4">
            {/* Active POI Results Section */}
            {activePOI && (
              <div className="flex flex-col gap-2 pb-3 border-b border-slate-200 dark:border-slate-700">
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    {POI_LABELS[activePOI]} ({poiResults.length})
                  </h2>
                  <button
                    type="button"
                    onClick={onClearPOI}
                    className="text-xs font-bold text-[#0D9488] hover:underline"
                  >
                    إلغاء الفلتر
                  </button>
                </div>

                {isLoadingPOI ? (
                  <div className="py-4 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0D9488]" />
                    <span>جاري البحث ضمن نطاق الخريطة الحالي...</span>
                  </div>
                ) : poiResults.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                    لم يتم العثور على أماكن في هذه المنطقة. حرّك الخريطة أو قرّب العرض ثم حاول مجدداً.
                  </p>
                ) : (
                  <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800 max-h-44 overflow-y-auto">
                    {poiResults.slice(0, 10).map((poi) => (
                      <button
                        key={poi.id}
                        type="button"
                        onClick={() => onSelectPOIFromList(poi)}
                        className="py-2.5 flex items-center justify-between gap-2 text-right hover:bg-slate-50 dark:hover:bg-slate-800/60 px-1 rounded-lg transition-colors"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                            {poi.name}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {poi.subtitle}
                          </div>
                        </div>
                        <span className="text-[11px] font-bold text-[#0D9488] shrink-0">عرض</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Saved Places: Home & Work */}
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  الأماكن المحفوظة
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onOpenImportPlace}
                    aria-label="استيراد من Google Maps / Waze"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900 text-[11px] font-bold text-[#0D9488] dark:text-[#6BD8CB] transition-colors"
                  >
                    <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>استيراد من Google Maps / Waze</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenVoiceSettings}
                    aria-label="إعدادات الصوت"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-teal-50 dark:hover:bg-teal-950/50 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:text-[#0D9488] transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                    <span>إعدادات الصوت</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {homePlace && (
                  <div className="relative group rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] transition-colors flex items-center">
                    <button
                      type="button"
                      onClick={() => onSelectSavedOrRecent(homePlace)}
                      className="flex-1 min-w-0 p-3 flex items-center gap-2.5 text-right"
                    >
                      <div className="w-9 h-9 rounded-full bg-teal-100 dark:bg-teal-900/60 text-[#0D9488] dark:text-[#6BD8CB] flex items-center justify-center shrink-0">
                        <Home className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {homePlace.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {homePlace.subtitle}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditSavedSlot('home')}
                      aria-label="تعديل موقع المنزل"
                      className="p-2 pl-2.5 text-slate-400 hover:text-[#0D9488] shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {workPlace && (
                  <div className="relative group rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] transition-colors flex items-center">
                    <button
                      type="button"
                      onClick={() => onSelectSavedOrRecent(workPlace)}
                      className="flex-1 min-w-0 p-3 flex items-center gap-2.5 text-right"
                    >
                      <div className="w-9 h-9 rounded-full bg-teal-100 dark:bg-teal-900/60 text-[#0D9488] dark:text-[#6BD8CB] flex items-center justify-center shrink-0">
                        <Briefcase className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {workPlace.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {workPlace.subtitle}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditSavedSlot('work')}
                      aria-label="تعديل موقع العمل"
                      className="p-2 pl-2.5 text-slate-400 hover:text-[#0D9488] shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {favoritePlaces.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {favoritePlaces.map((fav) => (
                    <button
                      key={fav.id}
                      type="button"
                      onClick={() => onSelectSavedOrRecent(fav)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-teal-50 dark:hover:bg-teal-950/60 hover:text-[#0D9488] transition-colors"
                    >
                      <Bookmark className="w-3 h-3 text-[#0D9488]" aria-hidden="true" />
                      <span className="truncate max-w-[140px]">{fav.name}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Recent Iraqi Destinations */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-xs text-slate-500 dark:text-slate-400">
                  الوجهات الأخيرة
                </h3>
                {recentPlaces.length > 0 && (
                  <button
                    type="button"
                    onClick={onClearRecent}
                    aria-label="مسح سجل البحث"
                    className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-rose-500 transition-colors"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>مسح</span>
                  </button>
                )}
              </div>

              {recentPlaces.length === 0 ? (
                <p className="text-xs text-slate-400 dark:text-slate-500 py-2">
                  اضغط على أي مكان في الخريطة أو ابحث لتبدأ رحلتك.
                </p>
              ) : (
                <div className="flex flex-col divide-y divide-slate-100 dark:divide-slate-800">
                  {recentPlaces.slice(0, 4).map((item) => {
                    const distMeters = userLocation
                      ? haversineDistanceMeters(userLocation, { lat: item.lat, lng: item.lng })
                      : null;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onSelectSavedOrRecent(item)}
                        className="py-2.5 flex items-center justify-between gap-2 text-right hover:bg-slate-50 dark:hover:bg-slate-800/60 px-1 rounded-lg transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <History className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                          <div className="min-w-0">
                            <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {item.name}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>
                        {distMeters !== null && (
                          <span className="text-[11px] font-bold text-[#0D9488] dark:text-[#6BD8CB] tabular-nums shrink-0">
                            {formatDistanceAr(distMeters)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Where Did I Park & WhatsApp Share Quick Tools */}
            <div className="flex flex-col gap-2 pt-1 border-t border-slate-200 dark:border-slate-700">
              {parkedCar ? (
                <div className="p-3 rounded-2xl bg-slate-900 text-white flex flex-col gap-2 border border-slate-700">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-full bg-[#0D9488] text-white flex items-center justify-center shrink-0">
                        <Car className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-display font-bold text-xs truncate">
                          موقع سيارتي المحفوظ
                        </div>
                        <div className="text-[11px] text-slate-300 truncate">
                          {parkedCar.locationLabel}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={onClearParkedCar}
                      aria-label="إزالة موقع الركن"
                      className="text-slate-400 hover:text-rose-400 p-1 shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <input
                    type="text"
                    value={parkedCar.note}
                    onChange={(e) => onUpdateParkedCarNote(e.target.value)}
                    placeholder="أضف ملاحظة (مثلاً: قرب بوابة المول)..."
                    aria-label="ملاحظة موقع ركن السيارة"
                    className="w-full px-2.5 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
                  />

                  <button
                    type="button"
                    onClick={onRouteToParkedCar}
                    className="w-full py-2 px-3 rounded-xl bg-[#0D9488] hover:bg-[#008378] text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>دُلّني على سيارتي</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={onParkCar}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Car className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                    <span>ركنت سيارتي</span>
                  </button>

                  <a
                    href={buildWhatsAppShareUrl({
                      label: currentShareLabel,
                      lat: userLocation?.lat ?? currentMapCenter.lat ?? IRAQ_CENTER.lat,
                      lng: userLocation?.lng ?? currentMapCenter.lng ?? IRAQ_CENTER.lng,
                    })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Share2 className="w-4 h-4" aria-hidden="true" />
                    <span>مشاركة واتساب</span>
                  </a>
                </div>
              )}

              {parkedCar && (
                <a
                  href={buildWhatsAppShareUrl({
                    label: currentShareLabel,
                    lat: userLocation?.lat ?? currentMapCenter.lat ?? IRAQ_CENTER.lat,
                    lng: userLocation?.lng ?? currentMapCenter.lng ?? IRAQ_CENTER.lng,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>مشاركة موقعي عبر واتساب</span>
                </a>
              )}
            </div>

            {/* Active Community Road Alerts & Offline Queue Status */}
            {(alerts.length > 0 || queuedReportsCount > 0) && (
              <div className="flex flex-col gap-1.5">
                {alerts.length > 0 && (
                  <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-amber-50/90 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-900 text-xs">
                    <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200 font-bold">
                      <AlertTriangle className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />
                      <span>{alerts.length} بلاغ طريق نشط على الخريطة</span>
                    </div>
                  </div>
                )}
                {queuedReportsCount > 0 && (
                  <div
                    data-testid="offline-report-queue-badge"
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-slate-900 text-[#6BD8CB] border border-slate-700 text-[11px] font-bold"
                  >
                    <span>محفوظ محلياً • سيُرسل عند عودة الاتصال ({queuedReportsCount})</span>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
