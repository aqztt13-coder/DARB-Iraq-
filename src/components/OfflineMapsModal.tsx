import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  CloudDownload,
  HardDrive,
  Map as MapIcon,
  MapPin,
  Route as RouteIcon,
  Trash2,
  X,
} from 'lucide-react';
import { IRAQ_GOVERNORATES } from '../data/iraqPlaces';
import type {
  MapBounds,
  OfflineDownloadProgress,
  OfflineMapPack,
  OfflinePackType,
  RouteOption,
} from '../types/darb';
import { formatDistanceAr, formatDurationAr } from '../utils/navigation';
import {
  estimateTilesSizeMB,
  getTilesForBounds,
  getTilesForRouteCorridor,
} from '../utils/offlineDownloader';

interface OfflineMapsModalProps {
  isOpen: boolean;
  initialTab: OfflinePackType;
  savedPacks: OfflineMapPack[];
  activeRoute: RouteOption | null;
  routeOriginLabel: string;
  routeDestinationLabel: string;
  currentBounds: MapBounds | null;
  currentAreaLabel: string;
  downloadProgress: OfflineDownloadProgress | null;
  browserStorageMB: number | null;
  isOnline: boolean;
  onClose: () => void;
  onDownloadRoute: () => void;
  onDownloadArea: () => void;
  onDownloadGovernorate: (governorateId: string) => void;
  onCancelDownload: () => void;
  onViewPackOnMap: (pack: OfflineMapPack) => void;
  onDeletePack: (packId: string) => void;
  onClearAllPacks: () => void;
}

const PACK_TYPE_BADGES: Record<OfflinePackType, { label: string; style: string }> = {
  route: {
    label: 'مسار',
    style: 'bg-teal-100 text-[#0D9488] dark:bg-teal-950/70 dark:text-[#6BD8CB]',
  },
  area: {
    label: 'منطقة',
    style: 'bg-sky-100 text-sky-700 dark:bg-sky-950/70 dark:text-sky-300',
  },
  governorate: {
    label: 'محافظة',
    style: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  },
};

