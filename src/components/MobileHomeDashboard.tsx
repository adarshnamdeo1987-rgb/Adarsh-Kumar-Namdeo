import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Hourglass,
  RefreshCw,
  CheckCircle2,
  XCircle,
  X,
  ShieldCheck,
  MapPin,
  FileSpreadsheet,
  Wallet,
  QrCode,
  Users,
  Settings,
  Smartphone,
  LogOut,
  Siren,
  Copy,
  ExternalLink,
  KeyRound,
  ScanLine,
  Download,
  FileText,
  Send,
  Eye,
  MessageCircle,
  MessageSquare,
  Power,
  UserCheck,
  LogIn,
  Briefcase,
  FileDown,
  CalendarDays,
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
  ShiftSchedule,
  SiteVisit,
  StaffDirectoryEntry,
  UserAccount,
} from '../types/hrms';
import {
  COMPANY_DEFAULT,
  buildEmployeeSmsDispatchUrl,
  buildEmployeeWhatsAppDispatchUrl,
  exportAllSiteVisitsPdf,
  exportCrmLeadsPdf,
  exportGatePassReportPdf,
  exportNewEmployeeAppQrPdf,
  exportPatrolLogsPdf,
  formatDurationHMS,
  formatMinutesAsHm,
  generateJoiningCredentials,
  generateQrDataUrl,
  getAdminLoginUrl,
  getAppInstallUrl,
  resolveAppBaseUrl,
  resolveDirectApkLink,
} from '../utils/helpers';
import { CameraCaptureModal } from './CameraCaptureModal';
import { AndroidApkInstallModal } from './PWABanner';
import { OnboardedEmployeeDetailsModal } from './OnboardedEmployeeDetailsModal';
import { ReportsExportModal } from './ReportsExportModal';
import { AttendanceCalendarView } from './AttendanceCalendarView';

export interface MobileHomeDashboardProps {
  currentUser: UserAccount;
  branches: Branch[];
  staff?: StaffDirectoryEntry[];
  usersList?: UserAccount[];
  attendance: AttendanceRecord[];
  shifts: ShiftSchedule[];
  patrols: PatrolLog[];
  gatePasses: GatePass[];
  onboarding: OnboardingCandidate[];
  loans: LoanRequest[];
  leaves: LeaveRequest[];
  siteVisits: SiteVisit[];
  leads: CrmLead[];
  messages: CommMessage[];
  queuedCount: number;
  online: boolean;
  geofenceStatus: {
    insideAssignedSite: boolean;
    nearestBranch: Branch | null;
    distanceMeters: number | null;
  };
  onRefreshStatus: () => Promise<void>;
  onSyncStatus: () => Promise<void>;
  onPunchOutActive: (rec: AttendanceRecord) => Promise<void>;
  onPunchOutAndSignOut?: (rec: AttendanceRecord) => Promise<void>;
  onOpenAttendanceAction: (action: 'selfie' | 'qr' | 'remote') => void;
  onNavigate: (tab: ActiveTab) => void;
  onNavigateSubTab: (tab: ActiveTab, subTab: string) => void;
  onOpenAppQr?: () => void;
  companyName?: string;
  companyEmail?: string;
  companyPhone?: string;
  logoUrl?: string;
  appDownloadUrl?: string;
  apkDownloadUrl?: string;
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
}

function formatDisplayDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const dayNum = String(dt.getDate()).padStart(2, '0');
  return `${weekdays[dt.getDay()]}, ${dayNum}-${months[dt.getMonth()]}-${dt.getFullYear()}`;
}

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  const yyyy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getElapsedSecondsSinceCheckIn(
  rec: AttendanceRecord,
  nowMs: number
): number {
  if (rec.checkInIso) {
    const startMs = new Date(rec.checkInIso).getTime();
    if (Number.isFinite(startMs)) {
      return Math.max(0, Math.floor((nowMs - startMs) / 1000));
    }
  }
  if (rec.dateStr && rec.checkInTime) {
    const startMs = new Date(`${rec.dateStr}T${rec.checkInTime}:00`).getTime();
    if (Number.isFinite(startMs)) {
      return Math.max(0, Math.floor((nowMs - startMs) / 1000));
    }
  }
  return 0;
}

/* Custom crisp duotone slate + coral-red SVG icons matching the mobile UI aesthetic */
const IconSelfiePunch = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <path
      d="M7 12.5C7 11.4 7.9 10.5 9 10.5H12L13.5 8.5H20.5L22 10.5H25C26.1 10.5 27 11.4 27 12.5V23.5C27 24.6 26.1 25.5 25 25.5H9C7.9 25.5 7 24.6 7 23.5V12.5Z"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <circle cx="17" cy="16.5" r="2.6" stroke="#ef4444" strokeWidth="2" />
    <path
      d="M12.5 23C13.3 20.9 15 19.8 17 19.8C19 19.8 20.7 20.9 21.5 23"
      stroke="#ef4444"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <path
      d="M23.5 22L25.5 24L29.5 19.5"
      stroke="#ef4444"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconQrPunch = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <path
      d="M8 13V9.5C8 8.7 8.7 8 9.5 8H13M23 8H26.5C27.3 8 28 8.7 28 9.5V13M8 23V26.5C8 27.3 8.7 28 9.5 28H13"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <rect
      x="11.5"
      y="11.5"
      width="5"
      height="5"
      rx="0.8"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.8"
    />
    <rect
      x="19.5"
      y="11.5"
      width="5"
      height="5"
      rx="0.8"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.8"
    />
    <rect
      x="11.5"
      y="19.5"
      width="5"
      height="5"
      rx="0.8"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.8"
    />
    <path
      d="M20.5 23.5L23.2 26.2L28.8 20.5"
      stroke="#ef4444"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconTeamPunch = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <circle
      cx="18"
      cy="12"
      r="2.8"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.9"
    />
    <circle
      cx="11"
      cy="13.5"
      r="2.3"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.9"
    />
    <circle
      cx="25"
      cy="13.5"
      r="2.3"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.9"
    />
    <path
      d="M7.5 24.5V21C7.5 19.3 8.8 18 10.5 18H13M14.5 24.5V20.5C14.5 18.8 15.8 17.5 17.5 17.5H18.5C20.2 17.5 21.5 18.8 21.5 20.5V24.5"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <rect
      x="15.5"
      y="20.5"
      width="10"
      height="5.5"
      rx="1.5"
      stroke="#ef4444"
      strokeWidth="2"
      className="fill-slate-100 dark:fill-slate-800"
    />
    <path
      d="M23.5 20.5L25.5 22.5L29.5 18.5"
      stroke="#ef4444"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconRemotePunch = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <path
      d="M7.5 17L18 8.5L28.5 17"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M10.5 15.5V26.5H23"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="17.5" cy="17" r="2.3" stroke="#ef4444" strokeWidth="1.9" />
    <path
      d="M13.5 23.5C14.2 21.4 15.7 20.4 17.5 20.4C19.3 20.4 20.8 21.4 21.5 23.5"
      stroke="#ef4444"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <path
      d="M23.5 23.5L25.6 25.6L29.5 21.2"
      stroke="#ef4444"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconWebPunch = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <rect
      x="7.5"
      y="9.5"
      width="21"
      height="16.5"
      rx="2"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.9"
    />
    <path
      d="M7.5 14H28.5"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.8"
    />
    <circle
      cx="17.5"
      cy="20"
      r="4.2"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.7"
    />
    <path
      d="M17.5 15.8C18.8 17.3 18.8 22.7 17.5 24.2M13.5 20H21.5"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.5"
    />
    <path
      d="M23 23.2L25.2 25.4L29.6 20.8"
      stroke="#ef4444"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconSyncStatus = ({ spinning }: { spinning?: boolean }) => (
  <svg
    viewBox="0 0 36 36"
    className={`w-7 h-7 ${spinning ? 'animate-spin' : ''}`}
    fill="none"
  >
    <path
      d="M25.5 15.5C24.4 12.1 21.4 9.8 17.8 9.8C14.1 9.8 11 12.2 10 15.6"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M10.5 20.5C11.6 23.9 14.6 26.2 18.2 26.2C21.9 26.2 25 23.8 26 20.4"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
    <path
      d="M22.5 15.2L26.2 16.5L27.3 12.7"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path d="M8 21.5L13.2 20L10.8 24.8Z" fill="#ef4444" />
  </svg>
);

