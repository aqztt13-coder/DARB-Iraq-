import React from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import { clearAllOfflineTileCache } from '../utils/offlineDownloader';
import { clearAllDarbLocalStorage } from '../utils/storage';

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class AppErrorBoundary extends React.Component<
  AppErrorBoundaryProps,
  AppErrorBoundaryState
> {
  constructor(props: AppErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
    };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      error,
    };
  }

  override componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    console.error('DARB Iraq runtime error caught by ErrorBoundary:', error, errorInfo);
  }

  private handleClearCacheAndReload = async () => {
    clearAllDarbLocalStorage();
    await clearAllOfflineTileCache();
    try {
      window.location.reload();
    } catch {
      this.setState({ hasError: false, error: null });
    }
  };

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  override render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const errorMessage =
      this.state.error?.message?.trim() || 'حدث خطأ غير متوقع أثناء عرض الواجهة.';

    return (
      <div
        dir="rtl"
        role="alert"
        data-testid="app-error-boundary"
        className="w-screen h-screen min-h-screen bg-[#0B1326] text-white flex items-center justify-center p-4"
      >
        <div className="w-full max-w-md rounded-3xl bg-[#0F172A] border border-slate-700 shadow-2xl p-6 flex flex-col gap-4 text-right">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-[#EF4444] flex items-center justify-center shrink-0">
              <AlertTriangle className="w-6 h-6" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-display font-extrabold text-lg text-white">
                حدث خطأ غير متوقع في تطبيق دَرْب
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">
                تم إيقاف العرض لحماية التطبيق من التوقف الكامل.
              </p>
            </div>
          </div>

          <div
            data-testid="error-boundary-message"
            className="rounded-2xl bg-slate-950/80 border border-slate-800 p-3.5 text-xs text-rose-300 font-mono break-words leading-relaxed"
            dir="ltr"
          >
            {errorMessage}
          </div>

          <div className="flex flex-col gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleClearCacheAndReload}
              className="w-full py-3 px-4 rounded-xl bg-[#0D9488] hover:bg-[#008378] text-white font-display font-bold text-sm shadow-lg flex items-center justify-center gap-2 transition-colors"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>مسح البيانات المؤقتة وإعادة التحميل</span>
            </button>

            <button
              type="button"
              onClick={this.handleRetry}
              className="w-full py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>إعادة المحاولة</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
