import React from 'react';
import { Fuel, Minus, Plus } from 'lucide-react';
import type { FuelPreferences, IraqiFuelType } from '../types/darb';
import {
  IRAQI_FUEL_OPTIONS,
  calculateTripFuelCost,
  formatIQDCurrency,
} from '../utils/fuelCalculator';

interface FuelCostWidgetProps {
  distanceMeters: number;
  preferences: FuelPreferences;
  onChangePreferences: (next: FuelPreferences) => void;
}

export const FuelCostWidget: React.FC<FuelCostWidgetProps> = ({
  distanceMeters,
  preferences,
  onChangePreferences,
}) => {
  const { liters, costIQD } = calculateTripFuelCost(
    distanceMeters,
    preferences.consumptionLPer100Km,
    preferences.fuelType
  );

  const handleFuelSelect = (fuelType: IraqiFuelType) => {
    onChangePreferences({ ...preferences, fuelType });
  };

  const adjustConsumption = (delta: number) => {
    const nextVal = Math.min(35, Math.max(3, Number((preferences.consumptionLPer100Km + delta).toFixed(1))));
    onChangePreferences({ ...preferences, consumptionLPer100Km: nextVal });
  };

  return (
    <div
      aria-label="حاسبة كلفة الوقود بالدينار العراقي"
      className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/75 border border-slate-200 dark:border-slate-700 flex flex-col gap-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Fuel className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
          <span className="font-display font-bold text-xs text-slate-800 dark:text-slate-100">
            كلفة الوقود التقديرية
          </span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span
            data-testid="fuel-cost-total"
            className="font-display font-extrabold text-sm text-[#0D9488] dark:text-[#6BD8CB] tabular-nums"
          >
            {formatIQDCurrency(costIQD)}
          </span>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            ({liters} لتر)
          </span>
        </div>
      </div>

      {/* Fuel Type Switcher */}
      <div className="grid grid-cols-4 gap-1" role="radiogroup" aria-label="نوع الوقود">
        {IRAQI_FUEL_OPTIONS.map((opt) => {
          const active = preferences.fuelType === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleFuelSelect(opt.id)}
              className={`py-1.5 px-1 rounded-xl text-center transition-colors border ${
                active
                  ? 'bg-[#0D9488] text-white border-[#0D9488]'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#0D9488]/60'
              }`}
            >
              <div className="text-[11px] font-bold leading-tight whitespace-nowrap">
                {opt.label}
              </div>
              <div className="text-[10px] opacity-85 tabular-nums">
                {opt.pricePerLiterIQD} د.ع
              </div>
            </button>
          );
        })}
      </div>

      {/* Vehicle Consumption Control */}
      <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300 pt-0.5">
        <label htmlFor="fuel-consumption-input" className="font-medium">
          صرفية المركبة (لتر / 100 كم):
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => adjustConsumption(-1)}
            aria-label="تقليل صرفية الوقود"
            className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <input
            id="fuel-consumption-input"
            type="number"
            min={3}
            max={35}
            step={0.5}
            value={preferences.consumptionLPer100Km}
            onChange={(e) => {
              const parsed = Number.parseFloat(e.target.value);
              if (!Number.isNaN(parsed) && parsed >= 1 && parsed <= 50) {
                onChangePreferences({ ...preferences, consumptionLPer100Km: parsed });
              }
            }}
            className="w-14 text-center py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold tabular-nums text-slate-900 dark:text-white"
          />
          <button
            type="button"
            onClick={() => adjustConsumption(1)}
            aria-label="زيادة صرفية الوقود"
            className="w-7 h-7 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