const IconRequests = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <path
      d="M9 10L27 18L9 26L13.2 18L9 10Z"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M11 14.5L18.5 18L11 21.5"
      stroke="#ef4444"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconApprovals = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <circle
      cx="18"
      cy="18"
      r="9.5"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
    />
    <path
      d="M13.5 18.2L16.6 21.3L22.8 14.8"
      stroke="#ef4444"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconProjects = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <path
      d="M8.5 12C8.5 10.9 9.4 10 10.5 10H15L17 12.5H25.5C26.6 12.5 27.5 13.4 27.5 14.5V24C27.5 25.1 26.6 26 25.5 26H10.5C9.4 26 8.5 25.1 8.5 24V12Z"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <rect x="20" y="15.5" width="4" height="3.2" rx="0.6" fill="#ef4444" />
    <rect x="20" y="20.5" width="4" height="3.2" rx="0.6" fill="#ef4444" />
    <path
      d="M13 19.5H20M16.5 17V22H20"
      stroke="#ef4444"
      strokeWidth="1.7"
      strokeLinecap="round"
    />
  </svg>
);

const IconTasks = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <rect
      x="10"
      y="9"
      width="16"
      height="18.5"
      rx="2"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
    />
    <path
      d="M13.5 14.5L15 16L17.8 13"
      stroke="#ef4444"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M13.5 20.5L15 22L17.8 19"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M20 14.5H23.2M20 20.5H23.2"
      stroke="#ef4444"
      strokeWidth="2"
      strokeLinecap="round"
    />
  </svg>
);

const IconVisitPlan = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <path
      d="M18 28.5C18 28.5 25.5 21.8 25.5 15.5C25.5 11.4 22.1 8 18 8C13.9 8 10.5 11.4 10.5 15.5C10.5 21.8 18 28.5 18 28.5Z"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M14.2 14.2L16.8 16.8L22 11.5"
      stroke="#ef4444"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M15 22.5C16.5 20 19.5 20 20.5 17.5"
      stroke="#ef4444"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

const IconVisitPunch = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <path
      d="M18 28.5C18 28.5 25.5 21.8 25.5 15.5C25.5 11.4 22.1 8 18 8C13.9 8 10.5 11.4 10.5 15.5C10.5 21.8 18 28.5 18 28.5Z"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <circle
      cx="18"
      cy="15.2"
      r="4.2"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.5"
    />
    <path
      d="M15.8 15.3L17.4 16.9L20.5 13.7"
      stroke="#ef4444"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </svg>
);

const IconTravelMap = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <path
      d="M11 26.5C11 23.8 14.5 23 18 22.5C22 22 23.5 20.2 21.5 18.8C19.5 17.4 14.5 17 16 14.5"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2.3"
      strokeLinecap="round"
    />
    <path
      d="M21 19C21 19 25 15.3 25 12C25 9.8 23.2 8 21 8C18.8 8 17 9.8 17 12C17 15.3 21 19 21 19Z"
      stroke="#ef4444"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <circle cx="21" cy="12" r="1.3" fill="#ef4444" />
  </svg>
);

