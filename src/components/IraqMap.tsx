import React, { useEffect, useImperativeHandle, useRef } from 'react';
import L from 'leaflet';
import type {
  DrivingAvatarStyle,
  LatLng,
  MapBounds,
  MapLayerMode,
  POICategory,
  ParkedCarLocation,
  PlaceResult,
  RoadAlert,
  RoadAlertType,
  RouteOption,
} from '../types/darb';
import { buildDrivingAvatarSvgHtml } from '../utils/drivingAvatar';
import { IRAQ_BOUNDS, IRAQ_CENTER, isInsideIraq } from '../utils/navigation';
import { OfflineCachedTileLayer } from '../utils/offlineTileLayer';

export interface IraqMapHandle {
  zoomIn: () => void;
  zoomOut: () => void;
  flyTo: (lat: number, lng: number, zoom?: number) => void;
  fitRoute: (coords: [number, number][]) => void;
  fitBounds: (bounds: MapBounds) => void;
  getBounds: () => { south: number; west: number; north: number; east: number } | null;
  getCenter: () => LatLng;
  recenterIraq: () => void;
}

interface IraqMapProps {
  layerMode: MapLayerMode;
  userLocation: LatLng | null;
  userHeading: number | null;
  drivingAvatarStyle: DrivingAvatarStyle;
  isNavigating: boolean;
  isPickingOrigin?: boolean;
  trimmedRouteCoords?: [number, number][] | null;
  selectedPin: PlaceResult | null;
  originPin: { lat: number; lng: number; label: string } | null;
  parkedCar: ParkedCarLocation | null;
  poiResults: PlaceResult[];
  routes: RouteOption[];
  activeRouteIndex: number;
  alerts: RoadAlert[];
  onMapClick: (lat: number, lng: number) => void;
  onSelectRoute: (index: number) => void;
  onSelectPOI: (poi: PlaceResult) => void;
  onRouteToPOI: (poi: PlaceResult) => void;
  onConfirmAlert: (alertId: string) => void;
  onDeleteAlert: (alertId: string) => void;
  onOutsideIraqClick: () => void;
}

const TILE_URLS = {
  standard: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; مساهمو OpenStreetMap',
  },
  night: {
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; مساهمو OpenStreetMap',
  },
  satellite: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    attribution: 'Tiles &copy; Esri',
  },
  satelliteLabels: {
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
    attribution: '',
  },
};

function getAlertVisual(type: RoadAlertType): { bg: string; label: string; symbol: string } {
  switch (type) {
    case 'traffic':
      return { bg: '#F59E0B', label: 'ازدحام شديد', symbol: '!' };
    case 'checkpoint':
      return { bg: '#0F172A', label: 'سيطرة / تفتيش', symbol: '★' };
    case 'roadwork':
      return { bg: '#D97706', label: 'حفريات / عمل طريق', symbol: '⚒' };
    case 'accident':
      return { bg: '#EF4444', label: 'حادث مروري', symbol: '✕' };
    case 'speed_camera':
      return { bg: '#DC2626', label: 'كاميرا رادار', symbol: '◉' };
    case 'speed_bump':
      return { bg: '#B45309', label: 'مطب غير مرئي', symbol: '∿' };
  }
}

function getPOIColor(category?: POICategory | string): string {
  switch (category) {
    case 'fuel':
      return '#0D9488';
    case 'hospital':
      return '#EF4444';
    case 'restaurant':
      return '#F59E0B';
    case 'mosque':
      return '#047857';
    case 'parking':
      return '#2563EB';
    default:
      return '#0D9488';
  }
}

