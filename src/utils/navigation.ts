import type { LatLng, ManeuverIconKind, RoadAlert, RouteStep } from '../types/darb';

export const IRAQ_BOUNDS: [[number, number], [number, number]] = [
  [28.8, 38.5],
  [37.6, 48.9],
];

export const IRAQ_CENTER: LatLng = {
  lat: 33.0,
  lng: 43.8,
};

export function isInsideIraq(lat: number, lng: number): boolean {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  const [[minLat, minLng], [maxLat, maxLng]] = IRAQ_BOUNDS;
  return lat >= minLat && lat <= maxLat && lng >= minLng && lng <= maxLng;
}

export function clampToIraq(lat: number, lng: number): LatLng {
  const [[minLat, minLng], [maxLat, maxLng]] = IRAQ_BOUNDS;
  return {
    lat: Math.min(maxLat, Math.max(minLat, lat)),
    lng: Math.min(maxLng, Math.max(minLng, lng)),
  };
}

export function haversineDistanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function formatDistanceAr(meters: number): string {
  if (!Number.isFinite(meters) || meters < 0) return '0 متر';
  if (meters < 1000) {
    const rounded = Math.max(10, Math.round(meters / 10) * 10);
    return `${rounded} متر`;
  }
  const km = meters / 1000;
  if (km < 10) {
    return `${km.toFixed(1)} كم`;
  }
  return `${Math.round(km)} كم`;
}