const IconReport = () => (
  <svg viewBox="0 0 36 36" className="w-7 h-7" fill="none">
    <rect
      x="10.5"
      y="8.5"
      width="15"
      height="19"
      rx="2"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="2"
    />
    <rect x="13.5" y="19" width="2" height="5" fill="#ef4444" />
    <rect x="17" y="16" width="2" height="8" fill="#ef4444" />
    <rect x="20.5" y="13.5" width="2" height="10.5" fill="#ef4444" />
    <path
      d="M13.5 12H19.5"
      className="stroke-slate-800 dark:stroke-slate-100"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

export const MobileHomeDashboard: React.FC<MobileHomeDashboardProps> = ({
  currentUser,
  branches,
  staff = [],
  usersList = [],
  attendance,
  shifts,
  patrols,
  gatePasses,
  onboarding,
  loans,
  leaves,
  siteVisits,
  leads,
  messages,
  queuedCount,
  online,
  geofenceStatus,
  onRefreshStatus,
  onSyncStatus,
  onPunchOutActive,
  onPunchOutAndSignOut,
  onOpenAttendanceAction,
  onNavigate,
  onNavigateSubTab,
  onOpenAppQr,
  companyName = COMPANY_DEFAULT.name,
  companyEmail = COMPANY_DEFAULT.email,
  companyPhone = COMPANY_DEFAULT.phone,
  logoUrl = COMPANY_DEFAULT.defaultLogo,
  appDownloadUrl,
  apkDownloadUrl,
  onApproveOnboarding,
  onToggleOnboardingStatus,
  onUpdateGatePassStatus,
  onDecideLoan,
  onDecideLeave,
}) => {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [refreshing, setRefreshing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [showApprovalsSheet, setShowApprovalsSheet] = useState(false);
  const [showReportsSheet, setShowReportsSheet] = useState(false);
  const [showFullReportsModal, setShowFullReportsModal] = useState(false);
  const [showCalendarSheet, setShowCalendarSheet] = useState(false);
  const [showAppQrSheet, setShowAppQrSheet] = useState(false);
  const [showQrScanner, setShowQrScanner] = useState(false);
  const [appQrDataUrl, setAppQrDataUrl] = useState('');
  const [copiedAppLink, setCopiedAppLink] = useState(false);
  const [copiedApkLink, setCopiedApkLink] = useState(false);
  const [copiedAdminLink, setCopiedAdminLink] = useState(false);
  const [qrScanError, setQrScanError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [showApkGuideModal, setShowApkGuideModal] = useState(false);
  const [selectedEmployeeForDetails, setSelectedEmployeeForDetails] =
    useState<OnboardingCandidate | null>(null);
  const [updatingPassId, setUpdatingPassId] = useState<string | null>(null);
  const [punchingOut, setPunchingOut] = useState(false);

  const portalUrl = useMemo(
    () => resolveAppBaseUrl(appDownloadUrl),
    [appDownloadUrl]
  );
  const resolvedInstallUrl = useMemo(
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
    if (!showAppQrSheet) return;
    generateQrDataUrl(resolvedInstallUrl).then(setAppQrDataUrl);
  }, [showAppQrSheet, resolvedInstallUrl]);

  const isClient = currentUser.role === 'client';

  // Active live shift for current user
  const activeOpenRecord = useMemo(
    () =>
      attendance.find(
        (r) =>
          r.uid === currentUser.uid &&
          !r.checkOutTime &&
          r.status !== 'absent'
      ) || null,
    [attendance, currentUser.uid]
  );

  // Live timer tick every 1s when user is punched in
  useEffect(() => {
    if (!activeOpenRecord) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeOpenRecord]);

  // Selected date record for current user
  const selectedDayRecord = useMemo(() => {
    const matches = attendance.filter(
      (r) => r.uid === currentUser.uid && r.dateStr === selectedDate
    );
    return (
      matches.find((r) => !r.checkOutTime && r.status !== 'absent') ||
      matches[0] ||
      null
    );
  }, [attendance, currentUser.uid, selectedDate]);

  const myTodayShift = useMemo(() => {
    const list = shifts.filter(
      (s) => s.assignedUid === currentUser.uid && s.dateStr === selectedDate
    );
    return list[0] || null;
  }, [shifts, currentUser.uid, selectedDate]);

  const targetHours =
    selectedDayRecord?.assignedDutyHours ||
    myTodayShift?.dutyHours ||
    currentUser.assignedDutyHours ||
    8;

  // Format In-Hrs display
  const inHrsDisplay = useMemo(() => {
    if (!selectedDayRecord) return '--:--';
    if (selectedDayRecord.status === 'absent') return '00:00';
    if (!selectedDayRecord.checkOutTime) {
      const elapsedSec = getElapsedSecondsSinceCheckIn(
        selectedDayRecord,
        nowMs
      );
      const hh = String(Math.floor(elapsedSec / 3600)).padStart(2, '0');
      const mm = String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, '0');
      return `${hh}:${mm}`;
    }
    if (typeof selectedDayRecord.workedMinutes === 'number') {
      const hh = String(
        Math.floor(selectedDayRecord.workedMinutes / 60)
      ).padStart(2, '0');
      const mm = String(selectedDayRecord.workedMinutes % 60).padStart(2, '0');
      return `${hh}:${mm}`;
    }
    if (typeof selectedDayRecord.workedHours === 'number') {
      const mins = Math.round(selectedDayRecord.workedHours * 60);
      return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
    }
    return '--:--';
  }, [selectedDayRecord, nowMs]);

  const statusHeadline = useMemo(() => {
    if (refreshing) return 'Refreshing GPS & Shift...';
    if (selectedDayRecord) {
      if (!selectedDayRecord.checkOutTime && selectedDayRecord.status !== 'absent') {
        const elapsed = getElapsedSecondsSinceCheckIn(selectedDayRecord, nowMs);
        return `On Duty · ${formatDurationHMS(elapsed)}`;
      }
      if (selectedDayRecord.status === 'present') {
        return `Present · ${formatMinutesAsHm(selectedDayRecord.workedMinutes || 0)}`;
      }
      if (selectedDayRecord.status === 'half_day') {
        return `Half Day · ${formatMinutesAsHm(selectedDayRecord.workedMinutes || 0)}`;
      }
      if (selectedDayRecord.status === 'late') {
        return `Late / Completed · ${formatMinutesAsHm(selectedDayRecord.workedMinutes || 0)}`;
      }
      if (selectedDayRecord.status === 'absent') {
        return 'Marked Absent';
      }
    }
    return selectedDate === todayStr
      ? `Ready to Punch In (${targetHours}h Shift)`
      : 'No Attendance Logged';
  }, [refreshing, selectedDayRecord, nowMs, selectedDate, todayStr, targetHours]);

  const statusSubline = useMemo(() => {
    if (geofenceStatus.nearestBranch) {
      const dist = geofenceStatus.distanceMeters;
      return `${geofenceStatus.nearestBranch.name}${
        dist !== null
          ? ` · ${dist}m ${geofenceStatus.insideAssignedSite ? '(Inside Geofence)' : '(Outside Geofence)'}`
          : ''
      }`;
    }
    if (lastSyncedAt) return `Last synced at ${lastSyncedAt}`;
    return online ? 'Live GPS & Cloud Sync Active' : `Offline Mode · ${queuedCount} pending`;
  }, [geofenceStatus, lastSyncedAt, online, queuedCount]);

  // Pending approvals counters
  const pendingGate = useMemo(
    () => gatePasses.filter((g) => g.status === 'pending'),
    [gatePasses]
  );
  const activeGateCheckList = useMemo(
    () =>
      gatePasses.filter(
        (g) => g.status === 'approved' || g.status === 'checked_in'
      ),
    [gatePasses]
  );
  const pendingOnboarding = useMemo(
    () => onboarding.filter((o) => o.status === 'pending_approval'),
    [onboarding]
  );
  const pendingLeaves = useMemo(
    () => leaves.filter((l) => l.status === 'pending'),
    [leaves]
  );
  const pendingLoans = useMemo(
    () => loans.filter((l) => l.status === 'pending'),
    [loans]
  );
  const totalPendingApprovals =
    pendingGate.length +
    pendingOnboarding.length +
    pendingLeaves.length +
    pendingLoans.length;

  const canApproveOnboarding =
    currentUser.role === 'admin' || currentUser.role === 'hr';
  const canApproveGate =
    isClient ||
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor' ||
    currentUser.permissions.includes('approve_gate_pass');
  const canCheckInOutGate =
    !isClient || currentUser.permissions.includes('approve_gate_pass');
  const canApproveHr =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor';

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

  const emergencyAlert = useMemo(
    () =>
      messages.find(
        (m) => m.type === 'emergency_broadcast' || m.type === 'safety_alert'
      ) || null,
    [messages]
  );

  const branchMap = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches]
  );

  const approvedOnboardingRecent = useMemo(
    () => onboarding.filter((o) => o.status === 'approved').slice(0, 6),
    [onboarding]
  );

  const activeDetailsCandidate = useMemo(() => {
    if (!selectedEmployeeForDetails) return null;
    return (
      onboarding.find((c) => c.id === selectedEmployeeForDetails.id) ||
      selectedEmployeeForDetails
    );
  }, [onboarding, selectedEmployeeForDetails]);

  const buildEmployeeDispatchUrls = (c: OnboardingCandidate) => {
    const payload = {
      phone: c.phone,
      companyName,
      employeeName: c.fullName,
      branchName: branchMap.get(c.branchId) || c.branchId,
      joiningId: c.generatedJoiningId || '',
      tempPass: c.generatedTempPass || '',
      apkUrl: apkLinks.effectiveUrl,
      portalUrl,
    };
    return {
      whatsappUrl: buildEmployeeWhatsAppDispatchUrl(payload),
      smsUrl: buildEmployeeSmsDispatchUrl(payload),
    };
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefreshStatus();
      setLastSyncedAt(new Date().toTimeString().slice(0, 5));
    } finally {
      setRefreshing(false);
    }
  };

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncStatus();
      setLastSyncedAt(new Date().toTimeString().slice(0, 5));
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="space-y-4 pb-4">
      {/* Emergency Broadcast Strip (if any) */}
      {emergencyAlert && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 flex items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <Siren className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="text-xs font-semibold text-red-900 dark:text-red-200 truncate">
                {emergencyAlert.title || 'Emergency Alert'}
              </p>
              <p className="text-[11px] text-red-700 dark:text-red-300 truncate">
                {emergencyAlert.body}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('workforce')}
            className="text-[11px] font-semibold text-red-700 dark:text-red-300 shrink-0 min-h-[36px] px-2"
          >
            View
          </button>
        </div>
      )}

      {/* CARD 1: Daily Date Selector & Time In / Time Out / In-Hrs Card */}
      <section className="relative rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_rgba(15,23,42,0.05)] p-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setShowCalendarSheet(true)}
            aria-label="Open Daily Attendance Calendar"
            title="View Daily Attendance Calendar (P, A, L, H, PH)"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/60 active:scale-95 transition-transform"
          >
            <CalendarDays className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="Previous day"
              onClick={() => setSelectedDate((d) => shiftDateStr(d, -1))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-transform"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowCalendarSheet(true)}
              className="text-sm font-semibold text-slate-900 dark:text-white tracking-tight whitespace-nowrap px-1"
              title="Tap to open Monthly Attendance Calendar"
            >
              {formatDisplayDate(selectedDate)}
            </button>
            <button
              type="button"
              aria-label="Next day"
              onClick={() => setSelectedDate((d) => shiftDateStr(d, 1))}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95 transition-transform"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <div
            className="w-9 h-9 flex items-center justify-center text-slate-400 dark:text-slate-500"
            title={`Assigned Shift: ${targetHours}h`}
          >
            <Hourglass className="w-4 h-4" />
          </div>
        </div>

        {/* 3-Column Time In / Time Out / In-Hrs */}
        <div className="mt-2.5 grid grid-cols-3 text-center">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Time In
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {selectedDayRecord?.checkInTime || '-:-'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Time Out
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {selectedDayRecord?.checkOutTime || '-:-'}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              In-Hrs
            </p>
            <p className="mt-0.5 text-sm font-bold text-slate-900 dark:text-white tabular-nums">
              {inHrsDisplay === '--:--' ? '-:-' : inHrsDisplay}
            </p>
          </div>
        </div>

        {/* Live Duty Status & Refresh Trigger */}
        <div className="mt-3.5 text-center space-y-1">
          <div className="inline-flex items-center justify-center gap-2">
            <span className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
              {statusHeadline}
            </span>
            <button
              type="button"
              onClick={handleRefresh}
              aria-label="Refresh attendance and GPS status"
              className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-full text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
              />
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate px-2">
            {statusSubline}
          </p>

          {activeOpenRecord && !isClient && (
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={punchingOut}
                onClick={async () => {
                  setPunchingOut(true);
                  try {
                    await onPunchOutActive(activeOpenRecord);
                  } finally {
                    setPunchingOut(false);
                  }
                }}
                className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 active:scale-[0.99] transition-all"
              >
                <LogOut className="w-4 h-4" />
                {punchingOut
                  ? 'Punching Out...'
                  : `Punch Out for Day (${activeOpenRecord.assignedDutyHours || targetHours}h)`}
              </button>
              {onPunchOutAndSignOut && (
                <button
                  type="button"
                  disabled={punchingOut}
                  onClick={async () => {
                    setPunchingOut(true);
                    try {
                      await onPunchOutAndSignOut(activeOpenRecord);
                    } finally {
                      setPunchingOut(false);
                    }
                  }}
                  className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-700 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 active:scale-[0.99] transition-all whitespace-nowrap"
                >
                  <LogOut className="w-3.5 h-3.5 text-red-400" />
                  Punch Out &amp; Log Out
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* CARD 2: 6-Tile Main Action Hub (3x2 Circular Duotone Icons + Subtle Line-Art Pattern) */}
      <section className="relative overflow-hidden rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_rgba(15,23,42,0.05)] px-3 py-5">
        {/* Subtle Decorative Technical Line-Art Pattern (SVG) */}
        <svg
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full opacity-[0.045] dark:opacity-[0.06] text-slate-500"
        >
          <defs>
            <pattern
              id="mobileHubDoodlePattern"
              width="120"
              height="120"
              patternUnits="userSpaceOnUse"
            >
              <rect
                x="14"
                y="16"
                width="24"
                height="18"
                rx="3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <path
                d="M14 20H38M20 26H30"
                fill="none"
                stroke="currentColor"
                strokeWidth="1"
              />
              <circle
                cx="86"
                cy="26"
                r="10"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <path
                d="M86 20V26L90 29"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <path
                d="M48 76L64 64L80 76V96H48V76Z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <rect
                x="12"
                y="74"
                width="20"
                height="26"
                rx="2"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.2"
              />
              <path
                d="M94 74L108 88M108 74L94 88"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.1"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#mobileHubDoodlePattern)" />
        </svg>

        <div className="relative z-10 grid grid-cols-3 gap-x-2 gap-y-5">
          <button
            type="button"
            onClick={() =>
              isClient
                ? onNavigate('crm_visits')
                : onOpenAttendanceAction('selfie')
            }
            className="group flex flex-col items-center justify-start gap-2 min-h-[84px] px-1 active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shadow-xs group-hover:bg-slate-200/70 dark:group-hover:bg-slate-700 transition-colors">
              <IconSelfiePunch />
            </span>
            <span className="text-[12px] font-medium text-slate-800 dark:text-slate-100 leading-tight text-center">
              Selfie Punch
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              isClient
                ? onNavigate('patrol_gate')
                : onOpenAttendanceAction('qr')
            }
            className="group flex flex-col items-center justify-start gap-2 min-h-[84px] px-1 active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shadow-xs group-hover:bg-slate-200/70 dark:group-hover:bg-slate-700 transition-colors">
              <IconQrPunch />
            </span>
            <span className="text-[12px] font-medium text-slate-800 dark:text-slate-100 leading-tight text-center">
              QR Punch
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="group flex flex-col items-center justify-start gap-2 min-h-[84px] px-1 active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shadow-xs group-hover:bg-slate-200/70 dark:group-hover:bg-slate-700 transition-colors">
              <IconTeamPunch />
            </span>
            <span className="text-[12px] font-medium text-slate-800 dark:text-slate-100 leading-tight text-center">
              Team Punch
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              isClient
                ? onNavigate('branches')
                : onOpenAttendanceAction('remote')
            }
            className="group flex flex-col items-center justify-start gap-2 min-h-[84px] px-1 active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shadow-xs group-hover:bg-slate-200/70 dark:group-hover:bg-slate-700 transition-colors">
              <IconRemotePunch />
            </span>
            <span className="text-[12px] font-medium text-slate-800 dark:text-slate-100 leading-tight text-center">
              Remote Punch
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="group flex flex-col items-center justify-start gap-2 min-h-[84px] px-1 active:scale-95 transition-transform"
          >
            <span className="w-14 h-14 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shadow-xs group-hover:bg-slate-200/70 dark:group-hover:bg-slate-700 transition-colors">
              <IconWebPunch />
            </span>
            <span className="text-[12px] font-medium text-slate-800 dark:text-slate-100 leading-tight text-center">
              Web Punch
            </span>
          </button>

          <button
            type="button"
            onClick={handleSync}
            className="group relative flex flex-col items-center justify-start gap-2 min-h-[84px] px-1 active:scale-95 transition-transform"
          >
            <span className="relative w-14 h-14 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shadow-xs group-hover:bg-slate-200/70 dark:group-hover:bg-slate-700 transition-colors">
              <IconSyncStatus spinning={syncing} />
              {queuedCount > 0 && (
                <span className="absolute -top-1 -right-1 rounded-full bg-red-600 text-white text-[10px] font-bold px-1.5 leading-4 tabular-nums">
                  {queuedCount}
                </span>
              )}
            </span>
            <span className="text-[12px] font-medium text-slate-800 dark:text-slate-100 leading-tight text-center">
              Sync Status
            </span>
          </button>
        </div>
      </section>

      {/* ROW 3: Two Side-by-Side 2x2 Action Cards ("Work" & "Travel") */}
      <div className="grid grid-cols-2 gap-3">
        {/* Work Card */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_rgba(15,23,42,0.05)] p-3.5">
          <h3 className="text-center text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Work
          </h3>
          <div className="grid grid-cols-2 gap-x-1.5 gap-y-4">
            <button
              type="button"
              onClick={() => onNavigateSubTab('payroll', 'leaves')}
              className="group flex flex-col items-center gap-1.5 min-h-[76px] active:scale-95 transition-transform"
            >
              <span className="w-12 h-12 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <IconRequests />
              </span>
              <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 text-center leading-tight">
                Requests
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowApprovalsSheet(true)}
              className="group flex flex-col items-center gap-1.5 min-h-[76px] active:scale-95 transition-transform"
            >
              <span className="relative w-12 h-12 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <IconApprovals />
                {totalPendingApprovals > 0 && (
                  <span className="absolute -top-1 -right-1 rounded-full bg-red-600 text-white text-[10px] font-bold px-1.5 leading-4 tabular-nums">
                    {totalPendingApprovals}
                  </span>
                )}
              </span>
              <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 text-center leading-tight">
                Approvals
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSubTab('patrol_gate', 'patrol')}
              className="group flex flex-col items-center gap-1.5 min-h-[76px] active:scale-95 transition-transform"
            >
              <span className="w-12 h-12 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <IconProjects />
              </span>
              <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 text-center leading-tight">
                Projects
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSubTab('workforce', 'shifts_tasks')}
              className="group flex flex-col items-center gap-1.5 min-h-[76px] active:scale-95 transition-transform"
            >
              <span className="w-12 h-12 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <IconTasks />
              </span>
              <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 text-center leading-tight">
                Tasks
              </span>
            </button>
          </div>
        </section>

        {/* Travel Card */}
        <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_rgba(15,23,42,0.05)] p-3.5">
          <h3 className="text-center text-sm font-semibold text-slate-900 dark:text-white mb-3">
            Travel
          </h3>
          <div className="grid grid-cols-2 gap-x-1.5 gap-y-4">
            <button
              type="button"
              onClick={() => onNavigateSubTab('crm_visits', 'crm')}
              className="group flex flex-col items-center gap-1.5 min-h-[76px] active:scale-95 transition-transform"
            >
              <span className="w-12 h-12 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <IconVisitPlan />
              </span>
              <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 text-center leading-tight">
                Visit Plan
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateSubTab('crm_visits', 'visits')}
              className="group flex flex-col items-center gap-1.5 min-h-[76px] active:scale-95 transition-transform"
            >
              <span className="w-12 h-12 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <IconVisitPunch />
              </span>
              <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 text-center leading-tight">
                Visit Punch
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('branches')}
              className="group flex flex-col items-center gap-1.5 min-h-[76px] active:scale-95 transition-transform"
            >
              <span className="w-12 h-12 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <IconTravelMap />
              </span>
              <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 text-center leading-tight">
                Travel
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShowReportsSheet(true)}
              className="group flex flex-col items-center gap-1.5 min-h-[76px] active:scale-95 transition-transform"
            >
              <span className="w-12 h-12 rounded-full bg-slate-100/95 dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center">
                <IconReport />
              </span>
              <span className="text-[11px] font-medium text-slate-800 dark:text-slate-100 text-center leading-tight">
                Report
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Compact Secondary Operations Strip (below the fold for Payroll, Gate Pass, App QR, Admin) */}
      <section className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-[0_2px_12px_rgba(15,23,42,0.05)] p-3.5 space-y-2.5">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            More Operations
          </span>
          <span className="tabular-nums">
            {branches.length} Branches · {patrols.length} Patrols · {siteVisits.length} Visits
          </span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setShowCalendarSheet(true)}
            className="min-h-[44px] flex items-center gap-2 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100/70 dark:hover:bg-blue-900/40"
          >
            <CalendarDays className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <span className="truncate">Daily Calendar</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateSubTab('patrol_gate', 'gate')}
            className="min-h-[44px] flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <span className="flex items-center gap-2 min-w-0">
              <QrCode className="w-4 h-4 text-red-500 shrink-0" />
              <span className="truncate">Gate Pass & Patrol</span>
            </span>
            {activeGateCheckList.length > 0 && (
              <span className="rounded-full bg-blue-600 text-white text-[10px] font-bold px-1.5 leading-4 shrink-0 tabular-nums">
                {activeGateCheckList.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onNavigateSubTab('payroll', 'payslips')}
            className="min-h-[44px] flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Wallet className="w-4 h-4 text-red-500 shrink-0" />
            <span className="truncate">Payslips & Compliance</span>
          </button>
          {!isClient && (
            <>
              <button
                type="button"
                onClick={() => onNavigateSubTab('workforce', 'onboarding')}
                className="min-h-[44px] flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Users className="w-4 h-4 text-red-500 shrink-0" />
                <span className="truncate">Pre-Onboarding</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onNavigateSubTab('workforce', 'onboarded_employees')
                }
                className="min-h-[44px] flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <UserCheck className="w-4 h-4 text-red-500 shrink-0" />
                <span className="truncate">Onboarded Staff</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              if (onOpenAppQr) {
                onOpenAppQr();
              } else {
                setQrScanError('');
                setShowAppQrSheet(true);
              }
            }}
            className="min-h-[44px] flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Smartphone className="w-4 h-4 text-red-500 shrink-0" />
            <span className="truncate">QR App Download</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setQrScanError('');
              setShowAppQrSheet(true);
            }}
            className="min-h-[44px] flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <KeyRound className="w-4 h-4 text-red-500 shrink-0" />
            <span className="truncate">Admin Login Link</span>
          </button>
          {currentUser.role === 'admin' && (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="col-span-2 min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>Admin Settings, Compliance & Branches</span>
            </button>
          )}
        </div>
      </section>

      {/* BOTTOM SHEET 1: Mobile Approvals Queue */}
      {showApprovalsSheet && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end">
          <div className="w-full max-h-[82vh] flex flex-col rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3" />
            <div className="px-5 py-3 flex items-center justify-between border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-red-600" />
                <span className="text-sm font-bold text-slate-900 dark:text-white">
                  Pending Approvals ({totalPendingApprovals})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowApprovalsSheet(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500"
                aria-label="Close approvals"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
              {totalPendingApprovals === 0 &&
              activeGateCheckList.length === 0 &&
              (isClient || approvedOnboardingRecent.length === 0) ? (
                <p className="py-8 text-center text-slate-500 dark:text-slate-400">
                  No pending onboarding, gate pass, leave, or loan requests.
                </p>
              ) : (
                <>
                  {!isClient &&
                    pendingOnboarding.map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2.5"
                      >
                        <div className="text-slate-500 dark:text-slate-400">
                          Pre-Onboarding · {c.designation} ·{' '}
                          {branchMap.get(c.branchId) || c.branchId}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {c.fullName} · {c.phone}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedEmployeeForDetails(c)}
                            className="min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-3 text-blue-700 dark:text-blue-300 font-semibold"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Details
                          </button>
                          {canApproveOnboarding ? (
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
                                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 text-white font-semibold px-3"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onApproveOnboarding(c.id, 'declined')
                                }
                                className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border border-red-300 text-red-600 font-medium px-3"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                Decline
                              </button>
                            </>
                          ) : (
                            <span className="text-amber-600 font-medium">
                              Awaiting HR / Super Admin
                            </span>
                          )}
                        </div>
                      </div>
                    ))}

                  {pendingGate.map((gp) => (
                    <div
                      key={gp.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                    >
                      <div className="text-slate-500 dark:text-slate-400 uppercase">
                        Gate Pass ({gp.passType}) · {gp.qrCode}
                      </div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {gp.visitorName}
                        {gp.company ? ` (${gp.company})` : ''}
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Purpose: {gp.purpose}
                      </div>
                      {canApproveGate && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={updatingPassId === gp.id}
                            onClick={() => handleGateAction(gp.id, 'approved')}
                            className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 text-white font-semibold disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Approve
                          </button>
                          <button
                            type="button"
                            disabled={updatingPassId === gp.id}
                            onClick={() =>
                              handleGateAction(
                                gp.id,
                                'declined',
                                'Declined on Mobile'
                              )
                            }
                            className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border border-red-300 text-red-600 font-medium disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </div>
                      )}
                    </div>
                  ))}

                  {activeGateCheckList.length > 0 && (
                    <div className="pt-1 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400">
                          Approved Gate Entries · Check In / Check Out ({activeGateCheckList.length})
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowApprovalsSheet(false);
                            onNavigateSubTab('patrol_gate', 'gate');
                          }}
                          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400"
                        >
                          All Gate Passes
                        </button>
                      </div>
                      {activeGateCheckList.map((gp) => (
                        <div
                          key={gp.id}
                          className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500 dark:text-slate-400 uppercase font-semibold">
                              {gp.passType} · {gp.qrCode}
                            </span>
                            <span
                              className={`rounded px-2 py-0.5 text-[10px] font-semibold capitalize ${
                                gp.status === 'checked_in'
                                  ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                                  : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                              }`}
                            >
                              {gp.status.replace('_', ' ')}
                            </span>
                          </div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-white">
                            {gp.visitorName}
                            {gp.company ? ` (${gp.company})` : ''}
                          </div>
                          <div className="text-slate-600 dark:text-slate-300">
                            {gp.purpose}
                            {gp.vehicleNo ? ` · Vehicle: ${gp.vehicleNo}` : ''}
                          </div>
                          {canCheckInOutGate && (
                            <div className="pt-0.5">
                              {gp.status === 'approved' && (
                                <button
                                  type="button"
                                  disabled={updatingPassId === gp.id}
                                  onClick={() =>
                                    handleGateAction(gp.id, 'checked_in')
                                  }
                                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 text-white font-semibold disabled:opacity-50"
                                >
                                  <LogIn className="w-4 h-4" />
                                  {updatingPassId === gp.id
                                    ? 'Checking In...'
                                    : 'Check In'}
                                </button>
                              )}
                              {gp.status === 'checked_in' && (
                                <button
                                  type="button"
                                  disabled={updatingPassId === gp.id}
                                  onClick={() =>
                                    handleGateAction(gp.id, 'checked_out')
                                  }
                                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 text-white font-semibold disabled:opacity-50"
                                >
                                  <LogOut className="w-4 h-4" />
                                  {updatingPassId === gp.id
                                    ? 'Checking Out...'
                                    : 'Check Out'}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {!isClient &&
                    pendingLeaves.map((lv) => (
                      <div
                        key={lv.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                      >
                        <div className="text-slate-500 dark:text-slate-400 capitalize">
                          {lv.leaveType} Leave · {lv.startDate} to {lv.endDate}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {lv.empName}
                        </div>
                        <div className="text-slate-600 dark:text-slate-300">
                          {lv.reason}
                        </div>
                        {canApproveHr && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onDecideLeave(lv.id, 'approved')}
                              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 text-white font-semibold"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => onDecideLeave(lv.id, 'declined')}
                              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border border-red-300 text-red-600 font-medium"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    ))}

                  {!isClient &&
                    pendingLoans.map((ln) => (
                      <div
                        key={ln.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                      >
                        <div className="text-slate-500 dark:text-slate-400">
                          Loan Request · INR {ln.amount.toLocaleString('en-IN')}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-white">
                          {ln.empName} ({ln.tenureMonths} mo)
                        </div>
                        {canApproveHr && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onDecideLoan(ln.id, 'approved')}
                              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-600 text-white font-semibold"
                            >
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() => onDecideLoan(ln.id, 'declined')}
                              className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1 rounded-lg border border-red-300 text-red-600 font-medium"
                            >
                              Decline
                            </button>
                          </div>
                        )}
                      </div>
                    ))}

                  {!isClient && approvedOnboardingRecent.length > 0 && (
                    <div className="pt-2 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                          Onboarded Staff · Active/Deactivate & APK Dispatch
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowApprovalsSheet(false);
                            onNavigateSubTab('workforce', 'onboarded_employees');
                          }}
                          className="text-[11px] font-semibold text-blue-600 dark:text-blue-400"
                        >
                          View All
                        </button>
                      </div>
                      {approvedOnboardingRecent.map((c) => {
                        const isEmployeeActive =
                          (c.accountStatus || 'active') === 'active';
                        const { whatsappUrl, smsUrl } =
                          buildEmployeeDispatchUrls(c);
                        return (
                          <div
                            key={c.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                  {c.fullName}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                                  {c.phone} · ID: {c.generatedJoiningId}
                                </div>
                              </div>
                              <span
                                className={`rounded-md px-2 py-0.5 text-[10px] font-semibold shrink-0 ${
                                  isEmployeeActive
                                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                    : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {isEmployeeActive ? 'Active' : 'Deactivated'}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setSelectedEmployeeForDetails(c)}
                                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                              >
                                <Eye className="w-3 h-3" />
                                Details
                              </button>
                              {canApproveOnboarding &&
                                onToggleOnboardingStatus && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onToggleOnboardingStatus(
                                        c.id,
                                        isEmployeeActive ? 'inactive' : 'active'
                                      )
                                    }
                                    className={`min-h-[36px] inline-flex items-center gap-1 rounded-lg px-2.5 text-[11px] font-semibold ${
                                      isEmployeeActive
                                        ? 'border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400'
                                        : 'bg-emerald-600 text-white'
                                    }`}
                                  >
                                    <Power className="w-3 h-3" />
                                    {isEmployeeActive
                                      ? 'Deactivate'
                                      : 'Activate'}
                                  </button>
                                )}
                              <a
                                href={whatsappUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 text-[11px] font-semibold text-white"
                              >
                                <MessageCircle className="w-3 h-3" />
                                WhatsApp
                              </a>
                              <a
                                href={smsUrl}
                                className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 px-2.5 text-[11px] font-semibold text-white"
                              >
                                <MessageSquare className="w-3 h-3" />
                                Message
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM SHEET 2: Reports & Analytics Hub */}
      {showReportsSheet && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end">
          <div className="w-full max-h-[85vh] flex flex-col rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto shrink-0" />
            <div className="flex items-center justify-between shrink-0">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                Reports &amp; PDF Download Hub
              </span>
              <button
                type="button"
                onClick={() => setShowReportsSheet(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500"
                aria-label="Close reports hub"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-0.5">
              {(!isClient || currentUser.permissions.includes('view_and_download')) && (
                <button
                  type="button"
                  onClick={() => {
                    setShowReportsSheet(false);
                    setShowFullReportsModal(true);
                  }}
                  className="w-full min-h-[48px] flex items-center justify-between rounded-xl bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-left text-white"
                >
                  <div className="flex items-center gap-3">
                    <FileDown className="w-5 h-5 shrink-0" />
                    <div>
                      <p className="text-xs font-bold">
                        All Reports PDF Center (Custom Filters)
                      </p>
                      <p className="text-[11px] text-slate-300 dark:text-blue-100">
                        Filter by Date, Branch, Punch In/Out &amp; Download All PDFs
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 shrink-0" />
                </button>
              )}

              {!isClient && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowReportsSheet(false);
                      onNavigate('attendance');
                    }}
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                  >
                    <FileSpreadsheet className="w-5 h-5 text-red-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        Attendance Report (Punch In / Out)
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {attendance.length} logs · Geofence &amp; duty hours
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowReportsSheet(false);
                      setShowFullReportsModal(true);
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 text-[11px] font-semibold text-white shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Select &amp; PDF
                  </button>
                </div>
              )}

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowReportsSheet(false);
                    onNavigateSubTab('patrol_gate', 'gate');
                  }}
                  className="flex items-center gap-3 text-left flex-1 min-w-0"
                >
                  <QrCode className="w-5 h-5 text-red-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      Gate Pass Entry / Exit Report (All Details)
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {gatePasses.length} passes · Visitor, Vendor, Delivery &amp; In/Out
                    </p>
                  </div>
                </button>
                {(!isClient || currentUser.permissions.includes('view_and_download')) && (
                  <button
                    type="button"
                    onClick={() =>
                      exportGatePassReportPdf(
                        gatePasses,
                        branches,
                        `All Branches · ${gatePasses.length} Gate Entries`,
                        companyName,
                        companyEmail,
                        companyPhone
                      )
                    }
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 text-[11px] font-semibold text-white shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PDF
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowReportsSheet(false);
                    onNavigateSubTab('crm_visits', 'visits');
                  }}
                  className="flex items-center gap-3 text-left flex-1 min-w-0"
                >
                  <MapPin className="w-5 h-5 text-red-500 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                      Site Visit Audit Reports
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {siteVisits.length} visits · Geo-tagged summaries &amp; checklists
                    </p>
                  </div>
                </button>
                {(!isClient || currentUser.permissions.includes('view_and_download')) && (
                  <button
                    type="button"
                    onClick={() =>
                      exportAllSiteVisitsPdf(
                        siteVisits,
                        branches,
                        `All Branches · ${siteVisits.length} Site Visits`,
                        companyName,
                        companyEmail,
                        companyPhone
                      )
                    }
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 text-[11px] font-semibold text-white shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PDF
                  </button>
                )}
              </div>

              {!isClient && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowReportsSheet(false);
                      onNavigateSubTab('crm_visits', 'crm');
                    }}
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                  >
                    <Briefcase className="w-5 h-5 text-red-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        CRM Pipeline &amp; Leads Report
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {leads.length} leads · Stages, owners &amp; pipeline value
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportCrmLeadsPdf(
                        leads,
                        branches,
                        `All Branches · ${leads.length} CRM Leads`,
                        companyName,
                        companyEmail,
                        companyPhone
                      )
                    }
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 text-[11px] font-semibold text-white shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PDF
                  </button>
                </div>
              )}

              {!isClient && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowReportsSheet(false);
                      onNavigateSubTab('patrol_gate', 'patrol');
                    }}
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                  >
                    <ShieldCheck className="w-5 h-5 text-red-500 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        Night Patrol Checkpoints Report
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {patrols.length} patrol logs · QR &amp; GPS verification
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportPatrolLogsPdf(
                        patrols,
                        branches,
                        `All Branches · ${patrols.length} Patrol Logs`,
                        companyName,
                        companyEmail,
                        companyPhone
                      )
                    }
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 text-[11px] font-semibold text-slate-800 dark:text-slate-100 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    PDF
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  setShowReportsSheet(false);
                  onNavigateSubTab('payroll', 'payslips');
                }}
                className="w-full min-h-[50px] flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-left"
              >
                <div className="flex items-center gap-3">
                  <Wallet className="w-5 h-5 text-red-500" />
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      Salary Payslips &amp; Statutory Compliance
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Download monthly payslips &amp; compliance statements
                    </p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM SHEET 3: QR App Download, Camera QR Scanner & Direct Admin Panel Login Link */}
      {showAppQrSheet && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end">
          <div className="w-full max-h-[88vh] flex flex-col rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto mt-3 shrink-0" />
            <div className="px-5 py-3 flex items-center justify-between border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2.5">
                <img
                  src={logoUrl || COMPANY_DEFAULT.defaultLogo}
                  alt={companyName}
                  className="w-8 h-8 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0"
                />
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    QR Mobile App Download & Admin Link
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Scan or share to install {companyName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAppQrSheet(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500"
                aria-label="Close app QR sheet"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {/* QR Image & Scan Action */}
              <div className="flex flex-col items-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
                {appQrDataUrl ? (
                  <img
                    src={appQrDataUrl}
                    alt="Employee Mobile App Download QR"
                    className="w-44 h-44 rounded-xl bg-white p-2 border border-slate-200"
                  />
                ) : (
                  <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-400">
                    Generating QR...
                  </div>
                )}
                <p className="mt-2.5 text-[11px] font-mono text-slate-600 dark:text-slate-300 text-center break-all">
                  {resolvedInstallUrl}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setQrScanError('');
                    setShowQrScanner(true);
                  }}
                  className="mt-3 w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-800 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <ScanLine className="w-4 h-4 text-red-400" />
                  Scan App QR with Camera
                </button>

                {qrScanError && (
                  <p className="mt-2 text-[11px] text-red-600 dark:text-red-400 text-center">
                    {qrScanError}
                  </p>
                )}
              </div>

              {/* Download & Share App QR */}
              <div className="grid grid-cols-2 gap-2">
                <a
                  href={appQrDataUrl || '#'}
                  download="securise-employee-app-qr.png"
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save QR PNG
                </a>
                <button
                  type="button"
                  onClick={() =>
                    exportNewEmployeeAppQrPdf({
                      installUrl: resolvedInstallUrl,
                      logoUrl: logoUrl || COMPANY_DEFAULT.defaultLogo,
                      companyName,
                      companyEmail,
                      companyPhone,
                    })
                  }
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <FileText className="w-3.5 h-3.5" />
                  QR Poster PDF
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(resolvedInstallUrl);
                      setCopiedAppLink(true);
                      setTimeout(() => setCopiedAppLink(false), 2500);
                    } catch {
                      // Ignore clipboard restrictions
                    }
                  }}
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedAppLink ? 'Link Copied!' : 'Copy App Link'}
                </button>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(
                    `Install ${companyName} Mobile App: ${resolvedInstallUrl}`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                >
                  <Send className="w-3.5 h-3.5" />
                  WhatsApp QR Link
                </a>
              </div>

              {/* Direct APK File Download Link Box */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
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
                <input
                  type="text"
                  readOnly
                  value={apkLinks.effectiveUrl}
                  onClick={(e) => e.currentTarget.select()}
                  aria-label="Direct APK Download Link"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                />
                <div className="grid grid-cols-2 gap-2">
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
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedApkLink ? 'Copied!' : 'Copy APK Link'}
                  </button>
                  {apkLinks.isDirectBinaryUrl ? (
                    <a
                      href={apkLinks.directFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download="SECURISE-SERVICES.apk"
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download APK
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowApkGuideModal(true)}
                      className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download APK
                    </button>
                  )}
                </div>
              </div>

              {/* Direct Admin Panel Login Link Box */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-white">
                    <KeyRound className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Admin Panel Login Link
                  </span>
                  {currentUser.role === 'admin' ? (
                    <button
                      type="button"
                      onClick={() => {
                        setShowAppQrSheet(false);
                        onNavigate('admin');
                      }}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Open Admin Panel
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  ) : (
                    <a
                      href={resolvedAdminLoginUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                    >
                      Open Admin Login
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <input
                  type="text"
                  readOnly
                  value={resolvedAdminLoginUrl}
                  onClick={(e) => e.currentTarget.select()}
                  aria-label="Admin Panel Direct Login Link"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                />

                <div className="grid grid-cols-2 gap-2">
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
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedAdminLink ? 'Copied!' : 'Copy Admin Link'}
                  </button>
                  <a
                    href={resolvedAdminLoginUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Login Page
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Camera QR Scanner Modal for App Install Links */}
      {showQrScanner && (
        <CameraCaptureModal
          mode="qr"
          title="Scan Employee App Install QR"
          expectedQrHint="Point camera at the SECURISE App QR code to open the install page"
          onClose={() => setShowQrScanner(false)}
          onCapture={(res) => {
            setShowQrScanner(false);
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
          logoUrl={logoUrl}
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
          logoUrl={logoUrl}
          appDownloadUrl={appDownloadUrl}
          apkDownloadUrl={apkDownloadUrl}
          canApproveAndManageStatus={canApproveOnboarding}
          onApproveOnboarding={onApproveOnboarding}
          onToggleActiveStatus={onToggleOnboardingStatus}
          onClose={() => setSelectedEmployeeForDetails(null)}
        />
      )}

      {showCalendarSheet && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-sm sm:p-4">
          <div className="w-full max-w-2xl">
            <AttendanceCalendarView
              currentUser={currentUser}
              branches={branches}
              staff={staff}
              usersList={usersList}
              attendance={attendance}
              companyName={companyName}
              companyEmail={companyEmail}
              companyPhone={companyPhone}
              companyLogoUrl={logoUrl}
              initialDate={selectedDate}
              isModal
              onClose={() => setShowCalendarSheet(false)}
            />
          </div>
        </div>
      )}

      {showFullReportsModal && (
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
          companyLogoUrl={logoUrl}
          appDownloadUrl={appDownloadUrl}
          apkDownloadUrl={apkDownloadUrl}
          onClose={() => setShowFullReportsModal(false)}
        />
      )}
    </div>
  );
};
