import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Link2,
  Loader2,
  MapPin,
  Navigation,
  X,
} from 'lucide-react';
import { reverseGeocodeIraq } from '../services/geoApi';
import type { PlaceResult } from '../types/darb';
import { parseExternalPlaceInput } from '../utils/placeParser';

interface ImportPlaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRouteToPlace: (place: PlaceResult) => void;
  onSaveFavoritePlace: (place: PlaceResult) => void;
  onPreviewPlace: (place: PlaceResult) => void;
}

export const ImportPlaceModal: React.FC<ImportPlaceModalProps> = ({
  isOpen,
  onClose,
  onRouteToPlace,
  onSaveFavoritePlace,
  onPreviewPlace,
}) => {
  const [rawInput, setRawInput] = useState('');
  const [customName, setCustomName] = useState('');
  const [resolvedSubtitle, setResolvedSubtitle] = useState('');
  const [isResolvingName, setIsResolvingName] = useState(false);

  const parsed = useMemo(() => parseExternalPlaceInput(rawInput), [rawInput]);

  useEffect(() => {
    if (!isOpen) {
      setRawInput('');
      setCustomName('');
      setResolvedSubtitle('');
      setIsResolvingName(false);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    if (!parsed || !parsed.insideIraq) {
      setResolvedSubtitle('');
      return;
    }

    const parsedLat = parsed.lat;
    const parsedLng = parsed.lng;
    const parsedLabel = parsed.label;

    if (parsedLabel) {
      setCustomName((curr) => curr || parsedLabel);
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setResolvedSubtitle(`${parsedLat.toFixed(5)}, ${parsedLng.toFixed(5)}`);
      return;
    }

    let cancelled = false;
    setIsResolvingName(true);
    reverseGeocodeIraq(parsedLat, parsedLng)
      .then((rev) => {
        if (cancelled) return;
        setResolvedSubtitle(`${rev.name} (${rev.subtitle})`);
        setCustomName((curr) => curr.trim() || parsedLabel || rev.name);
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedSubtitle(`${parsedLat.toFixed(5)}, ${parsedLng.toFixed(5)}`);
        }
      })
      .finally(() => {
        if (!cancelled) setIsResolvingName(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, parsed]);

  if (!isOpen) return null;

  const buildPlaceResult = (): PlaceResult | null => {
    if (!parsed || !parsed.insideIraq) return null;
    const label =
      customName.trim() ||
      parsed.label ||
      (parsed.provider === 'waze'
        ? 'موقع مستورد من Waze'
        : parsed.provider === 'google_maps'
          ? 'موقع مستورد من Google Maps'
          : 'موقع مستورد بالإحداثيات');
    return {
      id: `imported-${Date.now()}`,
      name: label,
      subtitle:
        resolvedSubtitle || `${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}`,
      lat: parsed.lat,
      lng: parsed.lng,
      source: 'pin',
    };
  };

  const hasText = rawInput.trim().length > 0;
  const providerLabel =
    parsed?.provider === 'waze'
      ? 'تم التعرف على رابط Waze'
      : parsed?.provider === 'google_maps'
        ? 'تم التعرف على رابط Google Maps'
        : 'تم التعرف على إحداثيات GPS';

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-[#0F172A]/65 backdrop-blur-[2px] p-0 lg:p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-place-title"
        className="w-full lg:max-w-md rounded-t-3xl lg:rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl px-5 pt-3 pb-7 border-t lg:border border-slate-200 dark:border-slate-700 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto lg:hidden" />

        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#0D9488]/15 text-[#0D9488] flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="import-place-title"
                className="font-display font-bold text-base text-slate-900 dark:text-white leading-tight"
              >
                استيراد من Google Maps / Waze
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                الصق رابط الموقع أو الإحداثيات داخل العراق
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة استيراد الموقع"
            className="w-10 h-10 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="flex flex-col gap-2">
          <label
            htmlFor="import-place-url-input"
            className="text-xs font-bold text-slate-700 dark:text-slate-200"
          >
            رابط الخرائط أو الإحداثيات (lat, lng)
          </label>
          <textarea
            id="import-place-url-input"
            rows={3}
            dir="ltr"
            value={rawInput}
            onChange={(e) => setRawInput(e.target.value)}
            placeholder="https://maps.google.com/?q=33.3152,44.3661 أو 33.3152, 44.3661"
            aria-label="أدخل رابط Google Maps أو Waze أو الإحداثيات"
            className="w-full px-3.5 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
          />
        </div>

        {/* Validation / Preview Card */}
        {hasText && !parsed && (
          <div
            role="alert"
            className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              تعذر استخراج إحداثيات صالحة. تأكد من لصق رابط يحتوي على إحداثيات مثل @33.3152,44.3661 أو ll= أو قُم بلصق خط العرض والطول مباشرة.
            </span>
          </div>
        )}

        {parsed && !parsed.insideIraq && (
          <div
            role="alert"
            className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              الإحداثيات ({parsed.lat.toFixed(4)}, {parsed.lng.toFixed(4)}) تقع خارج حدود العراق. تطبيق دَرْب مخصص للملاحة داخل العراق فقط.
            </span>
          </div>
        )}

        {parsed && parsed.insideIraq && (
          <div
            data-testid="imported-place-preview"
            className="p-3.5 rounded-2xl bg-teal-50/80 dark:bg-teal-950/35 border border-teal-200 dark:border-teal-800 flex flex-col gap-3"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-full bg-[#0D9488] text-white flex items-center justify-center shrink-0">
                {isResolvingName ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-bold text-[#0D9488] dark:text-[#6BD8CB]">
                  {providerLabel}
                </div>
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                  {resolvedSubtitle || `${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}`}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {parsed.lat.toFixed(5)}, {parsed.lng.toFixed(5)}
                </div>
              </div>
            </div>

            <div>
              <label
                htmlFor="import-place-label-input"
                className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
              >
                اسم مخصص للمكان (اختياري)
              </label>
              <input
                id="import-place-label-input"
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="مثلاً: منزل صديقي / مستشفى الكندي"
                aria-label="اسم مخصص للمكان المستورد"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:border-[#0D9488]"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  const place = buildPlaceResult();
                  if (place) onRouteToPlace(place);
                }}
                className="col-span-2 py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-[#008378] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
              >
                <Navigation className="w-4 h-4" aria-hidden="true" />
                <span>توجيه المسار الآن</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const place = buildPlaceResult();
                  if (place) onSaveFavoritePlace(place);
                }}
                className="py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <Bookmark className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                <span>حفظ بالمفضلة</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  const place = buildPlaceResult();
                  if (place) onPreviewPlace(place);
                }}
                className="py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <MapPin className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
                <span>معاينة على الخريطة</span>
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