export function formatDurationAr(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '1 دقيقة';
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  if (totalMinutes < 60) {
    return `${totalMinutes} دقيقة`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  const hourLabel = hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتان' : `${hours} ساعات`;
  if (mins === 0) return hourLabel;
  return `${hourLabel} و ${mins} دقيقة`;
}

export function formatDurationCompactAr(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '1 د';
  const totalMinutes = Math.max(1, Math.round(seconds / 60));
  if (totalMinutes < 60) {
    return `${totalMinutes} د`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (mins === 0) return `${hours} س`;
  return `${hours} س ${mins} د`;
}

export function formatArrivalTimeAr(durationSeconds: number, now: Date = new Date()): string {
  const arrival = new Date(now.getTime() + Math.max(0, durationSeconds) * 1000);
  let hours = arrival.getHours();
  const minutes = arrival.getMinutes();
  const period = hours >= 12 ? 'م' : 'ص';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  const paddedMins = String(minutes).padStart(2, '0');
  return `${hours}:${paddedMins} ${period}`;
}

export function translateOSRMManeuver(
  type: string,
  modifier?: string,
  streetName?: string,
  exitNumber?: number
): { text: string; icon: ManeuverIconKind } {
  const road = streetName && streetName.trim().length > 0 ? ` نحو ${streetName.trim()}` : '';
  const onRoad = streetName && streetName.trim().length > 0 ? ` على ${streetName.trim()}` : '';

  const modifierToDirection = (mod?: string): { label: string; icon: ManeuverIconKind } => {
    switch (mod) {
      case 'right':
        return { label: 'يميناً', icon: 'turn_right' };
      case 'left':
        return { label: 'يساراً', icon: 'turn_left' };
      case 'slight right':
        return { label: 'بميل لليمين', icon: 'turn_slight_right' };
      case 'slight left':
        return { label: 'بميل لليسار', icon: 'turn_slight_left' };
      case 'sharp right':
        return { label: 'بحدة لليمين', icon: 'turn_sharp_right' };
      case 'sharp left':
        return { label: 'بحدة لليسار', icon: 'turn_sharp_left' };
      case 'uturn':
        return { label: 'للاستدارة للخلف', icon: 'uturn' };
      case 'straight':
      default:
        return { label: 'مباشرة', icon: 'straight' };
    }
  };

  if (type === 'depart') {
    return {
      text: streetName ? `انطلق${onRoad}` : 'انطلق في مسارك',
      icon: 'depart',
    };
  }

  if (type === 'arrive') {
    return {
      text: streetName ? `لقد وصلت إلى وجهتك (${streetName.trim()})` : 'لقد وصلت إلى وجهتك',
      icon: 'arrive',
    };
  }

  if (type === 'roundabout' || type === 'rotary' || type === 'roundabout turn') {
    const exitText = exitNumber ? `واخرج من المخرج رقم ${exitNumber}` : 'واتبع المسار';
    return {
      text: `ادخل الفلكة ${exitText}${road}`,
      icon: 'roundabout',
    };
  }

  if (type === 'exit roundabout' || type === 'exit rotary') {
    return {
      text: `اخرج من الفلكة${road}`,
      icon: 'roundabout',
    };
  }

  if (type === 'merge') {
    return {
      text: `اندمج مع حركة السير${road}`,
      icon: 'merge',
    };
  }

  if (type === 'on ramp' || type === 'off ramp') {
    const dir = modifierToDirection(modifier);
    const verb = type === 'on ramp' ? 'ادخل المخرج السريع' : 'اسلك المخرج';
    return {
      text: modifier ? `${verb} ${dir.label}${road}` : `${verb}${road}`,
      icon: dir.icon,
    };
  }

  if (type === 'fork') {
    const dir = modifierToDirection(modifier);
    return {
      text: `عند التفرع، الزم الجانب ${modifier?.includes('left') ? 'الأيسر' : 'الأيمن'}${road}`,
      icon: dir.icon,
    };
  }

  if (type === 'end of road') {
    const dir = modifierToDirection(modifier);
    if (modifier === 'uturn') {
      return { text: `في نهاية الطريق، استدر للخلف${road}`, icon: 'uturn' };
    }
    return {
      text: `في نهاية الطريق، انعطف ${dir.label}${road}`,
      icon: dir.icon,
    };
  }

  if (type === 'turn') {
    const dir = modifierToDirection(modifier);
    if (modifier === 'uturn') {
      return { text: `استدر للخلف${road}`, icon: 'uturn' };
    }
    return {
      text: `اتجه ${dir.label}${road}`,
      icon: dir.icon,
    };
  }

  if (type === 'new name' || type === 'continue' || type === 'notification') {
    const dir = modifierToDirection(modifier);
    if (modifier && modifier !== 'straight') {
      return {
        text: `استمر ${dir.label}${road}`,
        icon: dir.icon,
      };
    }
    return {
      text: streetName ? `تابع السير مباشرة${onRoad}` : 'تابع السير مباشرة للأمام',
      icon: 'straight',
    };
  }

  const fallbackDir = modifierToDirection(modifier);
  return {
    text: streetName ? `واصل السير${road}` : 'واصل السير في المسار',
    icon: fallbackDir.icon,
  };
}

export function getNavigationProgress(
  userPos: LatLng,
  steps: RouteStep[],
  currentIndex: number
): {
  stepIndex: number;
  currentStep: RouteStep | null;
  nextStep: RouteStep | null;
  distanceToNextMeters: number;
  remainingDistanceMeters: number;
  remainingDurationSeconds: number;
  arrived: boolean;
} {
  if (steps.length === 0) {
    return {
      stepIndex: 0,
      currentStep: null,
      nextStep: null,
      distanceToNextMeters: 0,
      remainingDistanceMeters: 0,
      remainingDurationSeconds: 0,
      arrived: true,
    };
  }

  let idx = Math.max(0, Math.min(currentIndex, steps.length - 1));
  const lastStep = steps[steps.length - 1];
  const distToDest = haversineDistanceMeters(userPos, lastStep.location);
  if (distToDest <= 30) {
    return {
      stepIndex: steps.length - 1,
      currentStep: lastStep,
      nextStep: null,
      distanceToNextMeters: distToDest,
      remainingDistanceMeters: distToDest,
      remainingDurationSeconds: 0,
      arrived: true,
    };
  }

  // Advance step if user is within 35 meters of the upcoming maneuver point
  if (idx + 1 < steps.length) {
    const distToUpcoming = haversineDistanceMeters(userPos, steps[idx + 1].location);
    if (distToUpcoming < 35) {
      idx = idx + 1;
    }
  }

  const currentStep = steps[idx];
  const nextStep = idx + 1 < steps.length ? steps[idx + 1] : null;
  const distanceToNextMeters = nextStep
    ? haversineDistanceMeters(userPos, nextStep.location)
    : distToDest;

  let remainingDistanceMeters = distanceToNextMeters;
  let remainingDurationSeconds = currentStep.durationSeconds;

  for (let i = idx + 1; i < steps.length; i++) {
    remainingDistanceMeters += steps[i].distanceMeters;
    remainingDurationSeconds += steps[i].durationSeconds;
  }

  return {
    stepIndex: idx,
    currentStep,
    nextStep,
    distanceToNextMeters,
    remainingDistanceMeters,
    remainingDurationSeconds,
    arrived: false,
  };
}

export function countAlertsAlongRoute(
  routeCoords: [number, number][],
  alerts: RoadAlert[],
  thresholdMeters = 600
): {
  total: number;
  checkpoints: number;
  traffic: number;
  roadwork: number;
  accidents: number;
  speedCameras: number;
  speedBumps: number;
} {
  const counts = {
    total: 0,
    checkpoints: 0,
    traffic: 0,
    roadwork: 0,
    accidents: 0,
    speedCameras: 0,
    speedBumps: 0,
  };
  if (routeCoords.length === 0 || alerts.length === 0) return counts;

  // Sample route coordinates every few points for fast distance checks
  const stride = Math.max(1, Math.floor(routeCoords.length / 80));
  for (const alert of alerts) {
    const alertPos = { lat: alert.lat, lng: alert.lng };
    let near = false;
    for (let i = 0; i < routeCoords.length; i += stride) {
      const [lat, lng] = routeCoords[i];
      if (haversineDistanceMeters(alertPos, { lat, lng }) <= thresholdMeters) {
        near = true;
        break;
      }
    }
    if (!near) {
      const last = routeCoords[routeCoords.length - 1];
      if (haversineDistanceMeters(alertPos, { lat: last[0], lng: last[1] }) <= thresholdMeters) {
        near = true;
      }
    }
    if (near) {
      counts.total += 1;
      if (alert.type === 'checkpoint') counts.checkpoints += 1;
      if (alert.type === 'traffic') counts.traffic += 1;
      if (alert.type === 'roadwork') counts.roadwork += 1;
      if (alert.type === 'accident') counts.accidents += 1;
      if (alert.type === 'speed_camera') counts.speedCameras += 1;
      if (alert.type === 'speed_bump') counts.speedBumps += 1;
    }
  }
  return counts;
}

export interface TriggeredRadarAlert {
  alert: RoadAlert;
  distanceMeters: number;
  groupedAlertIds: string[];
  mergedCount: number;
}

export function isAlertNearRemainingRoute(
  alertPos: LatLng,
  remainingRouteCoords: [number, number][],
  thresholdMeters = 40
): boolean {
  if (remainingRouteCoords.length === 0) return true;
  if (remainingRouteCoords.length === 1) {
    return (
      haversineDistanceMeters(alertPos, {
        lat: remainingRouteCoords[0][0],
        lng: remainingRouteCoords[0][1],
      }) <= thresholdMeters
    );
  }
  for (let i = 0; i < remainingRouteCoords.length - 1; i++) {
    const [aLat, aLng] = remainingRouteCoords[i];
    const [bLat, bLng] = remainingRouteCoords[i + 1];
    if (pointToSegmentDistanceMeters(alertPos, aLat, aLng, bLat, bLng) <= thresholdMeters) {
      return true;
    }
  }
  return false;
}

export function findNearbyTriggeredAlert(
  userPos: LatLng,
  alerts: RoadAlert[],
  alreadyTriggeredIds: Set<string>,
  radiusMeters = 300,
  remainingRouteCoords?: [number, number][],
  onRouteThresholdMeters = 40
): TriggeredRadarAlert | null {
  let closest: { alert: RoadAlert; distanceMeters: number } | null = null;
  const eligibleOnRoute: Array<{ alert: RoadAlert; distanceMeters: number }> = [];

  for (const alert of alerts) {
    if (alreadyTriggeredIds.has(alert.id)) continue;

    if (
      remainingRouteCoords &&
      remainingRouteCoords.length > 0 &&
      !isAlertNearRemainingRoute(
        { lat: alert.lat, lng: alert.lng },
        remainingRouteCoords,
        onRouteThresholdMeters
      )
    ) {
      continue;
    }

    const distanceMeters = haversineDistanceMeters(userPos, {
      lat: alert.lat,
      lng: alert.lng,
    });
    eligibleOnRoute.push({ alert, distanceMeters });

    if (distanceMeters <= radiusMeters) {
      if (!closest || distanceMeters < closest.distanceMeters) {
        closest = { alert, distanceMeters };
      }
    }
  }

  if (!closest) return null;

  // Group speed bumps within 150m of each other along the remaining route ahead
  if (closest.alert.type === 'speed_bump') {
    const cluster = [closest.alert];
    const clusterIds = new Set<string>([closest.alert.id]);
    let changed = true;
    let iterations = 0;
    const maxIterations = eligibleOnRoute.length + 1;
    while (changed && iterations < maxIterations) {
      iterations += 1;
      changed = false;
      for (const candidate of eligibleOnRoute) {
        if (candidate.alert.type !== 'speed_bump') continue;
        if (clusterIds.has(candidate.alert.id)) continue;
        const nearCluster = cluster.some(
          (c) =>
            haversineDistanceMeters(
              { lat: c.lat, lng: c.lng },
              { lat: candidate.alert.lat, lng: candidate.alert.lng }
            ) <= 150
        );
        if (nearCluster) {
          cluster.push(candidate.alert);
          clusterIds.add(candidate.alert.id);
          changed = true;
        }
      }
    }
    return {
      alert: closest.alert,
      distanceMeters: closest.distanceMeters,
      groupedAlertIds: cluster.map((a) => a.id),
      mergedCount: cluster.length,
    };
  }

  return {
    alert: closest.alert,
    distanceMeters: closest.distanceMeters,
    groupedAlertIds: [closest.alert.id],
    mergedCount: 1,
  };
}

export function translateWeatherCodeAr(code: number): string {
  if (code === 0) return 'سماء صافية';
  if (code >= 1 && code <= 3) return 'غائم جزئياً';
  if (code === 45 || code === 48) return 'ضباب أو غبار';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'أمطار';
  if (code >= 95) return 'عاصفة رعدية';
  return 'أجواء معتدلة';
}

export function buildWhatsAppShareUrl(params: {
  label: string;
  lat: number;
  lng: number;
}): string {
  const latStr = params.lat.toFixed(5);
  const lngStr = params.lng.toFixed(5);
  const mapLink = `https://www.openstreetmap.org/?mlat=${latStr}&mlon=${lngStr}#map=16/${latStr}/${lngStr}`;
  const message = `موقعي عبر تطبيق دَرْب العراق:\n${params.label}\nالإحداثيات: ${latStr}, ${lngStr}\n${mapLink}`;
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}

function projectPointToSegment(
  p: LatLng,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): { projLat: number; projLng: number; distanceMeters: number } {
  const cosLat = Math.cos(((aLat + bLat) * 0.5 * Math.PI) / 180);
  const ax = aLng * cosLat;
  const ay = aLat;
  const bx = bLng * cosLat;
  const by = bLat;
  const px = p.lng * cosLat;
  const py = p.lat;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return {
      projLat: aLat,
      projLng: aLng,
      distanceMeters: haversineDistanceMeters(p, { lat: aLat, lng: aLng }),
    };
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  const projLng = (ax + t * dx) / cosLat;
  const projLat = ay + t * dy;
  return {
    projLat,
    projLng,
    distanceMeters: haversineDistanceMeters(p, { lat: projLat, lng: projLng }),
  };
}

function pointToSegmentDistanceMeters(
  p: LatLng,
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number
): number {
  return projectPointToSegment(p, aLat, aLng, bLat, bLng).distanceMeters;
}

/**
 * Slices/trims the already-traveled polyline behind the vehicle so the blue/teal route line
 * starts directly at the vehicle's projected position on the active route.
 */
export function trimRouteBehindVehicle(
  userPos: LatLng,
  routeCoords: [number, number][],
  maxSnapMeters = 120
): [number, number][] {
  if (routeCoords.length < 2) return routeCoords;

  let bestSegIdx = 0;
  let bestProj: [number, number] = routeCoords[0];
  let minDist = Number.POSITIVE_INFINITY;

  for (let i = 0; i < routeCoords.length - 1; i++) {
    const [aLat, aLng] = routeCoords[i];
    const [bLat, bLng] = routeCoords[i + 1];
    const proj = projectPointToSegment(userPos, aLat, aLng, bLat, bLng);
    if (proj.distanceMeters < minDist) {
      minDist = proj.distanceMeters;
      bestSegIdx = i;
      bestProj = [proj.projLat, proj.projLng];
    }
  }

  if (minDist > maxSnapMeters) {
    return routeCoords;
  }

  const remaining = routeCoords.slice(bestSegIdx + 1);
  if (remaining.length === 0) {
    return [bestProj, routeCoords[routeCoords.length - 1]];
  }
  return [bestProj, ...remaining];
}

export function isUserOffRoute(
  userPos: LatLng,
  routeCoords: [number, number][],
  thresholdMeters = 85
): boolean {
  if (routeCoords.length === 0) return false;
  if (routeCoords.length === 1) {
    return (
      haversineDistanceMeters(userPos, {
        lat: routeCoords[0][0],
        lng: routeCoords[0][1],
      }) > thresholdMeters
    );
  }
  let minDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < routeCoords.length - 1; i++) {
    const [aLat, aLng] = routeCoords[i];
    const [bLat, bLng] = routeCoords[i + 1];
    const d = pointToSegmentDistanceMeters(userPos, aLat, aLng, bLat, bLng);
    if (d < minDist) minDist = d;
    if (minDist <= thresholdMeters) return false;
  }
  return minDist > thresholdMeters;
}

export function inferArrivalSide(
  steps: RouteStep[],
  destLat: number,
  destLng: number
): 'right' | 'left' {
  if (steps.length < 2) return 'right';
  const prev = steps[steps.length - 2].location;
  const arrive = steps[steps.length - 1].location;
  const dx = arrive.lng - prev.lng;
  const dy = arrive.lat - prev.lat;
  const px = destLng - arrive.lng;
  const py = destLat - arrive.lat;
  const cross = dx * py - dy * px;
  return cross > 0 ? 'left' : 'right';
}

export function getSafeGeolocation(): Geolocation | null {
  if (typeof navigator === 'undefined') return null;
  try {
    if (
      'geolocation' in navigator &&
      navigator.geolocation &&
      typeof navigator.geolocation.getCurrentPosition === 'function'
    ) {
      return navigator.geolocation;
    }
  } catch {
    // Sandboxed iframes or Permissions-Policy can throw SecurityError
  }
  return null;
}


