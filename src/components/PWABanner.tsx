import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  RefreshCw,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import {
  COMPANY_DEFAULT,
  fetchLocalApkManifest,
  formatApkFileSize,
  LocalApkManifest,
  normalizeDirectApkUrl,
  resolveAppBaseUrl,
} from '../utils/helpers';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const AndroidApkInstallModal: React.FC<{
  apkDownloadUrl?: string;
  appDownloadUrl?: string;
  companyName?: string;
  logoUrl?: string;
  onClose: () => void;
}> = ({
  apkDownloadUrl,
  appDownloadUrl,
  companyName = COMPANY_DEFAULT.name,
  logoUrl = COMPANY_DEFAULT.defaultLogo,
  onClose,
}) => {
  const { isInstallable, isIOS, install } = usePWAInstall();
  const [copiedPortal, setCopiedPortal] = useState(false);
  const [localApk, setLocalApk] = useState<LocalApkManifest | null>(null);

  useEffect(() => {
    let active = true;
    fetchLocalApkManifest().then((manifest) => {
      if (active) setLocalApk(manifest);
    });
    return () => {
      active = false;
    };
  }, []);

  const normalizedApkUrl = normalizeDirectApkUrl(
    apkDownloadUrl || localApk?.downloadPath
  );
  const downloadFileName =
    localApk && !apkDownloadUrl ? localApk.fileName : 'SECURISE-SERVICES.apk';
  const portalUrl = resolveAppBaseUrl(appDownloadUrl);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <img
              src={logoUrl || COMPANY_DEFAULT.defaultLogo}
              alt={companyName}
              className="w-11 h-11 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0"
            />
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {companyName} Android App &amp; APK
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Unified Admin &amp; Employee Mobile App Installation
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close installer guide"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Option 1: Hosted .apk binary if available, or Instant PWA App Install */}
        {normalizedApkUrl ? (
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/40 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-emerald-900 dark:text-emerald-200">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              Direct Android APK Package Ready (Admin &amp; Employee)
            </div>
            <p className="text-xs text-emerald-800 dark:text-emerald-300 leading-relaxed">
              {localApk && !apkDownloadUrl ? (
                <>
                  Download <strong>{localApk.fileName}</strong> (v{localApk.versionName}
                  {localApk.sizeBytes ? ` · ${formatApkFileSize(localApk.sizeBytes)}` : ''}) directly from this portal and open it on your Android phone to install.
                </>
              ) : (
                <>
                  Tap below to download the single Android <code>.apk</code> file for both <strong>Admin Panel</strong> and <strong>Employee Field</strong> logins, then open the file on your Android phone to install.
                </>
              )}
            </p>
            <a
              href={normalizedApkUrl}
              target={normalizedApkUrl.startsWith('/downloads/') ? undefined : '_blank'}
              rel="noopener noreferrer"
              download={downloadFileName}
              className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Download className="w-4 h-4" />
              Download Android APK File
            </a>
          </div>
        ) : (
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/40 p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-blue-900 dark:text-blue-200">
              <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Install Mobile App Right Now (Admins &amp; Employees)
            </div>
            {isInstallable ? (
              <>
                <p className="text-xs text-blue-800 dark:text-blue-300 leading-relaxed">
                  Install <strong>{companyName}</strong> directly onto your Android phone home screen right now—one unified full-screen app supporting <strong>Admin Panel</strong>, GPS geofencing, live camera selfies, and <strong>Employee</strong> login.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await install();
                    onClose();
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Download className="w-4 h-4" />
                  Install Mobile App Now
                </button>
              </>
            ) : isIOS ? (
              <p className="text-xs text-blue-800 dark:text-blue-300 leading-relaxed">
                Open this portal in <strong>Safari</strong>, tap the <strong>Share</strong> icon, and tap <strong>Add to Home Screen</strong> to install for both Admin and Employee logins.
              </p>
            ) : (
              <ol className="text-xs text-blue-900 dark:text-blue-200 space-y-1.5 list-decimal list-inside leading-relaxed">
                <li>
                  Open the portal link below in <strong>Google Chrome</strong> on an Admin or Employee Android phone.
                </li>
                <li>
                  Tap the Chrome <strong>⋮ menu</strong> (top-right) and choose <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                </li>
                <li>
                  Open the <strong>SECURISE</strong> app icon—sign in via <strong>Google SSO</strong>, <strong>Admin ID &amp; Password</strong>, or <strong>Employee Joining ID</strong>.
                </li>
              </ol>
            )}
          </div>
        )}

        {/* Option 2: How Admin generates & hosts a standalone .apk file URL */}
        {!normalizedApkUrl && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Generate a Standalone <code>.apk</code> File (Free — 3 Ways)
            </p>
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Once built, place the APK in <code>public/downloads/SecurityGuardManagement.apk</code> (or paste a hosted URL in <strong>Admin Panel</strong>) to unlock instant direct downloads:
            </p>
            <ol className="text-[11px] text-slate-600 dark:text-slate-300 space-y-1.5 list-decimal list-inside leading-relaxed">
              <li>
                <strong>Project CLI Setup:</strong> Run <code>npm run apk:build</code> to build <code>android-guard-app/</code>, copy the APK to <code>public/downloads/SecurityGuardManagement.apk</code>, and update <code>public/downloads/apk-manifest.json</code>.
              </li>
              <li>
                <strong>Auto-Build (GitHub Actions):</strong> Run <code>Build Native Kotlin Guard APK</code> (<code>SecurityGuardManagement-debug.apk</code>) or <code>Build Android APK</code> (<code>SECURISE-SERVICES.apk</code>) and copy the release link into <strong>Admin Panel → Hosted Android APK File URL</strong>.
              </li>
              <li>
                <strong>Fastest (PWABuilder):</strong> Copy your portal URL below, open <strong>PWABuilder.com</strong> → Package for Stores → Android → download and host the APK.
              </li>
            </ol>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(portalUrl);
                    setCopiedPortal(true);
                    setTimeout(() => setCopiedPortal(false), 2500);
                  } catch {
                    // Ignore
                  }
                }}
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedPortal ? 'Portal URL Copied!' : 'Copy Portal URL'}
              </button>
              <a
                href={`https://www.pwabuilder.com/reportcard?site=${encodeURIComponent(
                  portalUrl
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 px-3 py-1.5 text-[11px] font-semibold text-white"
              >
                Open PWABuilder
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          Continue to Login
        </button>
      </div>
    </div>
  );
};

export const PWAInstallButton: React.FC<{
  apkDownloadUrl?: string;
  appDownloadUrl?: string;
}> = ({ apkDownloadUrl, appDownloadUrl }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(() => {
    if (typeof window === 'undefined') return false;
    const sp = new URLSearchParams(window.location.search);
    return sp.get('install') === '1' || sp.get('apk') === '1';
  });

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
        <AndroidApkInstallModal
          apkDownloadUrl={apkDownloadUrl}
          appDownloadUrl={appDownloadUrl}
          onClose={dismissInstallModal}
        />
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
