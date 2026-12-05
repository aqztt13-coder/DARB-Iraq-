import test from 'node:test';
import assert from 'node:assert/strict';
import {
  IRAQ_CENTER,
  buildWhatsAppShareUrl,
  clampToIraq,
  countAlertsAlongRoute,
  findNearbyTriggeredAlert,
  formatArrivalTimeAr,
  formatDistanceAr,
  formatDurationAr,
  getNavigationProgress,
  getSafeGeolocation,
  haversineDistanceMeters,
  inferArrivalSide,
  isInsideIraq,
  isUserOffRoute,
  translateOSRMManeuver,
  translateWeatherCodeAr,
  trimRouteBehindVehicle,
} from './navigation';
import {
  clearAllDarbLocalStorage,
  loadDrivingAvatarStyle,
  loadFuelPreferences,
  loadOfflinePacks,
  loadOfflineReportQueue,
  loadParkedCar,
  loadRecentPlaces,
  loadRoadAlerts,
  loadSavedPlaces,
  loadVoicePreferences,
} from './storage';
import { calculateTripFuelCost, formatIQDCurrency } from './fuelCalculator';
import {
  formatArrivalVoiceAr,
  formatOffRouteVoiceAr,
  formatRadarAlertVoiceAr,
  formatSpeedWarningVoiceAr,
  formatTripStartVoiceAr,
  formatTurnVoicePromptAr,
  pickPreferredArabicVoice,
  sanitizeArabicForTTS,
  speakArabic,
} from './voiceEngine';
import { parseGeoJsIraqLocation } from '../services/geoApi';
import {
  buildTileUrl,
  estimateTilesSizeMB,
  getSafeCaches,
  getTilesForBounds,
  getTilesForRouteCorridor,
  latLngToTile,
} from './offlineDownloader';
import { isSpeechSynthesisSupported } from './voiceEngine';
import { buildDrivingAvatarSvgHtml, calculateBearingDegrees } from './drivingAvatar';
import { parseExternalPlaceInput } from './placeParser';
import { IRAQ_GOVERNORATES } from '../data/iraqPlaces';
import type { RoadAlert, RouteStep } from '../types/darb';

test('isInsideIraq validates Iraqi geographic bounds strictly', () => {
  assert.equal(isInsideIraq(IRAQ_CENTER.lat, IRAQ_CENTER.lng), true);
  assert.equal(isInsideIraq(33.3152, 44.3661), true); // Baghdad
  assert.equal(isInsideIraq(30.5085, 47.7804), true); // Basra
  assert.equal(isInsideIraq(36.1911, 44.0092), true); // Erbil
  assert.equal(isInsideIraq(25.2048, 55.2708), false); // Dubai
  assert.equal(isInsideIraq(41.0082, 28.9784), false); // Istanbul
  assert.equal(isInsideIraq(Number.NaN, 44.36), false);
});

test('clampToIraq constrains coordinates inside Iraq bounds', () => {
  const clamped = clampToIraq(10, 80);
  assert.equal(clamped.lat, 28.8);
  assert.equal(clamped.lng, 48.9);
});

test('formatDistanceAr formats meters and kilometers naturally', () => {
  assert.equal(formatDistanceAr(248), '250 متر');
  assert.equal(formatDistanceAr(1420), '1.4 كم');
  assert.equal(formatDistanceAr(14200), '14 كم');
});

test('formatDurationAr and formatArrivalTimeAr produce accurate Arabic strings', () => {
  assert.equal(formatDurationAr(24 * 60), '24 دقيقة');
  assert.equal(formatDurationAr(90 * 60), 'ساعة و 30 دقيقة');
  const fixedNow = new Date(2026, 0, 1, 15, 56, 0); // 3:56 PM
  assert.equal(formatArrivalTimeAr(24 * 60, fixedNow), '4:20 م');
});

