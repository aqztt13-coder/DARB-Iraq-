import L from 'leaflet';
import { OFFLINE_TILE_CACHE_NAME, getSafeCaches } from './offlineDownloader';

interface CachedTileImg extends HTMLImageElement {
  _darbBlobUrl?: string;
  _darbUnloaded?: boolean;
}

/**
 * Offline-First Leaflet TileLayer powered by Cache API ('darb-offline-tiles-v1').
 * Serves cached tiles immediately as Blob URLs when offline or online;
 * fetches & caches unseen tiles seamlessly when online.
 */
export class OfflineCachedTileLayer extends L.TileLayer {
  constructor(urlTemplate: string, options?: L.TileLayerOptions) {
    super(urlTemplate, options);
    this.on('tileunload', (e: L.TileEvent) => {
      const img = e.tile as CachedTileImg | undefined;
      if (img) {
        img._darbUnloaded = true;
        if (img._darbBlobUrl) {
          URL.revokeObjectURL(img._darbBlobUrl);
          delete img._darbBlobUrl;
        }
      }
    });
  }

  override createTile(coords: L.Coords, done: L.DoneCallback): HTMLElement {
    const tile = document.createElement('img') as CachedTileImg;
    tile.alt = '';
    tile.setAttribute('role', 'presentation');

    if (this.options.crossOrigin || this.options.crossOrigin === '') {
      tile.crossOrigin = this.options.crossOrigin === true ? '' : this.options.crossOrigin;
    }

    const tileUrl = this.getTileUrl(coords);
    let settled = false;
    const finishDone = (err?: Error) => {
      if (settled) return;
      settled = true;
      done(err, tile);
    };

    const setSrcAndFinish = (src: string, isBlob: boolean) => {
      if (tile._darbUnloaded) {
        if (isBlob) URL.revokeObjectURL(src);
        finishDone(new Error(`Tile unloaded before render: ${tileUrl}`));
        return;
      }
      if (isBlob) {
        tile._darbBlobUrl = src;
      }
      tile.onload = () => {
        finishDone(undefined);
      };
      tile.onerror = () => {
        if (tile._darbBlobUrl) {
          URL.revokeObjectURL(tile._darbBlobUrl);
          delete tile._darbBlobUrl;
        }
        finishDone(new Error(`Failed to load tile: ${tileUrl}`));
      };
      tile.src = src;
    };

    const loadTile = async () => {
      const isOnlineNow = typeof navigator !== 'undefined' ? navigator.onLine !== false : true;
      const safeCaches = getSafeCaches();
      if (!safeCaches) {
        if (isOnlineNow) {
          setSrcAndFinish(tileUrl, false);
        } else {
          finishDone(new Error(`Offline tile miss: ${tileUrl}`));
        }
        return;
      }

      try {
        const cache = await safeCaches.open(OFFLINE_TILE_CACHE_NAME);
        if (tile._darbUnloaded) return;
        const cached = await cache.match(tileUrl);
        if (tile._darbUnloaded) return;
        if (cached) {
          const blob = await cached.blob();
          if (tile._darbUnloaded) return;
          if (blob.size > 0) {
            const blobUrl = URL.createObjectURL(blob);
            setSrcAndFinish(blobUrl, true);

            // Show the saved tile immediately, then quietly revalidate it online.
            // This keeps offline behavior intact while allowing map updates to appear.
            if (isOnlineNow) {
              void fetch(tileUrl, { mode: 'cors', cache: 'no-cache' })
                .then(async (freshResponse) => {
                  if (!freshResponse.ok || tile._darbUnloaded) return;
                  const freshCacheResponse = freshResponse.clone();
                  const freshBlob = await freshResponse.blob();
                  if (!freshBlob.size || tile._darbUnloaded) return;
                  cache.put(tileUrl, freshCacheResponse).catch(() => {});
                  const freshUrl = URL.createObjectURL(freshBlob);
                  const previousUrl = tile._darbBlobUrl;
                  tile.onload = () => {
                    if (previousUrl) URL.revokeObjectURL(previousUrl);
                  };
                  tile.onerror = () => {
                    URL.revokeObjectURL(freshUrl);
                    tile.src = previousUrl || blobUrl;
                  };
                  tile._darbBlobUrl = freshUrl;
                  tile.src = freshUrl;
                })
                .catch(() => {
                  // Keep displaying the cached tile when refresh is unavailable.
                });
            }
            return;
          }
        }

        if (!isOnlineNow) {
          finishDone(new Error(`Offline tile miss: ${tileUrl}`));
          return;
        }

        const response = await fetch(tileUrl, { mode: 'cors', cache: 'no-cache' });
        if (tile._darbUnloaded) return;
        if (!response.ok) {
          setSrcAndFinish(tileUrl, false);
          return;
        }

        // Cache cloned response seamlessly for offline use
        cache.put(tileUrl, response.clone()).catch(() => {});
        const blob = await response.blob();
        if (tile._darbUnloaded) return;
        if (blob.size > 0) {
          const blobUrl = URL.createObjectURL(blob);
          setSrcAndFinish(blobUrl, true);
        } else {
          setSrcAndFinish(tileUrl, false);
        }
      } catch {
        if (isOnlineNow) {
          setSrcAndFinish(tileUrl, false);
        } else {
          finishDone(new Error(`Offline tile error: ${tileUrl}`));
        }
      }
    };

    void loadTile();
    return tile;
  }
}
