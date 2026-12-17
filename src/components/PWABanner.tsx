import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, RefreshCw } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

import { normalizeDirectApkUrl } from '../utils/helpers';

export const PWAInstallButton: React.FC<{
  apkDownloadUrl?: string;
}> = ({ apkDownloadUrl }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return sp.get('install') === '1' || sp.get('apk') === '1';
  });

  const normalizedApkUrl = normalizeDirectApkUrl(apkDownloadUrl);

  const dismissInstallModal = () => {
    setShowInstallModal(false);
    if (
      typeof window !== 'undefined' &&
      (window.location.search.includes('install=') ||
        window.location.search.includes('apk='))
    ) {
      const url = new URL(window.location.href);
      url.searchParams.delete('install');
      url.searchParams.delete('apk');
      window.history.replaceState({}, '', url.toString());
    }
  };

  if (isInstalled && !showInstallModal) return null;

  return (
    <>
      {isInstallable && (
        <button
          type="button"
          onClick={install}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Download className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Install Mobile App
        </button>
      )}

      {!isInstallable && isIOS && (
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          Install iOS App
        </button>
      )}

      {!isInstallable && !isIOS && showInstallModal && (
        <button
          type="button"
          onClick={() => setShowInstallModal(true)}
          className="inline-flex items-center gap-2 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950 px-3 py-2 text-xs font-medium text-blue-700 dark:text-blue-300 whitespace-nowrap shrink-0 min-h-[40px]"
        >
          <Smartphone className="w-4 h-4" />
          Mobile App / APK
        </button>
      )}

      {showIOSGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Install SECURISE SERVICES on iOS
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              1. Tap the <strong>Share</strong> icon in Safari.<br />
              2. Select <strong>Add to Home Screen</strong> for offline field access.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-5 w-full rounded-lg bg-slate-900 dark:bg-blue-600 py-2.5 text-sm font-medium text-white hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {showInstallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/logo_697556f7.png"
                alt="SECURISE SERVICES"
                className="w-12 h-12 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
              />
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Install SECURISE Mobile App
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Android APK & Direct App Installer
                </p>
              </div>
            </div>

            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-2 leading-relaxed">
              {normalizedApkUrl ? (
                <p>
                  Tap <strong>Download Android APK</strong> below to download the Android application package directly, or install immediately to your home screen.
                </p>
              ) : isInstallable ? (
                <p>
                  Tap the button below to install <strong>SECURISE SERVICES</strong> directly onto your Android / mobile home screen.
                </p>
              ) : isIOS ? (
                <p>
                  In Safari, tap the <strong>Share</strong> icon and choose <strong>Add to Home Screen</strong> to install the app.
                </p>
              ) : (
                <p>
                  Open your mobile browser menu (⋮ in Chrome) and tap <strong>Install App</strong> or <strong>Add to Home Screen</strong> to install directly on Android.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              {normalizedApkUrl && (
                <a
                  href={normalizedApkUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  download="SECURISE-SERVICES.apk"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <Download className="w-4 h-4" />
                  Download Android APK File
                </a>
              )}
              {isInstallable && (
                <button
                  type="button"
                  onClick={async () => {
                    await install();
                    dismissInstallModal();
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Download className="w-4 h-4" />
                  Install Mobile App Now
                </button>
              )}
              <button
                type="button"
                onClick={dismissInstallModal}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Continue to Sign In
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC<{
  queuedCount?: number;
  onSyncNow?: () => void;
}> = ({ queuedCount = 0, onSyncNow }) => {
  const isOnline = useOnlineStatus();

  if (isOnline && queuedCount === 0) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-4 left-4 z-50 flex items-center gap-3 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/95 px-3.5 py-2 text-xs font-medium text-amber-900 dark:text-amber-100 shadow-lg">
      {!isOnline ? (
        <>
          <WifiOff className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>
            Offline Field Mode — Punches & patrol logs queued locally ({queuedCount})
          </span>
        </>
      ) : (
        <>
          <span>{queuedCount} offline record(s) ready to sync</span>
          {onSyncNow && (
            <button
              type="button"
              onClick={onSyncNow}
              className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2.5 py-1 text-white hover:bg-amber-700 transition-colors whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Sync Now
            </button>
          )}
        </>
      )}
    </div>
  );
};
