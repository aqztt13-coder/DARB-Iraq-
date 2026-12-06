import type { LatLng, POICategory, PlaceResult, RouteOption, RouteStep } from '../types/darb';
import { IRAQ_GOVERNORATES, searchLocalIraqDirectory } from '../data/iraqPlaces';
import { isInsideIraq, translateOSRMManeuver } from '../utils/navigation';
import { loadCachedIpLocation, saveCachedIpLocation } from '../utils/storage';

const NEARBY_POI_CACHE_TTL_MS = 3 * 60 * 1000;
const nearbyPoiCache = new Map<string, { savedAt: number; results: PlaceResult[] }>();

function getNearbyPoiCacheKey(
  category: POICategory,
  bounds: { south: number; west: number; north: number; east: number }
): string {
  return [category, bounds.south, bounds.west, bounds.north, bounds.east]
    .map((value) => typeof value === 'number' ? value.toFixed(2) : value)
    .join(':');
}

export class GeoApiError extends Error {
  readonly code: 'RATE_LIMIT' | 'NETWORK' | 'NO_ROUTE' | 'OUTSIDE_IRAQ';

  constructor(code: 'RATE_LIMIT' | 'NETWORK' | 'NO_ROUTE' | 'OUTSIDE_IRAQ', message: string) {
    super(message);
    this.name = 'GeoApiError';
    this.code = code;
  }
}

interface NominatimAddress {
  road?: string;
  suburb?: string;
  neighbourhood?: string;
  city_district?: string;
  city?: string;
  town?: string;
  village?: string;
  state?: string;
  country?: string;
}

interface NominatimItem {
  place_id: number;
  lat: string;
  lon: string;
  display_name: string;
  name?: string;
  type?: string;
  class?: string;
  address?: NominatimAddress;
}

function formatNominatimSubtitle(item: NominatimItem): string {
  const addr = item.address;
  if (!addr) {
    const parts = item.display_name.split(',').map((s) => s.trim());
    return parts.slice(1, 3).join('، ') || 'العراق';
  }
  const area = addr.suburb || addr.neighbourhood || addr.city_district || addr.road;
  const city = addr.city || addr.town || addr.village || addr.state;
  const segments = [area, city].filter((s): s is string => Boolean(s && s.trim()));
  if (segments.length > 0) return segments.join('، ');
  return 'العراق';
}

function formatNominatimTitle(item: NominatimItem): string {
  if (item.name && item.name.trim()) return item.name.trim();
  const addr = item.address;
  if (addr?.road) return addr.road;
  if (addr?.suburb) return addr.suburb;
  const first = item.display_name.split(',')[0]?.trim();
  return first || 'موقع في العراق';
}

export async function searchIraqPlaces(
  query: string,
  signal?: AbortSignal
): Promise<{ results: PlaceResult[]; rateLimited: boolean }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { results: [], rateLimited: false };
  }

  const localMatches = searchLocalIraqDirectory(trimmed);

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=iq&accept-language=ar&addressdetails=1&limit=8&q=${encodeURIComponent(trimmed)}`;
    const response = await fetch(url, {
      signal,
      headers: {
        Accept: 'application/json',
      },
    });

    if (response.status === 429) {
      return { results: localMatches, rateLimited: true };
    }

    if (!response.ok) {
      throw new GeoApiError('NETWORK', 'تعذر الاتصال بخدمة البحث حالياً.');
    }

    const data = (await response.json()) as NominatimItem[];
    const remoteResults: PlaceResult[] = data
      .map((item): PlaceResult | null => {
        const lat = Number.parseFloat(item.lat);
        const lng = Number.parseFloat(item.lon);
        if (!isInsideIraq(lat, lng)) return null;
        return {
          id: `nom-${item.place_id}`,
          name: formatNominatimTitle(item),
          subtitle: formatNominatimSubtitle(item),
          lat,
          lng,
          category: 'address',
          governorate: item.address?.state || item.address?.city,
          source: 'nominatim',
        };
      })
      .filter((x): x is PlaceResult => x !== null);

    // Deduplicate nearby local vs remote matches
    const merged: PlaceResult[] = [...remoteResults];
    for (const local of localMatches) {
      const exists = merged.some(
        (r) => Math.abs(r.lat - local.lat) < 0.01 && Math.abs(r.lng - local.lng) < 0.01
      );
      if (!exists) {
        merged.unshift(local);
      }
    }

    return { results: merged.slice(0, 10), rateLimited: false };
  } catch (error) {
    if ((error as Error).name === 'AbortError') {
      throw error;
    }
    if (localMatches.length > 0) {
      return { results: localMatches, rateLimited: false };
    }
    throw new GeoApiError('NETWORK', 'تعذر الوصول إلى خدمة البحث. تحقق من اتصال الإنترنت.');
  }
}

export async function reverseGeocodeIraq(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<{ name: string; subtitle: string }> {
  if (!isInsideIraq(lat, lng)) {
    throw new GeoApiError('OUTSIDE_IRAQ', 'الموقع المحدد خارج حدود العراق.');
  }

  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&accept-language=ar&addressdetails=1`;
    const response = await fetch(url, {
      signal,
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      return {
        name: 'موقع محدد على الخريطة',
        subtitle: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      };
    }

    const item = (await response.json()) as NominatimItem;
    if (!item || !item.display_name) {
      return {
        name: 'موقع محدد على الخريطة',
        subtitle: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
      };
    }
    return {
      name: formatNominatimTitle(item),
      subtitle: formatNominatimSubtitle(item),
    };
  } catch {
    return {
      name: 'موقع محدد على الخريطة',
      subtitle: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
    };
  }
}

