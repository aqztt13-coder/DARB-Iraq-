import type {
  MapBounds,
  MapLayerMode,
  OfflineDownloadProgress,
  OfflineMapPack,
  OfflinePackType,
} from '../types/darb';

export const OFFLINE_TILE_CACHE_NAME = 'darb-offline-tiles-v1';
export const ESTIMATED_KB_PER_TILE = 25;

export function getSafeCaches(): CacheStorage | null {
  if (typeof window === 'undefined') return null;
  try {
    if ('caches' in window && window.caches && typeof window.caches.open === 'function') {
      return window.caches;
    }
  } catch {
    // Sandboxed iframes or opaque origins can throw SecurityError on caches access
  }
  return null;
}

export interface TileCoord {
  x: number;
  y: number;
  z: number;
}

export const OFFLINE_TILE_TEMPLATES: Record<MapLayerMode, string> = {
  standard: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  night: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  satellite:
    'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
};

/**
 * Converts geographic coordinates (WGS84) to Web Mercator Slippy Map tile coordinates.
 */
export function latLngToTile(lat: number, lng: number, zoom: number): TileCoord {
  const z = Math.max(0, Math.min(20, Math.floor(zoom)));
  const clampedLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
  const n = Math.pow(2, z);

  const rawX = Math.floor(((lng + 180) / 360) * n);
  const latRad = (clampedLat * Math.PI) / 180;
  const rawY = Math.floor(
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n
  );

  return {
    z,
    x: Math.max(0, Math.min(n - 1, rawX)),
    y: Math.max(0, Math.min(n - 1, rawY)),
  };
}

export function buildTileUrl(tile: TileCoord, layerMode: MapLayerMode = 'standard'): string {
  const template = OFFLINE_TILE_TEMPLATES[layerMode] ?? OFFLINE_TILE_TEMPLATES.standard;
  return template
    .replace('{z}', String(tile.z))
    .replace('{x}', String(tile.x))
    .replace('{y}', String(tile.y));
}

export function estimateTilesSizeMB(tileCount: number): number {
  return Number(((Math.max(0, tileCount) * ESTIMATED_KB_PER_TILE) / 1024).toFixed(1));
}

/**
 * Computes all Slippy Map tiles intersecting a bounding box across [minZoom..maxZoom].
 */
export function getTilesForBounds(
  bounds: MapBounds,
  minZoom: number,
  maxZoom: number,
  maxTilesLimit = 6500
): TileCoord[] {
  const tiles: TileCoord[] = [];
  const seen = new Set<string>();

  for (let z = minZoom; z <= maxZoom; z++) {
    const topLeft = latLngToTile(bounds.north, bounds.west, z);
    const bottomRight = latLngToTile(bounds.south, bounds.east, z);

    const minX = Math.min(topLeft.x, bottomRight.x);
    const maxX = Math.max(topLeft.x, bottomRight.x);
    const minY = Math.min(topLeft.y, bottomRight.y);
    const maxY = Math.max(topLeft.y, bottomRight.y);

    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        const key = `${z}/${x}/${y}`;
        if (!seen.has(key)) {
          seen.add(key);
          tiles.push({ z, x, y });
          if (tiles.length >= maxTilesLimit) return tiles;
        }
      }
    }
  }

  return tiles;
}

/**
 * Extracts tile coordinates along a route polyline (with a N-tile buffer around it).
 */
export function getTilesForRouteCorridor(
  coordinates: [number, number][],
  minZoom = 11,
  maxZoom = 15,
  bufferTiles = 1,
  maxTilesLimit = 3500
): TileCoord[] {
  if (coordinates.length === 0) return [];

  // Densify segments (~0.002 deg ≈ 220m) so long highway segments never skip tiles at z15
  const sampledPoints: [number, number][] = [];
  for (let i = 0; i < coordinates.length; i++) {
    const curr = coordinates[i];
    sampledPoints.push(curr);
    if (i < coordinates.length - 1) {
      const next = coordinates[i + 1];
      const dLat = next[0] - curr[0];
      const dLng = next[1] - curr[1];
      const distDeg = Math.hypot(dLat, dLng);
      const steps = Math.min(80, Math.floor(distDeg / 0.0025));
      for (let s = 1; s <= steps; s++) {
        const ratio = s / (steps + 1);
        sampledPoints.push([curr[0] + dLat * ratio, curr[1] + dLng * ratio]);
      }
    }
  }

  const seen = new Set<string>();
  const tiles: TileCoord[] = [];

  for (let z = minZoom; z <= maxZoom; z++) {
    const n = Math.pow(2, z);
    for (const [lat, lng] of sampledPoints) {
      const center = latLngToTile(lat, lng, z);
      for (let dx = -bufferTiles; dx <= bufferTiles; dx++) {
        for (let dy = -bufferTiles; dy <= bufferTiles; dy++) {
          const tx = Math.max(0, Math.min(n - 1, center.x + dx));
          const ty = Math.max(0, Math.min(n - 1, center.y + dy));
          const key = `${z}/${tx}/${ty}`;
          if (!seen.has(key)) {
            seen.add(key);
            tiles.push({ z, x: tx, y: ty });
            if (tiles.length >= maxTilesLimit) return tiles;
          }
        }
      }
    }
  }

  return tiles;
}

