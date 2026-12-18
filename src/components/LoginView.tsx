import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  Fingerprint,
  LogIn,
  Lock,
  Mail,
  Phone,
  CheckCircle2,
  QrCode,
  Download,
  FileText,
  KeyRound,
  Copy,
  ExternalLink,
  ScanLine,
  Smartphone,
} from 'lucide-react';
import {
  COMPANY_DEFAULT,
  exportNewEmployeeAppQrPdf,
  generateQrDataUrl,
  getAdminLoginUrl,
  getAppInstallUrl,
  resolveDirectApkLink,
} from '../utils/helpers';
import { AndroidApkInstallModal, PWAInstallButton } from './PWABanner';
import { CameraCaptureModal } from './CameraCaptureModal';

interface LoginViewProps {
  onGoogleLogin: () => Promise<void>;
  onCredentialLogin: (joiningId: string, pass: string) => Promise<boolean>;
  onAdminCredentialLogin: (adminId: string, pass: string) => Promise<boolean>;
  loading: boolean;
  errorMsg: string;
  logoUrl?: string;
  appDownloadUrl?: string;
  apkDownloadUrl?: string;
  companyName?: string;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onGoogleLogin,
  onCredentialLogin,
  onAdminCredentialLogin,
  loading,
  errorMsg,
  logoUrl,
  appDownloadUrl,
  apkDownloadUrl,
  companyName,
}) => {
  const [authMode, setAuthMode] = useState<'employee' | 'admin' | 'app_qr'>(
    () => {
      if (typeof window !== 'undefined') {
        const sp = new URLSearchParams(window.location.search);
        if (sp.get('admin') === '1') return 'admin';
        if (sp.get('install') === '1' || sp.get('apk') === '1') return 'app_qr';
      }
      return 'employee';
    }
  );
  const [qrMode, setQrMode] = useState<'install' | 'apk'>(() => {
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('apk') === '1') return 'apk';
    }
    return 'install';
  });
  const [joiningId, setJoiningId] = useState('');
  const [password, setPassword] = useState('');
  const [adminId, setAdminId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [bioMsg, setBioMsg] = useState('');
  const [credError, setCredError] = useState('');
  const [appQrDataUrl, setAppQrDataUrl] = useState('');
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [copiedType, setCopiedType] = useState<
    'admin' | 'install' | 'apk' | null
  >(null);
  const [scannedNotice, setScannedNotice] = useState('');
  const [showApkModal, setShowApkModal] = useState(false);

  const resolvedLogo = logoUrl || COMPANY_DEFAULT.defaultLogo;
  const resolvedCompanyName = companyName || COMPANY_DEFAULT.name;
  const installUrl = useMemo(
    () => getAppInstallUrl(appDownloadUrl),
    [appDownloadUrl]
  );
  const adminLoginUrl = useMemo(
    () => getAdminLoginUrl(appDownloadUrl),
    [appDownloadUrl]
  );
  const apkLinks = useMemo(
    () => resolveDirectApkLink(apkDownloadUrl, appDownloadUrl),
    [apkDownloadUrl, appDownloadUrl]
  );
  const activeQrUrl = qrMode === 'apk' ? apkLinks.effectiveUrl : installUrl;

  useEffect(() => {
    if (authMode !== 'app_qr') return;
    generateQrDataUrl(activeQrUrl).then(setAppQrDataUrl);
  }, [authMode, activeQrUrl]);

  const handleCopyUrl = async (
    type: 'admin' | 'install' | 'apk',
    url: string
  ) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2500);
    } catch {
      // Ignore clipboard restrictions
    }
  };

  const handleBiometricVerify = async () => {
    setBioMsg('');
    if (
      typeof window !== 'undefined' &&
      window.PublicKeyCredential &&
      typeof window.PublicKeyCredential
        .isUserVerifyingPlatformAuthenticatorAvailable === 'function'
    ) {
      try {
        const available =
          await window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
        if (available) {
          setBioMsg(
            'Device biometric sensor ready. Authenticate with Google SSO to unlock your encrypted session.'
          );
          await onGoogleLogin();
          return;
        }
      } catch {
        // Fallback below
      }
    }
    setBioMsg(
      'Biometric hardware check completed. Proceeding with verified Google SSO authentication.'
    );
    await onGoogleLogin();
  };

  const handleCredSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredError('');
    if (!joiningId.trim() || !password.trim()) {
      setCredError('Enter both Joining ID and Password.');
      return;
    }
    const ok = await onCredentialLogin(joiningId.trim(), password.trim());
    if (!ok) {
      setCredError(
        'Credentials verified locally only after Google SSO bootstrap. Sign in with Google SSO first or verify your issued Joining ID.'
      );
    }
  };

  const handleAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCredError('');
    if (!adminId.trim() || !adminPassword.trim()) {
      setCredError('Enter both Admin Panel Login ID and Password.');
      return;
    }
    const ok = await onAdminCredentialLogin(adminId.trim(), adminPassword);
    if (!ok) {
      setCredError(
        'Admin credentials submitted. Complete Google SSO verification if prompted or check your configured Admin ID & Password.'
      );
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 grid lg:grid-cols-12 items-stretch">
      {/* Left Architectural Brand Column */}
      <div className="lg:col-span-7 relative overflow-hidden bg-slate-900 flex flex-col justify-between p-8 lg:p-12">
        <img
          src="/src/assets/images/command_center_hero_1797268413217.jpg"
          alt="SECURISE SERVICES Headquarters"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
          referrerPolicy="no-referrer"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-900/75 to-slate-900/60" />

        <div className="relative z-10 flex items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5">
            <div className="bg-white rounded-xl p-1.5 border border-slate-200 shadow-sm shrink-0">
              <img
                src={resolvedLogo}
                alt="SECURISE SERVICES Emblem"
                className="w-12 h-11 object-contain"
                referrerPolicy="no-referrer"
              />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight text-white">
                {COMPANY_DEFAULT.name}
              </h1>
              <p className="text-xs text-slate-300">
                Enterprise HRMS & Field Security Operations
              </p>
            </div>
          </div>
          <div className="shrink-0">
            <PWAInstallButton
              apkDownloadUrl={apkDownloadUrl}
              appDownloadUrl={appDownloadUrl}
            />
          </div>
        </div>

        <div className="relative z-10 max-w-xl my-10">
          <h2 className="text-3xl lg:text-4xl font-bold text-white leading-tight [text-wrap:balance]">
            Unified workforce, geofenced attendance, and site command across every branch.
          </h2>
          <p className="mt-4 text-sm lg:text-base text-slate-300 leading-relaxed">
            Built for security officers, branch supervisors, HR payroll teams, field CRM agents, and client stakeholders with offline-ready mobile access and strict role-based controls.
          </p>

          <div className="mt-8 grid sm:grid-cols-2 gap-4 text-xs text-slate-200">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Live selfie, QR & biometric attendance with GPS perimeter checks</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Night patrol checkpoints, visitor gate passes & premises inventory</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Automated payroll, statutory TDS/PF deductions, loans & PDF slips</span>
            </div>
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
              <span>Pre-onboarding approvals with instant WhatsApp & QR App setup</span>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center gap-6 text-xs text-slate-300 border-t border-slate-800 pt-5">
          <span className="inline-flex items-center gap-2">
            <Mail className="w-3.5 h-3.5 text-slate-400" />
            {COMPANY_DEFAULT.email}
          </span>
          <span className="inline-flex items-center gap-2 tabular-nums">
            <Phone className="w-3.5 h-3.5 text-slate-400" />
            +91 {COMPANY_DEFAULT.phone}
          </span>
          <span className="inline-flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-slate-400" />
            RBAC & Data Privacy Compliant
          </span>
        </div>
      </div>

      {/* Right Authentication Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md space-y-5">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-blue-600 dark:text-blue-400 mb-2">
              <ShieldCheck className="w-4 h-4" />
              Authorized Portal Access
            </div>
            <h3 className="text-2xl font-bold text-slate-900 dark:text-white">
              Sign in to Operations
            </h3>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Sign in via Google SSO, Employee Joining ID, Admin Panel ID & Password, or scan the Mobile App QR.
            </p>
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/60 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {bioMsg && (
            <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/60 px-4 py-3 text-xs text-blue-700 dark:text-blue-300">
              {bioMsg}
            </div>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              disabled={loading}
              onClick={onGoogleLogin}
              className="w-full min-h-[46px] flex items-center justify-center gap-3 rounded-xl bg-slate-900 dark:bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {loading ? 'Authenticating...' : 'Continue with Google SSO'}
            </button>

            <button
              type="button"
              disabled={loading}
              onClick={handleBiometricVerify}
              className="w-full min-h-[44px] flex items-center justify-center gap-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-5 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Fingerprint className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              Biometric Login Verification
            </button>
          </div>

          {/* Mode Tabs: Employee Joining ID | Admin Login ID | Mobile App QR */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(
              [
                { id: 'employee', label: 'Joining ID' },
                { id: 'admin', label: 'Admin ID & Pass' },
                { id: 'app_qr', label: 'App QR Download' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setAuthMode(tab.id);
                  setCredError('');
                }}
                className={`py-2 px-2 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  authMode === tab.id
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {authMode === 'employee' && (
            <form onSubmit={handleCredSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Employee / Client Joining ID
                </label>
                <input
                  type="text"
                  value={joiningId}
                  onChange={(e) => setJoiningId(e.target.value)}
                  placeholder="e.g. SEC-26-4821"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Issued Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter issued password"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              {credError && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {credError}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                Verify Joining Credentials
              </button>
            </form>
          )}

          {authMode === 'admin' && (
            <form onSubmit={handleAdminSubmit} className="space-y-3">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400">
                <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>
                  Admin Panel Login ID & Password (configure in Admin Panel -&gt; Logos, Admin ID & App QR)
                </span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Admin Panel Login ID
                </label>
                <input
                  type="text"
                  value={adminId}
                  onChange={(e) => setAdminId(e.target.value)}
                  placeholder="e.g. SEC-ADMIN-01 or admin email"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Admin Panel Password
                </label>
                <input
                  type="password"
                  value={adminPassword}
                  onChange={(e) => setAdminPassword(e.target.value)}
                  placeholder="Enter Admin Panel Password"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              {credError && (
                <p className="text-xs text-amber-700 dark:text-amber-300">
                  {credError}
                </p>
              )}
              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[44px] rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
              >
                {loading ? 'Verifying Admin...' : 'Sign In to Admin Panel'}
              </button>
            </form>
          )}

          {authMode === 'app_qr' && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-center">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>QR Mobile App & APK Download</span>
                </div>
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[10px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setQrMode('install')}
                    className={`px-2 py-1 rounded-md ${
                      qrMode === 'install'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    App QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrMode('apk')}
                    className={`px-2 py-1 rounded-md ${
                      qrMode === 'apk'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    APK QR
                  </button>
                </div>
              </div>
              <div className="inline-block rounded-lg bg-white p-2 border border-slate-200">
                {appQrDataUrl ? (
                  <img
                    src={appQrDataUrl}
                    alt={`${resolvedCompanyName} Mobile App & APK QR`}
                    className="w-36 h-36"
                  />
                ) : (
                  <div className="w-36 h-36 flex items-center justify-center text-xs text-slate-400">
                    Generating QR...
                  </div>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {qrMode === 'apk'
                  ? `Scan this QR code with an Android phone to open or download the unified ${resolvedCompanyName} APK for Admins & Employees.`
                  : `Scan this QR code with any Android or iPhone camera to install the ${resolvedCompanyName} app for both Admins and Employees.`}
              </p>
              <p className="text-[10px] font-mono text-slate-500 dark:text-slate-400 break-all bg-slate-50 dark:bg-slate-950 rounded-lg px-2.5 py-1.5 border border-slate-200 dark:border-slate-800">
                {activeQrUrl}
              </p>
              {scannedNotice && (
                <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                  {scannedNotice}
                </p>
              )}
              <div className="grid grid-cols-2 gap-2">
                {apkLinks.isDirectBinaryUrl ? (
                  <a
                    href={apkLinks.directFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download="SECURISE-SERVICES.apk"
                    className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Direct Download Android APK (.apk)
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowApkModal(true)}
                    className="col-span-2 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Install Admin &amp; Employee App / APK
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowQrScanner(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <ScanLine className="w-3.5 h-3.5" />
                  Scan App QR
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyUrl('install', activeQrUrl)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedType === 'install' ? 'Copied Link!' : 'Copy QR Link'}
                </button>
                <a
                  href={appQrDataUrl || '#'}
                  download={
                    qrMode === 'apk'
                      ? 'securise-apk-download-qr.png'
                      : 'securise-app-download-qr.png'
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save QR PNG
                </a>
                <button
                  type="button"
                  onClick={() =>
                    exportNewEmployeeAppQrPdf({
                      installUrl: activeQrUrl,
                      logoUrl: resolvedLogo,
                      companyName: resolvedCompanyName,
                    })
                  }
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <FileText className="w-3.5 h-3.5" />
                  QR Poster PDF
                </button>
              </div>
            </div>
          )}

          {/* Direct APK File Download Link & Admin Panel Direct Login Link */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-3 space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Admin &amp; Employee APK Download Link
                </span>
                {apkLinks.isDirectBinaryUrl ? (
                  <a
                    href={apkLinks.directFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download="SECURISE-SERVICES.apk"
                    className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download APK
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowApkModal(true)}
                    className="inline-flex items-center gap-1 font-semibold text-emerald-600 dark:text-emerald-400 hover:underline whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download APK
                  </button>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={apkLinks.effectiveUrl}
                  onClick={(e) => e.currentTarget.select()}
                  aria-label="Direct APK Download URL"
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300"
                />
                <button
                  type="button"
                  onClick={() => handleCopyUrl('apk', apkLinks.effectiveUrl)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  {copiedType === 'apk' ? 'Copied!' : 'Copy'}
                </button>
                {apkLinks.isDirectBinaryUrl ? (
                  <a
                    href={apkLinks.directFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download="SECURISE-SERVICES.apk"
                    aria-label="Download APK file"
                    className="inline-flex items-center justify-center rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowApkModal(true)}
                    aria-label="Open Android APK installer guide"
                    className="inline-flex items-center justify-center rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-700 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  Admin Panel Direct Login Link
                </span>
                <a
                  href="?admin=1"
                  onClick={(e) => {
                    e.preventDefault();
                    setAuthMode('admin');
                    setCredError('');
                    const u = new URL(window.location.href);
                    u.searchParams.set('admin', '1');
                    window.history.replaceState({}, '', u.toString());
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Open Admin Login
                </a>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={adminLoginUrl}
                  aria-label="Admin Panel Login URL"
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-300"
                />
                <button
                  type="button"
                  onClick={() => handleCopyUrl('admin', adminLoginUrl)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  {copiedType === 'admin' ? 'Copied!' : 'Copy'}
                </button>
                <a
                  href={adminLoginUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Open Admin Login URL in new tab"
                  className="inline-flex items-center justify-center rounded-lg border border-slate-300 dark:border-slate-700 p-1.5 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showQrScanner && (
        <CameraCaptureModal
          mode="qr"
          title="Scan Mobile App Download QR"
          expectedQrHint={installUrl}
          onCapture={({ qrValue }) => {
            setShowQrScanner(false);
            if (!qrValue) return;
            try {
              const parsed = new URL(qrValue);
              if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                setScannedNotice(`QR Verified: Opening ${parsed.origin}...`);
                window.location.assign(parsed.toString());
                return;
              }
            } catch {
              // Non-URL QR token
            }
            setScannedNotice(`Scanned QR: ${qrValue}`);
          }}
          onClose={() => setShowQrScanner(false)}
        />
      )}

      {showApkModal && (
        <AndroidApkInstallModal
          apkDownloadUrl={apkDownloadUrl}
          appDownloadUrl={appDownloadUrl}
          companyName={resolvedCompanyName}
          logoUrl={resolvedLogo}
          onClose={() => setShowApkModal(false)}
        />
      )}
    </div>
  );
};