interface OverpassElement {
  id: number;
  type: 'node' | 'way' | 'relation';
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

const CATEGORY_META: Record<
  POICategory,
  { overpassFilter: string; nominatimQuery: string; fallbackName: string }
> = {
  fuel: {
    overpassFilter: '["amenity"="fuel"]',
    nominatimQuery: 'fuel station محطة وقود',
    fallbackName: 'محطة وقود',
  },
  hospital: {
    overpassFilter: '["amenity"~"^(hospital|clinic)$"]',
    nominatimQuery: 'hospital مستشفى',
    fallbackName: 'مستشفى / مركز صحي',
  },
  restaurant: {
    overpassFilter: '["amenity"~"^(restaurant|fast_food)$"]',
    nominatimQuery: 'restaurant مطعم',
    fallbackName: 'مطعم',
  },
  mosque: {
    overpassFilter: '["amenity"="place_of_worship"]["religion"="muslim"]',
    nominatimQuery: 'mosque مسجد جامع',
    fallbackName: 'مسجد / جامع',
  },
  parking: {
    overpassFilter: '["amenity"="parking"]',
    nominatimQuery: 'parking موقف سيارات',
    fallbackName: 'موقف سيارات',
  },
};

export async function fetchNearbyPOIs(
  category: POICategory,
  bounds: { south: number; west: number; north: number; east: number },
  signal?: AbortSignal
): Promise<PlaceResult[]> {
  const meta = CATEGORY_META[category];
  // Query a focused area around the visible map center instead of a very large
  // bounding box; this reduces Overpass load and returns nearby services faster.
  const centerLat = (bounds.north + bounds.south) / 2;
  const centerLng = (bounds.east + bounds.west) / 2;
  const latSpan = Math.min(0.45, Math.max(0.04, bounds.north - bounds.south));
  const lngSpan = Math.min(0.45, Math.max(0.04, bounds.east - bounds.west));
  const s = Math.max(28.8, centerLat - latSpan / 2);
  const n = Math.min(37.6, centerLat + latSpan / 2);
  const w = Math.max(38.5, centerLng - lngSpan / 2);
  const e = Math.min(48.9, centerLng + lngSpan / 2);
  if (signal?.aborted) throw new DOMException('Aborted', 'AbortError');
  const cacheKey = getNearbyPoiCacheKey(category, { south: s, west: w, north: n, east: e });
  const cachedPoiResults = nearbyPoiCache.get(cacheKey);
  if (cachedPoiResults && Date.now() - cachedPoiResults.savedAt < NEARBY_POI_CACHE_TTL_MS) {
    return cachedPoiResults.results;
  }
  const overpassQuery = `[out:json][timeout:8];(node${meta.overpassFilter}(${s},${w},${n},${e});way${meta.overpassFilter}(${s},${w},${n},${e}););out center 18;`;

  const parseOverpass = (elements: OverpassElement[]): PlaceResult[] =>
    elements
      .map((el): PlaceResult | null => {
        const lat = el.lat ?? el.center?.lat;
        const lng = el.lon ?? el.center?.lon;
        if (lat === undefined || lng === undefined || !isInsideIraq(lat, lng)) return null;
        const tags = el.tags ?? {};
        const name = tags['name:ar'] || tags.name || tags.brand || meta.fallbackName;
        const street = tags['addr:street'] || tags['addr:district'] || tags['addr:city'] || '';
        return {
          id: `ovp-${el.type}-${el.id}`,
          name,
          subtitle: street || meta.fallbackName,
          lat,
          lng,
          category,
          source: 'overpass',
        };
      })
      .filter((x): x is PlaceResult => x !== null);

  const endpoints = [
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass-api.de/api/interpreter',
  ];

  try {
    const requests = endpoints.map(async (endpoint) => {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 5500);
      const forwardAbort = () => controller.abort();
      signal?.addEventListener('abort', forwardAbort, { once: true });
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
          body: `data=${encodeURIComponent(overpassQuery)}`,
        });
        if (response.status === 429) throw new GeoApiError('RATE_LIMIT', 'خدمة الأماكن القريبة مزدحمة مؤقتاً');
        if (!response.ok) throw new Error(`Overpass status ${response.status}`);
        const json = (await response.json()) as { elements?: OverpassElement[] };
        const results = parseOverpass(json.elements ?? []);
        if (results.length === 0) throw new Error('No nearby places returned');
        return results;
      } finally {
        window.clearTimeout(timeoutId);
        signal?.removeEventListener('abort', forwardAbort);
      }
    });

    // Use the first endpoint that returns actual results; a slow public mirror
    // must not block a faster one.
    const results = await Promise.any(requests);
    nearbyPoiCache.set(cacheKey, { savedAt: Date.now(), results });
    if (nearbyPoiCache.size > 50) {
      const oldestKey = nearbyPoiCache.keys().next().value;
      if (oldestKey) nearbyPoiCache.delete(oldestKey);
    }
    return results;
  } catch (err) {
    if (signal?.aborted || (err as Error).name === 'AbortError') throw err;
    // If both Overpass mirrors fail, use the bounded Nominatim fallback below.
  }

  const fallbackController = new AbortController();
  const fallbackTimeout = window.setTimeout(() => fallbackController.abort(), 6500);
  const forwardFallbackAbort = () => fallbackController.abort();
  signal?.addEventListener('abort', forwardFallbackAbort, { once: true });
  try {
    const nomUrl = `https://nominatim.openstreetmap.org/search?format=json&countrycodes=iq&bounded=1&viewbox=${w},${n},${e},${s}&accept-language=ar&addressdetails=1&limit=10&q=${encodeURIComponent(meta.nominatimQuery)}`;
    const nomResp = await fetch(nomUrl, {
      signal: fallbackController.signal,
      headers: { Accept: 'application/json' },
    });
    if (nomResp.status === 429) {
      throw new GeoApiError('RATE_LIMIT', 'تم تجاوز حد الطلبات المؤقت، يرجى المحاولة بعد ثوانٍ.');
    }
    if (!nomResp.ok) throw new GeoApiError('NETWORK', 'تعذر تحميل الأماكن القريبة حالياً.');
    const nomItems = (await nomResp.json()) as NominatimItem[];
    const fallbackResults = nomItems
      .map((item): PlaceResult | null => {
        const lat = Number.parseFloat(item.lat);
        const lng = Number.parseFloat(item.lon);
        if (!isInsideIraq(lat, lng)) return null;
        return {
          id: `nom-poi-${item.place_id}`,
          name: formatNominatimTitle(item) || meta.fallbackName,
          subtitle: formatNominatimSubtitle(item),
          lat,
          lng,
          category,
          source: 'nominatim',
        };
      })
      .filter((x): x is PlaceResult => x !== null);
    if (fallbackResults.length > 0) {
      nearbyPoiCache.set(cacheKey, { savedAt: Date.now(), results: fallbackResults });
    }
    return fallbackResults;
  } finally {
    window.clearTimeout(fallbackTimeout);
    signal?.removeEventListener('abort', forwardFallbackAbort);
  }
}

