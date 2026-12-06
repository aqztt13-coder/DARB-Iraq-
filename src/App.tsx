import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { FloatingMapControls } from './components/FloatingMapControls';
import { ImportPlaceModal } from './components/ImportPlaceModal';
import { IraqMap, type IraqMapHandle } from './components/IraqMap';
import { NavigationModeHUD } from './components/NavigationModeHUD';
import { OfflineMapsModal } from './components/OfflineMapsModal';
import { OfflineIndicator } from './components/PWAInstallBanner';
import { ReportAlertModal } from './components/ReportAlertModal';
import { RouteAndExploreSheet } from './components/RouteAndExploreSheet';
import { SearchHUD } from './components/SearchHUD';
import { SetPlaceModal } from './components/SetPlaceModal';
import { VoiceSettingsModal } from './components/VoiceSettingsModal';
import { IRAQ_GOVERNORATES, searchLocalIraqDirectory } from './data/iraqPlaces';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  GeoApiError,
  fetchApproxIraqLocationFromIP,
  fetchDestinationWeather,
  fetchNearbyPOIs,
  fetchOSRMRoute,
  reverseGeocodeIraq,
  searchIraqPlaces,
} from './services/geoApi';
import type {
  DestinationWeather,
  DrivingAvatarStyle,
  FuelPreferences,
  LatLng,
  MapBounds,
  MapLayerMode,
  OfflineDownloadProgress,
  OfflineMapPack,
  OfflinePackType,
  POICategory,
  ParkedCarLocation,
  PlaceResult,
  RoadAlert,
  RoadAlertType,
  RouteOption,
  SavedPlace,
  SavedPlaceSlot,
  SpeechSpeedPreset,
  ToastMessage,
  VoicePreferences,
} from './types/darb';
import { DRIVING_AVATAR_LABELS, calculateBearingDegrees } from './utils/drivingAvatar';
import {
  IRAQ_CENTER,
  findNearbyTriggeredAlert,
  getNavigationProgress,
  getSafeGeolocation,
  haversineDistanceMeters,
  inferArrivalSide,
  isInsideIraq,
  isUserOffRoute,
  trimRouteBehindVehicle,
} from './utils/navigation';
import {
  clearAllOfflineTileCache,
  computeCoordinatesBounds,
  deletePackTilesFromCache,
  downloadTilePack,
  estimateBrowserStorageMB,
  estimateTilesSizeMB,
  getTilesForBounds,
  getTilesForRouteCorridor,
} from './utils/offlineDownloader';
import {
  loadDrivingAvatarStyle,
  loadFuelPreferences,
  loadMapLayer,
  loadOfflinePacks,
  loadOfflineReportQueue,
  loadParkedCar,
  loadRecentPlaces,
  loadRoadAlerts,
  loadSavedPlaces,
  loadVoicePreferences,
  saveDrivingAvatarStyle,
  saveFuelPreferences,
  saveMapLayer,
  saveOfflinePacks,
  saveOfflineReportQueue,
  saveParkedCar,
  saveRecentPlaces,
  saveRoadAlerts,
  saveSavedPlaces,
  saveVoicePreferences,
} from './utils/storage';
import {
  NO_ARABIC_VOICE_WARNING,
  formatArrivalVoiceAr,
  formatOffRouteVoiceAr,
  formatRadarAlertVoiceAr,
  formatSpeedWarningVoiceAr,
  formatTripStartVoiceAr,
  formatTurnVoicePromptAr,
  getArabicVoiceStatus,
  initArabicVoiceLoader,
  prepareNativeArabicVoice,
  playNavigationChime,
  speakArabic,
  stopArabicSpeech,
  unlockAndroidAudio,
} from './utils/voiceEngine';

const ALERT_TYPE_LABELS: Record<RoadAlertType, string> = {
  traffic: 'ازدحام شديد',
  checkpoint: 'سيطرة / تفتيش',
  roadwork: 'حفريات / عمل طريق',
  accident: 'حادث مروري',
  speed_camera: 'كاميرا رادار',
  speed_bump: 'مطب غير مرئي',
};

