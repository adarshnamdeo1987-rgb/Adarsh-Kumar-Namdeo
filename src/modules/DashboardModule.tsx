import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldAlert,
  Users,
  Building2,
  ClipboardCheck,
  Clock,
  Camera,
  QrCode,
  FileSpreadsheet,
  Siren,
  Database,
  CheckCircle2,
  XCircle,
  FileText,
  Eye,
  Send,
  ShieldCheck,
  Ban,
  Phone,
  Landmark,
  CalendarOff,
  UserCheck,
  Smartphone,
  Download,
  Copy,
  X,
  ExternalLink,
  KeyRound,
  ScanLine,
  MessageCircle,
  MessageSquare,
  Power,
  LogIn,
  LogOut,
  FileDown,
} from 'lucide-react';
import {
  ActiveTab,
  AttendanceRecord,
  Branch,
  CommMessage,
  CrmLead,
  GatePass,
  LeaveRequest,
  LoanRequest,
  OnboardingCandidate,
  PatrolLog,
  SafetyProtocol,
  SiteVisit,
  StaffDirectoryEntry,
  UserAccount,
} from '../types/hrms';
import {
  COMPANY_DEFAULT,
  buildEmployeeSmsDispatchUrl,
  buildEmployeeWhatsAppDispatchUrl,
  buildOnboardingCredentialsText,
  exportJoiningFormPdf,
  exportNewEmployeeAppQrPdf,
  generateJoiningCredentials,
  generateQrDataUrl,
  getAdminLoginUrl,
  getAppInstallUrl,
  resolveAppBaseUrl,
  resolveDirectApkLink,
} from '../utils/helpers';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { AndroidApkInstallModal } from '../components/PWABanner';
import { OnboardedEmployeeDetailsModal } from '../components/OnboardedEmployeeDetailsModal';
import { ReportsExportModal } from '../components/ReportsExportModal';

interface DashboardModuleProps {
  currentUser: UserAccount;
  branches: Branch[];
  attendance: AttendanceRecord[];
  patrols: PatrolLog[];
  gatePasses: GatePass[];
  onboarding: OnboardingCandidate[];
  loans: LoanRequest[];
  leaves: LeaveRequest[];
  siteVisits: SiteVisit[];
  leads: CrmLead[];
  protocols: SafetyProtocol[];
  messages: CommMessage[];
  staff?: StaffDirectoryEntry[];
  usersList?: UserAccount[];
  focusedGatePassId?: string | null;
  onClearFocusedGatePass?: () => void;
  onApproveOnboarding: (
    candidateId: string,
    decision: 'approved' | 'declined',
    joiningId?: string,
    tempPass?: string
  ) => Promise<void>;
  onToggleOnboardingStatus?: (
    candidateId: string,
    nextStatus: 'active' | 'inactive'
  ) => Promise<void>;
  onUpdateGatePassStatus: (
    passId: string,
    status: GatePass['status'],
    declineReason?: string
  ) => Promise<void>;
  onDecideLoan: (
    loanId: string,
    status: 'approved' | 'declined'
  ) => Promise<void>;
  onDecideLeave: (
    leaveId: string,
    status: 'approved' | 'declined'
  ) => Promise<void>;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  logoUrl?: string;
  appDownloadUrl?: string;
  apkDownloadUrl?: string;
  onNavigate: (tab: ActiveTab) => void;
  onSeedDemoData?: () => Promise<void>;
  seeding?: boolean;
}

