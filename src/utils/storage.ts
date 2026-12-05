import { DEFAULT_RECENT_DESTINATIONS, DEFAULT_SAVED_PLACES } from '../data/iraqPlaces';
import type {
  DrivingAvatarStyle,
  FuelPreferences,
  MapLayerMode,
  OfflineMapPack,
  ParkedCarLocation,
  PlaceResult,
  RoadAlert,
  RoadAlertType,
  RouteOption,
  RouteStep,
  SavedPlace,
  VoicePreferences,
} from '../types/darb';
import { DEFAULT_FUEL_PREFERENCES } from './fuelCalculator';

const KEYS = {
  alerts: 'darb_iraq_road_alerts_v1',
  savedPlaces: 'darb_iraq_saved_places_v1',
  recentPlaces: 'darb_iraq_recent_places_v1',
  mapLayer: 'darb_iraq_map_layer_v1',
  fuelPrefs: 'darb_iraq_fuel_prefs_v1',
  parkedCar: 'darb_iraq_parked_car_v1',
  offlinePacks: 'darb_iraq_offline_packs_v1',
  voicePrefs: 'darb_iraq_voice_prefs_v1',
  drivingAvatar: 'darb_iraq_driving_avatar_v1',
  offlineReportQueue: 'darb_iraq_offline_report_queue_v1',
  ipLocation: 'darb_iraq_ip_location_v1',
} as const;

const VALID_ALERT_TYPES: ReadonlySet<string> = new Set<RoadAlertType>([
  'traffic',
  'checkpoint',
  'roadwork',
  'accident',
  'speed_camera',
  'speed_bump',
]);

