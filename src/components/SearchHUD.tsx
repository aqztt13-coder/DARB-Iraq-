import React, { useEffect, useRef, useState } from 'react';
import {
  Car,
  ChevronDown,
  Fuel,
  History,
  Hospital,
  Link2,
  Loader2,
  MapPin,
  MoreHorizontal,
  Navigation2,
  Search,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import { IRAQ_GOVERNORATES } from '../data/iraqPlaces';
import type { POICategory, PlaceResult } from '../types/darb';
import { PWAInstallButton } from './PWAInstallBanner';

interface SearchHUDProps {
  query: string;
  onQueryChange: (val: string) => void;
  onSubmitSearch: () => void;
  results: PlaceResult[];
  recentPlaces: PlaceResult[];
  isSearching: boolean;
  searchError: string | null;
  activePOI: POICategory | null;
  isLoadingPOI: boolean;
  onSelectPlace: (place: PlaceResult) => void;
  onSelectRecentPlace: (place: PlaceResult) => void;
  onSelectGovernorate: (gov: (typeof IRAQ_GOVERNORATES)[number]) => void;
  onTogglePOI: (category: POICategory) => void;
  onOpenImportPlace: () => void;
  onClearSearch: () => void;
}

const POI_CHIPS: Array<{
  id: POICategory;
  label: string;
  icon: React.ReactNode;
  activeColor: string;
}> = [
  {
    id: 'fuel',
    label: 'محطات وقود',
    icon: <Fuel className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />,
    activeColor: 'bg-[#0D9488] text-white border-[#0D9488]',
  },
  {
    id: 'hospital',
    label: 'مستشفيات',
    icon: <Hospital className="w-4 h-4 text-[#EF4444]" aria-hidden="true" />,
    activeColor: 'bg-[#EF4444] text-white border-[#EF4444]',
  },
  {
    id: 'restaurant',
    label: 'مطاعم',
    icon: <Utensils className="w-4 h-4 text-[#F59E0B]" aria-hidden="true" />,
    activeColor: 'bg-[#F59E0B] text-[#0F172A] border-[#F59E0B]',
  },
  {
    id: 'mosque',
    label: 'مساجد',
    icon: <Sparkles className="w-4 h-4 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />,
    activeColor: 'bg-emerald-700 text-white border-emerald-700',
  },
  {
    id: 'parking',
    label: 'مواقف',
    icon: <Car className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />,
    activeColor: 'bg-[#2563EB] text-white border-[#2563EB]',
  },
];

export const SearchHUD: React.FC<SearchHUDProps> = ({
  query,
  onQueryChange,
  onSubmitSearch,
  results,
  recentPlaces,
  isSearching,
  searchError,
  activePOI,
  isLoadingPOI,
  onSelectPlace,
  onSelectRecentPlace,
  onSelectGovernorate,
  onTogglePOI,
  onOpenImportPlace,
  onClearSearch,
}) => {
  const [isFocused, setIsFocused] = useState(false);
  const [showGovernorates, setShowGovernorates] = useState(false);
  const [showPOIFilters, setShowPOIFilters] = useState(false);
  const [showRecentPlaces, setShowRecentPlaces] = useState(false);
  const [showSearchTools, setShowSearchTools] = useState(false);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setIsFocused(false);
        setShowGovernorates(false);
        setShowSearchTools(false);
        setShowRecentPlaces(false);
        setShowPOIFilters(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const showDropdown = isFocused && query.trim().length > 0;

  return (
    <header
      ref={wrapperRef}
      className="fixed top-4 right-4 left-4 lg:left-auto lg:w-[420px] z-30 flex flex-col gap-2.5 pointer-events-none"
    >
      {/* Floating Search Bar */}
      <div className="pointer-events-auto relative">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitSearch();
            setIsFocused(true);
          }}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-full bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-slate-900 dark:text-slate-100 shadow-lg border border-slate-200 dark:border-slate-700"
        >
          {/* Brand Logo Badge */}
          <div className="flex items-center gap-1.5 pl-1 shrink-0">
            <div className="w-8 h-8 rounded-full bg-[#0F172A] dark:bg-[#0D9488] text-white flex items-center justify-center">
              <Navigation2 className="w-4 h-4 text-[#0D9488] dark:text-white" aria-hidden="true" />
            </div>
            <span className="font-display font-extrabold text-sm tracking-tight text-[#0F172A] dark:text-white hidden sm:inline">
              دَرْب
            </span>
          </div>

          <div className="flex-1 min-w-0 flex items-center gap-1.5">
            <Search className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
            <label htmlFor="iraq-search-input" className="sr-only">
              ابحث في العراق
            </label>
            <input
              id="iraq-search-input"
              type="search"
              value={query}
              onFocus={() => {
                setIsFocused(true);
                setShowGovernorates(false);
                setShowSearchTools(false);
              }}
              onChange={(e) => onQueryChange(e.target.value)}
              placeholder="إلى أين؟ ابحث في العراق..."
              aria-label="إلى أين؟ ابحث في العراق"
              autoComplete="off"
              className="w-full min-w-0 bg-transparent border-0 focus:outline-none focus:ring-0 py-1 text-sm font-medium text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500"
            />
          </div>

          <button
            type="submit"
            aria-label="بحث عن المكان"
            title="بحث"
            disabled={!query.trim() || isSearching}
            className="w-8 h-8 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0D9488] dark:text-[#6BD8CB] disabled:opacity-40 flex items-center justify-center shrink-0"
          >
            {isSearching ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
          </button>

          {query.trim().length > 0 && !isSearching && (
            <button
              type="button"
              onClick={() => {
                onClearSearch();
                setIsFocused(false);
              }}
              aria-label="مسح البحث"
              className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          {/* Secondary actions are grouped to keep the search bar uncluttered */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => {
                setShowSearchTools((value) => !value);
                setShowGovernorates(false);
              }}
              aria-label="أدوات البحث الإضافية"
              aria-expanded={showSearchTools}
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-200 flex items-center justify-center"
            >
              <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
            </button>
            {showSearchTools && (
              <div className="absolute top-full left-0 mt-2 min-w-[190px] p-2 rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 flex flex-col gap-1 z-50">
                <button
                  type="button"
                  onClick={() => {
                    setShowSearchTools(false);
                    setIsFocused(false);
                    onOpenImportPlace();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl text-right text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  استيراد رابط Google Maps / Waze
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowSearchTools(false);
                    setShowGovernorates((value) => !value);
                    setIsFocused(false);
                  }}
                  aria-expanded={showGovernorates}
                  className="w-full px-3 py-2.5 rounded-xl text-right text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  اختيار محافظة عراقية
                </button>
                <div className="px-2 py-1">
                  <PWAInstallButton />
                </div>
              </div>
            )}
          </div>
        </form>

        {/* Autocomplete Results Dropdown */}
        {showDropdown && (
          <div
            role="listbox"
            aria-label="نتائج البحث في العراق"
            className="mt-2 rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden max-h-72 overflow-y-auto"
          >
            {isSearching && results.length === 0 && (
              <div className="p-4 flex items-center gap-2.5 text-sm text-slate-500 dark:text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-[#0D9488]" />
                <span>جاري البحث في خرائط العراق...</span>
              </div>
            )}

            {!isSearching && searchError && results.length === 0 && (
              <div className="p-4 text-sm text-rose-600 dark:text-rose-400">{searchError}</div>
            )}

            {!isSearching && !searchError && results.length === 0 && (
              <div className="p-4 text-sm text-slate-500 dark:text-slate-400">
                لا توجد نتائج محلية. اضغط زر البحث للبحث في الخرائط.
              </div>
            )}

            {results.map((item) => (
              <button
                key={item.id}
                type="button"
                role="option"
                onClick={() => {
                  onSelectPlace(item);
                  setIsFocused(false);
                }}
                className="w-full px-4 py-3 text-right flex items-start gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/80 border-b border-slate-100 dark:border-slate-800 last:border-b-0 transition-colors"
              >
                <div className="w-9 h-9 rounded-full bg-teal-50 dark:bg-teal-950/60 text-[#0D9488] flex items-center justify-center shrink-0 mt-0.5">
                  <MapPin className="w-4 h-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-sm text-slate-900 dark:text-slate-100 truncate">
                    {item.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {item.subtitle}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}

        {/* 18 Iraqi Governorates Picker */}
        {showGovernorates && (
          <div
            role="region"
            aria-label="محافظات العراق الـ 18"
            className="mt-2 rounded-2xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-700 p-3 max-h-72 overflow-y-auto"
          >
            <div className="flex items-center justify-between mb-2 px-1">
              <h2 className="font-display font-bold text-xs text-slate-500 dark:text-slate-400">
                الانتقال السريع إلى محافظات العراق (18)
              </h2>
              <button
                type="button"
                onClick={() => setShowGovernorates(false)}
                aria-label="إغلاق قائمة المحافظات"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {IRAQ_GOVERNORATES.map((gov) => (
                <button
                  key={gov.id}
                  type="button"
                  onClick={() => {
                    onSelectGovernorate(gov);
                    setShowGovernorates(false);
                  }}
                  className="px-2.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-[#0D9488] hover:text-white dark:hover:bg-[#0D9488] text-slate-800 dark:text-slate-100 text-xs font-bold text-right truncate transition-colors"
                >
                  {gov.nameAr}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Recent destinations are available on demand without occupying the map by default */}
      {!showDropdown && !showGovernorates && recentPlaces.length > 0 && (
        <div className="pointer-events-auto flex flex-col items-start gap-2">
          <button
            type="button"
            aria-expanded={showRecentPlaces}
            onClick={() => setShowRecentPlaces((value) => !value)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-md text-xs font-bold"
          >
            <History className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
            <span>الوجهات الأخيرة</span>
            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showRecentPlaces ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
          {showRecentPlaces && (
            <div
              className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-[92vw] py-0.5"
              role="region"
              aria-label="الوجهات الأخيرة للوصول السريع"
              data-testid="search-recent-destinations"
            >
              {recentPlaces.slice(0, 4).map((recent) => (
                <button
                  key={`quick-${recent.id}`}
                  type="button"
                  onClick={() => onSelectRecentPlace(recent)}
                  aria-label={`التوجيه السريع إلى ${recent.name}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 hover:border-[#0D9488] text-xs font-bold whitespace-nowrap shrink-0 shadow-sm transition-colors"
                >
                  <History className="w-3.5 h-3.5 text-[#0D9488] shrink-0" aria-hidden="true" />
                  <span className="truncate max-w-[140px]">{recent.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* POI filters stay collapsed so the map remains visible */}
      <div className="pointer-events-auto flex flex-col items-start gap-2">
        <button
          type="button"
          aria-expanded={showPOIFilters}
          onClick={() => setShowPOIFilters((value) => !value)}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-full bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 shadow-md text-xs font-bold"
        >
          <span>الأماكن والخدمات</span>
          {activePOI && <span className="w-2 h-2 rounded-full bg-[#0D9488]" aria-label="فلتر نشط" />}
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showPOIFilters ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
        {showPOIFilters && (
          <div
            className="flex items-center gap-2 overflow-x-auto no-scrollbar max-w-[92vw] lg:max-w-[700px] py-0.5"
            role="region"
            aria-label="فلاتر الأماكن القريبة"
          >
            {POI_CHIPS.map((chip) => {
              const isActive = activePOI === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onTogglePOI(chip.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-bold whitespace-nowrap shrink-0 shadow-md border transition-colors min-h-[38px] ${
                    isActive
                      ? chip.activeColor
                      : 'bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {isActive && isLoadingPOI ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <span className={isActive ? '[&>svg]:text-current' : ''}>{chip.icon}</span>
                  )}
                  <span>{chip.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
};