type VerificationFilter =
  | 'all'
  | 'onboarding'
  | 'gate'
  | 'leaves'
  | 'loans';

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  currentUser,
  branches,
  attendance,
  patrols,
  gatePasses,
  onboarding,
  loans,
  leaves,
  siteVisits,
  leads,
  protocols,
  messages,
  staff = [],
  usersList = [],
  focusedGatePassId,
  onClearFocusedGatePass,
  onApproveOnboarding,
  onToggleOnboardingStatus,
  onUpdateGatePassStatus,
  onDecideLoan,
  onDecideLeave,
  companyName,
  companyEmail,
  companyPhone,
  logoUrl,
  appDownloadUrl,
  apkDownloadUrl,
  onNavigate,
  onSeedDemoData,
  seeding,
}) => {
  const [verificationFilter, setVerificationFilter] =
    useState<VerificationFilter>(() => (focusedGatePassId ? 'gate' : 'all'));
  const [expandedCandidateId, setExpandedCandidateId] = useState<string | null>(
    null
  );
  const [selectedEmployeeForDetails, setSelectedEmployeeForDetails] =
    useState<OnboardingCandidate | null>(null);
  const [gateDeclineReasons, setGateDeclineReasons] = useState<
    Record<string, string>
  >({});
  const [showAppQrModal, setShowAppQrModal] = useState(false);
  const [showReportsModal, setShowReportsModal] = useState(false);
  const [showAppQrScanner, setShowAppQrScanner] = useState(false);
  const [appQrDataUrl, setAppQrDataUrl] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedApkLink, setCopiedApkLink] = useState(false);
  const [copiedAdminLink, setCopiedAdminLink] = useState(false);
  const [qrScanError, setQrScanError] = useState('');
  const [showApkGuideModal, setShowApkGuideModal] = useState(false);
  const [updatingPassId, setUpdatingPassId] = useState<string | null>(null);

  const resolvedLogo = logoUrl || COMPANY_DEFAULT.defaultLogo;
  const portalUrl = useMemo(
    () => resolveAppBaseUrl(appDownloadUrl),
    [appDownloadUrl]
  );
  const resolvedAppInstallUrl = useMemo(
    () => getAppInstallUrl(appDownloadUrl),
    [appDownloadUrl]
  );
  const resolvedAdminLoginUrl = useMemo(
    () => getAdminLoginUrl(appDownloadUrl),
    [appDownloadUrl]
  );
  const apkLinks = useMemo(
    () => resolveDirectApkLink(apkDownloadUrl, appDownloadUrl),
    [apkDownloadUrl, appDownloadUrl]
  );

  useEffect(() => {
    if (!showAppQrModal) return;
    generateQrDataUrl(resolvedAppInstallUrl).then(setAppQrDataUrl);
  }, [showAppQrModal, resolvedAppInstallUrl]);

  const today = new Date().toISOString().slice(0, 10);
  const presentToday = attendance.filter(
    (a) =>
      a.dateStr === today &&
      (a.status === 'present' || a.status === 'late' || a.status === 'in_duty')
  ).length;

  const pendingGateList = useMemo(
    () => gatePasses.filter((g) => g.status === 'pending'),
    [gatePasses]
  );
  const activeGateCheckInOutList = useMemo(
    () =>
      gatePasses.filter(
        (g) => g.status === 'approved' || g.status === 'checked_in'
      ),
    [gatePasses]
  );
  const recentCheckedOutGateList = useMemo(
    () => gatePasses.filter((g) => g.status === 'checked_out').slice(0, 4),
    [gatePasses]
  );
  const pendingOnboardingList = useMemo(
    () => onboarding.filter((o) => o.status === 'pending_approval'),
    [onboarding]
  );
  const approvedOnboardingRecent = useMemo(
    () => onboarding.filter((o) => o.status === 'approved').slice(0, 4),
    [onboarding]
  );
  const pendingLeavesList = useMemo(
    () => leaves.filter((l) => l.status === 'pending'),
    [leaves]
  );
  const pendingLoansList = useMemo(
    () => loans.filter((l) => l.status === 'pending'),
    [loans]
  );

  const focusedPass = focusedGatePassId
    ? gatePasses.find((g) => g.id === focusedGatePassId) || null
    : null;

  const pendingGate = pendingGateList.length;
  const pendingOnboarding = pendingOnboardingList.length;
  const pendingLeaves = pendingLeavesList.length;
  const pendingLoans = pendingLoansList.length;
  const totalPendingApprovals =
    pendingGate + pendingOnboarding + pendingLeaves + pendingLoans;

  const verifiedPatrols = patrols.filter((p) => p.status === 'verified').length;

  const emergencyAlerts = messages
    .filter((m) => m.type === 'emergency_broadcast' || m.type === 'safety_alert')
    .slice(0, 2);

  const visibleProtocols = protocols.filter(
    (p) =>
      p.audience === 'all' ||
      (currentUser.role === 'client' && p.audience === 'clients') ||
      (currentUser.role !== 'client' && p.audience === 'employees')
  );

  const isClient = currentUser.role === 'client';
  const canSeed =
    (currentUser.role === 'admin' || currentUser.role === 'branch_manager') &&
    branches.length <= 1 &&
    onSeedDemoData;

  const canFinalApproveOnboarding =
    currentUser.role === 'admin' || currentUser.role === 'hr';
  const canVerifyGatePass =
    isClient ||
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor' ||
    currentUser.permissions.includes('approve_gate_pass');
  const canCheckInOutGate =
    !isClient || currentUser.permissions.includes('approve_gate_pass');

  const handleGateAction = async (
    passId: string,
    nextStatus: GatePass['status'],
    reason?: string
  ) => {
    setUpdatingPassId(passId);
    try {
      await onUpdateGatePassStatus(passId, nextStatus, reason);
    } finally {
      setUpdatingPassId((prev) => (prev === passId ? null : prev));
    }
  };

  const formatPassTime = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString([], {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };
  const canVerifyLeaves =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor';
  const canVerifyLoans =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.permissions.includes('manage_payroll');

  const branchMap = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches]
  );

  const getDispatchPayload = (c: OnboardingCandidate) => ({
    phone: c.phone,
    companyName,
    employeeName: c.fullName,
    branchName: branchMap.get(c.branchId) || c.branchId,
    joiningId: c.generatedJoiningId || '',
    tempPass: c.generatedTempPass || '',
    apkUrl: apkLinks.effectiveUrl,
    portalUrl,
  });

  const buildWhatsAppLink = (c: OnboardingCandidate) =>
    buildEmployeeWhatsAppDispatchUrl(getDispatchPayload(c));

  const buildSmsLink = (c: OnboardingCandidate) =>
    buildEmployeeSmsDispatchUrl(getDispatchPayload(c));

  const buildEmailLink = (c: OnboardingCandidate) => {
    const subject = `${companyName} — Official Login Credentials & Android APK Link (${c.generatedJoiningId || 'Onboarding'})`;
    const body = `${buildOnboardingCredentialsText(getDispatchPayload(c))}\n\nAssigned Branch: ${branchMap.get(c.branchId) || c.branchId}\nJoining Date: ${c.joiningDate || 'TBD'}\n\nRegards,\n${companyName} Operations (${companyEmail} | +91 ${companyPhone})`;
    return `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const activeDetailsCandidate = useMemo(() => {
    if (!selectedEmployeeForDetails) return null;
    return (
      onboarding.find((c) => c.id === selectedEmployeeForDetails.id) ||
      selectedEmployeeForDetails
    );
  }, [onboarding, selectedEmployeeForDetails]);

  return (
    <div className="space-y-8">
      {/* Emergency Broadcast Strip */}
      {emergencyAlerts.length > 0 && (
        <div className="rounded-xl border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Siren className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-red-900 dark:text-red-200">
                {emergencyAlerts[0].title || 'Emergency Operations Broadcast'}
              </p>
              <p className="text-xs text-red-800 dark:text-red-300 mt-0.5">
                {emergencyAlerts[0].body} · Issued by {emergencyAlerts[0].senderName}
              </p>
            </div>
          </div>
          {!isClient && (
            <button
              type="button"
              onClick={() => onNavigate('workforce')}
              className="text-xs font-medium text-red-700 dark:text-red-300 hover:underline whitespace-nowrap shrink-0"
            >
              Open Comms Center
            </button>
          )}
        </div>
      )}

      {/* Command Welcome & Quick Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-4">
          <div className="rounded-xl bg-white p-1.5 border border-slate-200 dark:border-slate-700 shadow-sm shrink-0">
            <img
              src={resolvedLogo}
              alt={companyName}
              className="w-16 h-14 object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {companyName} · {currentUser.designation} · ID {currentUser.empCode}
            </p>
            <h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
              Operations Command & Verification Dashboard
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!isClient && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('attendance')}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Camera className="w-4 h-4" />
                Live Selfie Punch
              </button>
              <button
                type="button"
                onClick={() => onNavigate('patrol_gate')}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <QrCode className="w-4 h-4" />
                Night Patrol & Gate
              </button>
              <button
                type="button"
                onClick={() => setShowAppQrModal(true)}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Smartphone className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                App &amp; APK QR
              </button>
            </>
          )}
          {isClient && (
            <button
              type="button"
              onClick={() => onNavigate('crm_visits')}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <FileSpreadsheet className="w-4 h-4" />
              View Site Visit Reports
            </button>
          )}
          {(!isClient || currentUser.permissions.includes('view_and_download')) && (
            <button
              type="button"
              onClick={() => setShowReportsModal(true)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-slate-800 border border-slate-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <FileDown className="w-4 h-4 text-blue-400" />
              All Reports (PDF)
            </button>
          )}
          {canSeed && (
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedDemoData}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              <Database className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              {seeding ? 'Loading Sample Sites...' : 'Load Sample Operations'}
            </button>
          )}
        </div>
      </div>

      {/* Admin & Employee Mobile App QR Download Modal */}
      {showAppQrModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={resolvedLogo}
                  alt={companyName}
                  className="w-11 h-10 rounded-lg object-contain bg-white border border-slate-200 p-1 shrink-0"
                />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    QR-Based Mobile App &amp; APK Download
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Scan with any Admin or Employee phone to install {companyName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAppQrModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex flex-col items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-5">
              {appQrDataUrl ? (
                <img
                  src={appQrDataUrl}
                  alt="Employee Mobile App QR Code"
                  className="w-48 h-48 rounded-lg bg-white p-2 border border-slate-200"
                />
              ) : (
                <div className="w-48 h-48 flex items-center justify-center text-xs text-slate-400">
                  Generating QR...
                </div>
              )}
              <p className="mt-3 text-[11px] text-center font-mono text-slate-600 dark:text-slate-300 break-all">
                {resolvedAppInstallUrl}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <a
                href={appQrDataUrl || '#'}
                download="securise-employee-app-qr.png"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Save QR PNG
              </a>
              <button
                type="button"
                onClick={() =>
                  exportNewEmployeeAppQrPdf({
                    installUrl: resolvedAppInstallUrl,
                    logoUrl: resolvedLogo,
                    companyName,
                    companyEmail,
                    companyPhone,
                  })
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <FileText className="w-3.5 h-3.5" />
                App QR Poster PDF
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(resolvedAppInstallUrl);
                    setCopiedLink(true);
                    setTimeout(() => setCopiedLink(false), 2500);
                  } catch {
                    // Ignore clipboard restrictions
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedLink ? 'Install Link Copied!' : 'Copy App Link'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setQrScanError('');
                  setShowAppQrScanner(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <ScanLine className="w-3.5 h-3.5 text-red-400" />
                Scan App QR
              </button>
            </div>

            {qrScanError && (
              <p className="text-[11px] text-red-600 dark:text-red-400 text-center">
                {qrScanError}
              </p>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                  Direct APK Download Link
                </span>
                {apkLinks.isDirectBinaryUrl ? (
                  <a
                    href={apkLinks.directFileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    download="SECURISE-SERVICES.apk"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    Download APK
                    <Download className="w-3 h-3" />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowApkGuideModal(true)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    Download APK
                    <Download className="w-3 h-3" />
                  </button>
                )}
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={apkLinks.effectiveUrl}
                  onClick={(e) => e.currentTarget.select()}
                  aria-label="Direct APK Download Link"
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        apkLinks.effectiveUrl
                      );
                      setCopiedApkLink(true);
                      setTimeout(() => setCopiedApkLink(false), 2500);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  {copiedApkLink ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                  <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Admin Panel Login Link
                </span>
                <a
                  href={resolvedAdminLoginUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  Open Admin Login
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  readOnly
                  value={resolvedAdminLoginUrl}
                  onClick={(e) => e.currentTarget.select()}
                  aria-label="Admin Panel Direct Login Link"
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                />
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        resolvedAdminLoginUrl
                      );
                      setCopiedAdminLink(true);
                      setTimeout(() => setCopiedAdminLink(false), 2500);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <Copy className="w-3 h-3" />
                  {copiedAdminLink ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Present Today</span>
            <Clock className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {presentToday}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Total logged: {attendance.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Active Branches</span>
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {branches.filter((b) => b.status === 'active').length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Geofence & QR enabled
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Verified Patrols</span>
            <ClipboardCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {verifiedPatrols}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Site visits: {siteVisits.length}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Pending Verifications</span>
            <Users className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {totalPendingApprovals}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {pendingOnboarding} Onboarding · {pendingGate} Gate · {pendingLeaves + pendingLoans} HR
          </p>
        </div>
      </div>

      {/* Focused Gate Pass Verification Banner (from WhatsApp Link) */}
      {focusedPass && (
        <section className="rounded-xl border-2 border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              WhatsApp Gate Pass Verification Request · {focusedPass.qrCode}
            </div>
            {onClearFocusedGatePass && (
              <button
                type="button"
                onClick={onClearFocusedGatePass}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                Dismiss
              </button>
            )}
          </div>
          <div className="grid sm:grid-cols-2 gap-2 text-xs text-slate-800 dark:text-slate-200">
            <div>
              <strong>Entry Type:</strong>{' '}
              <span className="uppercase">{focusedPass.passType}</span>
            </div>
            <div>
              <strong>Visitor / Vendor / Courier:</strong>{' '}
              {focusedPass.visitorName}
              {focusedPass.company ? ` (${focusedPass.company})` : ''}
            </div>
            <div>
              <strong>Purpose:</strong> {focusedPass.purpose}
            </div>
            <div>
              <strong>Concern Person:</strong> {focusedPass.hostName || '-'} (
              {focusedPass.concernPersonPhone || 'N/A'})
            </div>
          </div>
          {focusedPass.status === 'pending' ? (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <input
                type="text"
                value={gateDeclineReasons[focusedPass.id] || ''}
                onChange={(e) =>
                  setGateDeclineReasons((prev) => ({
                    ...prev,
                    [focusedPass.id]: e.target.value,
                  }))
                }
                placeholder="Optional decline reason (if cancelling entry)..."
                className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={updatingPassId === focusedPass.id}
                onClick={async () => {
                  await handleGateAction(focusedPass.id, 'approved');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                Approve Entry
              </button>
              <button
                type="button"
                disabled={updatingPassId === focusedPass.id}
                onClick={async () => {
                  await handleGateAction(
                    focusedPass.id,
                    'declined',
                    (gateDeclineReasons[focusedPass.id] || '').trim() ||
                      'Declined by concern person'
                  );
                  onClearFocusedGatePass?.();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                Decline & Cancel Entry
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Current Status:{' '}
                <span className="uppercase">
                  {focusedPass.status === 'declined'
                    ? 'ENTRY CANCELLED (DECLINED)'
                    : focusedPass.status.replace('_', ' ')}
                </span>
                {focusedPass.checkInTime && (
                  <span className="ml-2 font-normal text-slate-500">
                    · Checked In: {formatPassTime(focusedPass.checkInTime)}
                  </span>
                )}
                {focusedPass.checkOutTime && (
                  <span className="ml-2 font-normal text-slate-500">
                    · Checked Out: {formatPassTime(focusedPass.checkOutTime)}
                  </span>
                )}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {focusedPass.status === 'approved' && canCheckInOutGate && (
                  <button
                    type="button"
                    disabled={updatingPassId === focusedPass.id}
                    onClick={() => handleGateAction(focusedPass.id, 'checked_in')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                  >
                    <LogIn className="w-4 h-4" />
                    {updatingPassId === focusedPass.id ? 'Checking In...' : 'Check In'}
                  </button>
                )}
                {focusedPass.status === 'checked_in' && canCheckInOutGate && (
                  <button
                    type="button"
                    disabled={updatingPassId === focusedPass.id}
                    onClick={() => handleGateAction(focusedPass.id, 'checked_out')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    <LogOut className="w-4 h-4" />
                    {updatingPassId === focusedPass.id ? 'Checking Out...' : 'Check Out'}
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* CENTRAL APPROVAL & REQUEST VERIFICATION CENTER (DASHBOARD ONLY) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Central Approval & Request Verification Center
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                All organization verifications (HR/Super Admin Final Pre-Onboarding Approval, Gate Entry Verification, Time-Off & Loans) are processed strictly in Command Dashboard.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            {(
              [
                { id: 'all', label: `All (${totalPendingApprovals})` },
                { id: 'onboarding', label: `Pre-Onboarding (${pendingOnboarding})` },
                { id: 'gate', label: `Gate Passes (${pendingGate})` },
                { id: 'leaves', label: `Time Off (${pendingLeaves})` },
                { id: 'loans', label: `Loans (${pendingLoans})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setVerificationFilter(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  verificationFilter === t.id
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1. PRE-ONBOARDING FINAL APPROVAL QUEUE (HR / SUPER ADMIN ONLY) */}
        {(verificationFilter === 'all' || verificationFilter === 'onboarding') &&
          !isClient && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <span>
                    Pre-Onboarding Final Verification & Mobile App Authorization ({pendingOnboarding} Pending)
                  </span>
                </div>
                {!canFinalApproveOnboarding && (
                  <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                    Read-only: Final approval restricted to HR or Super Admin
                  </span>
                )}
              </div>

              {pendingOnboardingList.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 py-4 text-center text-xs text-slate-500">
                  No pending pre-onboarding dossiers awaiting HR / Super Admin approval.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 px-4">
                  {pendingOnboardingList.map((c) => {
                    const isExpanded = expandedCandidateId === c.id;
                    return (
                      <div key={c.id} className="py-4 space-y-3">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="flex items-start gap-3">
                            {c.employeePhotoUrl && (
                              <img
                                src={c.employeePhotoUrl}
                                alt={c.fullName}
                                className="w-11 h-11 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            )}
                            <div className="space-y-0.5 text-xs">
                              <div className="text-slate-500 dark:text-slate-400">
                                {c.designation} · {c.department} ·{' '}
                                {branchMap.get(c.branchId) || c.branchId}
                              </div>
                              <div className="text-sm font-semibold text-slate-900 dark:text-white">
                                {c.fullName} · {c.phone}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                Stage 1 Pre-Onboarding:{' '}
                                <strong className="text-emerald-700 dark:text-emerald-400">
                                  Done by {c.preOnboardingByName || 'Management Team'}
                                </strong>{' '}
                                · Checklist {(c.checklistCompleted || []).length}/13 · Police Verification:{' '}
                                {c.policeVerificationAvailable ? 'Available' : 'Not Available'}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedEmployeeForDetails(c)}
                              className="inline-flex items-center gap-1 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View Details
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCandidateId(isExpanded ? null : c.id)
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {isExpanded ? 'Hide Inline' : 'Inline Summary'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                exportJoiningFormPdf(
                                  c,
                                  branchMap.get(c.branchId) || c.branchId,
                                  companyName,
                                  companyEmail,
                                  companyPhone
                                )
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              Employee PDF
                            </button>
                            {canFinalApproveOnboarding ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const { joiningId, tempPass } =
                                      generateJoiningCredentials();
                                    onApproveOnboarding(
                                      c.id,
                                      'approved',
                                      joiningId,
                                      tempPass
                                    );
                                  }}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve & Authorize Mobile App
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onApproveOnboarding(c.id, 'declined')
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Decline
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                                Awaiting HR / Super Admin
                              </span>
                            )}
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 grid sm:grid-cols-2 gap-2 text-xs text-slate-700 dark:text-slate-300">
                            <div>
                              <strong>DOB / Email:</strong> {c.dob || '-'} · {c.email}
                            </div>
                            <div>
                              <strong>Aadhaar / PAN:</strong> {c.aadharNumber || '-'} /{' '}
                              {c.panNumber || '-'}
                            </div>
                            <div>
                              <strong>PF / ESIC:</strong> {c.pfNumber || '-'} /{' '}
                              {c.esicNumber || '-'}
                            </div>
                            <div>
                              <strong>Previous Co.:</strong>{' '}
                              {c.previousCompanyName || 'N/A'} ({c.previousCompanyPhone || '-'})
                            </div>
                            <div>
                              <strong>Father / Mother / Spouse:</strong>{' '}
                              {c.fatherName || '-'} / {c.motherName || '-'} /{' '}
                              {c.wifeName || '-'}
                            </div>
                            <div>
                              <strong>Nominee:</strong> {c.nomineeName || '-'} (
                              {c.nomineePercentage ?? 0}%) · Emergency:{' '}
                              {c.emergencyContact || '-'}
                            </div>
                            <div className="sm:col-span-2">
                              <strong>Bank:</strong> {c.bankAccountNumber || '-'} · IFSC:{' '}
                              {c.ifscCode || '-'} · {c.bankName || '-'} (
                              {c.bankBranchName || '-'})
                            </div>
                            <div className="sm:col-span-2">
                              <strong>Documents Attached:</strong>{' '}
                              {(c.documents || []).length} ·{' '}
                              <strong>Signatures:</strong>{' '}
                              {c.employeeSignatureUrl ? 'Employee Signed' : 'Missing'} /{' '}
                              {c.fieldOfficerSignatureUrl
                                ? `Field Officer (${c.fieldOfficerName || 'Verified'})`
                                : 'Missing'}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Recently Final-Approved Onboarding Credential Dispatch & Active/Deactivate */}
              {approvedOnboardingRecent.length > 0 && (
                <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                      Onboarded Employees — Quick Active/Deactivate & APK + Credential Dispatch
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('workforce')}
                      className="text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Open All Onboarded Staff
                    </button>
                  </div>
                  <div className="divide-y divide-emerald-100 dark:divide-emerald-900/50">
                    {approvedOnboardingRecent.map((c) => {
                      const isEmployeeActive =
                        (c.accountStatus || 'active') === 'active';
                      return (
                        <div
                          key={c.id}
                          className="py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 text-xs"
                        >
                          <div className="text-slate-800 dark:text-slate-200 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <strong>{c.fullName}</strong>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  isEmployeeActive
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {isEmployeeActive ? 'Active' : 'Deactivated'}
                              </span>
                              <span className="text-slate-500 dark:text-slate-400">
                                {c.phone}
                              </span>
                            </div>
                            <div>
                              ID:{' '}
                              <span className="font-mono font-semibold">
                                {c.generatedJoiningId}
                              </span>{' '}
                              · Pass:{' '}
                              <span className="font-mono font-semibold">
                                {c.generatedTempPass}
                              </span>
                              {c.finalApprovedByName && (
                                <span className="text-slate-500 dark:text-slate-400">
                                  {' '}
                                  · Approved by {c.finalApprovedByName} (
                                  {c.finalApprovedByRole?.toUpperCase()})
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => setSelectedEmployeeForDetails(c)}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Eye className="w-3 h-3" />
                              Details
                            </button>
                            {canFinalApproveOnboarding &&
                              onToggleOnboardingStatus && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onToggleOnboardingStatus(
                                      c.id,
                                      isEmployeeActive ? 'inactive' : 'active'
                                    )
                                  }
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                                    isEmployeeActive
                                      ? 'border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950'
                                      : 'bg-emerald-600 text-white hover:bg-emerald-700'
                                  }`}
                                >
                                  <Power className="w-3 h-3" />
                                  {isEmployeeActive ? 'Deactivate' : 'Activate'}
                                </button>
                              )}
                            <a
                              href={buildWhatsAppLink(c)}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-700"
                            >
                              <MessageCircle className="w-3 h-3" />
                              WhatsApp
                            </a>
                            <a
                              href={buildSmsLink(c)}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-slate-700 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                            >
                              <MessageSquare className="w-3 h-3" />
                              Message
                            </a>
                            <a
                              href={buildEmailLink(c)}
                              className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-blue-700"
                            >
                              <Send className="w-3 h-3" />
                              Email
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

        {/* 2. GATE PASS VERIFICATION QUEUE */}
        {(verificationFilter === 'all' || verificationFilter === 'gate') && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <Ban className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Gate Entry Verification Queue ({pendingGate} Pending)</span>
            </div>

            {pendingGateList.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 py-4 text-center text-xs text-slate-500">
                No pending gate entry approvals.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 px-4">
                {pendingGateList.map((gp) => (
                  <div key={gp.id} className="py-3.5 space-y-2.5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="text-xs space-y-0.5">
                        <div className="text-slate-500 dark:text-slate-400">
                          <span className="uppercase font-semibold">{gp.passType}</span> ·{' '}
                          {branchMap.get(gp.branchId) || gp.branchId} ·{' '}
                          <span className="font-mono">{gp.qrCode}</span>
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {gp.visitorName}
                          {gp.company ? ` (${gp.company})` : ''}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-2">
                          <span>Purpose: {gp.purpose}</span>
                          {gp.concernPersonPhone && (
                            <span className="inline-flex items-center gap-1 text-slate-500">
                              <Phone className="w-3 h-3" />
                              Concern: {gp.hostName || 'Host'} ({gp.concernPersonPhone})
                            </span>
                          )}
                        </div>
                      </div>

                      {canVerifyGatePass && (
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <input
                            type="text"
                            value={gateDeclineReasons[gp.id] || ''}
                            onChange={(e) =>
                              setGateDeclineReasons((prev) => ({
                                ...prev,
                                [gp.id]: e.target.value,
                              }))
                            }
                            placeholder="Decline reason (optional)"
                            className="w-44 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                          />
                          <button
                            type="button"
                            disabled={updatingPassId === gp.id}
                            onClick={() => handleGateAction(gp.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={updatingPassId === gp.id}
                            onClick={async () => {
                              await handleGateAction(
                                gp.id,
                                'declined',
                                (gateDeclineReasons[gp.id] || '').trim() ||
                                  'Declined in Dashboard'
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950 disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline & Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Approved & Active Gate Check-In / Check-Out Queue */}
            {(activeGateCheckInOutList.length > 0 || recentCheckedOutGateList.length > 0) && (
              <div className="pt-2 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    Approved Gate Entries · Check-In & Check-Out ({activeGateCheckInOutList.length} Active)
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('patrol_gate')}
                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Open Full Gate Register
                  </button>
                </div>

                {activeGateCheckInOutList.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/30 dark:bg-blue-950/15 px-4">
                    {activeGateCheckInOutList.map((gp) => (
                      <div
                        key={gp.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="text-slate-500 dark:text-slate-400">
                            <span className="uppercase font-semibold text-slate-700 dark:text-slate-200">
                              {gp.passType}
                            </span>{' '}
                            · {branchMap.get(gp.branchId) || gp.branchId} ·{' '}
                            <span className="font-mono">{gp.qrCode}</span>
                            {gp.vehicleNo ? ` · Vehicle: ${gp.vehicleNo}` : ''}
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {gp.visitorName}
                            {gp.company ? ` (${gp.company})` : ''}
                          </div>
                          <div className="text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span>Purpose: {gp.purpose}</span>
                            {gp.approvedByName && (
                              <span className="text-emerald-700 dark:text-emerald-400">
                                Approved by {gp.approvedByName}
                              </span>
                            )}
                            {gp.checkInTime && (
                              <span className="inline-flex items-center gap-1 text-blue-700 dark:text-blue-400 font-medium">
                                <Clock className="w-3 h-3" />
                                Checked In: {formatPassTime(gp.checkInTime)}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`rounded-md px-2 py-1 text-[11px] font-semibold capitalize ${
                              gp.status === 'checked_in'
                                ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                            }`}
                          >
                            {gp.status.replace('_', ' ')}
                          </span>
                          {gp.status === 'approved' && canCheckInOutGate && (
                            <button
                              type="button"
                              disabled={updatingPassId === gp.id}
                              onClick={() => handleGateAction(gp.id, 'checked_in')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                            >
                              <LogIn className="w-3.5 h-3.5" />
                              {updatingPassId === gp.id ? 'Checking In...' : 'Check In'}
                            </button>
                          )}
                          {gp.status === 'checked_in' && canCheckInOutGate && (
                            <button
                              type="button"
                              disabled={updatingPassId === gp.id}
                              onClick={() => handleGateAction(gp.id, 'checked_out')}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                            >
                              <LogOut className="w-3.5 h-3.5" />
                              {updatingPassId === gp.id ? 'Checking Out...' : 'Check Out'}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {recentCheckedOutGateList.length > 0 && (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 px-4">
                    {recentCheckedOutGateList.map((gp) => (
                      <div
                        key={gp.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300"
                      >
                        <div>
                          <span className="uppercase font-semibold">{gp.passType}</span>{' '}
                          · <strong className="text-slate-900 dark:text-white">{gp.visitorName}</strong>
                          {gp.company ? ` (${gp.company})` : ''} · {gp.qrCode}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {gp.checkInTime && <span>In: {formatPassTime(gp.checkInTime)}</span>}
                          {gp.checkOutTime && <span>Out: {formatPassTime(gp.checkOutTime)}</span>}
                          <span className="rounded bg-emerald-100 dark:bg-emerald-950 px-2 py-0.5 font-semibold text-emerald-800 dark:text-emerald-300">
                            Checked Out
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* 3. TIME-OFF / LEAVE VERIFICATION QUEUE */}
        {(verificationFilter === 'all' || verificationFilter === 'leaves') &&
          !isClient && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <CalendarOff className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <span>Time-Off Requests ({pendingLeaves} Pending)</span>
              </div>
              {pendingLeavesList.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 py-4 text-center text-xs text-slate-500">
                  No pending leave requests.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 px-4">
                  {pendingLeavesList.map((lv) => (
                    <div
                      key={lv.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white capitalize">
                          {lv.empName} · {lv.leaveType} Leave
                        </div>
                        <div className="text-slate-500 tabular-nums">
                          {lv.startDate} to {lv.endDate} · {lv.reason}
                        </div>
                      </div>
                      {canVerifyLeaves ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onDecideLeave(lv.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onDecideLeave(lv.id, 'declined')}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </div>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          Pending Review
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

        {/* 4. STAFF LOAN VERIFICATION QUEUE */}
        {(verificationFilter === 'all' || verificationFilter === 'loans') &&
          !isClient && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                <Landmark className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <span>Staff Advance & Loan Applications ({pendingLoans} Pending)</span>
              </div>
              {pendingLoansList.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 dark:border-slate-800 py-4 text-center text-xs text-slate-500">
                  No pending loan requests.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 px-4">
                  {pendingLoansList.map((l) => (
                    <div
                      key={l.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {l.empName} · INR {l.amount.toLocaleString('en-IN')}
                        </div>
                        <div className="text-slate-500 tabular-nums">
                          EMI: INR {l.monthlyEmi.toLocaleString('en-IN')}/mo × {l.tenureMonths}m ·{' '}
                          {l.reason}
                        </div>
                      </div>
                      {canVerifyLoans ? (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => onDecideLoan(l.id, 'approved')}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => onDecideLoan(l.id, 'declined')}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </div>
                      ) : (
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          Pending Review
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
      </section>

      {/* Main Content Split: Safety Protocols + Recent Operations */}
      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <ShieldAlert className="w-5 h-5 text-blue-600 dark:text-blue-400" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Safety Protocols & Guidelines
              </h3>
            </div>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {visibleProtocols.length} Active
            </span>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visibleProtocols.map((protocol) => (
              <div key={protocol.id} className="py-4 first:pt-3 last:pb-1">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{protocol.category}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{protocol.audience}</span>
                  <span className="ml-auto tabular-nums">{protocol.updatedAt}</span>
                </div>
                <h4 className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                  {protocol.title}
                </h4>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {protocol.summary}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Recent Attendance & Patrol Feed
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('attendance')}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              Open Full Register
            </button>
          </div>

          {attendance.length === 0 && patrols.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                No attendance or patrol entries recorded yet.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Record a live selfie punch or load sample operational sites to begin.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto mt-2">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 pr-4 font-medium">Personnel</th>
                    <th className="py-2.5 pr-4 font-medium">Date</th>
                    <th className="py-2.5 pr-4 font-medium">Method</th>
                    <th className="py-2.5 pr-4 font-medium">Geofence</th>
                    <th className="py-2.5 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {attendance.slice(0, 8).map((rec) => (
                    <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {rec.empName}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {rec.empCode} · {rec.checkInTime || '-'}
                        </div>
                      </td>
                      <td className="py-3 pr-4 tabular-nums text-slate-600 dark:text-slate-300">
                        {rec.dateStr}
                      </td>
                      <td className="py-3 pr-4 uppercase font-medium text-slate-700 dark:text-slate-300">
                        {rec.method}
                      </td>
                      <td className="py-3 pr-4 tabular-nums">
                        <span
                          className={
                            rec.withinGeofence
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }
                        >
                          {rec.withinGeofence ? 'Inside' : 'Outside'} ({rec.distanceMeters ?? 0}m)
                        </span>
                      </td>
                      <td className="py-3 text-right font-medium capitalize text-slate-900 dark:text-white">
                        {rec.status.replace('_', ' ')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {showAppQrScanner && (
        <CameraCaptureModal
          mode="qr"
          title="Scan Employee App Install QR"
          expectedQrHint="Point camera at a SECURISE App QR code to open the mobile install page"
          onClose={() => setShowAppQrScanner(false)}
          onCapture={(res) => {
            setShowAppQrScanner(false);
            const raw = (res.qrValue || '').trim();
            if (!raw) return;
            try {
              const parsed = new URL(raw, window.location.origin);
              if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                window.location.assign(parsed.toString());
              } else {
                setQrScanError('Scanned QR does not contain a valid web link.');
              }
            } catch {
              setQrScanError('Scanned QR does not contain a valid app URL.');
            }
          }}
        />
      )}

      {showApkGuideModal && (
        <AndroidApkInstallModal
          apkDownloadUrl={apkDownloadUrl}
          appDownloadUrl={appDownloadUrl}
          companyName={companyName}
          logoUrl={resolvedLogo}
          onClose={() => setShowApkGuideModal(false)}
        />
      )}

      {activeDetailsCandidate && (
        <OnboardedEmployeeDetailsModal
          candidate={activeDetailsCandidate}
          branchName={
            branchMap.get(activeDetailsCandidate.branchId) ||
            activeDetailsCandidate.branchId
          }
          companyName={companyName}
          companyEmail={companyEmail}
          companyPhone={companyPhone}
          logoUrl={resolvedLogo}
          appDownloadUrl={appDownloadUrl}
          apkDownloadUrl={apkDownloadUrl}
          canApproveAndManageStatus={canFinalApproveOnboarding}
          onApproveOnboarding={onApproveOnboarding}
          onToggleActiveStatus={onToggleOnboardingStatus}
          onClose={() => setSelectedEmployeeForDetails(null)}
        />
      )}

      {showReportsModal && (
        <ReportsExportModal
          currentUser={currentUser}
          branches={branches}
          staff={staff}
          usersList={usersList}
          attendance={attendance}
          siteVisits={siteVisits}
          gatePasses={gatePasses}
          leads={leads}
          patrols={patrols}
          companyName={companyName}
          companyEmail={companyEmail}
          companyPhone={companyPhone}
          companyLogoUrl={resolvedLogo}
          appDownloadUrl={appDownloadUrl}
          apkDownloadUrl={apkDownloadUrl}
          onClose={() => setShowReportsModal(false)}
        />
      )}
    </div>
  );
};