const VALID_PLACE_SOURCES: ReadonlySet<string> = new Set([
  'nominatim',
  'local',
  'overpass',
  'pin',
  'saved',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteCoord(lat: unknown, lng: unknown): lat is number {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function getSafeStorage(): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function safeRead<T>(key: string, fallback: T): T {
  try {
    const storage = getSafeStorage();
    if (!storage) return fallback;
    const raw = storage.getItem(key);
    if (!raw || typeof raw !== 'string') return fallback;
    const parsed: unknown = JSON.parse(raw);
    return parsed as T;
  } catch {
    return fallback;
  }
}

function safeWrite<T>(key: string, value: T): void {
  try {
    const storage = getSafeStorage();
    if (!storage) return;
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota/sandboxed/private-mode storage failures cleanly
  }
}

function isValidRoadAlert(item: unknown): item is RoadAlert {
  if (!isRecord(item)) return false;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    typeof item.type === 'string' &&
    VALID_ALERT_TYPES.has(item.type) &&
    isFiniteCoord(item.lat, item.lng) &&
    typeof item.locationLabel === 'string' &&
    typeof item.createdAt === 'number' &&
    Number.isFinite(item.createdAt) &&
    typeof item.confirmations === 'number' &&
    Number.isFinite(item.confirmations) &&
    (item.syncStatus === undefined ||
      item.syncStatus === 'synced' ||
      item.syncStatus === 'queued')
  );
}

function isValidSavedPlace(item: unknown): item is SavedPlace {
  if (!isRecord(item)) return false;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    (item.slot === 'home' || item.slot === 'work' || item.slot === 'favorite') &&
    typeof item.name === 'string' &&
    typeof item.subtitle === 'string' &&
    isFiniteCoord(item.lat, item.lng)
  );
}

function isValidPlaceResult(item: unknown): item is PlaceResult {
  if (!isRecord(item)) return false;
  return (
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    typeof item.name === 'string' &&
    typeof item.subtitle === 'string' &&
    isFiniteCoord(item.lat, item.lng) &&
    typeof item.source === 'string' &&
    VALID_PLACE_SOURCES.has(item.source)
  );
}

function isValidCoordTuple(pair: unknown): pair is [number, number] {
  return Array.isArray(pair) && pair.length >= 2 && isFiniteCoord(pair[0], pair[1]);
}

function isValidRouteStep(step: unknown): step is RouteStep {
  if (!isRecord(step)) return false;
  return (
    typeof step.id === 'string' &&
    typeof step.instruction === 'string' &&
    typeof step.streetName === 'string' &&
    typeof step.distanceMeters === 'number' &&
    Number.isFinite(step.distanceMeters) &&
    typeof step.durationSeconds === 'number' &&
    Number.isFinite(step.durationSeconds) &&
    isRecord(step.location) &&
    isFiniteCoord(step.location.lat, step.location.lng)
  );
}

function isValidRouteOption(route: unknown): route is RouteOption {
  if (!isRecord(route)) return false;
  return (
    typeof route.id === 'string' &&
    typeof route.distanceMeters === 'number' &&
    Number.isFinite(route.distanceMeters) &&
    typeof route.durationSeconds === 'number' &&
    Number.isFinite(route.durationSeconds) &&
    Array.isArray(route.coordinates) &&
    route.coordinates.length >= 2 &&
    route.coordinates.every(isValidCoordTuple) &&
    Array.isArray(route.steps) &&
    route.steps.every(isValidRouteStep)
  );
}

function isValidOfflinePack(item: unknown): item is OfflineMapPack {
  if (!isRecord(item)) return false;
  const hasBaseFields =
    typeof item.id === 'string' &&
    item.id.length > 0 &&
    typeof item.name === 'string' &&
    (item.type === 'route' || item.type === 'area' || item.type === 'governorate') &&
    typeof item.createdAt === 'number' &&
    Number.isFinite(item.createdAt) &&
    typeof item.tileCount === 'number' &&
    Number.isFinite(item.tileCount) &&
    typeof item.sizeMB === 'number' &&
    Number.isFinite(item.sizeMB) &&
    isRecord(item.bounds) &&
    isFiniteCoord(item.bounds.south, item.bounds.west) &&
    isFiniteCoord(item.bounds.north, item.bounds.east) &&
    isRecord(item.zoomRange) &&
    typeof item.zoomRange.min === 'number' &&
    Number.isFinite(item.zoomRange.min) &&
    typeof item.zoomRange.max === 'number' &&
    Number.isFinite(item.zoomRange.max) &&
    (item.layerMode === 'standard' || item.layerMode === 'satellite' || item.layerMode === 'night');

  if (!hasBaseFields) return false;

  if (item.routeData !== undefined) {
    if (!isRecord(item.routeData)) return false;
    const rd = item.routeData;
    if (
      !isRecord(rd.origin) ||
      !isFiniteCoord(rd.origin.lat, rd.origin.lng) ||
      typeof rd.origin.label !== 'string' ||
      !isRecord(rd.destination) ||
      !isFiniteCoord(rd.destination.lat, rd.destination.lng) ||
      typeof rd.destination.label !== 'string' ||
      !isValidRouteOption(rd.route)
    ) {
      return false;
    }
  }

  return true;
}

export function loadRoadAlerts(): RoadAlert[] {
  const alerts = safeRead<unknown>(KEYS.alerts, []);
  if (!Array.isArray(alerts)) return [];
  return alerts.filter(isValidRoadAlert);
}

export function saveRoadAlerts(alerts: RoadAlert[]): void {
  safeWrite(KEYS.alerts, Array.isArray(alerts) ? alerts.filter(isValidRoadAlert) : []);
}

export function loadSavedPlaces(): SavedPlace[] {
  const places = safeRead<unknown>(KEYS.savedPlaces, DEFAULT_SAVED_PLACES);
  if (!Array.isArray(places)) return DEFAULT_SAVED_PLACES;
  const valid = places.filter(isValidSavedPlace);
  return valid.length > 0 ? valid : DEFAULT_SAVED_PLACES;
}

export function saveSavedPlaces(places: SavedPlace[]): void {
  safeWrite(KEYS.savedPlaces, Array.isArray(places) ? places.filter(isValidSavedPlace) : DEFAULT_SAVED_PLACES);
}

export function loadRecentPlaces(): PlaceResult[] {
  const recent = safeRead<unknown>(KEYS.recentPlaces, DEFAULT_RECENT_DESTINATIONS);
  if (!Array.isArray(recent)) return DEFAULT_RECENT_DESTINATIONS;
  const valid = recent.filter(isValidPlaceResult);
  if (recent.length > 0 && valid.length === 0) return DEFAULT_RECENT_DESTINATIONS;
  return valid;
}

export function saveRecentPlaces(places: PlaceResult[]): void {
  const valid = Array.isArray(places) ? places.filter(isValidPlaceResult).slice(0, 8) : [];
  safeWrite(KEYS.recentPlaces, valid);
}

export function loadMapLayer(): MapLayerMode {
  const mode = safeRead<unknown>(KEYS.mapLayer, 'standard');
  if (mode === 'standard' || mode === 'satellite' || mode === 'night') return mode;
  return 'standard';
}

export function saveMapLayer(mode: MapLayerMode): void {
  safeWrite(KEYS.mapLayer, mode);
}

export function loadFuelPreferences(): FuelPreferences {
  const prefs = safeRead<unknown>(KEYS.fuelPrefs, DEFAULT_FUEL_PREFERENCES);
  if (
    isRecord(prefs) &&
    typeof prefs.consumptionLPer100Km === 'number' &&
    Number.isFinite(prefs.consumptionLPer100Km) &&
    prefs.consumptionLPer100Km > 0 &&
    prefs.consumptionLPer100Km <= 100 &&
    typeof prefs.fuelType === 'string' &&
    ['regular', 'improved', 'super', 'diesel'].includes(prefs.fuelType)
  ) {
    return {
      fuelType: prefs.fuelType as FuelPreferences['fuelType'],
      consumptionLPer100Km: prefs.consumptionLPer100Km,
    };
  }
  return DEFAULT_FUEL_PREFERENCES;
}

export function saveFuelPreferences(prefs: FuelPreferences): void {
  safeWrite(KEYS.fuelPrefs, prefs);
}

export function loadParkedCar(): ParkedCarLocation | null {
  const parked = safeRead<unknown>(KEYS.parkedCar, null);
  if (
    isRecord(parked) &&
    typeof parked.lat === 'number' &&
    typeof parked.lng === 'number' &&
    isFiniteCoord(parked.lat, parked.lng) &&
    typeof parked.locationLabel === 'string' &&
    typeof parked.savedAt === 'number' &&
    Number.isFinite(parked.savedAt)
  ) {
    return {
      lat: parked.lat,
      lng: parked.lng,
      note: typeof parked.note === 'string' ? parked.note : '',
      locationLabel: parked.locationLabel,
      savedAt: parked.savedAt,
    };
  }
  return null;
}

export function saveParkedCar(parked: ParkedCarLocation | null): void {
  const storage = getSafeStorage();
  if (!storage) return;
  if (!parked) {
    try {
      storage.removeItem(KEYS.parkedCar);
    } catch {
      // Ignore
    }
    return;
  }
  safeWrite(KEYS.parkedCar, parked);
}

export function loadOfflinePacks(): OfflineMapPack[] {
  const packs = safeRead<unknown>(KEYS.offlinePacks, []);
  if (!Array.isArray(packs)) return [];
  return packs.filter(isValidOfflinePack);
}

export function saveOfflinePacks(packs: OfflineMapPack[]): void {
  safeWrite(KEYS.offlinePacks, Array.isArray(packs) ? packs.filter(isValidOfflinePack) : []);
}

export const DEFAULT_VOICE_PREFERENCES: VoicePreferences = {
  enabled: true,
  speed: 'normal',
  speedLimitKmh: 100,
  volume: 1.0,
};

export function loadVoicePreferences(): VoicePreferences {
  const prefs = safeRead<unknown>(KEYS.voicePrefs, DEFAULT_VOICE_PREFERENCES);
  if (
    isRecord(prefs) &&
    typeof prefs.enabled === 'boolean' &&
    typeof prefs.speed === 'string' &&
    ['slow', 'normal', 'fast'].includes(prefs.speed) &&
    typeof prefs.speedLimitKmh === 'number' &&
    Number.isFinite(prefs.speedLimitKmh) &&
    prefs.speedLimitKmh >= 40 &&
    prefs.speedLimitKmh <= 160
  ) {
    const vol =
      typeof prefs.volume === 'number' &&
      Number.isFinite(prefs.volume) &&
      prefs.volume >= 0.1 &&
      prefs.volume <= 1
        ? prefs.volume
        : 1.0;
    return {
      enabled: prefs.enabled,
      speed: prefs.speed as VoicePreferences['speed'],
      speedLimitKmh: prefs.speedLimitKmh,
      volume: vol,
    };
  }
  return DEFAULT_VOICE_PREFERENCES;
}

export function saveVoicePreferences(prefs: VoicePreferences): void {
  safeWrite(KEYS.voicePrefs, prefs);
}

export function loadDrivingAvatarStyle(): DrivingAvatarStyle {
  const style = safeRead<unknown>(KEYS.drivingAvatar, 'arrow3d');
  if (style === 'arrow3d' || style === 'car' || style === 'motorcycle') {
    return style;
  }
  return 'arrow3d';
}

export function saveDrivingAvatarStyle(style: DrivingAvatarStyle): void {
  safeWrite(KEYS.drivingAvatar, style);
}

export function loadOfflineReportQueue(): RoadAlert[] {
  const queued = safeRead<unknown>(KEYS.offlineReportQueue, []);
  if (!Array.isArray(queued)) return [];
  return queued.filter(isValidRoadAlert);
}

export function saveOfflineReportQueue(queue: RoadAlert[]): void {
  safeWrite(
    KEYS.offlineReportQueue,
    Array.isArray(queue) ? queue.filter(isValidRoadAlert) : []
  );
}

export interface CachedIpLocation {
  lat: number;
  lng: number;
  label: string;
  savedAt: number;
}

const IP_LOCATION_TTL_MS = 6 * 60 * 60 * 1000;

export function loadCachedIpLocation(): CachedIpLocation | null {
  const raw = safeRead<unknown>(KEYS.ipLocation, null);
  if (
    isRecord(raw) &&
    typeof raw.lat === 'number' &&
    Number.isFinite(raw.lat) &&
    typeof raw.lng === 'number' &&
    Number.isFinite(raw.lng) &&
    raw.lat >= 28.8 &&
    raw.lat <= 37.6 &&
    raw.lng >= 38.5 &&
    raw.lng <= 48.9 &&
    typeof raw.label === 'string' &&
    raw.label.trim().length > 0 &&
    typeof raw.savedAt === 'number' &&
    Number.isFinite(raw.savedAt) &&
    Date.now() - raw.savedAt < IP_LOCATION_TTL_MS
  ) {
    return {
      lat: raw.lat,
      lng: raw.lng,
      label: raw.label,
      savedAt: raw.savedAt,
    };
  }
  return null;
}

export function saveCachedIpLocation(loc: CachedIpLocation | null): void {
  const storage = getSafeStorage();
  if (!storage) return;
  if (!loc) {
    try {
      storage.removeItem(KEYS.ipLocation);
    } catch {
      // Ignore
    }
    return;
  }
  safeWrite(KEYS.ipLocation, loc);
}

/**
 * Clears all DARB Iraq cached LocalStorage keys safely (used by recovery actions).
 */
export function clearAllDarbLocalStorage(): void {
  try {
    const storage = getSafeStorage();
    if (!storage) return;
    for (const key of Object.values(KEYS)) {
      try {
        storage.removeItem(key);
      } catch {
        // Ignore individual key removal error
      }
    }
  } catch {
    // Ignore restricted storage environments
  }
}