test('translateOSRMManeuver converts OSRM maneuvers to natural Arabic', () => {
  const rightTurn = translateOSRMManeuver('turn', 'right', 'شارع المنصور');
  assert.equal(rightTurn.icon, 'turn_right');
  assert.match(rightTurn.text, /اتجه يميناً نحو شارع المنصور/);

  const roundabout = translateOSRMManeuver('roundabout', 'right', 'ساحة التحرير', 2);
  assert.equal(roundabout.icon, 'roundabout');
  assert.match(roundabout.text, /ادخل الفلكة واخرج من المخرج رقم 2/);

  const arrive = translateOSRMManeuver('arrive', undefined, 'شارع الكرادة');
  assert.equal(arrive.icon, 'arrive');
  assert.match(arrive.text, /لقد وصلت إلى وجهتك/);
});

test('haversineDistanceMeters computes realistic distance in Baghdad', () => {
  const tahrir = { lat: 33.3283, lng: 44.4091 };
  const mansour = { lat: 33.3145, lng: 44.3422 };
  const dist = haversineDistanceMeters(tahrir, mansour);
  assert.ok(dist > 5500 && dist < 7500);
});

test('getNavigationProgress advances steps and detects arrival', () => {
  const steps: RouteStep[] = [
    {
      id: 's1',
      instruction: 'انطلق',
      streetName: 'شارع 14 رمضان',
      distanceMeters: 500,
      durationSeconds: 60,
      maneuverType: 'depart',
      icon: 'depart',
      location: { lat: 33.3145, lng: 44.3422 },
    },
    {
      id: 's2',
      instruction: 'اتجه يميناً',
      streetName: 'شارع المنصور',
      distanceMeters: 800,
      durationSeconds: 90,
      maneuverType: 'turn',
      maneuverModifier: 'right',
      icon: 'turn_right',
      location: { lat: 33.319, lng: 44.3422 },
    },
    {
      id: 's3',
      instruction: 'وصلت',
      streetName: 'الوجهة',
      distanceMeters: 0,
      durationSeconds: 0,
      maneuverType: 'arrive',
      icon: 'arrive',
      location: { lat: 33.319, lng: 44.351 },
    },
  ];

  const nearStep2 = getNavigationProgress({ lat: 33.31905, lng: 44.34225 }, steps, 0);
  assert.equal(nearStep2.stepIndex, 1);
  assert.equal(nearStep2.arrived, false);

  const nearDest = getNavigationProgress({ lat: 33.319, lng: 44.35105 }, steps, 1);
  assert.equal(nearDest.arrived, true);
});

test('countAlertsAlongRoute detects checkpoints, speed cameras, and traffic along route', () => {
  const routeCoords: [number, number][] = [
    [33.31, 44.35],
    [33.315, 44.38],
    [33.32, 44.41],
  ];
  const alerts: RoadAlert[] = [
    {
      id: 'a1',
      type: 'checkpoint',
      lat: 33.3151,
      lng: 44.3802,
      locationLabel: 'بغداد',
      createdAt: Date.now(),
      confirmations: 1,
    },
    {
      id: 'a2',
      type: 'speed_camera',
      lat: 33.3152,
      lng: 44.3805,
      locationLabel: 'بغداد',
      createdAt: Date.now(),
      confirmations: 1,
    },
    {
      id: 'a3',
      type: 'traffic',
      lat: 30.5,
      lng: 47.8,
      locationLabel: 'البصرة',
      createdAt: Date.now(),
      confirmations: 1,
    },
  ];
  const counts = countAlertsAlongRoute(routeCoords, alerts, 500);
  assert.equal(counts.total, 2);
  assert.equal(counts.checkpoints, 1);
  assert.equal(counts.speedCameras, 1);
  assert.equal(counts.traffic, 0);
});

