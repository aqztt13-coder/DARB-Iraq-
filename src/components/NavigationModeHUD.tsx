import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bike,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Monitor,
  Moon,
  Navigation2,
  Route,
  Satellite,
  Settings,
  SlidersHorizontal,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  DrivingAvatarStyle,
  MapLayerMode,
  RoadAlert,
  RoadAlertType,
  RouteOption,
  RouteStep,
  SpeechSpeedPreset,
  VoicePreferences,
} from '../types/darb';
import {
  formatArrivalTimeAr,
  formatDistanceAr,
  formatDurationCompactAr,
} from '../utils/navigation';
import {
  getArabicVoiceStatus,
  subscribeVoicesReady,
  type ArabicVoiceStatus,
} from '../utils/voiceEngine';
import { ManeuverIcon } from './ManeuverIcon';

interface NavigationModeHUDProps {
  route: RouteOption;
  routes: RouteOption[];
  activeRouteIndex: number;
  currentStepIndex: number;
  distanceToNextMeters: number;
  remainingDistanceMeters: number;
  remainingDurationSeconds: number;
  speedKmh: number;
  arrived: boolean;
  voicePreferences: VoicePreferences;
  layerMode: MapLayerMode;
  drivingAvatarStyle: DrivingAvatarStyle;
  radarAlert: { alert: RoadAlert; distanceMeters: number; mergedCount?: number } | null;
  onToggleVoiceMute: () => void;
  onChangeVoiceVolume: (volume: number) => void;
  onChangeVoiceSpeed: (speed: SpeechSpeedPreset) => void;
  onChangeLayerMode: (mode: MapLayerMode) => void;
  onChangeDrivingAvatar: (style: DrivingAvatarStyle) => void;
  onSwitchAlternativeRoute: () => void;
  onTestVoice: () => void;
  onOpenVoiceSettings: () => void;
  onDismissRadarAlert: () => void;
  onStopNavigation: () => void;
  onStepChange: (nextIndex: number) => void;
}

const RADAR_BANNER_LABELS: Record<RoadAlertType, string> = {
  traffic: 'ازدحام شديد',
  checkpoint: 'سيطرة تفتيش',
  roadwork: 'حفريات / عمل طريق',
  accident: 'حادث مروري',
  speed_camera: 'كاميرا رادار',
  speed_bump: 'مطب غير مرئي',
};

const SPEED_PRESET_LABELS: Array<{ id: SpeechSpeedPreset; label: string }> = [
  { id: 'slow', label: 'بطيء' },
  { id: 'normal', label: 'عادي' },
  { id: 'fast', label: 'سريع' },
];

