import type { RoadAlertType, RouteStep, SpeechSpeedPreset } from '../types/darb';
import { Capacitor } from '@capacitor/core';
import { TextToSpeech } from '@capacitor-community/text-to-speech';
import { formatDistanceAr, translateOSRMManeuver } from './navigation';

export const NO_ARABIC_VOICE_WARNING =
  'لم يتم العثور على صوت عربي مثبت. ثبّت بيانات اللغة العربية من إعدادات تحويل النص إلى كلام في هاتفك، ثم أعد اختبار الصوت.';

export const ANDROID_ARABIC_TTS_HINT = NO_ARABIC_VOICE_WARNING;

export interface ArabicVoiceStatus {
  supported: boolean;
  isNative: boolean;
  voicesLoaded: boolean;
  hasArabicVoice: boolean;
  voiceName: string | null;
  voiceLang: string | null;
}

interface CapacitorWindow extends Window {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

export const SPEECH_SPEED_RATES: Record<SpeechSpeedPreset, number> = {
  slow: 0.82,
  normal: 0.96,
  fast: 1.15,
};

const ARABIC_VOICE_PRIORITY = ['ar-iq', 'ar-sa', 'ar-eg', 'ar-ae', 'ar'];

let cachedVoices: SpeechSynthesisVoice[] = [];
let lastVoicesSignature = '';
let isNotifyingListeners = false;
let loaderInitialized = false;
let audioCtx: AudioContext | null = null;
let androidAudioUnlocked = false;
let keepAliveTimer: number | null = null;
const voiceListeners = new Set<(voices: SpeechSynthesisVoice[]) => void>();
const speechQueue: Array<{ text: string; rate: number; volume: number }> = [];
let isQueueSpeaking = false;
let nativeArabicLang = 'ar-SA';

export function isSpeechSynthesisSupported(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
    return Boolean(
      synth &&
        typeof synth.speak === 'function' &&
        typeof SpeechSynthesisUtterance !== 'undefined'
    );
  } catch {
    return false;
  }
}

export function hasCapacitorNativeTTS(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Verifies that Android has Arabic TTS data. If it is missing, opens the
 * Android TTS installation screen instead of claiming that Arabic will work automatically.
 */
export async function prepareNativeArabicVoice(): Promise<boolean> {
  if (!hasCapacitorNativeTTS()) return hasArabicVoiceInstalled();
  try {
    const result = await TextToSpeech.getSupportedLanguages();
    const languages = Array.isArray(result.languages) ? result.languages : [];
    const preferred = ARABIC_VOICE_PRIORITY
      .map((prefix) => languages.find((lang) => lang.toLowerCase().startsWith(prefix)))
      .find((lang): lang is string => Boolean(lang));
    if (preferred) {
      nativeArabicLang = preferred;
      return true;
    }
    await TextToSpeech.openInstall();
    return false;
  } catch {
    return false;
  }
}

export function pickPreferredArabicVoice(
  voices: SpeechSynthesisVoice[]
): SpeechSynthesisVoice | null {
  if (!Array.isArray(voices) || voices.length === 0) return null;
  for (const prefix of ARABIC_VOICE_PRIORITY) {
    const match = voices.find(
      (v) => v && typeof v.lang === 'string' && v.lang.toLowerCase().startsWith(prefix)
    );
    if (match) return match;
  }
  return null;
}

function getVoicesSignature(voices: SpeechSynthesisVoice[]): string {
  return voices.map((v) => `${v?.name ?? ''}|${v?.lang ?? ''}`).join(';');
}

function refreshVoices(notifyListeners = false): SpeechSynthesisVoice[] {
  if (!isSpeechSynthesisSupported()) return [];
  try {
    const list = window.speechSynthesis.getVoices();
    if (list && list.length > 0) {
      cachedVoices = list;
      const signature = getVoicesSignature(list);
      if (notifyListeners && !isNotifyingListeners && signature !== lastVoicesSignature) {
        lastVoicesSignature = signature;
        isNotifyingListeners = true;
        try {
          voiceListeners.forEach((cb) => {
            try {
              cb(cachedVoices);
            } catch {
              // Isolate subscriber errors
            }
          });
        } finally {
          isNotifyingListeners = false;
        }
      }
    }
    return cachedVoices;
  } catch {
    return [];
  }
}

/**
 * Initializes async voice loading for Android Chrome/WebView (`onvoiceschanged` + single one-time fallback check).
 */
export function initArabicVoiceLoader(): void {
  if (loaderInitialized || !isSpeechSynthesisSupported()) return;
  loaderInitialized = true;

  refreshVoices(false);

  try {
    const synth = window.speechSynthesis;
    const handler = () => {
      refreshVoices(true);
    };
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', handler);
    } else {
      synth.onvoiceschanged = handler;
    }

    // Android Chrome sometimes returns [] initially without firing voiceschanged right away;
    // perform one single deferred check instead of a polling interval.
    if (cachedVoices.length === 0) {
      window.setTimeout(() => {
        refreshVoices(true);
      }, 400);
    }
  } catch {
    // Ignore restricted WebView voice enumeration errors
  }
}

