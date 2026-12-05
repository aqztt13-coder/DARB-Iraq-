export interface LatLng {
  lat: number;
  lng: number;
}

export type MapLayerMode = 'standard' | 'satellite' | 'night';

export type POICategory = 'fuel' | 'hospital' | 'restaurant' | 'mosque' | 'parking';

export interface PlaceResult {
  id: string;
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
  category?: POICategory | 'landmark' | 'address';
  governorate?: string;
  source: 'nominatim' | 'overpass' | 'pin' | 'saved' | 'local';
}

export type ManeuverIconKind =
  | 'straight'
  | 'turn_right'
  | 'turn_left'
  | 'turn_slight_right'
  | 'turn_slight_left'
  | 'turn_sharp_right'
  | 'turn_sharp_left'
  | 'uturn'
  | 'roundabout'
  | 'merge'
  | 'depart'
  | 'arrive';

export interface RouteStep {
  id: string;
  instruction: string;
  streetName: string;
  distanceMeters: number;
  durationSeconds: number;
  maneuverType: string;
  maneuverModifier?: string;
  icon: ManeuverIconKind;
  location: LatLng;
}

export interface RouteOption {
  id: string;
  summary: string;
  distanceMeters: number;
  durationSeconds: number;
  coordinates: [number, number][]; // [lat, lng] pairs for Leaflet
  steps: RouteStep[];
}

export type RoadAlertType =
  | 'traffic'
  | 'checkpoint'
  | 'roadwork'
  | 'accident'
  | 'speed_camera'
  | 'speed_bump';

export interface RoadAlert {
  id: string;
  type: RoadAlertType;
  lat: number;
  lng: number;
  locationLabel: string;
  createdAt: number;
  confirmations: number;
  syncStatus?: 'synced' | 'queued';
}

export type SavedPlaceSlot = 'home' | 'work' | 'favorite';

export interface SavedPlace {
  id: string;
  slot: SavedPlaceSlot;
  name: string;
  subtitle: string;
  lat: number;
  lng: number;
}

export interface ToastMessage {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  text: string;
}

export type IraqiFuelType = 'regular' | 'improved' | 'super' | 'diesel';

export interface FuelPreferences {
  fuelType: IraqiFuelType;
  consumptionLPer100Km: number;
}

export interface DestinationWeather {
  temperatureC: number;
  windSpeedKmh: number;
  weatherCode: number;
  conditionAr: string;
}

export interface ParkedCarLocation {
  lat: number;
  lng: number;
  note: string;
  locationLabel: string;
  savedAt: number;
}

export interface MapBounds {
  south: number;
  west: number;
  north: number;
  east: number;
}

export type OfflinePackType = 'route' | 'area' | 'governorate';

export interface OfflineRouteSnapshot {
  origin: { lat: number; lng: number; label: string };
  destination: { lat: number; lng: number; label: string };
  route: RouteOption;
}

export interface OfflineMapPack {
  id: string;
  name: string;
  type: OfflinePackType;
  createdAt: number;
  tileCount: number;
  sizeMB: number;
  bounds: MapBounds;
  zoomRange: { min: number; max: number };
  layerMode: MapLayerMode;
  governorateId?: string;
  routeData?: OfflineRouteSnapshot;
}

export interface OfflineDownloadProgress {
  packName: string;
  packType: OfflinePackType;
  completed: number;
  total: number;
  percent: number;
  downloadedMB: number;
  failedCount: number;
}

export type SpeechSpeedPreset = 'slow' | 'normal' | 'fast';

export interface VoicePreferences {
  enabled: boolean;
  speed: SpeechSpeedPreset;
  speedLimitKmh: number;
  volume?: number; // 0.2 to 1.0
}

export type DrivingAvatarStyle = 'arrow3d' | 'car' | 'motorcycle';

