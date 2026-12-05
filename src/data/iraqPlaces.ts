import type { PlaceResult, SavedPlace } from '../types/darb';

export interface GovernorateEntry {
  id: string;
  nameAr: string;
  nameEn: string;
  lat: number;
  lng: number;
  /** [south, west, north, east] */
  bounds: [number, number, number, number];
}

export const IRAQ_GOVERNORATES: GovernorateEntry[] = [
  { id: 'bgw', nameAr: 'بغداد', nameEn: 'Baghdad', lat: 33.3152, lng: 44.3661, bounds: [33.12, 44.14, 33.56, 44.62] },
  { id: 'bsr', nameAr: 'البصرة', nameEn: 'Basra', lat: 30.5085, lng: 47.7804, bounds: [29.95, 47.05, 31.15, 48.55] },
  { id: 'ebl', nameAr: 'أربيل', nameEn: 'Erbil', lat: 36.1911, lng: 44.0092, bounds: [35.65, 43.35, 37.30, 45.05] },
  { id: 'nin', nameAr: 'نينوى (الموصل)', nameEn: 'Mosul Nineveh', lat: 36.3489, lng: 43.1577, bounds: [35.25, 41.35, 37.05, 44.05] },
  { id: 'njf', nameAr: 'النجف الأشرف', nameEn: 'Najaf', lat: 32.0003, lng: 44.3360, bounds: [29.85, 42.85, 32.35, 44.65] },
  { id: 'kbl', nameAr: 'كربلاء المقدسة', nameEn: 'Karbala', lat: 32.6160, lng: 44.0249, bounds: [32.35, 43.35, 32.85, 44.25] },
  { id: 'sul', nameAr: 'السليمانية', nameEn: 'Sulaymaniyah', lat: 35.5613, lng: 45.4309, bounds: [34.95, 44.50, 36.45, 46.35] },
  { id: 'krk', nameAr: 'كركوك', nameEn: 'Kirkuk', lat: 35.4681, lng: 44.3922, bounds: [34.80, 43.55, 35.85, 44.95] },
  { id: 'anb', nameAr: 'الأنبار (الرمادي)', nameEn: 'Ramadi Anbar', lat: 33.4258, lng: 43.2992, bounds: [32.15, 38.80, 34.85, 43.95] },
  { id: 'babil', nameAr: 'بابل (الحلة)', nameEn: 'Hillah Babylon', lat: 32.4637, lng: 44.4196, bounds: [32.15, 44.10, 33.05, 44.95] },
  { id: 'diy', nameAr: 'ديالى (بعقوبة)', nameEn: 'Baqubah Diyala', lat: 33.7481, lng: 44.6056, bounds: [33.15, 44.35, 34.95, 45.95] },
  { id: 'dhq', nameAr: 'ذي قار (الناصرية)', nameEn: 'Nasiriyah Dhi Qar', lat: 31.0579, lng: 46.2573, bounds: [30.55, 45.75, 31.95, 46.95] },
  { id: 'wsd', nameAr: 'واسط (الكوت)', nameEn: 'Kut Wasit', lat: 32.5128, lng: 45.8182, bounds: [31.95, 44.85, 33.45, 46.55] },
  { id: 'slh', nameAr: 'صلاح الدين (تكريت)', nameEn: 'Tikrit Saladin', lat: 34.6158, lng: 43.6786, bounds: [33.75, 42.75, 35.65, 44.75] },
  { id: 'mys', nameAr: 'ميسان (العمارة)', nameEn: 'Amarah Maysan', lat: 31.8356, lng: 47.1448, bounds: [31.15, 46.55, 32.80, 47.85] },
  { id: 'qad', nameAr: 'القادسية (الديوانية)', nameEn: 'Diwaniyah Qadisiyah', lat: 31.9929, lng: 44.9255, bounds: [31.45, 44.45, 32.45, 45.65] },
  { id: 'mth', nameAr: 'المثنى (السماوة)', nameEn: 'Samawah Muthanna', lat: 31.3319, lng: 45.2944, bounds: [29.10, 43.80, 31.65, 46.55] },
  { id: 'dhk', nameAr: 'دهوك', nameEn: 'Duhok', lat: 36.8669, lng: 42.9503, bounds: [36.65, 42.35, 37.35, 44.05] },
];