export function getLoadedVoices(): SpeechSynthesisVoice[] {
  initArabicVoiceLoader();
  const live = refreshVoices(false);
  return live.length > 0 ? live : cachedVoices;
}

export function hasArabicVoiceInstalled(): boolean {
  if (hasCapacitorNativeTTS()) return true;
  const voices = getLoadedVoices();
  return pickPreferredArabicVoice(voices) !== null;
}

export function getArabicVoiceStatus(): ArabicVoiceStatus {
  const isNative = hasCapacitorNativeTTS();
  const supported = isNative || isSpeechSynthesisSupported();
  if (isNative) {
    return {
      supported: true,
      isNative: true,
      voicesLoaded: true,
      hasArabicVoice: true,
      voiceName: 'محرك تحويل النص إلى كلام في أندرويد',
      voiceLang: nativeArabicLang,
    };
  }
  const voices = getLoadedVoices();
  const preferred = pickPreferredArabicVoice(voices);
  return {
    supported,
    isNative: false,
    voicesLoaded: voices.length > 0,
    hasArabicVoice: preferred !== null,
    voiceName: preferred ? preferred.name : null,
    voiceLang: preferred ? preferred.lang : null,
  };
}

export function hasArabicCharacters(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

/**
 * Strips any Latin/English text (e.g. raw OSM/OSRM English street names) so Arabic TTS never reads English words.
 * Returns empty string if no Arabic letters remain.
 */
export function sanitizeArabicForTTS(text: string): string {
  if (!text) return '';
  const cleaned = text
    .replace(/[A-Za-z]+(?:[-/'&][A-Za-z0-9]+)*/g, ' ')
    .replace(/\(\s*[-–—,/]*\s*\)/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return hasArabicCharacters(cleaned) ? cleaned : '';
}

export function subscribeVoicesReady(
  listener: (voices: SpeechSynthesisVoice[]) => void
): () => void {
  initArabicVoiceLoader();
  voiceListeners.add(listener);
  return () => {
    voiceListeners.delete(listener);
  };
}

function getOrCreateAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const win = window as CapacitorWindow;
    const Ctor = win.AudioContext || win.webkitAudioContext;
    if (!Ctor) return null;
    if (!audioCtx) {
      audioCtx = new Ctor();
    }
    return audioCtx;
  } catch {
    return null;
  }
}

/**
 * Unlocks AudioContext and window.speechSynthesis inside a direct user gesture
 * (critical for Android Chrome, PWA, and Android WebView).
 */
export function unlockAndroidAudio(): void {
  if (typeof window === 'undefined') return;
  initArabicVoiceLoader();

  const ctx = getOrCreateAudioContext();
  if (ctx) {
    try {
      if (ctx.state === 'suspended') {
        void ctx.resume();
      }
      if (!androidAudioUnlocked) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        gain.gain.value = 0.0001;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.01);
      }
    } catch {
      // Ignore AudioContext unlock restriction errors
    }
  }

  if (!androidAudioUnlocked && isSpeechSynthesisSupported()) {
    try {
      const voices = getLoadedVoices();
      const preferred = pickPreferredArabicVoice(voices);
      if (voices.length === 0 || preferred) {
        const silentUtterance = new SpeechSynthesisUtterance(' ');
        silentUtterance.lang = 'ar-SA';
        if (preferred) {
          silentUtterance.voice = preferred;
        }
        silentUtterance.volume = 0;
        window.speechSynthesis.speak(silentUtterance);
      }
    } catch {
      // Ignore silent TTS unlock errors
    }
  }

  androidAudioUnlocked = true;
}

/**
 * Plays a pleasant Web Audio API chime (used before critical alerts and as fallback when no TTS engine exists).
 */
export function playNavigationChime(
  kind: 'info' | 'alert' | 'arrive' = 'info',
  volume = 1.0
): boolean {
  const ctx = getOrCreateAudioContext();
  if (!ctx) return false;
  const safeVol = Math.max(0.1, Math.min(1, volume));

  try {
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const now = ctx.currentTime;
    const notes =
      kind === 'alert'
        ? [880, 660]
        : kind === 'arrive'
          ? [523.25, 659.25, 783.99]
          : [587.33, 880];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.11;
      const duration = 0.14;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14 * safeVol, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.01);
    });
    return true;
  } catch {
    return false;
  }
}