export const IraqMap = React.forwardRef<IraqMapHandle, IraqMapProps>(
  (
    {
      layerMode,
      userLocation,
      userHeading,
      drivingAvatarStyle,
      isNavigating,
      isPickingOrigin = false,
      trimmedRouteCoords,
      selectedPin,
      originPin,
      parkedCar,
      poiResults,
      routes,
      activeRouteIndex,
      alerts,
      onMapClick,
      onSelectRoute,
      onSelectPOI,
      onRouteToPOI,
      onConfirmAlert,
      onDeleteAlert,
      onOutsideIraqClick,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const mapRef = useRef<L.Map | null>(null);
    const baseLayerRef = useRef<L.TileLayer | null>(null);
    const labelsLayerRef = useRef<L.TileLayer | null>(null);
    const activeLayerModeRef = useRef<MapLayerMode | null>(null);

    const routeGroupRef = useRef<L.LayerGroup | null>(null);
    const activeCasingPolyRef = useRef<L.Polyline | null>(null);
    const activeLinePolyRef = useRef<L.Polyline | null>(null);
    const trimmedRouteCoordsRef = useRef<[number, number][] | null | undefined>(trimmedRouteCoords);
    trimmedRouteCoordsRef.current = trimmedRouteCoords;
    const poiGroupRef = useRef<L.LayerGroup | null>(null);
    const alertGroupRef = useRef<L.LayerGroup | null>(null);
    const markerGroupRef = useRef<L.LayerGroup | null>(null);
    const userMarkerRef = useRef<L.Marker | null>(null);

    const callbacksRef = useRef({
      onMapClick,
      onSelectRoute,
      onSelectPOI,
      onRouteToPOI,
      onConfirmAlert,
      onDeleteAlert,
      onOutsideIraqClick,
    });
    callbacksRef.current = {
      onMapClick,
      onSelectRoute,
      onSelectPOI,
      onRouteToPOI,
      onConfirmAlert,
      onDeleteAlert,
      onOutsideIraqClick,
    };

    // Mount Leaflet map once
    useEffect(() => {
      if (!containerRef.current || mapRef.current) return;

      const map = L.map(containerRef.current, {
        center: [IRAQ_CENTER.lat, IRAQ_CENTER.lng],
        zoom: 6,
        minZoom: 6,
        maxZoom: 19,
        maxBounds: IRAQ_BOUNDS,
        maxBoundsViscosity: 1.0,
        zoomControl: false,
        attributionControl: true,
      });

      map.attributionControl.setPrefix('');

      routeGroupRef.current = L.layerGroup().addTo(map);
      poiGroupRef.current = L.layerGroup().addTo(map);
      alertGroupRef.current = L.layerGroup().addTo(map);
      markerGroupRef.current = L.layerGroup().addTo(map);

      map.on('click', (e: L.LeafletMouseEvent) => {
        const { lat, lng } = e.latlng;
        if (!isInsideIraq(lat, lng)) {
          callbacksRef.current.onOutsideIraqClick();
          return;
        }
        callbacksRef.current.onMapClick(lat, lng);
      });

      mapRef.current = map;

      let rafId: number | null = null;
      let lastWidth = containerRef.current.clientWidth;
      let lastHeight = containerRef.current.clientHeight;

      const scheduleInvalidate = (force = false) => {
        if (rafId !== null) {
          window.cancelAnimationFrame(rafId);
        }
        rafId = window.requestAnimationFrame(() => {
          rafId = null;
          const el = containerRef.current;
          if (!el || !mapRef.current) return;
          const w = el.clientWidth;
          const h = el.clientHeight;
          if (w <= 0 || h <= 0) return;
          if (!force && w === lastWidth && h === lastHeight) return;
          lastWidth = w;
          lastHeight = h;
          try {
            map.invalidateSize({ pan: false });
          } catch {
            // Ignore unmount timing edge cases
          }
        });
      };

      scheduleInvalidate(true);
      let resizeObserver: ResizeObserver | null = null;
      if (typeof ResizeObserver !== 'undefined' && containerRef.current) {
        resizeObserver = new ResizeObserver(() => scheduleInvalidate(false));
        resizeObserver.observe(containerRef.current);
      }
      const handleWindowResize = () => scheduleInvalidate(false);
      window.addEventListener('resize', handleWindowResize);

      return () => {
        if (rafId !== null) window.cancelAnimationFrame(rafId);
        window.removeEventListener('resize', handleWindowResize);
        resizeObserver?.disconnect();
        activeLayerModeRef.current = null;
        baseLayerRef.current = null;
        labelsLayerRef.current = null;
        map.remove();
        mapRef.current = null;
      };
    }, []);

    // Switch base tile layers cleanly (guarded by ref so identical mode never rebuilds)
    useEffect(() => {
      const map = mapRef.current;
      const container = containerRef.current;
      if (!map || !container) return;

      if (layerMode === 'night') {
        container.classList.add('darb-night-tiles');
      } else {
        container.classList.remove('darb-night-tiles');
      }

      if (activeLayerModeRef.current === layerMode && baseLayerRef.current) {
        return;
      }
      activeLayerModeRef.current = layerMode;

      if (baseLayerRef.current) {
        map.removeLayer(baseLayerRef.current);
        baseLayerRef.current = null;
      }
      if (labelsLayerRef.current) {
        map.removeLayer(labelsLayerRef.current);
        labelsLayerRef.current = null;
      }

      const config = TILE_URLS[layerMode];
      baseLayerRef.current = new OfflineCachedTileLayer(config.url, {
        attribution: config.attribution,
        maxZoom: 19,
        crossOrigin: 'anonymous',
      }).addTo(map);

      if (layerMode === 'satellite') {
        labelsLayerRef.current = new OfflineCachedTileLayer(TILE_URLS.satelliteLabels.url, {
          maxZoom: 19,
          opacity: 0.9,
          crossOrigin: 'anonymous',
        }).addTo(map);
      }
    }, [layerMode]);

    // User location puck / 3D-style Driving Avatar
    useEffect(() => {
      const map = mapRef.current;
      if (!map) return;

      if (!userLocation) {
        if (userMarkerRef.current) {
          map.removeLayer(userMarkerRef.current);
          userMarkerRef.current = null;
        }
        return;
      }

      const headingDeg = userHeading ?? 0;
      const html = isNavigating
        ? buildDrivingAvatarSvgHtml(drivingAvatarStyle, headingDeg)
        : `<div style="position:relative;width:44px;height:44px;display:flex;align-items:center;justify-content:center;">
             <div class="darb-gps-pulse-ring" style="position:absolute;width:36px;height:36px;border-radius:9999px;background:rgba(37,99,235,0.28);"></div>
             <div style="width:20px;height:20px;border-radius:9999px;background:#FFFFFF;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(15,23,42,0.35);">
               <div style="width:13px;height:13px;border-radius:9999px;background:#2563EB;"></div>
             </div>
           </div>`;

      const size: [number, number] = isNavigating ? [54, 54] : [44, 44];
      const anchor: [number, number] = isNavigating ? [27, 27] : [22, 22];

      const icon = L.divIcon({
        className: 'darb-custom-marker',
        html,
        iconSize: size,
        iconAnchor: anchor,
      });

      if (userMarkerRef.current) {
        userMarkerRef.current.setLatLng([userLocation.lat, userLocation.lng]);
        userMarkerRef.current.setIcon(icon);
      } else {
        userMarkerRef.current = L.marker([userLocation.lat, userLocation.lng], {
          icon,
          zIndexOffset: 900,
        }).addTo(map);
      }

      if (isNavigating) {
        map.panTo([userLocation.lat, userLocation.lng], { animate: true, duration: 0.45 });
      }
    }, [userLocation, userHeading, isNavigating, drivingAvatarStyle]);

    // Origin & Destination pins
    useEffect(() => {
      const group = markerGroupRef.current;
      if (!group) return;
      group.clearLayers();

      if (originPin) {
        const originIcon = L.divIcon({
          className: 'darb-custom-marker',
          html: `<div style="width:22px;height:22px;border-radius:9999px;background:#FFFFFF;border:4px solid #2563EB;box-shadow:0 3px 10px rgba(15,23,42,0.3);"></div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        });
        L.marker([originPin.lat, originPin.lng], { icon: originIcon, zIndexOffset: 650 })
          .bindTooltip(originPin.label, { direction: 'top' })
          .addTo(group);
      }

      if (parkedCar) {
        const parkedIcon = L.divIcon({
          className: 'darb-custom-marker',
          html: `<div style="width:32px;height:32px;border-radius:9999px;background:#0F172A;border:3px solid #0D9488;color:#FFFFFF;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(15,23,42,0.4);">P</div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });
        const label = parkedCar.note ? `سيارتي: ${parkedCar.note}` : `موقع ركن السيارة (${parkedCar.locationLabel})`;
        L.marker([parkedCar.lat, parkedCar.lng], { icon: parkedIcon, zIndexOffset: 750 })
          .bindTooltip(label, { direction: 'top' })
          .addTo(group);
      }

      if (selectedPin) {
        const destIcon = L.divIcon({
          className: 'darb-custom-marker',
          html: `<div style="display:flex;flex-direction:column;align-items:center;">
                   <div style="width:34px;height:34px;border-radius:9999px 9999px 9999px 0;transform:rotate(-45deg);background:#0D9488;border:3px solid #FFFFFF;box-shadow:0 6px 14px rgba(13,148,136,0.45);display:flex;align-items:center;justify-content:center;">
                     <div style="width:10px;height:10px;border-radius:9999px;background:#FFFFFF;transform:rotate(45deg);"></div>
                   </div>
                 </div>`,
          iconSize: [34, 42],
          iconAnchor: [17, 38],
        });
        L.marker([selectedPin.lat, selectedPin.lng], { icon: destIcon, zIndexOffset: 800 }).addTo(group);
      }
    }, [selectedPin, originPin, parkedCar]);

    // Routes polylines
    useEffect(() => {
      const group = routeGroupRef.current;
      if (!group) return;
      group.clearLayers();
      activeCasingPolyRef.current = null;
      activeLinePolyRef.current = null;

      if (routes.length === 0) return;

      // Render non-active routes underneath
      routes.forEach((route, idx) => {
        if (idx === activeRouteIndex) return;
        const poly = L.polyline(route.coordinates, {
          color: '#94A3B8',
          weight: 6,
          opacity: 0.75,
          dashArray: '8 8',
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);
        poly.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          callbacksRef.current.onSelectRoute(idx);
        });
      });

      const active = routes[activeRouteIndex] ?? routes[0];
      if (active) {
        const currentTrimmed = trimmedRouteCoordsRef.current;
        const displayCoords =
          isNavigating && currentTrimmed && currentTrimmed.length >= 2
            ? currentTrimmed
            : active.coordinates;

        // Casing
        activeCasingPolyRef.current = L.polyline(displayCoords, {
          color: layerMode === 'night' ? '#0F172A' : '#FFFFFF',
          weight: 11,
          opacity: 0.92,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);
        // Active Vibrant Teal line
        activeLinePolyRef.current = L.polyline(displayCoords, {
          color: '#0D9488',
          weight: 7,
          opacity: 1,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(group);
      }
    }, [routes, activeRouteIndex, layerMode, isNavigating]);

    // Dynamic in-place route trimming behind vehicle during active navigation
    useEffect(() => {
      if (!isNavigating || !trimmedRouteCoords || trimmedRouteCoords.length < 2) return;
      activeCasingPolyRef.current?.setLatLngs(trimmedRouteCoords);
      activeLinePolyRef.current?.setLatLngs(trimmedRouteCoords);
    }, [isNavigating, trimmedRouteCoords]);

    // POI Markers
    useEffect(() => {
      const group = poiGroupRef.current;
      if (!group) return;
      group.clearLayers();

      poiResults.forEach((poi) => {
        const color = getPOIColor(poi.category);
        const icon = L.divIcon({
          className: 'darb-custom-marker',
          html: `<div style="width:28px;height:28px;border-radius:9999px;background:#FFFFFF;padding:2px;box-shadow:0 3px 10px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;">
                   <div style="width:20px;height:20px;border-radius:9999px;background:${color};display:flex;align-items:center;justify-content:center;">
                     <div style="width:6px;height:6px;border-radius:9999px;background:#FFFFFF;"></div>
                   </div>
                 </div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        const marker = L.marker([poi.lat, poi.lng], { icon, zIndexOffset: 500 }).addTo(group);
        const popupEl = document.createElement('div');
        popupEl.className = 'p-3 flex flex-col gap-2 text-right';
        popupEl.innerHTML = `
          <div>
            <div class="font-bold text-sm text-slate-900 dark:text-white">${poi.name}</div>
            <div class="text-xs text-slate-500 dark:text-slate-400">${poi.subtitle}</div>
          </div>
          <button type="button" class="darb-poi-route-btn w-full py-2 px-3 rounded-lg bg-[#0D9488] text-white text-xs font-bold hover:opacity-90">
            الاتجاهات إلى هنا
          </button>
        `;
        const btn = popupEl.querySelector('.darb-poi-route-btn');
        btn?.addEventListener('click', () => {
          marker.closePopup();
          callbacksRef.current.onRouteToPOI(poi);
        });
        marker.bindPopup(popupEl);
        marker.on('click', () => {
          callbacksRef.current.onSelectPOI(poi);
        });
      });
    }, [poiResults]);

    // Road Alerts markers
    useEffect(() => {
      const group = alertGroupRef.current;
      if (!group) return;
      group.clearLayers();

      alerts.forEach((alert) => {
        const visual = getAlertVisual(alert.type);
        const icon = L.divIcon({
          className: 'darb-custom-marker',
          html: `<div style="width:32px;height:32px;border-radius:9999px;background:#FFFFFF;padding:2px;box-shadow:0 4px 12px rgba(15,23,42,0.32);display:flex;align-items:center;justify-content:center;">
                   <div style="width:24px;height:24px;border-radius:9999px;background:${visual.bg};color:#FFFFFF;font-weight:800;font-size:13px;display:flex;align-items:center;justify-content:center;">${visual.symbol}</div>
                 </div>`,
          iconSize: [32, 32],
          iconAnchor: [16, 16],
        });

        const marker = L.marker([alert.lat, alert.lng], { icon, zIndexOffset: 700 }).addTo(group);
        const popupEl = document.createElement('div');
        popupEl.className = 'p-3 flex flex-col gap-2 text-right';
        const timeAgoMins = Math.max(1, Math.round((Date.now() - alert.createdAt) / 60000));
        const timeStr = timeAgoMins < 60 ? `منذ ${timeAgoMins} د` : `منذ ${Math.round(timeAgoMins / 60)} س`;
        const queuedBadge =
          alert.syncStatus === 'queued'
            ? `<div class="mt-1 inline-block px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-bold">محفوظ محلياً • سيُرسل عند عودة الاتصال</div>`
            : '';
        popupEl.innerHTML = `
          <div>
            <div class="font-bold text-sm text-slate-900 dark:text-white">${visual.label}</div>
            <div class="text-xs text-slate-500 dark:text-slate-400">${alert.locationLabel} · ${timeStr}</div>
            ${queuedBadge}
          </div>
          <div class="flex items-center gap-2 pt-1">
            <button type="button" class="darb-alert-confirm flex-1 py-1.5 px-2 rounded-lg bg-[#0D9488] text-white text-xs font-bold">
              تأكيد (${alert.confirmations})
            </button>
            <button type="button" class="darb-alert-remove py-1.5 px-2.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold">
              انتهى
            </button>
          </div>
        `;
        popupEl.querySelector('.darb-alert-confirm')?.addEventListener('click', () => {
          callbacksRef.current.onConfirmAlert(alert.id);
        });
        popupEl.querySelector('.darb-alert-remove')?.addEventListener('click', () => {
          marker.closePopup();
          callbacksRef.current.onDeleteAlert(alert.id);
        });
        marker.bindPopup(popupEl);
      });
    }, [alerts]);

    useImperativeHandle(ref, () => ({
      zoomIn: () => mapRef.current?.zoomIn(),
      zoomOut: () => mapRef.current?.zoomOut(),
      flyTo: (lat: number, lng: number, zoom = 15) => {
        if (!mapRef.current || !isInsideIraq(lat, lng)) return;
        mapRef.current.flyTo([lat, lng], zoom, { duration: 0.7 });
      },
      fitRoute: (coords: [number, number][]) => {
        if (!mapRef.current || coords.length === 0) return;
        const bounds = L.latLngBounds(coords);
        mapRef.current.fitBounds(bounds, {
          paddingTopLeft: [60, 120],
          paddingBottomRight: [60, 160],
          maxZoom: 16,
        });
      },
      fitBounds: (bounds: MapBounds) => {
        if (!mapRef.current) return;
        mapRef.current.fitBounds(
          [
            [bounds.south, bounds.west],
            [bounds.north, bounds.east],
          ],
          { padding: [32, 32], maxZoom: 14 }
        );
      },
      getBounds: () => {
        const b = mapRef.current?.getBounds();
        if (!b) return null;
        return {
          south: b.getSouth(),
          west: b.getWest(),
          north: b.getNorth(),
          east: b.getEast(),
        };
      },
      getCenter: () => {
        const c = mapRef.current?.getCenter();
        if (!c) return IRAQ_CENTER;
        return { lat: c.lat, lng: c.lng };
      },
      recenterIraq: () => {
        mapRef.current?.flyTo([IRAQ_CENTER.lat, IRAQ_CENTER.lng], 6, { duration: 0.7 });
      },
    }));

    return (
      <div
        ref={containerRef}
        data-testid="iraq-map"
        className={`absolute inset-0 z-0 w-screen h-screen min-h-[100dvh] ${
          isPickingOrigin ? 'cursor-crosshair' : ''
        }`}
        aria-label="خريطة العراق التفاعلية"
      />
    );
  }
);

IraqMap.displayName = 'IraqMap';
