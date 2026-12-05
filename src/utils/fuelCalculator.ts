import type { FuelPreferences, IraqiFuelType } from '../types/darb';

export interface FuelOptionMeta {
  id: IraqiFuelType;
  label: string;
  pricePerLiterIQD: number;
}

export const IRAQI_FUEL_OPTIONS: FuelOptionMeta[] = [
  { id: 'regular', label: 'بنزين عادي', pricePerLiterIQD: 450 },
  { id: 'improved', label: 'محسن', pricePerLiterIQD: 850 },
  { id: 'super', label: 'سوبر', pricePerLiterIQD: 1250 },
  { id: 'diesel', label: 'كاز', pricePerLiterIQD: 400 },
];

export const DEFAULT_FUEL_PREFERENCES: FuelPreferences = {
  fuelType: 'regular',
  consumptionLPer100Km: 10,
};

export function getFuelPricePerLiter(fuelType: IraqiFuelType): number {
  return (
    IRAQI_FUEL_OPTIONS.find((opt) => opt.id === fuelType)?.pricePerLiterIQD ?? 450
  );
}

export function calculateTripFuelCost(
  distanceMeters: number,
  consumptionLPer100Km: number,
  fuelType: IraqiFuelType
): { liters: number; costIQD: number; pricePerLiterIQD: number } {
  const safeMeters = Number.isFinite(distanceMeters) && distanceMeters > 0 ? distanceMeters : 0;
  const safeConsumption =
    Number.isFinite(consumptionLPer100Km) && consumptionLPer100Km > 0
      ? Math.min(50, Math.max(1, consumptionLPer100Km))
      : 10;

  const pricePerLiterIQD = getFuelPricePerLiter(fuelType);
  const km = safeMeters / 1000;
  const liters = (km * safeConsumption) / 100;
  const costIQD = Math.round(liters * pricePerLiterIQD);

  return {
    liters: Number(liters.toFixed(2)),
    costIQD,
    pricePerLiterIQD,
  };
}

export function formatIQDCurrency(amount: number): string {
  return `${Math.max(0, Math.round(amount)).toLocaleString('en-US')} د.ع`;
}
