import React, { useState } from 'react';
import {
  Camera,
  CarFront,
  Construction,
  ShieldAlert,
  TrafficCone,
  Verified,
  Waves,
  X,
} from 'lucide-react';
import type { RoadAlertType } from '../types/darb';

interface ReportAlertModalProps {
  isOpen: boolean;
  hasGPS: boolean;
  isOnline: boolean;
  queuedCount: number;
  onClose: () => void;
  onSubmitReport: (type: RoadAlertType, useGPS: boolean) => void;
}

const ALERT_OPTIONS: Array<{
  type: RoadAlertType;
  title: string;
  subtitle: string;
  iconBg: string;
  iconColor: string;
  hoverBg: string;
  icon: React.ReactNode;
}> = [
  {
    type: 'traffic',
    title: 'ازدحام شديد',
    subtitle: 'توقف أو بطء سير',
    iconBg: 'bg-amber-100 dark:bg-amber-950/70',
    iconColor: 'text-[#F59E0B]',
    hoverBg: 'hover:bg-amber-50 dark:hover:bg-amber-950/40',
    icon: <TrafficCone className="w-7 h-7" aria-hidden="true" />,
  },
  {
    type: 'checkpoint',
    title: 'سيطرة / تفتيش',
    subtitle: 'نقطة تفتيش أمنية',
    iconBg: 'bg-slate-200 dark:bg-slate-800',
    iconColor: 'text-[#0F172A] dark:text-slate-100',
    hoverBg: 'hover:bg-slate-100 dark:hover:bg-slate-800/70',
    icon: <ShieldAlert className="w-7 h-7" aria-hidden="true" />,
  },
  {
    type: 'speed_camera',
    title: 'كاميرا رادار',
    subtitle: 'رادار سرعة أو مراقبة',
    iconBg: 'bg-rose-100 dark:bg-rose-950/70',
    iconColor: 'text-[#EF4444]',
    hoverBg: 'hover:bg-rose-50 dark:hover:bg-rose-950/40',
    icon: <Camera className="w-7 h-7" aria-hidden="true" />,
  },
  {
    type: 'speed_bump',
    title: 'مطب غير مرئي',
    subtitle: 'مطب مفاجئ أو عالٍ',
    iconBg: 'bg-amber-100 dark:bg-amber-950/70',
    iconColor: 'text-amber-700 dark:text-amber-400',
    hoverBg: 'hover:bg-amber-50 dark:hover:bg-amber-950/40',
    icon: <Waves className="w-7 h-7" aria-hidden="true" />,
  },
  {
    type: 'roadwork',
    title: 'حفريات / عمل طريق',
    subtitle: 'أعمال صيانة أو تحويل',
    iconBg: 'bg-orange-100 dark:bg-orange-950/70',
    iconColor: 'text-orange-600 dark:text-orange-400',
    hoverBg: 'hover:bg-orange-50 dark:hover:bg-orange-950/40',
    icon: <Construction className="w-7 h-7" aria-hidden="true" />,
  },
  {
    type: 'accident',
    title: 'حادث',
    subtitle: 'حادث مروري طارئ',
    iconBg: 'bg-rose-100 dark:bg-rose-950/70',
    iconColor: 'text-[#EF4444]',
    hoverBg: 'hover:bg-rose-50 dark:hover:bg-rose-950/40',
    icon: <CarFront className="w-7 h-7" aria-hidden="true" />,
  },
];

export const ReportAlertModal: React.FC<ReportAlertModalProps> = ({
  isOpen,
  hasGPS,
  isOnline,
  queuedCount,
  onClose,
  onSubmitReport,
}) => {
  const [useGPS, setUseGPS] = useState(hasGPS);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-[#0F172A]/60 backdrop-blur-[2px] p-0 lg:p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-modal-title"
        className="w-full lg:max-w-md rounded-t-3xl lg:rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl px-5 pt-3 pb-7 border-t lg:border border-slate-200 dark:border-slate-700 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto lg:hidden" />

        <header className="flex items-center justify-between gap-2">
          <div>
            <h2 id="report-modal-title" className="font-display font-bold text-lg text-slate-900 dark:text-white">
              أبلغ عن حالة الطريق
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              اختر نوع الحالة لمساعدة السائقين في العراق
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق نافذة الإبلاغ"
            className="w-10 h-10 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Location Target Toggle */}
        <div className="flex items-center gap-1.5 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
          <button
            type="button"
            disabled={!hasGPS}
            onClick={() => setUseGPS(true)}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors disabled:opacity-45 ${
              useGPS && hasGPS
                ? 'bg-white dark:bg-slate-900 text-[#0D9488] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            موقعي الحالي (GPS)
          </button>
          <button
            type="button"
            onClick={() => setUseGPS(false)}
            className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-colors ${
              !useGPS || !hasGPS
                ? 'bg-white dark:bg-slate-900 text-[#0D9488] shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            مركز الخريطة الحالي
          </button>
        </div>

        {/* 2x3 Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          {ALERT_OPTIONS.map((opt) => (
            <button
              key={opt.type}
              type="button"
              onClick={() => onSubmitReport(opt.type, useGPS && hasGPS)}
              className={`p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 ${opt.hoverBg} border border-slate-200 dark:border-slate-700 flex flex-col items-center justify-center text-center gap-2 transition-colors`}
            >
              <div
                className={`w-12 h-12 rounded-full ${opt.iconBg} ${opt.iconColor} flex items-center justify-center`}
              >
                {opt.icon}
              </div>
              <div>
                <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  {opt.title}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {opt.subtitle}
                </div>
              </div>
            </button>
          ))}
        </div>

        {(!isOnline || queuedCount > 0) && (
          <div
            data-testid="modal-offline-queue-badge"
            className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-xs font-bold text-center"
          >
            محفوظ محلياً • سيُرسل عند عودة الاتصال{queuedCount > 0 ? ` (${queuedCount})` : ''}
          </div>
        )}

        <div className="flex items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <Verified className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
          <span>يتم حفظ البلاغ وتنبيه السائقين صوتياً ضمن نطاق 300 متر</span>
        </div>
      </section>
    </div>
  );
};