export default function App() {
  const mapRef = useRef<IraqMapHandle | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const locationRequestRef = useRef(false);
  const routeRequestIdRef = useRef(0);
  const routeAbortControllerRef = useRef<AbortController | null>(null);
  const triggeredAlertIdsRef = useRef<Set<string>>(new Set());
  const radarDismissTimerRef = useRef<number | null>(null);
  const alertsRef = useRef<RoadAlert[]>([]);
  const speedWarningActiveRef = useRef(false);
  const immediateTurnStepIdRef = useRef<string | null>(null);
  const lastOffRouteRerouteRef = useRef(0);
  const navStartedAtRef = useRef(0);
  const navArrivedRef = useRef(false);
  const activeRouteRef = useRef<RouteOption | null>(null);
  const destinationRef = useRef<{ lat: number; lng: number; label: string } | null>(null);
  const trimmedRouteCoordsRef = useRef<[number, number][] | null>(null);
  const lastNavUpdatePosRef = useRef<LatLng | null>(null);
  const lastNavUpdateAtRef = useRef<number>(0);

  // Map, Theme & 3D Driving Avatar
  const [layerMode, setLayerMode] = useState<MapLayerMode>(() => loadMapLayer());
  const [drivingAvatarStyle, setDrivingAvatarStyle] = useState<DrivingAvatarStyle>(() =>
    loadDrivingAvatarStyle()
  );

  // GPS / Approximate IP Location & User Position
  const [userLocation, setUserLocation] = useState<LatLng | null>(null);
  const [locationSource, setLocationSource] = useState<'gps' | 'ip' | null>(null);
  const [ipOriginLabel, setIpOriginLabel] = useState<string | null>(null);
  const [isPickingOriginFromMap, setIsPickingOriginFromMap] = useState(false);
  const [userHeading, setUserHeading] = useState<number | null>(null);
  const [speedKmh, setSpeedKmh] = useState<number>(0);

  // Search & POI State
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedSearchQuery, setSubmittedSearchQuery] = useState('');
  const [searchSubmitVersion, setSearchSubmitVersion] = useState(0);
  const [searchResults, setSearchResults] = useState<PlaceResult[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [activePOI, setActivePOI] = useState<POICategory | null>(null);
  const [poiResults, setPoiResults] = useState<PlaceResult[]>([]);
  const [isLoadingPOI, setIsLoadingPOI] = useState(false);

  // Selection & Routing State
  const [selectedPin, setSelectedPin] = useState<PlaceResult | null>(null);
  const [customOrigin, setCustomOrigin] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [destination, setDestination] = useState<{
    lat: number;
    lng: number;
    label: string;
  } | null>(null);
  const [routes, setRoutes] = useState<RouteOption[]>([]);
  const [activeRouteIndex, setActiveRouteIndex] = useState(0);
  const [isRouting, setIsRouting] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [trimmedRouteCoords, setTrimmedRouteCoords] = useState<[number, number][] | null>(null);

  // Live Turn-by-Turn Navigation Mode, Voice & Radar
  const [isNavigating, setIsNavigating] = useState(false);
  const [navStepIndex, setNavStepIndex] = useState(0);
  const [navDistanceToNext, setNavDistanceToNext] = useState(0);
  const [navRemainingDistance, setNavRemainingDistance] = useState(0);
  const [navRemainingDuration, setNavRemainingDuration] = useState(0);
  const [navArrived, setNavArrived] = useState(false);
  const [voicePreferences, setVoicePreferences] = useState<VoicePreferences>(() =>
    loadVoicePreferences()
  );
  const voicePrefsRef = useRef<VoicePreferences>(voicePreferences);
  const [radarAlert, setRadarAlert] = useState<{
    alert: RoadAlert;
    distanceMeters: number;
    mergedCount?: number;
  } | null>(null);

  // Weather, Fuel, Parked Car & Share Label
  const [destinationWeather, setDestinationWeather] = useState<DestinationWeather | null>(null);
  const [fuelPreferences, setFuelPreferences] = useState<FuelPreferences>(() =>
    loadFuelPreferences()
  );
  const [parkedCar, setParkedCar] = useState<ParkedCarLocation | null>(() => loadParkedCar());
  const [currentShareLabel, setCurrentShareLabel] = useState('موقع في العراق');

  // Persistent Data
  const [alerts, setAlerts] = useState<RoadAlert[]>(() => loadRoadAlerts());
  const [offlineReportQueue, setOfflineReportQueue] = useState<RoadAlert[]>(() =>
    loadOfflineReportQueue()
  );
  const offlineReportQueueRef = useRef<RoadAlert[]>(offlineReportQueue);
  const isSyncingQueueRef = useRef(false);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>(() => loadSavedPlaces());
  const [recentPlaces, setRecentPlaces] = useState<PlaceResult[]>(() => loadRecentPlaces());
  const [offlinePacks, setOfflinePacks] = useState<OfflineMapPack[]>(() => loadOfflinePacks());

  alertsRef.current = alerts;
  offlineReportQueueRef.current = offlineReportQueue;
  voicePrefsRef.current = voicePreferences;
  destinationRef.current = destination;
  navArrivedRef.current = navArrived;
  trimmedRouteCoordsRef.current = trimmedRouteCoords;

  const isOnline = useOnlineStatus();

  // Offline Maps Manager State
  const downloadAbortRef = useRef<AbortController | null>(null);
  const [isOfflineModalOpen, setIsOfflineModalOpen] = useState(false);
  const [offlineModalTab, setOfflineModalTab] = useState<OfflinePackType>('area');
  const [offlineCurrentBounds, setOfflineCurrentBounds] = useState<MapBounds | null>(null);
  const [offlineAreaLabel, setOfflineAreaLabel] = useState('المنطقة الظاهرة على الخريطة');
  const [downloadProgress, setDownloadProgress] = useState<OfflineDownloadProgress | null>(null);
  const [browserStorageMB, setBrowserStorageMB] = useState<number | null>(null);

  // Modals & Toasts
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [isVoiceSettingsOpen, setIsVoiceSettingsOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<SavedPlaceSlot | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback((type: ToastMessage['type'], text: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  // Sync dark class with night-driving layer mode
  useEffect(() => {
    saveMapLayer(layerMode);
    if (layerMode === 'night') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [layerMode]);

  // 3-step startup location priority:
  // 1) Real browser GPS (inside Iraq)
  // 2) Free IP geolocation (GeoJS) if inside Iraq
  // 3) Neutral whole-Iraq map overview with empty origin (never Baghdad default)
  useEffect(() => {
    const controller = new AbortController();
    let gpsResolved = false;
    let ipFallbackTriggered = false;

    const triggerIpLocationFallback = async () => {
      if (ipFallbackTriggered || gpsResolved || controller.signal.aborted) return;
      ipFallbackTriggered = true;

      const approx = await fetchApproxIraqLocationFromIP(controller.signal);
      if (!approx || gpsResolved || controller.signal.aborted) return;

      setUserLocation({ lat: approx.lat, lng: approx.lng });
      setLocationSource('ip');
      setIpOriginLabel(approx.label);
      setCurrentShareLabel(approx.label);
      mapRef.current?.flyTo(approx.lat, approx.lng, 12);
    };

    const geo = getSafeGeolocation();
    if (!geo) {
      void triggerIpLocationFallback();
      return () => controller.abort();
    }

    // Safety timer in case sandboxed iframe blocks GPS without firing error callback promptly
    const safetyTimer = window.setTimeout(() => {
      void triggerIpLocationFallback();
    }, 8000);

    try {
      geo.getCurrentPosition(
        (pos) => {
          window.clearTimeout(safetyTimer);
          const { latitude, longitude, heading, speed } = pos.coords;
          if (isInsideIraq(latitude, longitude)) {
            gpsResolved = true;
            setUserLocation({ lat: latitude, lng: longitude });
            setLocationSource('gps');
            setIpOriginLabel(null);
            if (typeof heading === 'number' && !Number.isNaN(heading)) setUserHeading(heading);
            if (typeof speed === 'number' && !Number.isNaN(speed)) {
              setSpeedKmh(Math.max(0, speed * 3.6));
            }
            mapRef.current?.flyTo(latitude, longitude, 14);
            reverseGeocodeIraq(latitude, longitude, controller.signal)
              .then((rev) => setCurrentShareLabel(`${rev.name} (${rev.subtitle})`))
              .catch(() => {});
          } else {
            void triggerIpLocationFallback();
          }
        },
        () => {
          window.clearTimeout(safetyTimer);
          void triggerIpLocationFallback();
        },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 120000 }
      );
    } catch {
      window.clearTimeout(safetyTimer);
      void triggerIpLocationFallback();
    }

    return () => {
      window.clearTimeout(safetyTimer);
      controller.abort();
    };
  }, []);

  // Remote Nominatim search runs only after an explicit submit. Local matches remain instant.
  useEffect(() => {
    const trimmed = submittedSearchQuery.trim();
    if (!trimmed) {
      setIsSearching(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      setSearchError(null);
      try {
        const { results, rateLimited } = await searchIraqPlaces(trimmed, controller.signal);
        setSearchResults(results);
        if (rateLimited) {
          pushToast('warning', 'خدمة البحث مزدحمة مؤقتاً، تم عرض النتائج المحلية المتاحة.');
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        const msg =
          err instanceof GeoApiError
            ? err.message
            : 'تعذر البحث في خرائط العراق حالياً.';
        setSearchError(msg);
        pushToast('error', msg);
      } finally {
        setIsSearching(false);
      }
    }, 350);

    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [submittedSearchQuery, searchSubmitVersion, pushToast]);

  const handleSearchQueryChange = useCallback((value: string) => {
    setSearchQuery(value);
    setSubmittedSearchQuery('');
    setSearchError(null);
    setIsSearching(false);
    setSearchResults(searchLocalIraqDirectory(value));
  }, []);

  const handleSubmitSearch = useCallback(() => {
    const trimmed = searchQuery.trim();
    if (trimmed) {
      setSubmittedSearchQuery(trimmed);
      setSearchSubmitVersion((version) => version + 1);
    }
  }, [searchQuery]);

  const addRecentPlace = useCallback((place: PlaceResult) => {
    setRecentPlaces((prev) => {
      const filtered = prev.filter(
        (item) => Math.abs(item.lat - place.lat) > 0.002 || Math.abs(item.lng - place.lng) > 0.002
      );
      const next = [place, ...filtered].slice(0, 8);
      saveRecentPlaces(next);
      return next;
    });
  }, []);

  const resolveOrigin = useCallback((): { lat: number; lng: number; label: string } | null => {
    if (customOrigin) return customOrigin;
    if (userLocation && isInsideIraq(userLocation.lat, userLocation.lng)) {
      const label =
        locationSource === 'ip' && ipOriginLabel ? ipOriginLabel : 'موقعي الحالي';
      return { lat: userLocation.lat, lng: userLocation.lng, label };
    }
    return null;
  }, [customOrigin, ipOriginLabel, locationSource, userLocation]);

  const cancelPendingRoute = useCallback(() => {
    routeRequestIdRef.current += 1;
    routeAbortControllerRef.current?.abort();
    routeAbortControllerRef.current = null;
    setIsRouting(false);
  }, []);

  const computeRoute = useCallback(
    async (
      origin: { lat: number; lng: number; label: string },
      dest: { lat: number; lng: number; label: string }
    ) => {
      routeAbortControllerRef.current?.abort();
      const controller = new AbortController();
      routeAbortControllerRef.current = controller;
      const requestId = ++routeRequestIdRef.current;

      setDestination(dest);
      setCustomOrigin(origin);
      setIsRouting(true);
      setRouteError(null);
      setDestinationWeather(null);
      setActiveRouteIndex(0);

      fetchDestinationWeather(dest.lat, dest.lng, controller.signal)
        .then((weather) => {
          if (requestId === routeRequestIdRef.current && weather) {
            setDestinationWeather(weather);
          }
        })
        .catch(() => {});

      try {
        const fetched = await fetchOSRMRoute(
          { lat: origin.lat, lng: origin.lng },
          { lat: dest.lat, lng: dest.lng },
          controller.signal
        );
        if (requestId !== routeRequestIdRef.current) return;
        setRoutes(fetched);
        if (fetched[0]) {
          mapRef.current?.fitRoute(fetched[0].coordinates);
        }
      } catch (err) {
        if ((err as Error).name === 'AbortError' || requestId !== routeRequestIdRef.current) {
          return;
        }
        const msg =
          err instanceof GeoApiError
            ? err.message
            : 'تعذر حساب المسار بين النقطتين.';
        setRouteError(msg);
        setRoutes([]);
        pushToast('error', msg);
      } finally {
        if (requestId === routeRequestIdRef.current) {
          routeAbortControllerRef.current = null;
          setIsRouting(false);
        }
      }
    },
    [pushToast]
  );

  // Handlers for Place Selection & Map Taps
  const handleSelectSearchPlace = useCallback(
    (place: PlaceResult) => {
      cancelPendingRoute();
      setSelectedPin(place);
      setRoutes([]);
      setDestination(null);
      setRouteError(null);
      addRecentPlace(place);
      mapRef.current?.flyTo(place.lat, place.lng, 15);
    },
    [addRecentPlace, cancelPendingRoute]
  );

  const handleSelectGovernorate = useCallback(
    (gov: (typeof IRAQ_GOVERNORATES)[number]) => {
      cancelPendingRoute();
      const place: PlaceResult = {
        id: `gov-${gov.id}`,
        name: `محافظة ${gov.nameAr}`,
        subtitle: 'العراق',
        lat: gov.lat,
        lng: gov.lng,
        governorate: gov.nameAr,
        source: 'local',
      };
      setSelectedPin(place);
      setRoutes([]);
      setDestination(null);
      mapRef.current?.flyTo(gov.lat, gov.lng, 12);
    },
    [cancelPendingRoute]
  );

  const handleMapClick = useCallback(
    async (lat: number, lng: number) => {
      if (isNavigating) return;
      cancelPendingRoute();

      if (isPickingOriginFromMap) {
        setIsPickingOriginFromMap(false);
        const provisionalOrigin = {
          lat,
          lng,
          label: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        };
        setCustomOrigin(provisionalOrigin);

        let resolvedOrigin = provisionalOrigin;
        try {
          const resolved = await reverseGeocodeIraq(lat, lng);
          resolvedOrigin = { lat, lng, label: resolved.name };
          setCustomOrigin(resolvedOrigin);
        } catch {
          // Keep coordinate label cleanly
        }

        if (destinationRef.current) {
          void computeRoute(resolvedOrigin, destinationRef.current);
        } else {
          pushToast('success', `تم تحديد نقطة الانطلاق: ${resolvedOrigin.label}`);
        }
        return;
      }

      const provisionalPin: PlaceResult = {
        id: `pin-${Date.now()}`,
        name: 'موقع محدد على الخريطة',
        subtitle: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
        lat,
        lng,
        source: 'pin',
      };
      setSelectedPin(provisionalPin);
      setRoutes([]);
      setDestination(null);
      setRouteError(null);

      try {
        const resolved = await reverseGeocodeIraq(lat, lng);
        setSelectedPin((curr) =>
          curr && curr.id === provisionalPin.id
            ? { ...curr, name: resolved.name, subtitle: resolved.subtitle }
            : curr
        );
      } catch {
        // Keep coordinate label cleanly
      }
    },
    [cancelPendingRoute, computeRoute, isNavigating, isPickingOriginFromMap, pushToast]
  );

  const handleRouteToPin = useCallback(
    (pin: PlaceResult) => {
      const origin = resolveOrigin();
      addRecentPlace(pin);
      const dest = { lat: pin.lat, lng: pin.lng, label: pin.name };
      if (!origin) {
        cancelPendingRoute();
        setDestination(dest);
        setCustomOrigin(null);
        setRoutes([]);
        setRouteError(null);
        setIsRouting(false);
        setDestinationWeather(null);
        fetchDestinationWeather(dest.lat, dest.lng)
          .then((weather) => {
            if (weather) setDestinationWeather(weather);
          })
          .catch(() => {});
        pushToast('info', 'حدد نقطة الانطلاق من الخريطة أو البحث لحساب المسار.');
        return;
      }
      void computeRoute(origin, dest);
    },
    [resolveOrigin, addRecentPlace, cancelPendingRoute, computeRoute, pushToast]
  );

  const handleSwapOriginDestination = useCallback(() => {
    const currentOrigin = customOrigin ?? resolveOrigin();
    if (!currentOrigin || !destination) return;
    const newOrigin = { ...destination };
    const newDest = { ...currentOrigin };
    setSelectedPin({
      id: `swap-${Date.now()}`,
      name: newDest.label,
      subtitle: `${newDest.lat.toFixed(4)}, ${newDest.lng.toFixed(4)}`,
      lat: newDest.lat,
      lng: newDest.lng,
      source: 'pin',
    });
    void computeRoute(newOrigin, newDest);
  }, [customOrigin, destination, resolveOrigin, computeRoute]);

  // Quick POI Chips
  const handleTogglePOI = useCallback(
    async (category: POICategory) => {
      if (activePOI === category) {
        setActivePOI(null);
        setPoiResults([]);
        return;
      }

      const bounds = mapRef.current?.getBounds();
      if (!bounds) return;

      setActivePOI(category);
      setIsLoadingPOI(true);
      try {
        const found = await fetchNearbyPOIs(category, bounds);
        setPoiResults(found);
        if (found.length === 0) {
          pushToast('info', 'لم يتم العثور على نتائج في نطاق العرض الحالي، جرّب تحريك الخريطة.');
        }
      } catch (err) {
        const msg =
          err instanceof GeoApiError
            ? err.message
            : 'تعذر جلب الأماكن القريبة حالياً.';
        pushToast('error', msg);
        setPoiResults([]);
      } finally {
        setIsLoadingPOI(false);
      }
    },
    [activePOI, pushToast]
  );

  // My Location Button: try a quick network/cached fix first, then give GPS more time.
  // Ignore repeated taps while a request is already running.
  const handleMyLocation = useCallback(() => {
    const geo = getSafeGeolocation();
    if (!geo) {
      pushToast('error', 'خدمة الموقع غير متاحة. افتح التطبيق من جديد وتحقق من صلاحية الموقع.');
      return;
    }
    if (locationRequestRef.current) return;
    locationRequestRef.current = true;

    const requestPosition = (options: PositionOptions) =>
      new Promise<GeolocationPosition>((resolve, reject) => {
        geo.getCurrentPosition(resolve, reject, options);
      });

    void (async () => {
      try {
        let pos: GeolocationPosition;
        try {
          pos = await requestPosition({
            enableHighAccuracy: false,
            timeout: 12000,
            maximumAge: 60000,
          });
        } catch (firstError) {
          const firstCode = (firstError as GeolocationPositionError)?.code;
          if (firstCode === 1) throw firstError;
          pos = await requestPosition({
            enableHighAccuracy: true,
            timeout: 25000,
            maximumAge: 0,
          });
        }

        const { latitude, longitude, heading, speed } = pos.coords;
        if (!isInsideIraq(latitude, longitude)) {
          pushToast('warning', 'الموقع المستلم خارج حدود العراق. تحقق من إعدادات الموقع ثم حاول مجدداً.');
          mapRef.current?.recenterIraq();
          return;
        }

        setUserLocation({ lat: latitude, lng: longitude });
        setLocationSource('gps');
        setIpOriginLabel(null);
        if (typeof heading === 'number' && Number.isFinite(heading)) setUserHeading(heading);
        if (typeof speed === 'number' && Number.isFinite(speed)) {
          setSpeedKmh(Math.max(0, speed * 3.6));
        }
        mapRef.current?.flyTo(latitude, longitude, 16);
        pushToast('success', 'تم تحديد موقعك بنجاح.');
      } catch (error) {
        const code = (error as GeolocationPositionError)?.code;
        if (code === 1) {
          pushToast('error', 'صلاحية الموقع مرفوضة. فعّل إذن الموقع للتطبيق من إعدادات الهاتف.');
        } else if (code === 3) {
          pushToast('warning', 'لم يصل GPS إلى موقع ثابت بعد. جرّب قرب نافذة أو في مكان مفتوح.');
        } else {
          pushToast('error', 'تعذر تحديد الموقع حالياً. تحقق من تشغيل خدمة الموقع في الهاتف.');
        }
      } finally {
        locationRequestRef.current = false;
      }
    })();
  }, [pushToast]);

  // Turn-by-Turn Navigation Lifecycle + 300m Proximity Voice Radar
  const activeRoute = routes[activeRouteIndex] ?? routes[0] ?? null;
  activeRouteRef.current = activeRoute;

  const updateVoicePreferences = useCallback((next: VoicePreferences) => {
    setVoicePreferences(next);
    saveVoicePreferences(next);
    if (!next.enabled) {
      stopArabicSpeech();
    }
  }, []);

  const handleTestArabicVoice = useCallback(async () => {
    unlockAndroidAudio();
    const status = getArabicVoiceStatus();

    if (status.isNative) {
      const available = await prepareNativeArabicVoice();
      if (!available) {
        pushToast(
          'warning',
          'الصوت العربي غير جاهز بعد. إذا ظهرت شاشة تثبيت بيانات الصوت، أكمل تثبيت العربية ثم اضغط الاختبار مجدداً.'
        );
        return;
      }
    } else if (!status.hasArabicVoice && (status.voicesLoaded || !status.supported)) {
      pushToast('warning', NO_ARABIC_VOICE_WARNING);
      return;
    }

    const ok = speakArabic(
      'مرحباً بك في تطبيق دَرْب العراق، التوجيه الصوتي العربي يعمل بنجاح.',
      {
        muted: false,
        priority: 'high',
        speed: voicePrefsRef.current.speed,
        volume: voicePrefsRef.current.volume ?? 1,
        withChime: 'info',
      }
    );
    pushToast(
      ok ? 'success' : 'warning',
      ok ? 'تم إرسال اختبار الصوت إلى محرك النطق العربي.' : NO_ARABIC_VOICE_WARNING
    );
  }, [pushToast]);

  const checkProximityRadar = useCallback(
    (pos: LatLng, remainingCoords?: [number, number][]) => {
      const routeAhead =
        remainingCoords ??
        trimmedRouteCoordsRef.current ??
        activeRouteRef.current?.coordinates;

      const hit = findNearbyTriggeredAlert(
        pos,
        alertsRef.current,
        triggeredAlertIdsRef.current,
        300,
        routeAhead,
        40
      );
      if (!hit) return;

      for (const groupedId of hit.groupedAlertIds) {
        triggeredAlertIdsRef.current.add(groupedId);
      }
      setRadarAlert({
        alert: hit.alert,
        distanceMeters: hit.distanceMeters,
        mergedCount: hit.mergedCount,
      });

      if (radarDismissTimerRef.current !== null) {
        window.clearTimeout(radarDismissTimerRef.current);
      }
      radarDismissTimerRef.current = window.setTimeout(() => {
        setRadarAlert(null);
      }, 8500);

      speakArabic(
        formatRadarAlertVoiceAr(hit.alert.type, hit.distanceMeters, hit.mergedCount),
        {
          muted: !voicePrefsRef.current.enabled,
          priority: 'high',
          speed: voicePrefsRef.current.speed,
          volume: voicePrefsRef.current.volume ?? 1,
          withChime: 'alert',
        }
      );
    },
    []
  );

  const stopNavigation = useCallback(() => {
    const geo = getSafeGeolocation();
    if (watchIdRef.current !== null && geo) {
      try {
        geo.clearWatch(watchIdRef.current);
      } catch {
        // Ignore clearWatch errors
      }
      watchIdRef.current = null;
    }
    if (radarDismissTimerRef.current !== null) {
      window.clearTimeout(radarDismissTimerRef.current);
      radarDismissTimerRef.current = null;
    }
    stopArabicSpeech();
    setIsNavigating(false);
    setNavArrived(false);
    navArrivedRef.current = false;
    setRadarAlert(null);
    setTrimmedRouteCoords(null);
    trimmedRouteCoordsRef.current = null;
    lastNavUpdatePosRef.current = null;
    lastNavUpdateAtRef.current = 0;
    if (activeRoute) {
      mapRef.current?.fitRoute(activeRoute.coordinates);
    }
  }, [activeRoute]);

  const startNavigation = useCallback(() => {
    if (!activeRoute) return;

    unlockAndroidAudio();
    triggeredAlertIdsRef.current = new Set();
    speedWarningActiveRef.current = false;
    immediateTurnStepIdRef.current = null;
    lastOffRouteRerouteRef.current = 0;
    lastNavUpdatePosRef.current = null;
    lastNavUpdateAtRef.current = 0;
    navStartedAtRef.current = Date.now();
    navArrivedRef.current = false;

    const initialTrimmed =
      userLocation && isInsideIraq(userLocation.lat, userLocation.lng)
        ? trimRouteBehindVehicle(userLocation, activeRoute.coordinates, 120)
        : activeRoute.coordinates;
    setTrimmedRouteCoords(initialTrimmed);
    trimmedRouteCoordsRef.current = initialTrimmed;

    setRadarAlert(null);
    setIsNavigating(true);
    setNavStepIndex(0);
    setNavArrived(false);
    const firstStep = activeRoute.steps[0];
    setNavDistanceToNext(firstStep?.distanceMeters ?? activeRoute.distanceMeters);
    setNavRemainingDistance(activeRoute.distanceMeters);
    setNavRemainingDuration(activeRoute.durationSeconds);

    const startCoord = activeRoute.coordinates[0];
    if (startCoord) {
      mapRef.current?.flyTo(startCoord[0], startCoord[1], 17);
      checkProximityRadar(
        { lat: startCoord[0], lng: startCoord[1] },
        initialTrimmed
      );
    }

    const destLabel = destinationRef.current?.label ?? 'وجهتك';
    speakArabic(
      formatTripStartVoiceAr({
        destinationName: destLabel,
        distanceMeters: activeRoute.distanceMeters,
        durationSeconds: activeRoute.durationSeconds,
      }),
      {
        muted: !voicePrefsRef.current.enabled,
        priority: 'high',
        speed: voicePrefsRef.current.speed,
        volume: voicePrefsRef.current.volume ?? 1,
        withChime: 'info',
      }
    );

    if (firstStep) {
      speakArabic(formatTurnVoicePromptAr(firstStep.distanceMeters, firstStep), {
        muted: !voicePrefsRef.current.enabled,
        priority: 'normal',
        speed: voicePrefsRef.current.speed,
        volume: voicePrefsRef.current.volume ?? 1,
      });
    }

    const geo = getSafeGeolocation();
    if (!geo) {
      pushToast('info', 'بدأت الملاحة. يمكنك استعراض الخطوات باستخدام أسهم التوجيه.');
      return;
    }

    if (watchIdRef.current !== null) {
      try {
        geo.clearWatch(watchIdRef.current);
      } catch {
        // Ignore
      }
    }

    try {
      watchIdRef.current = geo.watchPosition(
      (pos) => {
        const { latitude, longitude, heading, speed } = pos.coords;
        if (!isInsideIraq(latitude, longitude)) return;
        const currentPos = { lat: latitude, lng: longitude };
        const currentSpeedKmh =
          typeof speed === 'number' && !Number.isNaN(speed) ? Math.max(0, speed * 3.6) : 0;

        // Battery optimization: throttle UI/map re-renders when stationary in traffic
        const now = Date.now();
        const prevPos = lastNavUpdatePosRef.current;
        if (
          prevPos &&
          currentSpeedKmh < 3 &&
          haversineDistanceMeters(prevPos, currentPos) < 5 &&
          now - lastNavUpdateAtRef.current < 4000
        ) {
          return;
        }

        if (typeof heading === 'number' && !Number.isNaN(heading)) {
          setUserHeading(heading);
        } else if (prevPos && haversineDistanceMeters(prevPos, currentPos) >= 3) {
          setUserHeading(calculateBearingDegrees(prevPos, currentPos));
        }

        lastNavUpdatePosRef.current = currentPos;
        lastNavUpdateAtRef.current = now;
        setUserLocation(currentPos);
        setSpeedKmh(currentSpeedKmh);

        // Speed Limit Voice Alert
        const limitKmh = voicePrefsRef.current.speedLimitKmh;
        if (currentSpeedKmh > limitKmh) {
          if (!speedWarningActiveRef.current) {
            speedWarningActiveRef.current = true;
            speakArabic(formatSpeedWarningVoiceAr(), {
              muted: !voicePrefsRef.current.enabled,
              priority: 'high',
              speed: voicePrefsRef.current.speed,
              volume: voicePrefsRef.current.volume ?? 1,
              withChime: 'alert',
            });
            pushToast(
              'warning',
              `تجاوزت حد السرعة (${Math.round(currentSpeedKmh)} / ${limitKmh} كم/س)`
            );
          }
        } else if (currentSpeedKmh <= limitKmh - 5) {
          speedWarningActiveRef.current = false;
        }

        const currentRoute = activeRouteRef.current ?? activeRoute;
        const trimmedCoords = trimRouteBehindVehicle(currentPos, currentRoute.coordinates, 120);
        setTrimmedRouteCoords(trimmedCoords);
        trimmedRouteCoordsRef.current = trimmedCoords;

        checkProximityRadar(currentPos, trimmedCoords);

        const activeDest = destinationRef.current;
        if (
          activeDest &&
          (typeof navigator === 'undefined' || navigator.onLine !== false) &&
          now - navStartedAtRef.current > 10000 &&
          now - lastOffRouteRerouteRef.current > 20000 &&
          isUserOffRoute(currentPos, currentRoute.coordinates, 85)
        ) {
          lastOffRouteRerouteRef.current = now;
          speakArabic(formatOffRouteVoiceAr(), {
            muted: !voicePrefsRef.current.enabled,
            priority: 'high',
            speed: voicePrefsRef.current.speed,
            volume: voicePrefsRef.current.volume ?? 1,
            withChime: 'info',
          });
          pushToast('info', 'تم الخروج عن المسار، جاري إعادة حساب الطريق...');
          void computeRoute(
            { lat: currentPos.lat, lng: currentPos.lng, label: 'موقعي الحالي' },
            activeDest
          );
        }

        setNavStepIndex((prevIdx) => {
          const progress = getNavigationProgress(currentPos, currentRoute.steps, prevIdx);
          setNavDistanceToNext(progress.distanceToNextMeters);
          setNavRemainingDistance(progress.remainingDistanceMeters);
          setNavRemainingDuration(progress.remainingDurationSeconds);
          setNavArrived(progress.arrived);

          if (progress.arrived && !navArrivedRef.current) {
            navArrivedRef.current = true;
            const side = activeDest
              ? inferArrivalSide(currentRoute.steps, activeDest.lat, activeDest.lng)
              : 'right';
            speakArabic(
              formatArrivalVoiceAr(activeDest?.label ?? 'وجهتك', side),
              {
                muted: !voicePrefsRef.current.enabled,
                priority: 'high',
                speed: voicePrefsRef.current.speed,
                volume: voicePrefsRef.current.volume ?? 1,
                withChime: 'arrive',
              }
            );
          } else if (
            !progress.arrived &&
            progress.distanceToNextMeters <= 50 &&
            progress.nextStep &&
            immediateTurnStepIdRef.current !== progress.nextStep.id
          ) {
            immediateTurnStepIdRef.current = progress.nextStep.id;
            speakArabic(
              formatTurnVoicePromptAr(progress.distanceToNextMeters, progress.nextStep),
              {
                muted: !voicePrefsRef.current.enabled,
                priority: 'high',
                speed: voicePrefsRef.current.speed,
                volume: voicePrefsRef.current.volume ?? 1,
                withChime: 'info',
              }
            );
          } else if (progress.stepIndex !== prevIdx && progress.currentStep) {
            speakArabic(
              formatTurnVoicePromptAr(progress.distanceToNextMeters, progress.currentStep),
              {
                muted: !voicePrefsRef.current.enabled,
                priority: 'high',
                speed: voicePrefsRef.current.speed,
                volume: voicePrefsRef.current.volume ?? 1,
              }
            );
          }
          return progress.stepIndex;
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          pushToast(
            'warning',
            'تم رفض صلاحية GPS المباشر. يمكنك متابعة خطوات المسار يدوياً من الشريط العلوي.'
          );
        }
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 30000 }
      );
    } catch {
      pushToast('info', 'بدأت الملاحة. يمكنك استعراض الخطوات باستخدام أسهم التوجيه.');
    }
  }, [activeRoute, checkProximityRadar, computeRoute, pushToast, userLocation]);

  // Initialize Arabic voices loader + Cleanup watchPosition, downloads & speech on unmount
  useEffect(() => {
    initArabicVoiceLoader();
    return () => {
      const geo = getSafeGeolocation();
      if (watchIdRef.current !== null && geo) {
        try {
          geo.clearWatch(watchIdRef.current);
        } catch {
          // Ignore
        }
      }
      if (radarDismissTimerRef.current !== null) {
        window.clearTimeout(radarDismissTimerRef.current);
      }
      downloadAbortRef.current?.abort();
      stopArabicSpeech();
    };
  }, []);

  const handleManualStepChange = useCallback(
    (nextIdx: number) => {
      if (!activeRoute) return;
      unlockAndroidAudio();
      const clamped = Math.max(0, Math.min(activeRoute.steps.length - 1, nextIdx));
      setNavStepIndex(clamped);
      const step = activeRoute.steps[clamped];
      if (!step) return;

      let remDist = 0;
      let remDur = 0;
      for (let i = clamped; i < activeRoute.steps.length; i++) {
        remDist += activeRoute.steps[i].distanceMeters;
        remDur += activeRoute.steps[i].durationSeconds;
      }
      const isLast = clamped === activeRoute.steps.length - 1;
      setNavDistanceToNext(step.distanceMeters);
      setNavRemainingDistance(remDist);
      setNavRemainingDuration(remDur);
      setNavArrived(isLast);
      navArrivedRef.current = isLast;
      mapRef.current?.flyTo(step.location.lat, step.location.lng, 17);

      const trimmed = trimRouteBehindVehicle(step.location, activeRoute.coordinates, 120);
      setTrimmedRouteCoords(trimmed);
      trimmedRouteCoordsRef.current = trimmed;
      checkProximityRadar(step.location, trimmed);

      const activeDest = destinationRef.current;
      const speechText = isLast
        ? formatArrivalVoiceAr(
            activeDest?.label ?? 'وجهتك',
            activeDest
              ? inferArrivalSide(activeRoute.steps, activeDest.lat, activeDest.lng)
              : 'right'
          )
        : formatTurnVoicePromptAr(step.distanceMeters, step);

      speakArabic(speechText, {
        muted: !voicePrefsRef.current.enabled,
        priority: 'high',
        speed: voicePrefsRef.current.speed,
        volume: voicePrefsRef.current.volume ?? 1,
        withChime: isLast ? 'arrive' : false,
      });
    },
    [activeRoute, checkProximityRadar]
  );

  const handleSwitchAlternativeRoute = useCallback(() => {
    if (routes.length < 2) return;
    const nextIdx = (activeRouteIndex + 1) % routes.length;
    const nextRoute = routes[nextIdx];
    if (!nextRoute) return;

    setActiveRouteIndex(nextIdx);
    activeRouteRef.current = nextRoute;
    setNavStepIndex(0);
    setNavArrived(false);
    navArrivedRef.current = false;
    immediateTurnStepIdRef.current = null;
    setNavDistanceToNext(nextRoute.steps[0]?.distanceMeters ?? nextRoute.distanceMeters);
    setNavRemainingDistance(nextRoute.distanceMeters);
    setNavRemainingDuration(nextRoute.durationSeconds);

    const trimmed =
      userLocation && isInsideIraq(userLocation.lat, userLocation.lng)
        ? trimRouteBehindVehicle(userLocation, nextRoute.coordinates, 120)
        : nextRoute.coordinates;
    setTrimmedRouteCoords(trimmed);
    trimmedRouteCoordsRef.current = trimmed;

    pushToast('info', `تم التبديل إلى المسار البديل رقم ${nextIdx + 1}.`);
    speakArabic(`تم تبديل المسار إلى الطريق البديل رقم ${nextIdx + 1}.`, {
      muted: !voicePrefsRef.current.enabled,
      priority: 'high',
      speed: voicePrefsRef.current.speed,
      volume: voicePrefsRef.current.volume ?? 1,
      withChime: 'info',
    });
  }, [activeRouteIndex, pushToast, routes, userLocation]);

  // Park Car Handlers ("أين ركنت سيارتي؟")
  const handleParkCar = useCallback(async () => {
    const target =
      userLocation && isInsideIraq(userLocation.lat, userLocation.lng)
        ? userLocation
        : mapRef.current?.getCenter() ?? IRAQ_CENTER;

    let label = `${target.lat.toFixed(4)}, ${target.lng.toFixed(4)}`;
    try {
      const rev = await reverseGeocodeIraq(target.lat, target.lng);
      label = `${rev.name} (${rev.subtitle})`;
    } catch {
      // Keep coordinate label
    }

    const nextParked: ParkedCarLocation = {
      lat: target.lat,
      lng: target.lng,
      note: '',
      locationLabel: label,
      savedAt: Date.now(),
    };
    setParkedCar(nextParked);
    saveParkedCar(nextParked);
    mapRef.current?.flyTo(target.lat, target.lng, 16);
    pushToast('success', 'تم حفظ موقع ركن سيارتك على الخريطة.');
  }, [userLocation, pushToast]);

  const handleUpdateParkedCarNote = useCallback((note: string) => {
    setParkedCar((prev) => {
      if (!prev) return prev;
      const next = { ...prev, note };
      saveParkedCar(next);
      return next;
    });
  }, []);

  const handleRouteToParkedCar = useCallback(() => {
    if (!parkedCar) return;
    const place: PlaceResult = {
      id: `parked-${parkedCar.savedAt}`,
      name: parkedCar.note ? `سيارتي (${parkedCar.note})` : 'موقع سيارتي',
      subtitle: parkedCar.locationLabel,
      lat: parkedCar.lat,
      lng: parkedCar.lng,
      source: 'saved',
    };
    setSelectedPin(place);
    handleRouteToPin(place);
  }, [parkedCar, handleRouteToPin]);

  const handleClearParkedCar = useCallback(() => {
    setParkedCar(null);
    saveParkedCar(null);
    pushToast('info', 'تمت إزالة موقع ركن السيارة.');
  }, [pushToast]);

  // Road Alerts Handlers & Offline Report Queue Auto-Sync
  const handleSubmitReport = useCallback(
    async (type: RoadAlertType, useGPS: boolean) => {
      const target =
        useGPS && userLocation && isInsideIraq(userLocation.lat, userLocation.lng)
          ? userLocation
          : mapRef.current?.getCenter() ?? IRAQ_CENTER;

      setIsReportOpen(false);
      const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      let label = `${target.lat.toFixed(3)}, ${target.lng.toFixed(3)}`;

      if (!offlineNow) {
        try {
          const rev = await reverseGeocodeIraq(target.lat, target.lng);
          label = rev.name;
        } catch {
          label = `${target.lat.toFixed(3)}, ${target.lng.toFixed(3)}`;
        }
      }

      const newAlert: RoadAlert = {
        id: `alert-${Date.now()}`,
        type,
        lat: target.lat,
        lng: target.lng,
        locationLabel: label,
        createdAt: Date.now(),
        confirmations: 1,
        syncStatus: offlineNow ? 'queued' : 'synced',
      };

      setAlerts((prev) => {
        const next = [newAlert, ...prev];
        saveRoadAlerts(next);
        return next;
      });

      if (offlineNow) {
        setOfflineReportQueue((prev) => {
          const next = [newAlert, ...prev];
          saveOfflineReportQueue(next);
          return next;
        });
        pushToast(
          'warning',
          `محفوظ محلياً • سيُرسل بلاغ "${ALERT_TYPE_LABELS[type]}" عند عودة الاتصال.`
        );
      } else {
        pushToast('success', `تم تثبيت بلاغ "${ALERT_TYPE_LABELS[type]}" على الخريطة.`);
      }

      mapRef.current?.flyTo(target.lat, target.lng, 15);
    },
    [userLocation, pushToast]
  );

  // Auto-sync queued offline road reports when connection returns
  useEffect(() => {
    const queueCount = offlineReportQueue.length;
    if (!isOnline || queueCount === 0 || isSyncingQueueRef.current) return;

    let cancelled = false;
    isSyncingQueueRef.current = true;
    const queuedSnapshot = [...offlineReportQueueRef.current];

    const syncQueuedReports = async () => {
      try {
        const resolvedLabels = new Map<string, string>();
        for (const item of queuedSnapshot) {
          try {
            const rev = await reverseGeocodeIraq(item.lat, item.lng);
            resolvedLabels.set(item.id, rev.name);
          } catch {
            // Keep coordinate label
          }
        }
        if (cancelled) return;

        const queuedIds = new Set(queuedSnapshot.map((item) => item.id));
        setAlerts((prev) => {
          const next = prev.map((a) =>
            queuedIds.has(a.id)
              ? {
                  ...a,
                  locationLabel: resolvedLabels.get(a.id) ?? a.locationLabel,
                  syncStatus: 'synced' as const,
                }
              : a
          );
          saveRoadAlerts(next);
          return next;
        });
        setOfflineReportQueue((prev) => {
          const remaining = prev.filter((item) => !queuedIds.has(item.id));
          saveOfflineReportQueue(remaining);
          return remaining;
        });
        pushToast(
          'success',
          `تمت مزامنة ${queuedSnapshot.length} بلاغ طريق مع الشبكة بنجاح.`
        );
      } finally {
        isSyncingQueueRef.current = false;
      }
    };

    void syncQueuedReports();
    return () => {
      cancelled = true;
    };
  }, [isOnline, offlineReportQueue.length, pushToast]);

  const handleConfirmAlert = useCallback(
    (alertId: string) => {
      setAlerts((prev) => {
        const next = prev.map((a) =>
          a.id === alertId ? { ...a, confirmations: a.confirmations + 1 } : a
        );
        saveRoadAlerts(next);
        return next;
      });
      pushToast('success', 'تم تأكيد البلاغ، شكراً لمساعدتك السائقين.');
    },
    [pushToast]
  );

  const handleDeleteAlert = useCallback(
    (alertId: string) => {
      setAlerts((prev) => {
        const next = prev.filter((a) => a.id !== alertId);
        saveRoadAlerts(next);
        return next;
      });
      pushToast('info', 'تمت إزالة البلاغ من الخريطة.');
    },
    [pushToast]
  );

  // Saved Places Handlers
  const savePlaceToSlot = useCallback(
    (slot: SavedPlaceSlot, name: string, subtitle: string, lat: number, lng: number) => {
      setSavedPlaces((prev) => {
        let next: SavedPlace[];
        if (slot === 'home' || slot === 'work') {
          const exists = prev.some((p) => p.slot === slot);
          if (exists) {
            next = prev.map((p) =>
              p.slot === slot ? { ...p, name, subtitle, lat, lng } : p
            );
          } else {
            next = [{ id: `saved-${slot}`, slot, name, subtitle, lat, lng }, ...prev];
          }
        } else {
          const dup = prev.some(
            (p) => p.slot === 'favorite' && Math.abs(p.lat - lat) < 0.001 && Math.abs(p.lng - lng) < 0.001
          );
          if (dup) return prev;
          next = [
            ...prev,
            { id: `fav-${Date.now()}`, slot: 'favorite', name, subtitle, lat, lng },
          ];
        }
        saveSavedPlaces(next);
        return next;
      });
      setEditingSlot(null);
      pushToast('success', `تم حفظ "${name}" في الأماكن المحفوظة.`);
    },
    [pushToast]
  );

  // Offline Maps Manager Handlers
  const openOfflineModal = useCallback(
    (initialTab: OfflinePackType) => {
      const bounds = mapRef.current?.getBounds() ?? {
        south: IRAQ_CENTER.lat - 0.5,
        west: IRAQ_CENTER.lng - 0.5,
        north: IRAQ_CENTER.lat + 0.5,
        east: IRAQ_CENTER.lng + 0.5,
      };
      setOfflineCurrentBounds(bounds);
      setOfflineModalTab(initialTab);
      setIsOfflineModalOpen(true);

      estimateBrowserStorageMB().then(setBrowserStorageMB).catch(() => {});

      const center = mapRef.current?.getCenter() ?? IRAQ_CENTER;
      setOfflineAreaLabel(
        `منطقة ${center.lat.toFixed(3)}, ${center.lng.toFixed(3)}`
      );
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        reverseGeocodeIraq(center.lat, center.lng)
          .then((rev) => setOfflineAreaLabel(`${rev.name} (${rev.subtitle})`))
          .catch(() => {});
      }
    },
    []
  );

  const runOfflineDownload = useCallback(
    async (params: {
      name: string;
      type: OfflinePackType;
      tiles: ReturnType<typeof getTilesForBounds>;
      bounds: MapBounds;
      zoomRange: { min: number; max: number };
      governorateId?: string;
      routeData?: OfflineMapPack['routeData'];
    }) => {
      if (downloadAbortRef.current) return;
      if (params.tiles.length === 0) {
        pushToast('warning', 'لم يتم العثور على بلاطات خريطة ضمن هذا النطاق.');
        return;
      }

      const controller = new AbortController();
      downloadAbortRef.current = controller;

      try {
        const { downloadedBytes } = await downloadTilePack({
          packName: params.name,
          packType: params.type,
          tiles: params.tiles,
          layerMode,
          signal: controller.signal,
          concurrency: 4,
          batchDelayMs: 150,
          onProgress: setDownloadProgress,
        });

        const estimatedMB = estimateTilesSizeMB(params.tiles.length);
        const actualMB = Number((downloadedBytes / (1024 * 1024)).toFixed(1));
        const finalMB = Math.max(0.1, actualMB > 0 ? actualMB : estimatedMB);

        const newPack: OfflineMapPack = {
          id: `offline-${Date.now()}`,
          name: params.name,
          type: params.type,
          createdAt: Date.now(),
          tileCount: params.tiles.length,
          sizeMB: finalMB,
          bounds: params.bounds,
          zoomRange: params.zoomRange,
          layerMode,
          governorateId: params.governorateId,
          routeData: params.routeData,
        };

        setOfflinePacks((prev) => {
          const next = [newPack, ...prev];
          saveOfflinePacks(next);
          return next;
        });
        estimateBrowserStorageMB().then(setBrowserStorageMB).catch(() => {});
        pushToast('success', `تم حفظ "${params.name}" للعمل بدون إنترنت بنجاح.`);
      } catch (err) {
        if ((err as Error).name === 'AbortError') {
          pushToast('info', 'تم إلغاء تنزيل الخريطة.');
        } else {
          pushToast(
            'error',
            err instanceof Error ? err.message : 'تعذر تنزيل الخريطة أوفلاين.'
          );
        }
      } finally {
        downloadAbortRef.current = null;
        setDownloadProgress(null);
      }
    },
    [layerMode, pushToast]
  );

  const handleDownloadActiveRouteOffline = useCallback(() => {
    if (!activeRoute) return;
    const origin = customOrigin ?? resolveOrigin() ?? {
      lat: activeRoute.coordinates[0][0],
      lng: activeRoute.coordinates[0][1],
      label: 'نقطة الانطلاق',
    };
    const dest = destination ?? {
      lat: activeRoute.coordinates[activeRoute.coordinates.length - 1][0],
      lng: activeRoute.coordinates[activeRoute.coordinates.length - 1][1],
      label: 'الوجهة',
    };
    const tiles = getTilesForRouteCorridor(activeRoute.coordinates, 11, 15, 1);
    const bounds = computeCoordinatesBounds(activeRoute.coordinates);
    void runOfflineDownload({
      name: `${origin.label} ← ${dest.label}`,
      type: 'route',
      tiles,
      bounds,
      zoomRange: { min: 11, max: 15 },
      routeData: {
        origin,
        destination: dest,
        route: activeRoute,
      },
    });
  }, [activeRoute, customOrigin, destination, resolveOrigin, runOfflineDownload]);

  const handleDownloadCurrentAreaOffline = useCallback(() => {
    const bounds = offlineCurrentBounds ?? mapRef.current?.getBounds();
    if (!bounds) return;
    const tiles = getTilesForBounds(bounds, 11, 15);
    void runOfflineDownload({
      name: offlineAreaLabel,
      type: 'area',
      tiles,
      bounds,
      zoomRange: { min: 11, max: 15 },
    });
  }, [offlineAreaLabel, offlineCurrentBounds, runOfflineDownload]);

  const handleDownloadGovernorateOffline = useCallback(
    (governorateId: string) => {
      const gov = IRAQ_GOVERNORATES.find((g) => g.id === governorateId);
      if (!gov) return;
      const [south, west, north, east] = gov.bounds;
      const bounds: MapBounds = { south, west, north, east };
      const tiles = getTilesForBounds(bounds, 8, 13);
      void runOfflineDownload({
        name: `محافظة ${gov.nameAr}`,
        type: 'governorate',
        tiles,
        bounds,
        zoomRange: { min: 8, max: 13 },
        governorateId: gov.id,
      });
    },
    [runOfflineDownload]
  );

  const handleCancelOfflineDownload = useCallback(() => {
    downloadAbortRef.current?.abort();
  }, []);

  const handleViewOfflinePackOnMap = useCallback(
    (pack: OfflineMapPack) => {
      if (pack.type === 'route' && pack.routeData) {
        const { origin, destination: dest, route } = pack.routeData;
        setCustomOrigin(origin);
        setDestination(dest);
        setRoutes([route]);
        setActiveRouteIndex(0);
        setRouteError(null);
        setIsRouting(false);
        setSelectedPin({
          id: `offline-dest-${pack.id}`,
          name: dest.label,
          subtitle: 'مسار محفوظ أوفلاين',
          lat: dest.lat,
          lng: dest.lng,
          source: 'saved',
        });
        setIsOfflineModalOpen(false);
        mapRef.current?.fitRoute(route.coordinates);
        pushToast('success', `تم تحميل المسار المحفوظ "${pack.name}" على الخريطة.`);
      } else {
        setIsOfflineModalOpen(false);
        mapRef.current?.fitBounds(pack.bounds);
        pushToast('info', `تم عرض "${pack.name}" على الخريطة.`);
      }
    },
    [pushToast]
  );

  const handleDeleteOfflinePack = useCallback(
    async (packId: string) => {
      const packToDelete = offlinePacks.find((p) => p.id === packId);
      if (!packToDelete) return;
      const remaining = offlinePacks.filter((p) => p.id !== packId);
      setOfflinePacks(remaining);
      saveOfflinePacks(remaining);
      await deletePackTilesFromCache(packToDelete, remaining);
      estimateBrowserStorageMB().then(setBrowserStorageMB).catch(() => {});
      pushToast('info', `تم حذف "${packToDelete.name}" من الخرائط المحفوظة.`);
    },
    [offlinePacks, pushToast]
  );

  const handleClearAllOfflinePacks = useCallback(async () => {
    setOfflinePacks([]);
    saveOfflinePacks([]);
    await clearAllOfflineTileCache();
    estimateBrowserStorageMB().then(setBrowserStorageMB).catch(() => {});
    pushToast('info', 'تم مسح جميع الخرائط والمسارات المحفوظة أوفلاين.');
  }, [pushToast]);

  const handleChangeDrivingAvatar = useCallback(
    (style: DrivingAvatarStyle) => {
      setDrivingAvatarStyle(style);
      saveDrivingAvatarStyle(style);
      pushToast('info', `تم تغيير أيقونة القيادة إلى: ${DRIVING_AVATAR_LABELS[style]}.`);
    },
    [pushToast]
  );

  const handleImportPreview = useCallback(
    (place: PlaceResult) => {
      setIsImportModalOpen(false);
      setSelectedPin(place);
      setRoutes([]);
      setDestination(null);
      setRouteError(null);
      addRecentPlace(place);
      mapRef.current?.flyTo(place.lat, place.lng, 16);
      pushToast('success', `تم تحديد "${place.name}" على الخريطة.`);
    },
    [addRecentPlace, pushToast]
  );

  const handleImportRoute = useCallback(
    (place: PlaceResult) => {
      setIsImportModalOpen(false);
      setSelectedPin(place);
      mapRef.current?.flyTo(place.lat, place.lng, 15);
      handleRouteToPin(place);
    },
    [handleRouteToPin]
  );

  const handleImportSaveFavorite = useCallback(
    (place: PlaceResult) => {
      setIsImportModalOpen(false);
      savePlaceToSlot('favorite', place.name, place.subtitle, place.lat, place.lng);
      setSelectedPin(place);
      mapRef.current?.flyTo(place.lat, place.lng, 15);
    },
    [savePlaceToSlot]
  );

  const handleSelectRecentFromSearch = useCallback(
    (place: PlaceResult) => {
      setSelectedPin(place);
      mapRef.current?.flyTo(place.lat, place.lng, 15);
      handleRouteToPin(place);
    },
    [handleRouteToPin]
  );

  const sheetMode: 'explore' | 'place' | 'route' =
    destination !== null || isRouting || routeError !== null
      ? 'route'
      : selectedPin !== null
        ? 'place'
        : 'explore';

  const resolvedOrigin = resolveOrigin();
  const hasOrigin = resolvedOrigin !== null;

  return (
    <main className="relative w-screen h-screen min-h-screen overflow-hidden bg-slate-100 dark:bg-[#0B1326]">
      {/* Real Iraq-only Leaflet Map */}
      <IraqMap
        ref={mapRef}
        layerMode={layerMode}
        userLocation={userLocation}
        userHeading={userHeading}
        drivingAvatarStyle={drivingAvatarStyle}
        isNavigating={isNavigating}
        isPickingOrigin={isPickingOriginFromMap}
        trimmedRouteCoords={trimmedRouteCoords}
        selectedPin={selectedPin}
        originPin={customOrigin}
        parkedCar={parkedCar}
        poiResults={poiResults}
        routes={routes}
        activeRouteIndex={activeRouteIndex}
        alerts={alerts}
        onMapClick={handleMapClick}
        onSelectRoute={setActiveRouteIndex}
        onSelectPOI={(poi) => {
          setSelectedPin(poi);
        }}
        onRouteToPOI={handleRouteToPin}
        onConfirmAlert={handleConfirmAlert}
        onDeleteAlert={handleDeleteAlert}
        onOutsideIraqClick={() =>
          pushToast('warning', 'التطبيق مخصص لخرائط وطرق العراق فقط.')
        }
      />

      {/* Map-Pick Origin Banner */}
      {isPickingOriginFromMap && !isNavigating && (
        <div
          data-testid="pick-origin-banner"
          className="fixed top-20 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-md rounded-2xl bg-[#0F172A] text-white border border-[#0D9488] shadow-2xl px-4 py-3 flex items-center justify-between gap-3"
        >
          <span className="text-xs font-bold leading-snug">
            اضغط على الخريطة داخل العراق لتحديد نقطة الانطلاق
          </span>
          <button
            type="button"
            onClick={() => setIsPickingOriginFromMap(false)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 shrink-0"
          >
            إلغاء
          </button>
        </div>
      )}

      {/* Explore & Route Mode HUD */}
      {!isNavigating && (
        <>
          <SearchHUD
            query={searchQuery}
            onQueryChange={handleSearchQueryChange}
            onSubmitSearch={handleSubmitSearch}
            results={searchResults}
            recentPlaces={recentPlaces}
            isSearching={isSearching}
            searchError={searchError}
            activePOI={activePOI}
            isLoadingPOI={isLoadingPOI}
            onSelectPlace={handleSelectSearchPlace}
            onSelectRecentPlace={handleSelectRecentFromSearch}
            onSelectGovernorate={handleSelectGovernorate}
            onTogglePOI={handleTogglePOI}
            onOpenImportPlace={() => setIsImportModalOpen(true)}
            onClearSearch={() => {
              setSearchQuery('');
              setSubmittedSearchQuery('');
              setSearchResults([]);
              setSearchError(null);
            }}
          />

          <RouteAndExploreSheet
            mode={sheetMode}
            savedPlaces={savedPlaces}
            recentPlaces={recentPlaces}
            alerts={alerts}
            userLocation={userLocation}
            selectedPin={selectedPin}
            activePOI={activePOI}
            poiResults={poiResults}
            isLoadingPOI={isLoadingPOI}
            hasOrigin={hasOrigin}
            originLabel={resolvedOrigin?.label ?? ''}
            isPickingOrigin={isPickingOriginFromMap}
            destinationLabel={destination?.label ?? ''}
            routes={routes}
            activeRouteIndex={activeRouteIndex}
            isRouting={isRouting}
            routeError={routeError}
            destinationWeather={destinationWeather}
            fuelPreferences={fuelPreferences}
            parkedCar={parkedCar}
            currentShareLabel={currentShareLabel}
            currentMapCenter={mapRef.current?.getCenter() ?? IRAQ_CENTER}
            queuedReportsCount={offlineReportQueue.length}
            onChangeFuelPreferences={(next) => {
              setFuelPreferences(next);
              saveFuelPreferences(next);
            }}
            onParkCar={handleParkCar}
            onUpdateParkedCarNote={handleUpdateParkedCarNote}
            onRouteToParkedCar={handleRouteToParkedCar}
            onClearParkedCar={handleClearParkedCar}
            onSelectSavedOrRecent={(item) => {
              const place: PlaceResult = {
                id: `sel-${Date.now()}`,
                name: item.name,
                subtitle: item.subtitle,
                lat: item.lat,
                lng: item.lng,
                source: 'saved',
              };
              setSelectedPin(place);
              mapRef.current?.flyTo(item.lat, item.lng, 15);
              handleRouteToPin(place);
            }}
            onEditSavedSlot={(slot) => setEditingSlot(slot)}
            onClearRecent={() => {
              setRecentPlaces([]);
              saveRecentPlaces([]);
              pushToast('info', 'تم مسح سجل الوجهات الأخيرة.');
            }}
            onRouteToSelectedPin={() => {
              if (selectedPin) handleRouteToPin(selectedPin);
            }}
            onSetSelectedAsOrigin={() => {
              if (!selectedPin) return;
              const nextOrigin = {
                lat: selectedPin.lat,
                lng: selectedPin.lng,
                label: selectedPin.name,
              };
              setCustomOrigin(nextOrigin);
              setIsPickingOriginFromMap(false);
              setSelectedPin(null);
              if (destination) {
                void computeRoute(nextOrigin, destination);
              } else {
                pushToast('success', `تم تعيين "${selectedPin.name}" كنقطة انطلاق.`);
              }
            }}
            onSaveSelectedPinAs={(slot) => {
              if (!selectedPin) return;
              const label =
                slot === 'home' ? 'المنزل' : slot === 'work' ? 'العمل' : selectedPin.name;
              const sub =
                slot === 'favorite'
                  ? selectedPin.subtitle
                  : `${selectedPin.name}، ${selectedPin.subtitle}`;
              savePlaceToSlot(slot, label, sub, selectedPin.lat, selectedPin.lng);
            }}
            onClosePlaceOrRoute={() => {
              setSelectedPin(null);
              setDestination(null);
              setRoutes([]);
              setRouteError(null);
              setDestinationWeather(null);
              setIsPickingOriginFromMap(false);
            }}
            onSelectCustomOrigin={(origin) => {
              setCustomOrigin(origin);
              setIsPickingOriginFromMap(false);
              if (destination) {
                void computeRoute(origin, destination);
              } else {
                pushToast('success', `تم تعيين "${origin.label}" كنقطة انطلاق.`);
              }
            }}
            onStartPickOriginFromMap={() => {
              setIsPickingOriginFromMap(true);
              pushToast('info', 'اضغط على الخريطة داخل العراق لتحديد نقطة الانطلاق.');
            }}
            onCancelPickOriginFromMap={() => setIsPickingOriginFromMap(false)}
            onSwapOriginDestination={handleSwapOriginDestination}
            onSelectRouteIndex={(idx) => {
              setActiveRouteIndex(idx);
              if (routes[idx]) {
                mapRef.current?.fitRoute(routes[idx].coordinates);
              }
            }}
            onStartNavigation={startNavigation}
            onOpenOfflineRouteSave={() => openOfflineModal('route')}
            onOpenVoiceSettings={() => setIsVoiceSettingsOpen(true)}
            onOpenImportPlace={() => setIsImportModalOpen(true)}
            onClearPOI={() => {
              setActivePOI(null);
              setPoiResults([]);
            }}
            onSelectPOIFromList={(poi) => {
              setSelectedPin(poi);
              mapRef.current?.flyTo(poi.lat, poi.lng, 16);
            }}
          />
        </>
      )}

      {/* Active Turn-by-Turn Navigation Mode HUD */}
      {isNavigating && activeRoute && (
        <NavigationModeHUD
          route={activeRoute}
          routes={routes}
          activeRouteIndex={activeRouteIndex}
          currentStepIndex={navStepIndex}
          distanceToNextMeters={navDistanceToNext}
          remainingDistanceMeters={navRemainingDistance}
          remainingDurationSeconds={navRemainingDuration}
          speedKmh={speedKmh}
          arrived={navArrived}
          voicePreferences={voicePreferences}
          layerMode={layerMode}
          drivingAvatarStyle={drivingAvatarStyle}
          radarAlert={radarAlert}
          onToggleVoiceMute={() => {
            unlockAndroidAudio();
            const nextEnabled = !voicePreferences.enabled;
            updateVoicePreferences({ ...voicePreferences, enabled: nextEnabled });
            pushToast('info', nextEnabled ? 'تم تفعيل التوجيه الصوتي.' : 'تم كتم التوجيه الصوتي.');
          }}
          onChangeVoiceVolume={(volume: number) => {
            updateVoicePreferences({ ...voicePreferences, volume });
          }}
          onChangeVoiceSpeed={(speed: SpeechSpeedPreset) => {
            updateVoicePreferences({ ...voicePreferences, speed });
            const speedLabels: Record<SpeechSpeedPreset, string> = {
              slow: 'بطيء',
              normal: 'عادي',
              fast: 'سريع',
            };
            pushToast('info', `تم ضبط سرعة التوجيه الصوتي إلى: ${speedLabels[speed]}.`);
          }}
          onChangeLayerMode={(mode: MapLayerMode) => {
            setLayerMode(mode);
            const labels: Record<MapLayerMode, string> = {
              standard: 'الخريطة القياسية',
              satellite: 'القمر الصناعي',
              night: 'وضع القيادة الليلية',
            };
            pushToast('info', `تم تفعيل ${labels[mode]}.`);
          }}
          onChangeDrivingAvatar={handleChangeDrivingAvatar}
          onSwitchAlternativeRoute={handleSwitchAlternativeRoute}
          onTestVoice={handleTestArabicVoice}
          onOpenVoiceSettings={() => setIsVoiceSettingsOpen(true)}
          onDismissRadarAlert={() => setRadarAlert(null)}
          onStopNavigation={stopNavigation}
          onStepChange={handleManualStepChange}
        />
      )}

      {/* Floating Map Controls (Layers, My Location, Recenter, Zoom +/-, Offline Maps, Park Car, Report) */}
      <FloatingMapControls
        layerMode={layerMode}
        isNavigating={isNavigating}
        hasParkedCar={Boolean(parkedCar)}
        offlinePacksCount={offlinePacks.length}
        onChangeLayer={(mode) => {
          setLayerMode(mode);
          const labels: Record<MapLayerMode, string> = {
            standard: 'الخريطة القياسية',
            satellite: 'القمر الصناعي',
            night: 'وضع القيادة الليلية',
          };
          pushToast('info', `تم تفعيل ${labels[mode]}.`);
        }}
        onMyLocation={handleMyLocation}
        onZoomIn={() => mapRef.current?.zoomIn()}
        onZoomOut={() => mapRef.current?.zoomOut()}
        onRecenter={() => {
          if (userLocation && isInsideIraq(userLocation.lat, userLocation.lng)) {
            mapRef.current?.flyTo(userLocation.lat, userLocation.lng, 15);
          } else {
            mapRef.current?.recenterIraq();
          }
        }}
        onOpenOfflineMaps={() => openOfflineModal(activeRoute ? 'route' : 'area')}
        onParkCar={handleParkCar}
        onOpenReport={() => setIsReportOpen(true)}
      />

      {/* Offline Maps Manager Modal */}
      <OfflineMapsModal
        isOpen={isOfflineModalOpen}
        initialTab={offlineModalTab}
        savedPacks={offlinePacks}
        activeRoute={activeRoute}
        routeOriginLabel={resolvedOrigin?.label ?? 'نقطة الانطلاق'}
        routeDestinationLabel={destination?.label ?? 'الوجهة'}
        currentBounds={offlineCurrentBounds}
        currentAreaLabel={offlineAreaLabel}
        downloadProgress={downloadProgress}
        browserStorageMB={browserStorageMB}
        isOnline={isOnline}
        onClose={() => setIsOfflineModalOpen(false)}
        onDownloadRoute={handleDownloadActiveRouteOffline}
        onDownloadArea={handleDownloadCurrentAreaOffline}
        onDownloadGovernorate={handleDownloadGovernorateOffline}
        onCancelDownload={handleCancelOfflineDownload}
        onViewPackOnMap={handleViewOfflinePackOnMap}
        onDeletePack={handleDeleteOfflinePack}
        onClearAllPacks={handleClearAllOfflinePacks}
      />

      {/* Road Alert Modal */}
      <ReportAlertModal
        isOpen={isReportOpen}
        hasGPS={Boolean(userLocation && isInsideIraq(userLocation.lat, userLocation.lng))}
        isOnline={isOnline}
        queuedCount={offlineReportQueue.length}
        onClose={() => setIsReportOpen(false)}
        onSubmitReport={handleSubmitReport}
      />

      {/* Import Google Maps / Waze Place Modal */}
      <ImportPlaceModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onRouteToPlace={handleImportRoute}
        onSaveFavoritePlace={handleImportSaveFavorite}
        onPreviewPlace={handleImportPreview}
      />

      {/* Customize Home / Work Modal */}
      <SetPlaceModal
        slot={editingSlot}
        mapCenter={editingSlot ? (mapRef.current?.getCenter() ?? IRAQ_CENTER) : IRAQ_CENTER}
        onClose={() => setEditingSlot(null)}
        onSave={savePlaceToSlot}
      />

      {/* Voice Settings Modal */}
      <VoiceSettingsModal
        isOpen={isVoiceSettingsOpen}
        preferences={voicePreferences}
        onChangePreferences={updateVoicePreferences}
        onTestVoice={handleTestArabicVoice}
        onClose={() => setIsVoiceSettingsOpen(false)}
      />

      {/* Arabic Toast Stack */}
      <div
        aria-live="polite"
        className={`fixed left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 w-[90%] max-w-sm pointer-events-none ${
          isNavigating ? 'top-[274px] lg:top-6' : 'bottom-24 lg:bottom-6'
        }`}
      >
        {toasts.map((toast) => {
          const styleMap: Record<ToastMessage['type'], string> = {
            info: 'bg-[#0F172A] text-white border-slate-700',
            success: 'bg-[#0D9488] text-white border-teal-500',
            warning: 'bg-[#F59E0B] text-[#0F172A] border-amber-400',
            error: 'bg-[#EF4444] text-white border-rose-500',
          };
          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto w-full px-4 py-2.5 rounded-2xl shadow-xl border text-xs font-bold flex items-center justify-between gap-2 ${styleMap[toast.type]}`}
            >
              <div className="flex items-center gap-2 min-w-0">
                {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                {toast.type === 'info' && <Info className="w-4 h-4 shrink-0" />}
                {(toast.type === 'warning' || toast.type === 'error') && (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span className="leading-snug">{toast.text}</span>
              </div>
              <button
                type="button"
                aria-label="إغلاق التنبيه"
                onClick={() => setToasts((prev) => prev.filter((t) => t.id !== toast.id))}
                className="p-0.5 opacity-80 hover:opacity-100 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Offline PWA Indicator */}
      <OfflineIndicator isNavigating={isNavigating} />
    </main>
  );
}
