import React, { useState } from 'react';
import { Download, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        aria-label="تثبيت تطبيق درب"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#0D9488] text-white text-xs font-bold shadow-sm hover:bg-[#008378] transition-colors whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" aria-hidden="true" />
        <span>تثبيت</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="تثبيت التطبيق على آيفون"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
          <span>تثبيت</span>
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="ios-install-title"
              className="w-full max-w-sm rounded-2xl bg-white dark:bg-slate-900 p-5 shadow-2xl border border-slate-200 dark:border-slate-700 text-right"
            >
              <div className="flex items-center justify-between mb-3">
                <h3 id="ios-install-title" className="font-display font-bold text-base text-slate-900 dark:text-white">
                  تثبيت DARB Iraq – دَرْب
                </h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="إغلاق نافذة التثبيت"
                  className="w-9 h-9 rounded-full flex items-center justify-center text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                1. اضغط على زر <strong>المشاركة (Share)</strong> في شريط سفاري.
                <br />
                2. اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-4 w-full py-2.5 rounded-xl bg-[#0D9488] text-white text-sm font-bold"
              >
                حسناً
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

interface OfflineIndicatorProps {
  isNavigating?: boolean;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ isNavigating = false }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      data-testid="offline-status-pill"
      className={`fixed left-1/2 -translate-x-1/2 z-40 flex items-center gap-2 rounded-full bg-[#0F172A]/95 text-[#F59E0B] border border-[#F59E0B]/40 px-4 py-2 text-xs font-bold shadow-xl whitespace-nowrap max-w-[92vw] ${
        isNavigating ? 'top-[164px] lg:top-4' : 'top-[116px] lg:top-4'
      }`}
    >
      <WifiOff className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="truncate">وضع عدم الاتصال • تعمل الخرائط المحفوظة والـ GPS</span>
    </div>
  );
};

