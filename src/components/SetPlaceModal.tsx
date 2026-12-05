import React, { useEffect, useState } from 'react';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { searchIraqPlaces } from '../services/geoApi';
import type { LatLng, PlaceResult, SavedPlaceSlot } from '../types/darb';

interface SetPlaceModalProps {
  slot: SavedPlaceSlot | null;
  mapCenter: LatLng;
  onClose: () => void;
  onSave: (slot: SavedPlaceSlot, name: string, subtitle: string, lat: number, lng: number) => void;
}

export const SetPlaceModal: React.FC<SetPlaceModalProps> = ({
  slot,
  mapCenter,
  onClose,
  onSave,
}) => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!slot || query.trim().length < 2) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchIraqPlaces(query, ctrl.signal);
        setResults(res.results);
      } catch {
        // Ignore abort
      } finally {
        setLoading(false);
      }
    }, 350);

    return () => {
      ctrl.abort();
      window.clearTimeout(timer);
    };
  }, [query, slot]);

  if (!slot) return null;

  const title = slot === 'home' ? 'تحديد موقع المنزل' : slot === 'work' ? 'تحديد موقع العمل' : 'إضافة موقع محفوظ';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 backdrop-blur-[2px] p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="set-place-title"
        className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl border border-slate-200 dark:border-slate-700 p-5 flex flex-col gap-4"
      >
        <div className="flex items-center justify-between">
          <h2 id="set-place-title" className="font-display font-bold text-base">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
          <Search className="w-4 h-4 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن المنطقة أو الشارع في العراق..."
            className="flex-1 bg-transparent border-0 focus:outline-none text-sm"
          />
          {loading && <Loader2 className="w-4 h-4 animate-spin text-[#0D9488]" />}
        </div>

        {results.length > 0 && (
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
            {results.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  const defaultLabel = slot === 'home' ? 'المنزل' : slot === 'work' ? 'العمل' : r.name;
                  onSave(slot, defaultLabel, `${r.name}، ${r.subtitle}`, r.lat, r.lng);
                }}
                className="w-full p-3 text-right flex items-center gap-2.5 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <MapPin className="w-4 h-4 text-[#0D9488] shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{r.name}</div>
                  <div className="text-[11px] text-slate-500 truncate">{r.subtitle}</div>
                </div>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => {
            const label = slot === 'home' ? 'المنزل' : slot === 'work' ? 'العمل' : 'موقع محفوظ';
            onSave(
              slot,
              label,
              `${mapCenter.lat.toFixed(4)}, ${mapCenter.lng.toFixed(4)}`,
              mapCenter.lat,
              mapCenter.lng
            );
          }}
          className="w-full py-2.5 px-4 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold text-[#0D9488]"
        >
          استخدام مركز الخريطة الحالي
        </button>
      </div>
    </div>
  );
};