export const IRAQ_LANDMARKS: PlaceResult[] = [
  {
    id: 'lm-tahrir',
    name: 'ساحة التحرير',
    subtitle: 'وسط بغداد، الرصافة',
    lat: 33.3283,
    lng: 44.4091,
    category: 'landmark',
    governorate: 'بغداد',
    source: 'local',
  },
  {
    id: 'lm-mansour',
    name: 'المنصور - شارع 14 رمضان',
    subtitle: 'الكرخ، بغداد',
    lat: 33.3145,
    lng: 44.3422,
    category: 'landmark',
    governorate: 'بغداد',
    source: 'local',
  },
  {
    id: 'lm-karrada',
    name: 'الكرادة داخل - ساحة كهرمانة',
    subtitle: 'الرصافة، بغداد',
    lat: 33.3065,
    lng: 44.4227,
    category: 'landmark',
    governorate: 'بغداد',
    source: 'local',
  },
  {
    id: 'lm-jadriya',
    name: 'الجادرية - جامعة بغداد',
    subtitle: 'الكرادة، بغداد',
    lat: 33.2719,
    lng: 44.3789,
    category: 'landmark',
    governorate: 'بغداد',
    source: 'local',
  },
  {
    id: 'lm-bgw-airport',
    name: 'مطار بغداد الدولي',
    subtitle: 'طريق المطار، بغداد',
    lat: 33.2625,
    lng: 44.2346,
    category: 'landmark',
    governorate: 'بغداد',
    source: 'local',
  },
  {
    id: 'lm-zayouna',
    name: 'زيونة - شارع الربيعي',
    subtitle: 'شرق بغداد',
    lat: 33.3292,
    lng: 44.4601,
    category: 'landmark',
    governorate: 'بغداد',
    source: 'local',
  },
  {
    id: 'lm-ashar',
    name: 'العشار - كورنيش شط العرب',
    subtitle: 'مركز البصرة',
    lat: 30.5174,
    lng: 47.8407,
    category: 'landmark',
    governorate: 'البصرة',
    source: 'local',
  },
  {
    id: 'lm-erbil-citadel',
    name: 'قلعة أربيل',
    subtitle: 'وسط أربيل',
    lat: 36.1912,
    lng: 44.0092,
    category: 'landmark',
    governorate: 'أربيل',
    source: 'local',
  },
];

export const DEFAULT_SAVED_PLACES: SavedPlace[] = [
  {
    id: 'saved-home',
    slot: 'home',
    name: 'المنزل',
    subtitle: 'المنصور، بغداد',
    lat: 33.3145,
    lng: 44.3422,
  },
  {
    id: 'saved-work',
    slot: 'work',
    name: 'العمل',
    subtitle: 'الجادرية، شارع الجامعة',
    lat: 33.2768,
    lng: 44.3802,
  },
];

export const DEFAULT_RECENT_DESTINATIONS: PlaceResult[] = [
  {
    id: 'recent-karrada',
    name: 'بغداد - الكرادة داخل',
    subtitle: 'قرب ساحة كهرمانة',
    lat: 33.3065,
    lng: 44.4227,
    category: 'landmark',
    governorate: 'بغداد',
    source: 'local',
  },
  {
    id: 'recent-basra',
    name: 'البصرة - العشار',
    subtitle: 'كورنيش شط العرب',
    lat: 30.5174,
    lng: 47.8407,
    category: 'landmark',
    governorate: 'البصرة',
    source: 'local',
  },
];

export function searchLocalIraqDirectory(query: string): PlaceResult[] {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const govMatches: PlaceResult[] = IRAQ_GOVERNORATES.filter(
    (g) => g.nameAr.toLowerCase().includes(q) || g.nameEn.toLowerCase().includes(q)
  ).map((g) => ({
    id: `gov-${g.id}`,
    name: g.nameAr,
    subtitle: `محافظة ${g.nameAr} - العراق`,
    lat: g.lat,
    lng: g.lng,
    category: 'address',
    governorate: g.nameAr,
    source: 'local',
  }));

  const landmarkMatches = IRAQ_LANDMARKS.filter(
    (l) =>
      l.name.toLowerCase().includes(q) ||
      l.subtitle.toLowerCase().includes(q) ||
      (l.governorate?.toLowerCase().includes(q) ?? false)
  );

  return [...landmarkMatches, ...govMatches].slice(0, 6);
}