function clearKeepAlive(): void {
  if (keepAliveTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(keepAliveTimer);
    keepAliveTimer = null;
  }
}

function startAndroidKeepAlive(): void {
  if (typeof window === 'undefined' || !isSpeechSynthesisSupported()) return;
  clearKeepAlive();
  let ticks = 0;
  keepAliveTimer = window.setInterval(() => {
    ticks += 1;
    try {
      const synth = window.speechSynthesis;
      if (!synth.speaking || ticks >= 60) {
        clearKeepAlive();
        return;
      }
      if (synth.paused) {
        synth.resume();
      }
    } catch {
      clearKeepAlive();
    }
  }, 900);
}

function drainSpeechQueue(): void {
  if (isQueueSpeaking || speechQueue.length === 0 || !isSpeechSynthesisSupported()) return;
  const nextItem = speechQueue.shift();
  if (!nextItem) return;

  const voices = getLoadedVoices();
  const preferred = pickPreferredArabicVoice(voices);
  // If browser enumerated voices and NONE are Arabic, refuse to speak so it never falls back to English
  if (voices.length > 0 && !preferred) {
    speechQueue.length = 0;
    isQueueSpeaking = false;
    return;
  }

  isQueueSpeaking = true;
  try {
    const synth = window.speechSynthesis;
    if (synth.paused) synth.resume();

    const utterance = new SpeechSynthesisUtterance(nextItem.text);
    // Explicitly enforce ar-SA and pick Arabic voice (v.lang.toLowerCase().startsWith('ar'))
    utterance.lang = 'ar-SA';
    if (preferred) {
      try {
        utterance.voice = preferred;
      } catch {
        // Some WebViews return voice-like objects that fail native setter; lang='ar-SA' still applies
      }
    }
    utterance.rate = nextItem.rate;
    utterance.pitch = 1.0;
    utterance.volume = nextItem.volume;

    const finish = () => {
      clearKeepAlive();
      isQueueSpeaking = false;
      drainSpeechQueue();
    };
    utterance.onend = finish;
    utterance.onerror = finish;

    startAndroidKeepAlive();
    synth.speak(utterance);
  } catch {
    clearKeepAlive();
    isQueueSpeaking = false;
  }
}

export interface SpeakArabicOptions {
  muted?: boolean;
  priority?: 'high' | 'normal';
  speed?: SpeechSpeedPreset;
  volume?: number;
  withChime?: 'info' | 'alert' | 'arrive' | false;
}