test('findNearbyTriggeredAlert triggers once within 300m radius', () => {
  const alerts: RoadAlert[] = [
    {
      id: 'cam-1',
      type: 'speed_camera',
      lat: 33.316,
      lng: 44.3661,
      locationLabel: 'شارع دمشق',
      createdAt: Date.now(),
      confirmations: 1,
    },
  ];
  const userPos = { lat: 33.3152, lng: 44.3661 }; // ~89m away
  const triggered = new Set<string>();
  const first = findNearbyTriggeredAlert(userPos, alerts, triggered, 300);
  assert.ok(first !== null);
  assert.equal(first?.alert.id, 'cam-1');

  triggered.add('cam-1');
  const second = findNearbyTriggeredAlert(userPos, alerts, triggered, 300);
  assert.equal(second, null);
});

test('calculateTripFuelCost computes accurate IQD totals across Iraqi fuel types', () => {
  const regular = calculateTripFuelCost(100000, 10, 'regular');
  assert.equal(regular.liters, 10);
  assert.equal(regular.costIQD, 4500);
  assert.equal(formatIQDCurrency(regular.costIQD), '4,500 د.ع');

  const superFuel = calculateTripFuelCost(50000, 10, 'super');
  assert.equal(superFuel.liters, 5);
  assert.equal(superFuel.costIQD, 6250);

  const improved = calculateTripFuelCost(20000, 12, 'improved');
  assert.equal(improved.liters, 2.4);
  assert.equal(improved.costIQD, 2040);

  const diesel = calculateTripFuelCost(10000, 10, 'diesel');
  assert.equal(diesel.costIQD, 400);
});

test('buildWhatsAppShareUrl, translateWeatherCodeAr, and formatRadarAlertVoiceAr work cleanly', () => {
  const url = buildWhatsAppShareUrl({
    label: 'ساحة التحرير، بغداد',
    lat: 33.3283,
    lng: 44.4091,
  });
  assert.ok(url.startsWith('https://wa.me/?text='));
  assert.match(decodeURIComponent(url), /33\.32830, 44\.40910/);
  assert.equal(translateWeatherCodeAr(0), 'سماء صافية');
  assert.match(formatRadarAlertVoiceAr('speed_camera', 250), /كاميرا رادار/);
});

test('latLngToTile computes accurate Web Mercator Slippy Map tile coordinates for Baghdad', () => {
  const tile = latLngToTile(33.3152, 44.3661, 13);
  assert.equal(tile.z, 13);
  assert.equal(tile.x, 5105);
  assert.equal(tile.y, 3291);
  assert.equal(
    buildTileUrl(tile, 'standard'),
    'https://tile.openstreetmap.org/13/5105/3291.png'
  );
});

test('getTilesForBounds and getTilesForRouteCorridor compute deduplicated tiles and size estimates', () => {
  const areaTiles = getTilesForBounds(
    { south: 33.30, west: 44.35, north: 33.33, east: 44.38 },
    11,
    13
  );
  assert.ok(areaTiles.length > 0);
  const uniqueKeys = new Set(areaTiles.map((t) => `${t.z}/${t.x}/${t.y}`));
  assert.equal(uniqueKeys.size, areaTiles.length);

  const routeTiles = getTilesForRouteCorridor(
    [
      [33.3152, 44.3661],
      [33.2768, 44.3802],
    ],
    11,
    15,
    1
  );
  assert.ok(routeTiles.length >= 45);
  assert.equal(estimateTilesSizeMB(1024), 25);
});

test('all 18 Iraqi governorates have valid Iraq bounding boxes for offline downloads', () => {
  assert.equal(IRAQ_GOVERNORATES.length, 18);
  for (const gov of IRAQ_GOVERNORATES) {
    const [south, west, north, east] = gov.bounds;
    assert.ok(south < north, `${gov.nameEn} south < north`);
    assert.ok(west < east, `${gov.nameEn} west < east`);
    assert.ok(gov.lat >= south && gov.lat <= north, `${gov.nameEn} center inside lat bounds`);
    assert.ok(gov.lng >= west && gov.lng <= east, `${gov.nameEn} center inside lng bounds`);
    assert.ok(isInsideIraq(gov.lat, gov.lng), `${gov.nameEn} inside Iraq`);
  }
});