interface OSRMStepRaw {
  distance: number;
  duration: number;
  name?: string;
  maneuver: {
    type: string;
    modifier?: string;
    exit?: number;
    location: [number, number]; // [lng, lat]
  };
}

interface OSRMRouteRaw {
  distance: number;
  duration: number;
  geometry: {
    type: 'LineString';
    coordinates: [number, number][]; // [lng, lat]
  };
  legs: Array<{
    summary?: string;
    steps: OSRMStepRaw[];
  }>;
}

export async function fetchOSRMRoute(
  origin: LatLng,
  destination: LatLng,
  signal?: AbortSignal
): Promise<RouteOption[]> {
  if (!isInsideIraq(origin.lat, origin.lng) || !isInsideIraq(destination.lat, destination.lng)) {
    throw new GeoApiError('OUTSIDE_IRAQ', 'يجب أن تكون نقطتا الانطلاق والوصول داخل حدود العراق.');
  }

  const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng.toFixed(6)},${origin.lat.toFixed(6)};${destination.lng.toFixed(6)},${destination.lat.toFixed(6)}?overview=full&geometries=geojson&steps=true&alternatives=true`;

  const response = await fetch(url, { signal });
  if (response.status === 429) {
    throw new GeoApiError('RATE_LIMIT', 'خادم المسارات مزدحم مؤقتاً، يرجى إعادة المحاولة.');
  }
  if (!response.ok) {
    throw new GeoApiError('NETWORK', 'تعذر حساب المسار حالياً، تحقق من اتصالك.');
  }

  const data = (await response.json()) as {
    code?: string;
    routes?: OSRMRouteRaw[];
  };

  if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
    throw new GeoApiError('NO_ROUTE', 'لم يتم العثور على مسار سالك للسيارات بين النقطتين.');
  }

  return data.routes.map((route, idx) => {
    const leg = route.legs[0];
    const steps: RouteStep[] = (leg?.steps ?? []).map((st, sIdx) => {
      const translated = translateOSRMManeuver(
        st.maneuver.type,
        st.maneuver.modifier,
        st.name,
        st.maneuver.exit
      );
      return {
        id: `route-${idx}-step-${sIdx}`,
        instruction: translated.text,
        streetName: st.name?.trim() || '',
        distanceMeters: st.distance,
        durationSeconds: st.duration,
        maneuverType: st.maneuver.type,
        maneuverModifier: st.maneuver.modifier,
        icon: translated.icon,
        location: {
          lat: st.maneuver.location[1],
          lng: st.maneuver.location[0],
        },
      };
    });

    const coordinates: [number, number][] = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
    const rawSummary = leg?.summary?.trim();

    return {
      id: `osrm-route-${idx}`,
      summary: rawSummary ? `عبر ${rawSummary}` : idx === 0 ? 'المسار الأسرع' : 'مسار بديل',
      distanceMeters: route.distance,
      durationSeconds: route.duration,
      coordinates,
      steps,
    };
  });
}

export function parseGeoJsIraqLocation(
  raw: unknown
): { lat: number; lng: number; label: string } | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const lat =
    typeof obj.latitude === 'number'
      ? obj.latitude
      : typeof obj.latitude === 'string'
        ? Number.parseFloat(obj.latitude)
        : Number.NaN;
  const lng =
    typeof obj.longitude === 'number'
      ? obj.longitude
      : typeof obj.longitude === 'string'
        ? Number.parseFloat(obj.longitude)
        : Number.NaN;

  if (!isInsideIraq(lat, lng)) {
    return null;
  }

  const cityRaw = typeof obj.city === 'string' ? obj.city.trim() : '';
  const regionRaw = typeof obj.region === 'string' ? obj.region.trim() : '';
  const haystack = `${cityRaw} ${regionRaw}`.toLowerCase();

  const matchedGov = IRAQ_GOVERNORATES.find((g) => {
    const tokens = g.nameEn.toLowerCase().split(/\s+/);
    return tokens.some((t) => t.length >= 3 && haystack.includes(t));
  });

  const cityLabel = matchedGov
    ? matchedGov.nameAr
    : cityRaw || regionRaw || 'موقعك التقريبي';

  return {
    lat,
    lng,
    label: `${cityLabel} (موقع تقريبي)`,
  };
}

export async function fetchApproxIraqLocationFromIP(
  signal?: AbortSignal
): Promise<{ lat: number; lng: number; label: string } | null> {
  const cached = loadCachedIpLocation();
  if (cached && isInsideIraq(cached.lat, cached.lng)) {
    return {
      lat: cached.lat,
      lng: cached.lng,
      label: cached.label,
    };
  }

  try {
    const response = await fetch('https://get.geojs.io/v1/ip/geo.json', {
      signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;
    const json: unknown = await response.json();
    const parsed = parseGeoJsIraqLocation(json);
    if (!parsed) return null;

    saveCachedIpLocation({
      lat: parsed.lat,
      lng: parsed.lng,
      label: parsed.label,
      savedAt: Date.now(),
    });
    return parsed;
  } catch {
    return null;
  }
}

export async function fetchDestinationWeather(
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<import('../types/darb').DestinationWeather | null> {
  if (!isInsideIraq(lat, lng)) return null;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}&current=temperature_2m,wind_speed_10m,weather_code`;
    const response = await fetch(url, { signal });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      current?: {
        temperature_2m?: number;
        wind_speed_10m?: number;
        weather_code?: number;
      };
    };
    const curr = data.current;
    if (!curr || typeof curr.temperature_2m !== 'number') return null;

    const { translateWeatherCodeAr } = await import('../utils/navigation');
    const code = typeof curr.weather_code === 'number' ? curr.weather_code : 0;
    return {
      temperatureC: Math.round(curr.temperature_2m),
      windSpeedKmh: Math.round(curr.wind_speed_10m ?? 0),
      weatherCode: code,
      conditionAr: translateWeatherCodeAr(code),
    };
  } catch {
    return null;
  }
}