export function speakArabic(text: string, options: SpeakArabicOptions = {}): boolean {
  const arabicOnlyText = sanitizeArabicForTTS(text);
  if (options.muted || !arabicOnlyText) {
    return false;
  }

  const rate = SPEECH_SPEED_RATES[options.speed ?? 'normal'] ?? 0.96;
  const volume =
    typeof options.volume === 'number' && Number.isFinite(options.volume)
      ? Math.max(0.1, Math.min(1, options.volume))
      : 1.0;

  if (options.withChime) {
    playNavigationChime(options.withChime, volume);
  }

  // Native Android TextToSpeech plugin (registered through Capacitor's supported API).
  if (hasCapacitorNativeTTS()) {
    try {
      if (options.priority === 'high') {
        void TextToSpeech.stop().catch(() => undefined);
      }
      void TextToSpeech.speak({
        text: arabicOnlyText,
        lang: nativeArabicLang,
        rate: options.speed === 'normal' || !options.speed ? 0.95 : rate,
        pitch: 1.0,
        volume,
      }).catch(() => {
        // Native TTS may reject if Arabic voice data is not installed.
      });
      return true;
    } catch {
      // Fall through to Web Speech API if native bridge invocation fails.
    }
  }

  if (!isSpeechSynthesisSupported()) {
    // Fallback chime if TTS engine isn't installed
    if (!options.withChime) {
      playNavigationChime('info', volume);
    }
    return false;
  }

  // Do NOT fall back to an English voice on desktop browsers with no Arabic TTS voice
  const voices = getLoadedVoices();
  const preferred = pickPreferredArabicVoice(voices);
  if (voices.length > 0 && !preferred) {
    if (!options.withChime) {
      playNavigationChime('info', volume);
    }
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    if (options.priority === 'high') {
      speechQueue.length = 0;
      isQueueSpeaking = false;
      clearKeepAlive();
      synth.cancel();
    }
    speechQueue.push({ text: arabicOnlyText, rate, volume });
    drainSpeechQueue();
    return true;
  } catch {
    playNavigationChime('info', volume);
    return false;
  }
}

export function stopArabicSpeech(): void {
  speechQueue.length = 0;
  isQueueSpeaking = false;
  clearKeepAlive();

  if (hasCapacitorNativeTTS()) {
    void TextToSpeech.stop().catch(() => undefined);
  }

  if (!isSpeechSynthesisSupported()) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore restricted environments
  }
}

// ============================================================
// Rich Conversational Arabic Navigation Scripts
// ============================================================

const ARABIC_ORDINALS: Record<number, string> = {
  1: 'الأول',
  2: 'الثاني',
  3: 'الثالث',
  4: 'الرابع',
  5: 'الخامس',
};

export function formatTripStartVoiceAr(params: {
  destinationName: string;
  distanceMeters: number;
  durationSeconds: number;
}): string {
  const dest = sanitizeArabicForTTS(params.destinationName) || 'وجهتك';
  const distText =
    params.distanceMeters >= 1000
      ? `${(params.distanceMeters / 1000).toFixed(params.distanceMeters >= 10000 ? 0 : 1)} كيلومتر`
      : `${Math.max(10, Math.round(params.distanceMeters / 10) * 10)} متر`;
  const mins = Math.max(1, Math.round(params.durationSeconds / 60));
  return `تم بدء الملاحة إلى ${dest}. المسافة ${distText}، والوقت المتوقع ${mins} دقيقة. القيادة الآمنة أولاً.`;
}