test('pickPreferredArabicVoice follows Iraq -> Saudi -> Egypt -> UAE -> any ar priority', () => {
  const makeVoice = (lang: string, name: string) =>
    ({ lang, name, default: false, localService: true, voiceURI: name } as SpeechSynthesisVoice);

  const onlyOther = [makeVoice('en-US', 'English'), makeVoice('fr-FR', 'French')];
  assert.equal(pickPreferredArabicVoice(onlyOther), null);

  const mixed = [
    makeVoice('en-US', 'English'),
    makeVoice('ar-LB', 'Lebanon'),
    makeVoice('ar-AE', 'UAE'),
    makeVoice('ar-EG', 'Egypt'),
    makeVoice('ar-SA', 'Saudi'),
  ];
  assert.equal(pickPreferredArabicVoice(mixed)?.lang, 'ar-SA');

  const withIraq = [...mixed, makeVoice('ar-IQ', 'Iraq')];
  assert.equal(pickPreferredArabicVoice(withIraq)?.lang, 'ar-IQ');

  const fallbackAr = [makeVoice('en-GB', 'English'), makeVoice('ar-LB', 'Lebanon')];
  assert.equal(pickPreferredArabicVoice(fallbackAr)?.lang, 'ar-LB');
});

test('voiceEngine generates rich conversational Arabic driving scripts', () => {
  const startMsg = formatTripStartVoiceAr({
    destinationName: 'مستشفى الكندي',
    distanceMeters: 6400,
    durationSeconds: 18 * 60,
  });
  assert.match(startMsg, /تم بدء الملاحة إلى مستشفى الكندي/);
  assert.match(startMsg, /6\.4 كيلومتر/);
  assert.match(startMsg, /18 دقيقة/);
  assert.match(startMsg, /القيادة الآمنة أولاً/);

  const roundaboutStep: RouteStep = {
    id: 'r1',
    instruction: 'ادخل الفلكة واخرج من المخرج رقم 2 نحو شارع فلسطين',
    streetName: 'شارع فلسطين',
    distanceMeters: 300,
    durationSeconds: 30,
    maneuverType: 'roundabout',
    icon: 'roundabout',
    location: { lat: 33.34, lng: 44.41 },
  };
  const roundaboutPrompt = formatTurnVoicePromptAr(300, roundaboutStep);
  assert.match(roundaboutPrompt, /بعد 300 متر، ادخل الفلكة وخذ المخرج الثاني نحو شارع فلسطين/);

  const leftStep: RouteStep = {
    id: 'l1',
    instruction: 'اتجه يساراً نحو شارع المنصور',
    streetName: 'شارع المنصور',
    distanceMeters: 40,
    durationSeconds: 5,
    maneuverType: 'turn',
    maneuverModifier: 'left',
    icon: 'turn_left',
    location: { lat: 33.31, lng: 44.34 },
  };
  assert.equal(formatTurnVoicePromptAr(40, leftStep), 'الآن، اتجه يساراً نحو شارع المنصور');

  const rampStep: RouteStep = {
    id: 'rmp1',
    instruction: 'اصعد الجسر',
    streetName: 'جسر الجادرية',
    distanceMeters: 35,
    durationSeconds: 4,
    maneuverType: 'on ramp',
    icon: 'turn_right',
    location: { lat: 33.29, lng: 44.38 },
  };
  assert.equal(formatTurnVoicePromptAr(35, rampStep), 'خذ المخرج الآن نحو جسر الجادرية');

  assert.match(formatRadarAlertVoiceAr('checkpoint'), /سيطرة تفتيش أمامك/);
  assert.match(formatRadarAlertVoiceAr('speed_camera'), /كاميرا رادار سرعة/);
  assert.match(formatRadarAlertVoiceAr('traffic'), /ازدحام مروري/);
  assert.match(formatRadarAlertVoiceAr('speed_bump'), /مطب أمامك/);
  assert.match(formatSpeedWarningVoiceAr(), /تجاوزت السرعة المحددة/);
  assert.match(formatOffRouteVoiceAr(), /تم الخروج عن المسار/);
  assert.equal(
    formatArrivalVoiceAr('العمل', 'left'),
    'لقد وصلت إلى وجهتك، العمل، على جهة اليسار. رافقتك السلامة.'
  );
});