export const NavigationModeHUD: React.FC<NavigationModeHUDProps> = ({
  route,
  routes,
  activeRouteIndex,
  currentStepIndex,
  distanceToNextMeters,
  remainingDistanceMeters,
  remainingDurationSeconds,
  speedKmh,
  arrived,
  voicePreferences,
  layerMode,
  drivingAvatarStyle,
  radarAlert,
  onToggleVoiceMute,
  onChangeVoiceVolume,
  onChangeVoiceSpeed,
  onChangeLayerMode,
  onChangeDrivingAvatar,
  onSwitchAlternativeRoute,
  onTestVoice,
  onOpenVoiceSettings,
  onDismissRadarAlert,
  onStopNavigation,
  onStepChange,
}) => {
  const [isHudMirrorMode, setIsHudMirrorMode] = useState(false);
  const [isQuickBarOpen, setIsQuickBarOpen] = useState(false);
  const [showVoiceDetails, setShowVoiceDetails] = useState(false);
  const [voiceStatus, setVoiceStatus] = useState<ArabicVoiceStatus>(() => getArabicVoiceStatus());

  useEffect(() => {
    setVoiceStatus(getArabicVoiceStatus());
    return subscribeVoicesReady(() => {
      setVoiceStatus(getArabicVoiceStatus());
    });
  }, []);

  const steps = route.steps;
  const activeStep: RouteStep | undefined = steps[currentStepIndex] ?? steps[0];
  const nextStep: RouteStep | undefined = steps[currentStepIndex + 1];

  const primaryInstruction = arrived
    ? 'لقد وصلت إلى وجهتك بسلامة'
    : activeStep?.instruction || 'تابع السير في المسار';

  const distanceLabel = arrived
    ? 'الوصول'
    : `بعد ${formatDistanceAr(Math.max(10, distanceToNextMeters))}`;

  const isVoiceMuted = !voicePreferences.enabled;

  return (
    <>
      {/* Windshield HUD Mirror Mode (Pure OLED Black + Horizontal Mirror) */}
      {isHudMirrorMode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="وضع العرض على الزجاج الأمامي"
          className="fixed inset-0 z-50 bg-black flex flex-col items-center justify-center p-6 select-none"
        >
          <button
            type="button"
            onClick={() => setIsHudMirrorMode(false)}
            className="fixed top-5 left-5 z-50 px-4 py-2.5 rounded-full bg-slate-900/90 border border-slate-700 text-slate-200 text-xs font-bold hover:bg-slate-800 transition-colors"
          >
            خروج من HUD
          </button>

          <div
            data-testid="windshield-hud-mirror"
            className="darb-hud-mirror w-full max-w-xl flex flex-col items-center justify-center gap-8 text-center text-[#2DD4BF]"
          >
            <ManeuverIcon
              kind={arrived ? 'arrive' : activeStep?.icon ?? 'straight'}
              className="w-36 h-36 text-[#2DD4BF]"
            />

            <div className="font-display font-extrabold text-5xl sm:text-6xl tabular-nums tracking-tight">
              {arrived ? 'الوصول' : formatDistanceAr(Math.max(10, distanceToNextMeters))}
            </div>

            <div className="flex flex-col items-center">
              <span className="font-display font-extrabold text-7xl sm:text-8xl tabular-nums leading-none">
                {Math.round(speedKmh)}
              </span>
              <span className="text-xl font-bold text-[#0D9488] mt-1">كم/س</span>
            </div>
          </div>
        </div>
      )}

      {/* Top Bold Teal Direction Banner + Voice Controls */}
      <header className="fixed top-4 right-4 left-4 lg:left-auto lg:w-[460px] z-30 flex flex-col gap-2">
        <div
          aria-live="polite"
          aria-atomic="true"
          className="w-full rounded-3xl bg-[#00685F] dark:bg-[#0D9488] text-white shadow-2xl p-4 flex flex-col gap-2.5 border border-teal-400/25"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-2xl bg-[#0F172A]/30 flex items-center justify-center shrink-0">
              <ManeuverIcon
                kind={arrived ? 'arrive' : activeStep?.icon ?? 'straight'}
                className="w-9 h-9 text-white"
              />
            </div>

            <div className="flex-1 min-w-0 flex flex-col gap-0.5">
              <span className="font-display font-extrabold text-xl tabular-nums leading-tight">
                {distanceLabel}
              </span>
              <p className="font-display font-bold text-sm sm:text-base text-teal-50 truncate">
                {primaryInstruction}
              </p>
            </div>

            {/* Step Preview Arrows */}
            {steps.length > 1 && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={currentStepIndex <= 0}
                  onClick={() => onStepChange(Math.max(0, currentStepIndex - 1))}
                  aria-label="الخطوة السابقة"
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={currentStepIndex >= steps.length - 1}
                  onClick={() => onStepChange(Math.min(steps.length - 1, currentStepIndex + 1))}
                  aria-label="الخطوة التالية"
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-35 flex items-center justify-center transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Compact controls; secondary voice options are revealed on demand */}
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/15">
            <button
              type="button"
              onClick={onToggleVoiceMute}
              aria-label={isVoiceMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
              aria-pressed={!isVoiceMuted}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0F172A]/35 hover:bg-[#0F172A]/50 text-xs font-bold transition-colors"
            >
              {isVoiceMuted ? (
                <>
                  <VolumeX className="w-4 h-4 text-rose-300" aria-hidden="true" />
                  <span>تشغيل الصوت</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-4 h-4 text-teal-200" aria-hidden="true" />
                  <span>كتم الصوت</span>
                </>
              )}
            </button>
            <button
              type="button"
              aria-expanded={showVoiceDetails}
              onClick={() => setShowVoiceDetails((value) => !value)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold"
            >
              <Settings className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{showVoiceDetails ? 'إخفاء الخيارات' : 'خيارات الصوت'}</span>
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showVoiceDetails ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
          </div>

          {showVoiceDetails && (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onTestVoice}
                    className="px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-bold"
                  >
                    اختبار الصوت العربي
                  </button>
                  <button
                    type="button"
                    onClick={onOpenVoiceSettings}
                    aria-label="إعدادات الصوت"
                    className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center"
                  >
                    <Settings className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsHudMirrorMode(true)}
                    aria-label="تفعيل وضع العرض على الزجاج الأمامي HUD"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0F172A] hover:bg-slate-800 text-[#6BD8CB] text-xs font-extrabold"
                  >
                    <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>HUD</span>
                  </button>
                </div>
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-teal-100 font-bold">سرعة التوجيه:</span>
                  <div
                    role="radiogroup"
                    aria-label="سرعة النطق في الملاحة"
                    className="flex items-center gap-1 bg-[#0F172A]/30 p-0.5 rounded-full"
                  >
                    {SPEED_PRESET_LABELS.map((opt) => {
                      const active = voicePreferences.speed === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => onChangeVoiceSpeed(opt.id)}
                          className={`px-2.5 py-0.5 rounded-full font-bold transition-colors ${
                            active ? 'bg-white text-[#0F172A]' : 'text-teal-100 hover:bg-white/10'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
              <div
                data-testid="hud-voice-status"
                className="text-[11px] font-medium leading-snug px-2.5 py-1.5 rounded-xl bg-[#0F172A]/30 text-teal-50 border border-white/10"
              >
                {voiceStatus.hasArabicVoice ? (
                  <span>
                    الصوت المستخدم:{' '}
                    <strong className="font-bold text-white">
                      {voiceStatus.voiceName ?? 'العربية (ar-SA)'}
                    </strong>
                  </span>
                ) : (
                  <span className="text-amber-200">الصوت العربي غير جاهز — افتح إعدادات الصوت لإكمال التثبيت</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 300m Proximity Voice Radar Red Warning Banner */}
        {radarAlert && (
          <div
            role="alert"
            data-testid="radar-proximity-banner"
            className="w-full rounded-2xl bg-[#EF4444] text-white shadow-2xl px-4 py-3 flex items-center justify-between gap-3 border border-rose-300/40"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
              <div className="min-w-0">
                <div className="font-display font-extrabold text-sm truncate">
                  {radarAlert.alert.type === 'speed_bump' && (radarAlert.mergedCount ?? 1) >= 2
                    ? `تنبيه: عدة مطبات متتالية أمامك (${radarAlert.mergedCount})`
                    : `تنبيه: ${RADAR_BANNER_LABELS[radarAlert.alert.type]} أمامك بعد ${formatDistanceAr(Math.max(10, radarAlert.distanceMeters))}`}
                </div>
                <div className="text-[11px] text-rose-100 truncate">
                  {radarAlert.alert.locationLabel}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissRadarAlert}
              aria-label="إغلاق تنبيه الرادار"
              className="p-1 rounded-full hover:bg-white/20 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Next Turn Subtle Pill */}
        {nextStep && !arrived && (
          <div className="self-start inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#0F172A]/90 text-slate-100 text-xs font-bold shadow-lg border border-slate-700">
            <span className="text-[#6BD8CB]">ثم:</span>
            <ManeuverIcon kind={nextStep.icon} className="w-3.5 h-3.5 text-[#6BD8CB]" />
            <span className="truncate max-w-[260px]">{nextStep.instruction}</span>
          </div>
        )}
      </header>

      {/* Floating Circular Speedometer Badge */}
      {!isQuickBarOpen && (
        <div className="fixed bottom-28 right-4 z-30">
          <div
            aria-label={`السرعة الحالية ${Math.round(speedKmh)} كيلومتر في الساعة`}
            className="w-20 h-20 rounded-full bg-[#1E293B] border-2 border-slate-600 shadow-2xl flex flex-col items-center justify-center text-white"
          >
            <span className="font-display font-extrabold text-3xl tabular-nums leading-none">
              {Math.round(speedKmh)}
            </span>
            <span className="text-[11px] font-bold text-slate-300 mt-0.5">كم/س</span>
          </div>
        </div>
      )}

      {/* Collapsible Mid-Drive Quick Control Bar */}
      {isQuickBarOpen && (
        <section
          role="region"
          aria-label="شريط التحكم السريع أثناء القيادة"
          data-testid="mid-drive-quick-bar"
          className="fixed bottom-[92px] inset-x-3 lg:right-4 lg:left-auto lg:bottom-[86px] lg:w-[460px] z-30 rounded-3xl bg-[#0F172A]/95 backdrop-blur-md text-white border border-slate-700 shadow-2xl p-4 flex flex-col gap-3"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-bold text-xs text-[#6BD8CB]">
              التحكم السريع أثناء القيادة
            </span>
            <button
              type="button"
              onClick={() => setIsQuickBarOpen(false)}
              aria-label="إغلاق شريط التحكم السريع"
              className="w-7 h-7 rounded-full bg-slate-800 hover:bg-slate-700 flex items-center justify-center text-slate-300"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          {/* 1. Voice Toggle & Volume Level */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <button
              type="button"
              onClick={onToggleVoiceMute}
              aria-label={isVoiceMuted ? 'تشغيل التوجيه الصوتي' : 'كتم التوجيه الصوتي'}
              aria-pressed={!isVoiceMuted}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                isVoiceMuted ? 'bg-rose-500/20 text-rose-200 border border-rose-500/40' : 'bg-[#0D9488] text-white'
              }`}
            >
              {isVoiceMuted ? <VolumeX className="w-3.5 h-3.5" aria-hidden="true" /> : <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />}
              <span>{isVoiceMuted ? 'الصوت مكتوم' : 'الصوت مفعل'}</span>
            </button>

            <div className="flex items-center gap-1 bg-slate-800 p-1 rounded-xl" role="group" aria-label="مستوى صوت التوجيه">
              <Volume1 className="w-3.5 h-3.5 text-slate-400 mx-1" aria-hidden="true" />
              {[
                { label: 'منخفض', value: 0.4 },
                { label: 'متوسط', value: 0.75 },
                { label: 'عالٍ', value: 1.0 },
              ].map((volOpt) => {
                const currentVol = voicePreferences.volume ?? 1.0;
                const active = Math.abs(currentVol - volOpt.value) < 0.15;
                return (
                  <button
                    key={volOpt.label}
                    type="button"
                    aria-pressed={active}
                    aria-label={`مستوى الصوت ${volOpt.label}`}
                    onClick={() => onChangeVoiceVolume(volOpt.value)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                      active ? 'bg-white text-[#0F172A]' : 'text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {volOpt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Map Mode (نهاري / ليلي / قمر صناعي) */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-300">نمط الخريطة:</span>
            <div className="grid grid-cols-3 gap-1 bg-slate-800 p-1 rounded-xl flex-1 max-w-[260px]" role="radiogroup" aria-label="نمط الخريطة أثناء القيادة">
              {(
                [
                  { id: 'standard', label: 'نهاري', icon: <Sun className="w-3 h-3" aria-hidden="true" /> },
                  { id: 'night', label: 'ليلي', icon: <Moon className="w-3 h-3" aria-hidden="true" /> },
                  { id: 'satellite', label: 'قمر صناعي', icon: <Satellite className="w-3 h-3" aria-hidden="true" /> },
                ] as Array<{ id: MapLayerMode; label: string; icon: React.ReactNode }>
              ).map((m) => {
                const active = layerMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`نمط الخريطة ${m.label}`}
                    onClick={() => onChangeLayerMode(m.id)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                      active ? 'bg-[#0D9488] text-white' : 'text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {m.icon}
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. 3D Driving Avatar Style (سهم / سيارة / دراجة نارية) */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-slate-300">أيقونة المركبة:</span>
            <div className="grid grid-cols-3 gap-1 bg-slate-800 p-1 rounded-xl flex-1 max-w-[260px]" role="radiogroup" aria-label="اختيار أيقونة المركبة">
              {(
                [
                  { id: 'arrow3d', label: 'سهم', icon: <Navigation2 className="w-3 h-3" aria-hidden="true" /> },
                  { id: 'car', label: 'سيارة', icon: <Car className="w-3 h-3" aria-hidden="true" /> },
                  { id: 'motorcycle', label: 'دراجة', icon: <Bike className="w-3 h-3" aria-hidden="true" /> },
                ] as Array<{ id: DrivingAvatarStyle; label: string; icon: React.ReactNode }>
              ).map((av) => {
                const active = drivingAvatarStyle === av.id;
                return (
                  <button
                    key={av.id}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`أيقونة ${av.label}`}
                    onClick={() => onChangeDrivingAvatar(av.id)}
                    className={`py-1.5 px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                      active ? 'bg-[#0D9488] text-white' : 'text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {av.icon}
                    <span>{av.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 4. Alternative Route Switcher */}
          <button
            type="button"
            disabled={routes.length <= 1}
            onClick={onSwitchAlternativeRoute}
            aria-label="تبديل المسار إلى مسار بديل"
            className="w-full py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-xs font-bold text-slate-100 flex items-center justify-center gap-2 transition-colors border border-slate-700"
          >
            <Route className="w-4 h-4 text-[#6BD8CB]" aria-hidden="true" />
            <span>
              {routes.length > 1
                ? `تبديل المسار (${activeRouteIndex + 1} من ${routes.length})`
                : 'لا توجد مسارات بديلة لهذه الوجهة'}
            </span>
          </button>
        </section>
      )}

      {/* Bottom Deep Navy Navigation Bar */}
      <footer className="fixed bottom-0 inset-x-0 lg:right-4 lg:left-auto lg:bottom-4 lg:w-[460px] lg:rounded-3xl z-30 rounded-t-3xl bg-[#0F172A] text-white border-t lg:border border-slate-700 px-4 pt-3.5 pb-5 lg:pb-3.5 flex items-center justify-between gap-2 shadow-2xl">
        <div className="flex flex-col min-w-0">
          <span className="font-display font-extrabold text-xl text-[#6BD8CB] tabular-nums">
            {formatDurationCompactAr(remainingDurationSeconds)}
          </span>
          <span className="text-xs text-slate-300 tabular-nums truncate">
            {formatDistanceAr(remainingDistanceMeters)} • وصول {formatArrivalTimeAr(remainingDurationSeconds)}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsQuickBarOpen((v) => !v)}
            aria-expanded={isQuickBarOpen}
            aria-label="شريط التحكم السريع أثناء القيادة"
            className={`inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full text-xs font-bold transition-colors border ${
              isQuickBarOpen
                ? 'bg-[#0D9488] text-white border-[#0D9488]'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
            <span>التحكم السريع</span>
          </button>

          <button
            type="button"
            onClick={onStopNavigation}
            aria-label="إنهاء الملاحة"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-[#EF4444] hover:bg-rose-600 text-white font-display font-bold text-sm shadow-lg transition-colors"
          >
            <X className="w-4 h-4" aria-hidden="true" />
            <span>إنهاء</span>
          </button>
        </div>
      </footer>
    </>
  );
};