export const OfflineMapsModal: React.FC<OfflineMapsModalProps> = ({
  isOpen,
  initialTab,
  savedPacks,
  activeRoute,
  routeOriginLabel,
  routeDestinationLabel,
  currentBounds,
  currentAreaLabel,
  downloadProgress,
  browserStorageMB,
  isOnline,
  onClose,
  onDownloadRoute,
  onDownloadArea,
  onDownloadGovernorate,
  onCancelDownload,
  onViewPackOnMap,
  onDeletePack,
  onClearAllPacks,
}) => {
  const [activeTab, setActiveTab] = useState<OfflinePackType>(initialTab);
  const [selectedGovId, setSelectedGovId] = useState<string>(IRAQ_GOVERNORATES[0].id);

  // Sync active tab when opened via a specific trigger (e.g. "حفظ المسار أوفلاين")
  React.useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  const routeEstimate = useMemo(() => {
    if (!activeRoute) return { count: 0, mb: 0 };
    const tiles = getTilesForRouteCorridor(activeRoute.coordinates, 11, 15, 1);
    return { count: tiles.length, mb: estimateTilesSizeMB(tiles.length) };
  }, [activeRoute]);

  const areaEstimate = useMemo(() => {
    if (!currentBounds) return { count: 0, mb: 0 };
    const tiles = getTilesForBounds(currentBounds, 11, 15);
    return { count: tiles.length, mb: estimateTilesSizeMB(tiles.length) };
  }, [currentBounds]);

  const selectedGov = useMemo(
    () => IRAQ_GOVERNORATES.find((g) => g.id === selectedGovId) ?? IRAQ_GOVERNORATES[0],
    [selectedGovId]
  );

  const govEstimate = useMemo(() => {
    const [south, west, north, east] = selectedGov.bounds;
    const tiles = getTilesForBounds({ south, west, north, east }, 8, 13);
    return { count: tiles.length, mb: estimateTilesSizeMB(tiles.length) };
  }, [selectedGov]);

  const totalPacksSizeMB = useMemo(
    () => Number(savedPacks.reduce((acc, p) => acc + p.sizeMB, 0).toFixed(1)),
    [savedPacks]
  );

  if (!isOpen) return null;

  const isDownloading = downloadProgress !== null;

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-[#0F172A]/65 backdrop-blur-[2px] p-0 lg:p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="offline-maps-title"
        className="w-full lg:max-w-[560px] rounded-t-3xl lg:rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl px-5 pt-3 pb-6 border-t lg:border border-slate-200 dark:border-slate-700 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto lg:hidden" />

        {/* Header */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#0F172A] text-[#6BD8CB] flex items-center justify-center shrink-0">
              <CloudDownload className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="offline-maps-title"
                className="font-display font-bold text-lg text-slate-900 dark:text-white leading-tight"
              >
                إدارة الخرائط بدون إنترنت
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                عرض الخرائط المحفوظة سابقاً وإدارة التخزين
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق إدارة الخرائط أوفلاين"
            className="w-10 h-10 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div
          role="status"
          className="p-3 rounded-2xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs leading-relaxed text-amber-950 dark:text-amber-200"
        >
          تم إيقاف تنزيل خرائط جديدة مؤقتاً. خوادم الخرائط العامة المستخدمة حالياً لا تسمح بتنزيل مناطق أو محافظات مسبقاً للاستخدام دون إنترنت. سنعيد تفعيل الميزة بعد ربط مزود خرائط يسمح بذلك صراحةً.
        </div>

        {/* Storage Usage Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs">
          <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200 font-bold tabular-nums">
            <HardDrive className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
            <span>
              المساحة المستخدمة: {totalPacksSizeMB} MB
              {browserStorageMB !== null ? ` (إجمالي المتصفح ${browserStorageMB} MB)` : ''}
            </span>
          </div>

          {savedPacks.length > 0 && (
            <button
              type="button"
              disabled={isDownloading}
              onClick={onClearAllPacks}
              className="text-rose-600 dark:text-rose-400 hover:underline font-bold disabled:opacity-45"
            >
              مسح كل الخرائط المحفوظة
            </button>
          )}
        </div>

        {/* 3 Download Mode Tabs */}
        <div
          role="tablist"
          aria-label="أنواع التنزيل أوفلاين"
          className="grid grid-cols-3 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'route'}
            onClick={() => setActiveTab('route')}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-colors flex items-center justify-center gap-1 ${
              activeTab === 'route'
                ? 'bg-white dark:bg-slate-900 text-[#0D9488] dark:text-[#6BD8CB] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <RouteIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">تنزيل المسار الحالي</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'area'}
            onClick={() => setActiveTab('area')}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-colors flex items-center justify-center gap-1 ${
              activeTab === 'area'
                ? 'bg-white dark:bg-slate-900 text-[#0D9488] dark:text-[#6BD8CB] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">تنزيل المنطقة الظاهرة</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'governorate'}
            onClick={() => setActiveTab('governorate')}
            className={`py-2 px-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition-colors flex items-center justify-center gap-1 ${
              activeTab === 'governorate'
                ? 'bg-white dark:bg-slate-900 text-[#0D9488] dark:text-[#6BD8CB] shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">تنزيل محافظة كاملة</span>
          </button>
        </div>

        {/* Active Tab Panel */}
        <div role="tabpanel" className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50 flex flex-col gap-3">
          {activeTab === 'route' && (
            <>
              {!activeRoute ? (
                <div className="flex flex-col gap-2 text-center py-2">
                  <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    لا يوجد مسار نشط حالياً. احسب مساراً على الخريطة أولاً لتتمكن من حفظه مع خطواته أوفلاين.
                  </p>
                  <button
                    type="button"
                    disabled
                    className="w-full py-2.5 px-4 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-400 text-xs font-bold cursor-not-allowed"
                  >
                    تنزيل المسار الحالي غير متاح
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                        {routeOriginLabel} ← {routeDestinationLabel}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                        {formatDistanceAr(activeRoute.distanceMeters)} ·{' '}
                        {formatDurationAr(activeRoute.durationSeconds)} · مستويات 11–15
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-teal-100 dark:bg-teal-950 text-[#0D9488] dark:text-[#6BD8CB] text-[11px] font-extrabold tabular-nums shrink-0">
                      ~{routeEstimate.mb} MB
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    يشمل تنزيل {routeEstimate.count.toLocaleString('en-US')} بلاطة خريطة على طول ممر المسار مع حفظ التوجيهات الصوتية والخطوات للعمل دون إنترنت.
                  </p>

                  <button
                    type="button"
                    disabled
                    onClick={onDownloadRoute}
                    className="w-full py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-[#008378] disabled:opacity-45 text-white font-display font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-colors"
                  >
                    <CloudDownload className="w-4 h-4" aria-hidden="true" />
                    <span>التنزيل متوقف مؤقتاً</span>
                  </button>
                </>
              )}
            </>
          )}

          {activeTab === 'area' && (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                    {currentAreaLabel}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums mt-0.5">
                    نطاق الخريطة الظاهر · مستويات التقريب 11–15
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-sky-100 dark:bg-sky-950 text-sky-700 dark:text-sky-300 text-[11px] font-extrabold tabular-nums shrink-0">
                  ~{areaEstimate.mb} MB
                </span>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                سيتم تنزيل {areaEstimate.count.toLocaleString('en-US')} بلاطة خريطة لتغطية المنطقة الحالية بالتفصيل الكامل.
              </p>

              <button
                type="button"
                disabled
                onClick={onDownloadArea}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-[#008378] disabled:opacity-45 text-white font-display font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-colors"
              >
                <CloudDownload className="w-4 h-4" aria-hidden="true" />
                <span>التنزيل متوقف مؤقتاً</span>
              </button>
            </>
          )}

          {activeTab === 'governorate' && (
            <>
              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="offline-governorate-select"
                  className="text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  اختر المحافظة العراقية:
                </label>
                <select
                  id="offline-governorate-select"
                  value={selectedGovId}
                  onChange={(e) => setSelectedGovId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-[#0D9488]"
                >
                  {IRAQ_GOVERNORATES.map((gov) => (
                    <option key={gov.id} value={gov.id}>
                      محافظة {gov.nameAr}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                <span>مستويات الخريطة 8–13 (المدن والطرق الرئيسية)</span>
                <span className="font-extrabold text-[#0D9488] dark:text-[#6BD8CB]">
                  {govEstimate.count.toLocaleString('en-US')} بلاطة (~{govEstimate.mb} MB)
                </span>
              </div>

              <button
                type="button"
                disabled
                onClick={() => onDownloadGovernorate(selectedGovId)}
                className="w-full py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-[#008378] disabled:opacity-45 text-white font-display font-bold text-xs shadow-sm flex items-center justify-center gap-2 transition-colors"
              >
                <CloudDownload className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isOnline
                    ? 'التنزيل متوقف مؤقتاً'
                    : 'التنزيل متوقف مؤقتاً'}
                </span>
              </button>
            </>
          )}
        </div>

        {/* Live Download Progress Bar */}
        {downloadProgress && (
          <div
            data-testid="offline-download-progress"
            className="p-4 rounded-2xl bg-[#0F172A] text-white border border-slate-700 flex flex-col gap-2.5"
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-display font-bold truncate">
                جاري تنزيل: {downloadProgress.packName}
              </span>
              <span className="font-extrabold text-[#6BD8CB] tabular-nums shrink-0">
                {downloadProgress.percent}%
              </span>
            </div>

            <progress
              value={downloadProgress.percent}
              max={100}
              aria-label={`تقدم التنزيل ${downloadProgress.percent}%`}
              className="darb-offline-progress w-full h-2.5 rounded-full overflow-hidden"
            />

            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300 tabular-nums">
              <span>
                {downloadProgress.completed.toLocaleString('en-US')} /{' '}
                {downloadProgress.total.toLocaleString('en-US')} بلاطة ·{' '}
                {downloadProgress.downloadedMB} MB
              </span>
              <button
                type="button"
                onClick={onCancelDownload}
                className="px-3 py-1 rounded-full bg-[#EF4444] hover:bg-rose-600 text-white font-bold text-[11px] transition-colors"
              >
                إلغاء التنزيل
              </button>
            </div>
          </div>
        )}

        {/* Saved Offline Packs List */}
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
              المناطق والمسارات المحفوظة ({savedPacks.length})
            </h3>
          </div>

          {savedPacks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3 text-center rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
              لم تقم بتنزيل أي خرائط بعد. اختر مساراً أو منطقة أو محافظة لحفظها للعمل بدون إنترنت.
            </p>
          ) : (
            <div className="flex flex-col gap-2 max-h-56 overflow-y-auto">
              {savedPacks.map((pack) => {
                const badge = PACK_TYPE_BADGES[pack.type];
                const dateLabel = new Date(pack.createdAt).toLocaleDateString('ar-IQ', {
                  month: 'short',
                  day: 'numeric',
                });
                return (
                  <div
                    key={pack.id}
                    className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#0D9488] shrink-0" aria-hidden="true" />
                        <span className="font-display font-bold text-xs text-slate-900 dark:text-white truncate">
                          {pack.name}
                        </span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${badge.style}`}>
                          {badge.label}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums mt-1">
                        {pack.sizeMB} MB · {pack.tileCount.toLocaleString('en-US')} بلاطة · {dateLabel}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onViewPackOnMap(pack)}
                        aria-label={`عرض ${pack.name} على الخريطة`}
                        className="px-2.5 py-1.5 rounded-xl bg-[#0D9488] hover:bg-[#008378] text-white text-[11px] font-bold transition-colors"
                      >
                        عرض على الخريطة
                      </button>
                      <button
                        type="button"
                        disabled={isDownloading}
                        onClick={() => onDeletePack(pack.id)}
                        aria-label={`حذف ${pack.name}`}
                        className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600 hover:border-rose-300 dark:hover:border-rose-800 disabled:opacity-45 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