test('isUserOffRoute and inferArrivalSide work accurately', () => {
  const coords: [number, number][] = [
    [33.3152, 44.3661],
    [33.32, 44.3661],
  ];
  assert.equal(isUserOffRoute({ lat: 33.317, lng: 44.3662 }, coords, 85), false);
  assert.equal(isUserOffRoute({ lat: 33.317, lng: 44.371 }, coords, 85), true);

  const steps: RouteStep[] = [
    {
      id: 'a',
      instruction: 'انطلق',
      streetName: '',
      distanceMeters: 500,
      durationSeconds: 30,
      maneuverType: 'depart',
      icon: 'depart',
      location: { lat: 33.31, lng: 44.36 },
    },
    {
      id: 'b',
      instruction: 'وصلت',
      streetName: '',
      distanceMeters: 0,
      durationSeconds: 0,
      maneuverType: 'arrive',
      icon: 'arrive',
      location: { lat: 33.32, lng: 44.36 },
    },
  ];
  // Heading north (+lat): east (+lng) is right, west (-lng) is left
  assert.equal(inferArrivalSide(steps, 33.32, 44.361), 'right');
  assert.equal(inferArrivalSide(steps, 33.32, 44.359), 'left');
});

test('trimRouteBehindVehicle slices already-traveled coordinates behind car and leaves off-route intact', () => {
  const routeCoords: [number, number][] = [
    [33.310, 44.366],
    [33.315, 44.366],
    [33.320, 44.366],
  ];
  const midwayCar = { lat: 33.316, lng: 44.366 };
  const trimmed = trimRouteBehindVehicle(midwayCar, routeCoords, 120);
  assert.equal(trimmed.length, 2);
  assert.ok(Math.abs(trimmed[0][0] - 33.316) < 0.0001);
  assert.deepEqual(trimmed[1], [33.320, 44.366]);

  // Far off-route (> 120m): preserves full route unchanged
  const offRouteCar = { lat: 33.316, lng: 44.375 };
  const untouched = trimRouteBehindVehicle(offRouteCar, routeCoords, 120);
  assert.deepEqual(untouched, routeCoords);
});

test('findNearbyTriggeredAlert filters off-route alerts (>40m) and merges 2+ speed bumps within 150m', () => {
  const remainingRoute: [number, number][] = [
    [33.315, 44.366],
    [33.320, 44.366],
  ];
  const userPos = { lat: 33.3152, lng: 44.366 };

  const alerts: RoadAlert[] = [
    // On parallel street (~140m east of route, even though within 300m of user) -> should be ignored
    {
      id: 'parallel-cam',
      type: 'speed_camera',
      lat: 33.3155,
      lng: 44.3676,
      locationLabel: 'شارع موازي',
      createdAt: Date.now(),
      confirmations: 1,
    },
    // Two speed bumps along remaining route ~80m apart
    {
      id: 'bump-1',
      type: 'speed_bump',
      lat: 33.3161,
      lng: 44.366,
      locationLabel: 'مطب 1',
      createdAt: Date.now(),
      confirmations: 1,
    },
    {
      id: 'bump-2',
      type: 'speed_bump',
      lat: 33.3168,
      lng: 44.366,
      locationLabel: 'مطب 2',
      createdAt: Date.now(),
      confirmations: 1,
    },
  ];

  const triggered = new Set<string>();
  const hit = findNearbyTriggeredAlert(userPos, alerts, triggered, 300, remainingRoute, 40);
  assert.ok(hit !== null);
  assert.equal(hit?.alert.type, 'speed_bump');
  assert.equal(hit?.mergedCount, 2);
  assert.deepEqual(hit?.groupedAlertIds.sort(), ['bump-1', 'bump-2']);
  assert.equal(
    formatRadarAlertVoiceAr('speed_bump', hit!.distanceMeters, hit!.mergedCount),
    'انتبه، عدة مطبات متتالية أمامك، خفف السرعة.'
  );
});

