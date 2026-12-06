import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Gauge,
  Info,
  Minus,
  Plus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { SpeechSpeedPreset, VoicePreferences } from '../types/darb';
import {
  NO_ARABIC_VOICE_WARNING,
  getLoadedVoices,
  hasArabicVoiceInstalled,
  hasCapacitorNativeTTS,
  pickPreferredArabicVoice,
  subscribeVoicesReady,
} from '../utils/voiceEngine';

interface VoiceSettingsModalProps {
  isOpen: boolean;
  preferences: VoicePreferences;
  onChangePreferences: (next: VoicePreferences) => void;
  onTestVoice: () => void;
  onClose: () => void;
}

const SPEED_OPTIONS: Array<{ id: SpeechSpeedPreset; label: string }> = [
  { id: 'slow', label: 'بطيء' },
  { id: 'normal', label: 'عادي' },
  { id: 'fast', label: 'سريع' },
];

export const VoiceSettingsModal: React.FC<VoiceSettingsModalProps> = ({
  isOpen,
  preferences,
  onChangePreferences,
  onTestVoice,
  onClose,
}) => {
  const [hasArabicVoice, setHasArabicVoice] = useState<boolean>(() =>
    hasArabicVoiceInstalled()
  );
  const [detectedVoiceLabel, setDetectedVoiceLabel] = useState<string | null>(() => {
    const preferred = pickPreferredArabicVoice(getLoadedVoices());
    return preferred ? preferred.name : null;
  });

  useEffect(() => {
    if (!isOpen) return;

    const applyVoices = (voices: SpeechSynthesisVoice[]) => {
      const preferred = pickPreferredArabicVoice(voices);
      setHasArabicVoice(hasCapacitorNativeTTS() || preferred !== null);
      setDetectedVoiceLabel(preferred ? preferred.name : null);
    };

    applyVoices(getLoadedVoices());
    return subscribeVoicesReady(applyVoices);
  }, [isOpen]);

  if (!isOpen) return null;

  const isNative = hasCapacitorNativeTTS();

  return (
    <div className="fixed inset-0 z-50 flex items-end lg:items-center justify-center bg-[#0F172A]/65 backdrop-blur-[2px] p-0 lg:p-4">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="voice-settings-title"
        className="w-full lg:max-w-md rounded-t-3xl lg:rounded-3xl bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl px-5 pt-3 pb-7 border-t lg:border border-slate-200 dark:border-slate-700 flex flex-col gap-4 max-h-[90vh] overflow-y-auto"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto lg:hidden" />

        {/* Header */}
        <header className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-[#0D9488]/15 text-[#0D9488] flex items-center justify-center shrink-0">
              <Volume2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="voice-settings-title"
                className="font-display font-bold text-lg text-slate-900 dark:text-white leading-tight"
              >
                إعدادات التوجيه الصوتي
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                تخصيص النطق العربي وسرعة التنبيهات على الطريق
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق إعدادات الصوت"
            className="w-10 h-10 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Voice Enable / Mute Toggle */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            {preferences.enabled ? (
              <Volume2 className="w-5 h-5 text-[#0D9488] shrink-0" aria-hidden="true" />
            ) : (
              <VolumeX className="w-5 h-5 text-rose-500 shrink-0" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                حالة التوجيه الصوتي
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {preferences.enabled
                  ? 'مفعل (ينطق التوجيهات وتنبيهات الرادار والسرعة)'
                  : 'مكتوم حالياً أثناء القيادة'}
              </div>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={preferences.enabled}
            aria-label={preferences.enabled ? 'كتم الصوت' : 'تشغيل الصوت'}
            onClick={() =>
              onChangePreferences({ ...preferences, enabled: !preferences.enabled })
            }
            className={`px-3.5 py-2 rounded-full text-xs font-extrabold transition-colors shrink-0 ${
              preferences.enabled
                ? 'bg-[#0D9488] text-white hover:bg-[#008378]'
                : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
            }`}
          >
            {preferences.enabled ? 'تشغيل الصوت' : 'كتم الصوت'}
          </button>
        </div>

        {/* Speech Speed Selector */}
        <div className="flex flex-col gap-2">
          <span className="font-display font-bold text-xs text-slate-700 dark:text-slate-200">
            سرعة النطق الصوتي:
          </span>
          <div
            role="radiogroup"
            aria-label="سرعة النطق الصوتي"
            className="grid grid-cols-3 gap-2 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800"
          >
            {SPEED_OPTIONS.map((opt) => {
              const active = preferences.speed === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChangePreferences({ ...preferences, speed: opt.id })}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition-colors ${
                    active
                      ? 'bg-[#0D9488] text-white shadow-sm'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-white/60 dark:hover:bg-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Speed Limit Alert Threshold */}
        <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Gauge className="w-5 h-5 text-[#F59E0B] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <div className="font-display font-bold text-sm text-slate-900 dark:text-white">
                تنبيه تجاوز السرعة
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                ينبهك صوتياً عند تجاوز الحد المحدد
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                onChangePreferences({
                  ...preferences,
                  speedLimitKmh: Math.max(50, preferences.speedLimitKmh - 10),
                })
              }
              aria-label="تقليل حد السرعة"
              className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <span
              data-testid="speed-limit-value"
              className="min-w-[64px] text-center font-display font-extrabold text-xs text-[#0F172A] dark:text-[#6BD8CB] tabular-nums"
            >
              {preferences.speedLimitKmh} كم/س
            </span>
            <button
              type="button"
              onClick={() =>
                onChangePreferences({
                  ...preferences,
                  speedLimitKmh: Math.min(160, preferences.speedLimitKmh + 10),
                })
              }
              aria-label="زيادة حد السرعة"
              className="w-8 h-8 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Test Arabic Voice Button */}
        <button
          type="button"
          onClick={onTestVoice}
          className="w-full py-3 px-4 rounded-xl bg-[#0D9488] hover:bg-[#008378] text-white font-display font-bold text-sm shadow-md flex items-center justify-center gap-2 transition-colors"
        >
          <Volume2 className="w-4 h-4" aria-hidden="true" />
          <span>اختبار الصوت العربي</span>
        </button>

        {/* Arabic Voice Engine Detection & No-Arabic-Voice Warning */}
        {hasArabicVoice ? (
          <div
            data-testid="detected-arabic-voice"
            className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-200 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5" aria-hidden="true" />
            <div>
              <span className="font-bold">الصوت المستخدم: </span>
              <span>
                {isNative
                  ? 'محرك أندرويد الأصلي (يُفحص توفر العربية عند الاختبار)'
                  : detectedVoiceLabel ?? 'العربية (ar-SA)'}
              </span>
            </div>
          </div>
        ) : (
          <div
            data-testid="android-tts-hint"
            className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-950 dark:text-amber-200 flex items-start gap-2 leading-relaxed"
          >
            <Info className="w-4 h-4 text-[#F59E0B] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{NO_ARABIC_VOICE_WARNING}</span>
          </div>
        )}
      </section>
    </div>
  );
};
