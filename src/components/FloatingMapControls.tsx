import React, { useState } from 'react';
import {
  AlertTriangle,
  Car,
  CloudDownload,
  Compass,
  Crosshair,
  Layers,
  Minus,
  Moon,
  MoreHorizontal,
  Plus,
  Satellite,
  Sun,
} from 'lucide-react';
import type { MapLayerMode } from '../types/darb';

interface FloatingMapControlsProps {
  layerMode: MapLayerMode;
  isNavigating: boolean;
  hasParkedCar: boolean;
  offlinePacksCount: number;
  onChangeLayer: (mode: MapLayerMode) => void;
  onMyLocation: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onRecenter: () => void;
  onOpenOfflineMaps: () => void;
  onParkCar: () => void;
  onOpenReport: () => void;
}

export const FloatingMapControls: React.FC<FloatingMapControlsProps> = ({
  layerMode,
  isNavigating,
  hasParkedCar,
  offlinePacksCount,
  onChangeLayer,
  onMyLocation,
  onZoomIn,
  onZoomOut,
  onRecenter,
  onOpenOfflineMaps,
  onParkCar,
  onOpenReport,
}) => {
  const [showLayerMenu, setShowLayerMenu] = useState(false);
  const [showMoreControls, setShowMoreControls] = useState(false);

  const layerOptions: Array<{ id: MapLayerMode; label: string; icon: React.ReactNode }> = [
    { id: 'standard', label: 'عادي', icon: <Sun className="w-4 h-4" aria-hidden="true" /> },
    { id: 'satellite', label: 'قمر صناعي', icon: <Satellite className="w-4 h-4" aria-hidden="true" /> },
    { id: 'night', label: 'ليلي', icon: <Moon className="w-4 h-4" aria-hidden="true" /> },
  ];

  return (
    <div
      className={`fixed left-3 sm:left-4 z-20 flex flex-col items-start gap-1 sm:gap-2 transition-all duration-200 ${
        isNavigating ? 'top-[274px] lg:top-6' : 'top-[152px] lg:top-6'
      }`}
    >
      {/* Layer switcher */}
      <div className="relative">
        <button
          type="button"
          onClick={() => setShowLayerMenu((v) => !v)}
          aria-label="تبديل نمط الخريطة"
          aria-expanded={showLayerMenu}
          className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/95 dark:bg-slate-900/95 text-slate-800 dark:text-slate-100 shadow-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
        >
          <Layers className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
        </button>

        {showLayerMenu && (
          <div
            role="menu"
            aria-label="أنماط الخريطة"
            className="absolute left-12 sm:left-13 top-0 min-w-[152px] rounded-2xl bg-white dark:bg-slate-900 shadow-xl border border-slate-200 dark:border-slate-700 p-1.5 flex flex-col gap-1"
          >
            {layerOptions.map((opt) => {
              const active = layerMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={active}
                  onClick={() => {
                    onChangeLayer(opt.id);
                    setShowLayerMenu(false);
                  }}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#0D9488] text-white'
                      : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.icon}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* My Location */}
      <button
        type="button"
        onClick={onMyLocation}
        aria-label="موقعي الحالي"
        className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/95 dark:bg-slate-900/95 text-[#0D9488] dark:text-[#6BD8CB] shadow-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
      >
        <Crosshair className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
      </button>

      {/* Compass / Recenter */}
      <button
        type="button"
        onClick={onRecenter}
        aria-label="إعادة التمركز"
        className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 shadow-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
      >
        <Compass className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
      </button>

      {/* Zoom +/- cluster */}
      <div className="flex flex-col rounded-full bg-white/95 dark:bg-slate-900/95 shadow-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
        <button
          type="button"
          onClick={onZoomIn}
          aria-label="تكبير الخريطة"
          className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 border-b border-slate-200 dark:border-slate-700 transition-colors"
        >
          <Plus className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="تصغير الخريطة"
          className="w-9 h-9 sm:w-11 sm:h-11 flex items-center justify-center text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <Minus className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
        </button>
      </div>

      {/* Secondary actions are grouped to keep the map clear */}
      <button
        type="button"
        onClick={() => setShowMoreControls((value) => !value)}
        aria-label="المزيد من أدوات الخريطة"
        aria-expanded={showMoreControls}
        className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 shadow-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
      >
        <MoreHorizontal className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
      </button>

      {showMoreControls && (
        <>
          {/* Offline Maps Manager */}
          <button
            type="button"
            onClick={onOpenOfflineMaps}
            aria-label="الخرائط أوفلاين"
            title="الخرائط أوفلاين"
            className="relative w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-white/95 dark:bg-slate-900/95 text-[#0F172A] dark:text-[#6BD8CB] shadow-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center"
          >
            <CloudDownload className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
            {offlinePacksCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#0D9488] text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums shadow">
                {offlinePacksCount}
              </span>
            )}
          </button>

          {/* Park Car */}
          <button
            type="button"
            onClick={onParkCar}
            aria-label="ركنت سيارتي"
            title="ركنت سيارتي"
            className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full shadow-lg border flex items-center justify-center transition-colors ${
              hasParkedCar
                ? 'bg-[#0F172A] text-[#6BD8CB] border-[#0D9488]'
                : 'bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            }`}
          >
            <Car className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </button>

          {/* Report Road Alert */}
          <button
            type="button"
            onClick={onOpenReport}
            aria-label="إبلاغ عن الطريق"
            title="إبلاغ عن الطريق"
            className="w-10 h-10 sm:w-12 sm:h-12 rounded-full bg-[#F59E0B] text-[#0F172A] shadow-xl flex items-center justify-center"
          >
            <AlertTriangle className="w-4 h-4 sm:w-5 sm:h-5" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
};