test('parseExternalPlaceInput parses Google Maps, Waze, and raw coordinates and checks Iraq bounds', () => {
  const gmaps = parseExternalPlaceInput(
    'https://www.google.com/maps/place/Al-Mansour/@33.3152,44.3422,16z'
  );
  assert.ok(gmaps !== null);
  assert.equal(gmaps?.insideIraq, true);
  assert.equal(gmaps?.provider, 'google_maps');
  assert.ok(Math.abs((gmaps?.lat ?? 0) - 33.3152) < 0.0001);

  const waze = parseExternalPlaceInput('https://waze.com/ul?ll=30.5085,47.7804&navigate=yes');
  assert.ok(waze !== null);
  assert.equal(waze?.insideIraq, true);
  assert.equal(waze?.provider, 'waze');

  const outside = parseExternalPlaceInput('https://www.google.com/maps/@25.2048,55.2708,14z');
  assert.ok(outside !== null);
  assert.equal(outside?.insideIraq, false);

  const rawCoords = parseExternalPlaceInput('36.1911، 44.0092');
  assert.ok(rawCoords !== null);
  assert.equal(rawCoords?.insideIraq, true);
  assert.equal(rawCoords?.provider, 'coordinates');
});

test('calculateBearingDegrees and buildDrivingAvatarSvgHtml support all 3 driving avatar styles', () => {
  const north = calculateBearingDegrees({ lat: 33.31, lng: 44.36 }, { lat: 33.32, lng: 44.36 });
  assert.ok(north < 2 || north > 358);

  const east = calculateBearingDegrees({ lat: 33.31, lng: 44.36 }, { lat: 33.31, lng: 44.37 });
  assert.ok(Math.abs(east - 90) < 2);

  for (const style of ['arrow3d', 'car', 'motorcycle'] as const) {
    const html = buildDrivingAvatarSvgHtml(style, 45);
    assert.match(html, new RegExp(`data-avatar-style="${style}"`));
    assert.match(html, /rotate\(45deg\)/);
  }
});

test('storage loaders sanitize malformed/corrupt localStorage data and handle throwing storage safely', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  try {
    const store = new Map<string, string>([
      ['darb_iraq_road_alerts_v1', '{broken-json'],
      ['darb_iraq_saved_places_v1', JSON.stringify([{ bad: true }, { id: 'ok', slot: 'home', name: 'البيت', subtitle: 'بغداد', lat: 33.3, lng: 44.3 }])],
      ['darb_iraq_recent_places_v1', JSON.stringify([{ id: 'bad', lat: 'nope' }, { id: 'ok', name: 'المنصور', subtitle: 'بغداد', lat: 33.31, lng: 44.34, source: 'local' }])],
      ['darb_iraq_fuel_prefs_v1', JSON.stringify({ fuelType: 'regular', consumptionLPer100Km: -5 })],
      ['darb_iraq_parked_car_v1', JSON.stringify({ lat: null, lng: 44.3 })],
      ['darb_iraq_offline_packs_v1', JSON.stringify([{ id: 'bad-pack', type: 'route' }])],
      ['darb_iraq_voice_prefs_v1', JSON.stringify({ enabled: 'yes', speedLimitKmh: 999 })],
      ['darb_iraq_driving_avatar_v1', JSON.stringify('spaceship')],
      ['darb_iraq_offline_report_queue_v1', JSON.stringify([null, { id: 'q1', type: 'speed_bump', lat: 33.3, lng: 44.3, locationLabel: 'طريق', createdAt: 1000, confirmations: 1, syncStatus: 'queued' }])],
    ]);

    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
        removeItem: (k: string) => {
          store.delete(k);
        },
      },
    };

    assert.deepEqual(loadRoadAlerts(), []);
    assert.equal(loadSavedPlaces().length, 1);
    assert.equal(loadSavedPlaces()[0].name, 'البيت');
    assert.equal(loadRecentPlaces().length, 1);
    assert.equal(loadFuelPreferences().consumptionLPer100Km, 10);
    assert.equal(loadParkedCar(), null);
    assert.deepEqual(loadOfflinePacks(), []);
    assert.equal(loadVoicePreferences().enabled, true);
    assert.equal(loadDrivingAvatarStyle(), 'arrow3d');
    assert.equal(loadOfflineReportQueue().length, 1);

    clearAllDarbLocalStorage();
    assert.equal(store.size, 0);

    // SecurityError-throwing localStorage must fall back gracefully without throwing
    (globalThis as { window?: unknown }).window = {
      get localStorage() {
        throw new Error('SecurityError');
      },
    };
    assert.deepEqual(loadRoadAlerts(), []);
    assert.equal(loadDrivingAvatarStyle(), 'arrow3d');
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  }
});