export function formatTurnVoicePromptAr(
  distanceMeters: number,
  stepOrInstruction: string | RouteStep
): string {
  const step = typeof stepOrInstruction === 'string' ? null : stepOrInstruction;
  const arabicStreet = step?.streetName ? sanitizeArabicForTTS(step.streetName) : '';
  const roadPhrase = arabicStreet ? ` نحو ${arabicStreet}` : '';

  // Always rebuild maneuver phrase via our Arabic maneuver translator so zero raw English strings pass to TTS
  const translatedInstruction = step
    ? translateOSRMManeuver(
        step.maneuverType,
        step.maneuverModifier,
        arabicStreet || undefined
      ).text
    : sanitizeArabicForTTS(stepOrInstruction as string) || 'تابع السير في المسار';

  if (distanceMeters <= 50) {
    if (step) {
      if (step.maneuverType === 'on ramp' || step.maneuverType === 'off ramp') {
        return arabicStreet ? `خذ المخرج الآن${roadPhrase}` : 'خذ المخرج الآن';
      }
      if (step.icon === 'turn_left' || step.icon === 'turn_sharp_left') {
        return `الآن، اتجه يساراً${roadPhrase}`;
      }
      if (step.icon === 'turn_right' || step.icon === 'turn_sharp_right') {
        return `الآن، اتجه يميناً${roadPhrase}`;
      }
      if (step.icon === 'roundabout') {
        return `ادخل الفلكة الآن${roadPhrase}`;
      }
    }
    return `الآن، ${translatedInstruction}`;
  }

  if (step) {
    if (step.maneuverType === 'roundabout' || step.maneuverType === 'rotary') {
      const match = step.instruction.match(/رقم (\d+)/);
      const exitNum = match ? Number.parseInt(match[1], 10) : 0;
      const ord = ARABIC_ORDINALS[exitNum] ?? (exitNum > 0 ? `رقم ${exitNum}` : '');
      const exitPhrase = ord ? `وخذ المخرج ${ord}` : 'واتبع المسار';
      return `بعد ${formatDistanceAr(distanceMeters)}، ادخل الفلكة ${exitPhrase}${roadPhrase}`;
    }

    if (
      (step.icon === 'straight' || step.maneuverType === 'depart' || step.maneuverType === 'continue') &&
      arabicStreet
    ) {
      return `استمر للأمام على ${arabicStreet} لمسافة ${formatDistanceAr(distanceMeters)}`;
    }
  }

  return `بعد ${formatDistanceAr(distanceMeters)}، ${translatedInstruction}`;
}

export function formatRadarAlertVoiceAr(
  type: RoadAlertType,
  _distanceMeters?: number,
  mergedCount = 1
): string {
  switch (type) {
    case 'checkpoint':
      return 'انتبه، توجد سيطرة تفتيش أمامك، خفف السرعة.';
    case 'speed_camera':
      return 'تنبيه، كاميرا رادار سرعة أمامك، يرجى الالتزام بالسرعة المحددة.';
    case 'traffic':
      return 'يوجد ازدحام مروري أمامك، قد يتأخر الوصول قليلاً.';
    case 'speed_bump':
      if (mergedCount >= 2) {
        return 'انتبه، عدة مطبات متتالية أمامك، خفف السرعة.';
      }
      return 'انتبه، مطب أمامك، خفف السرعة.';
    case 'roadwork':
      return 'انتبه، مطب أو أعمال طريق أمامك.';
    case 'accident':
      return 'انتبه، يوجد حادث مروري أمامك، خفف السرعة.';
  }
}

export function formatSpeedWarningVoiceAr(): string {
  return 'تنبيه، لقد تجاوزت السرعة المحددة، يرجى التمهل.';
}

export function formatOffRouteVoiceAr(): string {
  return 'تم الخروج عن المسار، جاري إعادة حساب الطريق.';
}

export function formatArrivalVoiceAr(
  destinationName: string,
  side: 'right' | 'left' = 'right'
): string {
  const dest = sanitizeArabicForTTS(destinationName) || 'وجهتك';
  const sideAr = side === 'left' ? 'اليسار' : 'اليمين';
  return `لقد وصلت إلى وجهتك، ${dest}، على جهة ${sideAr}. رافقتك السلامة.`;
}