export function computeCoordinatesBounds(coordinates: [number, number][]): MapBounds {
  if (coordinates.length === 0) {
    return { south: 29.5, west: 41.5, north: 36.8, east: 47.8 };
  }
  let south = 90;
  let north = -90;
  let west = 180;
  let east = -180;
  for (const [lat, lng] of coordinates) {
    if (lat < south) south = lat;
    if (lat > north) north = lat;
    if (lng < west) west = lng;
    if (lng > east) east = lng;
  }
  return { south, west, north, east };
}

export function getPackTiles(pack: OfflineMapPack): TileCoord[] {
  if (pack.type === 'route' && pack.routeData?.route.coordinates.length) {
    return getTilesForRouteCorridor(
      pack.routeData.route.coordinates,
      pack.zoomRange.min,
      pack.zoomRange.max,
      1
    );
  }
  return getTilesForBounds(pack.bounds, pack.zoomRange.min, pack.zoomRange.max);
}

function waitWithAbort(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(new DOMException('Aborted', 'AbortError'));
  }
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      window.clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export interface DownloadTilePackParams {
  packName: string;
  packType: OfflinePackType;
  tiles: TileCoord[];
  layerMode: MapLayerMode;
  signal: AbortSignal;
  concurrency?: number;
  batchDelayMs?: number;
  onProgress: (progress: OfflineDownloadProgress) => void;
}

export async function downloadTilePack({
  packName,
  packType,
  tiles,
  layerMode,
  signal,
  concurrency = 4,
  batchDelayMs = 150,
  onProgress,
}: DownloadTilePackParams): Promise<{ downloadedBytes: number; failedCount: number }> {
  const safeCaches = getSafeCaches();
  if (!safeCaches) {
    throw new Error('متصفحك لا يدعم تخزين الخرائط محلياً (Cache API).');
  }

  const cache = await safeCaches.open(OFFLINE_TILE_CACHE_NAME);
  const total = tiles.length;
  let completed = 0;
  let failedCount = 0;
  let downloadedBytes = 0;

  onProgress({
    packName,
    packType,
    completed: 0,
    total,
    percent: total === 0 ? 100 : 0,
    downloadedMB: 0,
    failedCount: 0,
  });

  for (let i = 0; i < tiles.length; i += concurrency) {
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    const batch = tiles.slice(i, i + concurrency);
    await Promise.all(
      batch.map(async (tile) => {
        if (signal.aborted) return;
        const url = buildTileUrl(tile, layerMode);
        try {
          const existing = await cache.match(url);
          if (existing) {
            downloadedBytes += ESTIMATED_KB_PER_TILE * 1024;
            return;
          }

          const response = await fetch(url, { signal, mode: 'cors' });
          if (response.ok) {
            const clone = response.clone();
            await cache.put(url, clone);
            const contentLen = response.headers.get('content-length');
            const parsedLen = contentLen ? Number.parseInt(contentLen, 10) : 0;
            downloadedBytes +=
              Number.isFinite(parsedLen) && parsedLen > 0
                ? parsedLen
                : ESTIMATED_KB_PER_TILE * 1024;
          } else {
            failedCount++;
          }
        } catch (err) {
          if ((err as Error).name === 'AbortError') throw err;
          failedCount++;
        } finally {
          completed++;
        }
      })
    );

    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    onProgress({
      packName,
      packType,
      completed,
      total,
      percent: total > 0 ? Math.min(100, Math.round((completed / total) * 100)) : 100,
      downloadedMB: Number((downloadedBytes / (1024 * 1024)).toFixed(1)),
      failedCount,
    });

    if (i + concurrency < tiles.length) {
      await waitWithAbort(batchDelayMs, signal);
    }
  }

  return { downloadedBytes, failedCount };
}

/**
 * Deletes tiles belonging exclusively to `packToDelete` without removing tiles still needed by remaining packs.
 */
export async function deletePackTilesFromCache(
  packToDelete: OfflineMapPack,
  remainingPacks: OfflineMapPack[]
): Promise<void> {
  const safeCaches = getSafeCaches();
  if (!safeCaches) return;
  try {
    const cache = await safeCaches.open(OFFLINE_TILE_CACHE_NAME);
    const keepUrls = new Set<string>();
    for (const pack of remainingPacks) {
      const tiles = getPackTiles(pack);
      for (const tile of tiles) {
        keepUrls.add(buildTileUrl(tile, pack.layerMode));
      }
    }

    const deleteTiles = getPackTiles(packToDelete);
    for (const tile of deleteTiles) {
      const url = buildTileUrl(tile, packToDelete.layerMode);
      if (!keepUrls.has(url)) {
        await cache.delete(url);
      }
    }
  } catch {
    // Ignore cache cleanup errors gracefully
  }
}

export async function clearAllOfflineTileCache(): Promise<void> {
  const safeCaches = getSafeCaches();
  if (!safeCaches) return;
  try {
    await safeCaches.delete(OFFLINE_TILE_CACHE_NAME);
  } catch {
    // Ignore
  }
}

export async function estimateBrowserStorageMB(): Promise<number | null> {
  if (typeof navigator === 'undefined') return null;
  try {
    const storageManager = navigator.storage;
    if (!storageManager || typeof storageManager.estimate !== 'function') return null;
    const est = await storageManager.estimate();
    if (typeof est.usage === 'number' && Number.isFinite(est.usage)) {
      return Number((est.usage / (1024 * 1024)).toFixed(1));
    }
    return null;
  } catch {
    return null;
  }
}