test('browser API safety guards never throw in restricted non-DOM/sandboxed environments', () => {
  assert.equal(getSafeCaches(), null);
  assert.equal(getSafeGeolocation(), null);
  assert.equal(isSpeechSynthesisSupported(), false);
  assert.equal(pickPreferredArabicVoice([{ lang: undefined } as unknown as SpeechSynthesisVoice]), null);
});

test('voiceEngine voiceschanged subscriber calling getLoadedVoices/hasArabicVoiceInstalled never recurses infinitely', async () => {
  const {
    getLoadedVoices,
    hasArabicVoiceInstalled,
    initArabicVoiceLoader,
    subscribeVoicesReady,
  } = await import('./voiceEngine');

  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
  let voicesChangedCb: (() => void) | null = null;
  let listenerCalls = 0;

  try {
    (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = function () {};
    (globalThis as { window?: unknown }).window = {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      speechSynthesis: {
        speaking: false,
        paused: false,
        speak: () => {},
        cancel: () => {},
        getVoices: () => [
          { lang: 'ar-IQ', name: 'Iraqi Arabic', default: false, localService: true, voiceURI: 'ar-iq' },
        ],
        addEventListener: (event: string, cb: () => void) => {
          if (event === 'voiceschanged') voicesChangedCb = cb;
        },
      },
    };

    const unsub = subscribeVoicesReady(() => {
      listenerCalls += 1;
      // Previously this triggered infinite synchronous recursion!
      getLoadedVoices();
      hasArabicVoiceInstalled();
    });

    initArabicVoiceLoader();
    if (voicesChangedCb) {
      (voicesChangedCb as () => void)();
    }
    assert.ok(listenerCalls <= 1);
    unsub();
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
    if (originalUtterance === undefined) {
      delete (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
    } else {
      (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = originalUtterance;
    }
  }
});

test('sanitizeArabicForTTS and voice formatters strip Latin/English tokens and enforce Arabic-only TTS', () => {
  assert.equal(sanitizeArabicForTTS('Turn left onto Al-Mansour St'), '');
  assert.equal(sanitizeArabicForTTS('اتجه يميناً نحو Al-Mansour St'), 'اتجه يميناً نحو');

  const engStreetStep: RouteStep = {
    id: 'eng-1',
    instruction: 'Turn right onto Airport Road',
    streetName: 'Airport Road',
    distanceMeters: 200,
    durationSeconds: 20,
    maneuverType: 'turn',
    maneuverModifier: 'right',
    icon: 'turn_right',
    location: { lat: 30.51, lng: 47.78 },
  };
  const turnPrompt = formatTurnVoicePromptAr(200, engStreetStep);
  assert.equal(turnPrompt, 'بعد 200 متر، اتجه يميناً');
  assert.equal(/[A-Za-z]/.test(turnPrompt), false);

  const startPrompt = formatTripStartVoiceAr({
    destinationName: 'Basra International Hotel',
    distanceMeters: 5000,
    durationSeconds: 600,
  });
  assert.equal(/[A-Za-z]/.test(startPrompt), false);
  assert.match(startPrompt, /تم بدء الملاحة إلى وجهتك/);
});

test('speakArabic refuses English fallback voices and enforces ar-SA with Arabic voice when available', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;
  const originalUtterance = (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;

  try {
    const spokenUtterances: Array<{ text: string; lang: string; voice?: SpeechSynthesisVoice }> = [];
    let currentVoices: SpeechSynthesisVoice[] = [
      { lang: 'en-US', name: 'Google US English', default: true, localService: false, voiceURI: 'en' } as SpeechSynthesisVoice,
    ];

    (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = function (
      this: { text: string; lang: string; voice?: SpeechSynthesisVoice; rate?: number; pitch?: number; volume?: number; onend?: () => void },
      text: string
    ) {
      this.text = text;
      this.lang = '';
    };

    (globalThis as { window?: unknown }).window = {
      setTimeout: globalThis.setTimeout.bind(globalThis),
      clearTimeout: globalThis.clearTimeout.bind(globalThis),
      setInterval: globalThis.setInterval.bind(globalThis),
      clearInterval: globalThis.clearInterval.bind(globalThis),
      speechSynthesis: {
        speaking: false,
        paused: false,
        getVoices: () => currentVoices,
        cancel: () => {},
        resume: () => {},
        addEventListener: () => {},
        speak: (u: { text: string; lang: string; voice?: SpeechSynthesisVoice; onend?: () => void }) => {
          spokenUtterances.push({ text: u.text, lang: u.lang, voice: u.voice });
          u.onend?.();
        },
      },
    };

    // Force voices refresh by testing pickPreferredArabicVoice + speakArabic
    const noArabicResult = speakArabic('اتجه يميناً', { priority: 'high' });
    assert.equal(noArabicResult, false);
    assert.equal(spokenUtterances.length, 0);

    // Now simulate an Android/Arabic browser with Google العربية installed
    currentVoices = [
      { lang: 'en-US', name: 'English', default: false, localService: true, voiceURI: 'en' } as SpeechSynthesisVoice,
      { lang: 'ar-SA', name: 'Google العربية', default: false, localService: true, voiceURI: 'ar-sa' } as SpeechSynthesisVoice,
    ];
    assert.equal(pickPreferredArabicVoice(currentVoices)?.name, 'Google العربية');

    const withArabicResult = speakArabic('بعد 200 متر، اتجه يميناً', { priority: 'high' });
    assert.equal(withArabicResult, true);
    assert.equal(spokenUtterances.length, 1);
    assert.equal(spokenUtterances[0].lang, 'ar-SA');
    assert.equal(spokenUtterances[0].voice?.name, 'Google العربية');
    assert.equal(spokenUtterances[0].text, 'بعد 200 متر، اتجه يميناً');
  } finally {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
    if (originalUtterance === undefined) {
      delete (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance;
    } else {
      (globalThis as { SpeechSynthesisUtterance?: unknown }).SpeechSynthesisUtterance = originalUtterance;
    }
  }
});

test('parseGeoJsIraqLocation accepts Iraqi IP coordinates and returns null outside Iraq (no Baghdad fallback)', () => {
  const basra = parseGeoJsIraqLocation({
    latitude: '30.5085',
    longitude: '47.7804',
    city: 'Basra',
    region: 'Basra Governorate',
    country_code: 'IQ',
  });
  assert.ok(basra !== null);
  assert.equal(basra?.lat, 30.5085);
  assert.equal(basra?.lng, 47.7804);
  assert.equal(basra?.label, 'البصرة (موقع تقريبي)');

  const erbil = parseGeoJsIraqLocation({
    latitude: '36.1911',
    longitude: '44.0092',
    city: 'Erbil',
    country_code: 'IQ',
  });
  assert.equal(erbil?.label, 'أربيل (موقع تقريبي)');

  // Outside Iraq must return null, NEVER Baghdad
  assert.equal(
    parseGeoJsIraqLocation({ latitude: '25.2048', longitude: '55.2708', city: 'Dubai', country_code: 'AE' }),
    null
  );
  assert.equal(parseGeoJsIraqLocation({}), null);
});





