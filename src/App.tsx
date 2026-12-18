import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  LayoutDashboard,
  Camera,
  Building2,
  ShieldAlert,
  Users,
  Wallet,
  Briefcase,
  Settings,
  Bell,
  Moon,
  Sun,
  LogOut,
  Menu,
  X,
  Phone,
  Mail,
  MapPin,
  ArrowLeft,
} from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from './lib/firebase';
import {
  ActiveTab,
  AppraisalRecord,
  AttendanceRecord,
  Branch,
  CommMessage,
  CrmLead,
  GatePass,
  InventoryItem,
  LeaveRequest,
  LoanRequest,
  OnboardingCandidate,
  OperationalTask,
  PatrolCheckpointConfig,
  PatrolLog,
  PayrollComplianceItem,
  PayrollSlip,
  PermissionKey,
  PushNotification,
  SafetyProtocol,
  ShiftSchedule,
  ShiftTemplate,
  SiteVisit,
  StaffDirectoryEntry,
  SystemSettings,
  UserAccount,
  UserRole,
} from './types/hrms';
import {
  COMPANY_DEFAULT,
  calculateShiftHoursFromTimes,
  calculateWorkedDutyStats,
  createRecordId,
  getCurrentGpsPosition,
  hashSecretSha256,
  haversineMeters,
  sanitizeId,
  setActiveCompanyLogoUrl,
  triggerBrowserPush,
} from './utils/helpers';
import {
  clearOfflineQueue,
  getOfflineQueue,
  pushOfflineQueue,
  useOnlineStatus,
} from './hooks/usePWAInstall';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { GeofenceLockScreen } from './components/GeofenceLockScreen';
import { MobileAuthPendingScreen } from './components/MobileAuthPendingScreen';
import { OfflineIndicator, PWAInstallButton } from './components/PWABanner';
import { MobileHomeDashboard } from './components/MobileHomeDashboard';
import { DashboardModule } from './modules/DashboardModule';
import { BranchesModule } from './modules/BranchesModule';
import { AttendanceModule } from './modules/AttendanceModule';
import { PatrolAndGateModule } from './modules/PatrolAndGateModule';
import { WorkforceModule } from './modules/WorkforceModule';
import { PayrollModule } from './modules/PayrollModule';
import { CrmAndVisitsModule } from './modules/CrmAndVisitsModule';
import { AdminAndSettingsModule } from './modules/AdminAndSettingsModule';

const ADMIN_EMAILS = new Set([
  'zesocoffice1@gmail.com',
  'operations.security@securise.in',
]);

const DEFAULT_PROTOCOLS: SafetyProtocol[] = [
  {
    id: 'proto_perimeter',
    title: 'Perimeter Access & Gate Pass Verification',
    category: 'Visitor & Access Control',
    audience: 'all',
    summary:
      'All visitors and delivery vehicles must hold an approved QR Gate Pass prior to entering premises. Branch security officers must log check-in and check-out times.',
    updatedAt: '2026-12-14',
  },
  {
    id: 'proto_patrol',
    title: 'Night Patrol Checkpoint & Lone-Worker GPS Check',
    category: 'Perimeter & Fire Safety',
    audience: 'employees',
    summary:
      'Guards on night duty must scan checkpoint QR codes every 60 minutes with active GPS geofencing enabled and report anomalies immediately via Emergency Broadcast.',
    updatedAt: '2026-12-14',
  },
  {
    id: 'proto_privacy',
    title: 'Client Site Data & Biometric Privacy Standard',
    category: 'Data & Privacy Compliance',
    audience: 'clients',
    summary:
      'Client site visit photos, visitor logs, and attendance exports are encrypted in transit and restricted strictly to authorized branch personnel.',
    updatedAt: '2026-12-14',
  },
];

const DEFAULT_SHIFT_TEMPLATES: ShiftTemplate[] = [
  { id: 'sh_day_alpha', name: 'Day Alpha Shift', startTime: '08:00', endTime: '16:00', dutyHours: 8 },
  { id: 'sh_eve_bravo', name: 'Evening Bravo Shift', startTime: '16:00', endTime: '00:00', dutyHours: 8 },
  { id: 'sh_night_charlie', name: 'Night Charlie Shift', startTime: '00:00', endTime: '08:00', dutyHours: 8 },
  { id: 'sh_general_day', name: 'General Day Shift', startTime: '09:00', endTime: '18:00', dutyHours: 9 },
];

const DEFAULT_COMPLIANCE_ITEMS: PayrollComplianceItem[] = [
  { id: 'cmp_pf', name: 'Provident Fund (PF)', category: 'deduction', calcType: 'percent_basic', value: 12, enabled: true },
  { id: 'cmp_esic', name: 'ESIC Employee Contribution', category: 'deduction', calcType: 'percent_gross', value: 0.75, enabled: true },
  { id: 'cmp_pt', name: 'Professional Tax (PT)', category: 'deduction', calcType: 'fixed', value: 200, enabled: true },
  { id: 'cmp_lwf', name: 'Labour Welfare Fund (LWF)', category: 'deduction', calcType: 'fixed', value: 50, enabled: false },
  { id: 'cmp_tds', name: 'Income Tax (TDS)', category: 'deduction', calcType: 'percent_gross', value: 5, enabled: false },
  { id: 'cmp_night', name: 'Statutory Night Allowance', category: 'earning', calcType: 'fixed', value: 500, enabled: false },
];

const DEFAULT_VISIT_CHECKLIST: string[] = [
  'Guard Uniform & ID Card Verified',
  'Attendance & Night Patrol Register Checked',
  'Perimeter Lighting & CCTV Feed Operational',
  'Gate Pass & Visitor Log Audited',
  'Client Feedback & SLA Sign-Off Recorded',
];

const DEFAULT_PATROL_CHECKPOINTS: PatrolCheckpointConfig[] = [
  { id: 'cp_main_gate', name: 'Main Perimeter Gate', branchId: 'all', qrCode: 'PATROL:ALL:MAIN_PERIMETER_GATE' },
  { id: 'cp_basement_a', name: 'Basement Parking Tower A', branchId: 'all', qrCode: 'PATROL:ALL:BASEMENT_PARKING_A' },
  { id: 'cp_server_room', name: 'Server & Electrical Room', branchId: 'all', qrCode: 'PATROL:ALL:SERVER_ELECTRICAL_ROOM' },
  { id: 'cp_loading_bay', name: 'Loading Bay & Rear Exit', branchId: 'all', qrCode: 'PATROL:ALL:LOADING_BAY_REAR_EXIT' },
  { id: 'cp_rooftop', name: 'Rooftop Access Door', branchId: 'all', qrCode: 'PATROL:ALL:ROOFTOP_ACCESS_DOOR' },
];

const DEFAULT_SETTINGS: SystemSettings = {
  key: 'branding',
  companyName: COMPANY_DEFAULT.name,
  contactEmail: COMPANY_DEFAULT.email,
  contactPhone: COMPANY_DEFAULT.phone,
  webLogoUrl: COMPANY_DEFAULT.defaultLogo,
  mobileLogoUrl: COMPANY_DEFAULT.defaultLogo,
  designations: [
    'Security Officer',
    'Armed Guard',
    'Site Supervisor',
    'Branch Manager',
    'Field Sales Officer',
    'HR Executive',
  ],
  departments: [
    'Field Security',
    'Night Patrol Unit',
    'Gate & Access Control',
    'HR & Payroll',
    'Client Relations & CRM',
  ],
  protocols: DEFAULT_PROTOCOLS,
  shiftTemplates: DEFAULT_SHIFT_TEMPLATES,
  payrollComplianceItems: DEFAULT_COMPLIANCE_ITEMS,
  visitChecklistItems: DEFAULT_VISIT_CHECKLIST,
  patrolCheckpoints: DEFAULT_PATROL_CHECKPOINTS,
  geofenceAutoLogoutEnabled: true,
  geofenceAutoLogoutRoles: ['employee', 'guard', 'supervisor'],
  strictGeofencePunch: false,
  adminLoginId: 'SEC-ADMIN-01',
  adminPanelPassLockEnabled: false,
  updatedByUid: 'system',
};

function sanitizeSettings(
  raw: Partial<SystemSettings>,
  actorUid: string
): SystemSettings {
  const complianceRaw = Array.isArray(raw.payrollComplianceItems)
    ? raw.payrollComplianceItems
    : DEFAULT_COMPLIANCE_ITEMS;
  const cleanCompliance: PayrollComplianceItem[] = complianceRaw
    .slice(0, 40)
    .map((c, idx) => {
      const legacy = c as unknown as Record<string, unknown>;
      const cat =
        c.category === 'earning' || legacy.type === 'earning'
          ? 'earning'
          : 'deduction';
      const calcRaw = c.calcType ?? legacy.calcMode;
      const calcType: PayrollComplianceItem['calcType'] =
        calcRaw === 'percent_gross' || calcRaw === 'fixed'
          ? calcRaw
          : 'percent_basic';
      return {
        id: String(c.id || `cmp_${idx}`).slice(0, 64),
        name: String(c.name || 'Compliance Item').trim().slice(0, 80) || 'Compliance Item',
        category: cat,
        calcType,
        value: Math.max(0, Number(c.value) || 0),
        enabled: c.enabled !== false,
      };
    });

  const checkpointsRaw = Array.isArray(raw.patrolCheckpoints)
    ? raw.patrolCheckpoints
    : DEFAULT_PATROL_CHECKPOINTS;
  const cleanCheckpoints: PatrolCheckpointConfig[] = checkpointsRaw
    .slice(0, 60)
    .map((cp, idx) => ({
      id: String(cp.id || `cp_${idx}`).slice(0, 64),
      name: String(cp.name || 'Checkpoint').trim().slice(0, 120) || 'Checkpoint',
      branchId: String(cp.branchId || 'all').trim().slice(0, 128) || 'all',
      qrCode: String(cp.qrCode || '').slice(0, 120),
      ...(typeof cp.alarmEnabled === 'boolean'
        ? { alarmEnabled: cp.alarmEnabled }
        : {}),
      ...(cp.patrolStartTime
        ? { patrolStartTime: String(cp.patrolStartTime).slice(0, 5) }
        : {}),
      ...(cp.patrolEndTime
        ? { patrolEndTime: String(cp.patrolEndTime).slice(0, 5) }
        : {}),
      ...(cp.alarmIntervalHours === 0 ||
      cp.alarmIntervalHours === 1 ||
      cp.alarmIntervalHours === 2
        ? { alarmIntervalHours: cp.alarmIntervalHours }
        : {}),
    }));

  const visitRaw = Array.isArray(raw.visitChecklistItems)
    ? raw.visitChecklistItems
    : DEFAULT_VISIT_CHECKLIST;
  const cleanVisitChecklist = visitRaw
    .map((v) => String(v || '').trim().slice(0, 180))
    .filter(Boolean)
    .slice(0, 40);

  const cleanDesignations = (
    Array.isArray(raw.designations) ? raw.designations : DEFAULT_SETTINGS.designations
  )
    .map((d) => String(d || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 50);

  const cleanDepartments = (
    Array.isArray(raw.departments) ? raw.departments : DEFAULT_SETTINGS.departments
  )
    .map((d) => String(d || '').trim().slice(0, 80))
    .filter(Boolean)
    .slice(0, 50);

  const cleanRoles = (
    Array.isArray(raw.geofenceAutoLogoutRoles)
      ? raw.geofenceAutoLogoutRoles
      : DEFAULT_SETTINGS.geofenceAutoLogoutRoles || ['employee', 'guard', 'supervisor']
  )
    .map((r) => String(r || '').trim().slice(0, 32) as UserRole)
    .filter(Boolean)
    .slice(0, 10);

  const rawEmail = String(raw.contactEmail || COMPANY_DEFAULT.email).trim().slice(0, 160);
  const cleanEmail = rawEmail.length >= 3 ? rawEmail : COMPANY_DEFAULT.email;
  const rawPhone = String(raw.contactPhone || COMPANY_DEFAULT.phone).trim().slice(0, 32);
  const cleanPhone = rawPhone.length >= 3 ? rawPhone : COMPANY_DEFAULT.phone;

  const cleanProtocols = (
    Array.isArray(raw.protocols) ? raw.protocols : DEFAULT_PROTOCOLS
  )
    .filter((p): p is SafetyProtocol => typeof p === 'object' && p !== null)
    .slice(0, 30);

  const cleanShiftTemplates = (
    Array.isArray(raw.shiftTemplates) ? raw.shiftTemplates : DEFAULT_SHIFT_TEMPLATES
  )
    .filter((s): s is ShiftTemplate => typeof s === 'object' && s !== null)
    .slice(0, 30);

  const result: SystemSettings = {
    key: 'branding',
    companyName:
      String(raw.companyName || COMPANY_DEFAULT.name).trim().slice(0, 120) ||
      COMPANY_DEFAULT.name,
    contactEmail: cleanEmail,
    contactPhone: cleanPhone,
    webLogoUrl:
      typeof raw.webLogoUrl === 'string'
        ? raw.webLogoUrl.slice(0, 450000)
        : COMPANY_DEFAULT.defaultLogo,
    mobileLogoUrl:
      typeof raw.mobileLogoUrl === 'string'
        ? raw.mobileLogoUrl.slice(0, 450000)
        : COMPANY_DEFAULT.defaultLogo,
    designations: cleanDesignations,
    departments: cleanDepartments,
    protocols: cleanProtocols,
    shiftTemplates: cleanShiftTemplates,
    payrollComplianceItems: cleanCompliance,
    visitChecklistItems: cleanVisitChecklist,
    patrolCheckpoints: cleanCheckpoints,
    geofenceAutoLogoutEnabled: raw.geofenceAutoLogoutEnabled !== false,
    geofenceAutoLogoutRoles: cleanRoles,
    strictGeofencePunch: Boolean(raw.strictGeofencePunch),
    adminLoginId: String(raw.adminLoginId ?? 'SEC-ADMIN-01').slice(0, 120),
    adminPanelPassLockEnabled: Boolean(raw.adminPanelPassLockEnabled),
    updatedByUid: actorUid,
  };

  if (typeof raw.adminPasswordHash === 'string' && raw.adminPasswordHash) {
    result.adminPasswordHash = raw.adminPasswordHash.slice(0, 128);
  }
  if (typeof raw.appDownloadUrl === 'string') {
    result.appDownloadUrl = raw.appDownloadUrl.slice(0, 500);
  }
  if (typeof raw.apkDownloadUrl === 'string') {
    result.apkDownloadUrl = raw.apkDownloadUrl.slice(0, 500);
  }

  return result;
}

function MainApplication() {
  const isOnline = useOnlineStatus();
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('securise_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [authReady, setAuthReady] = useState(false);
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [focusedGatePassId, setFocusedGatePassId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('gatePassId');
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [attendanceQuickAction, setAttendanceQuickAction] = useState<
    'selfie' | 'qr' | 'remote' | null
  >(null);
  const [payrollSubTab, setPayrollSubTab] = useState<
    'payslips' | 'loans' | 'leaves' | 'appraisals'
  >('payslips');
  const [workforceSubTab, setWorkforceSubTab] = useState<
    'onboarding' | 'onboarded_employees' | 'directory' | 'shifts_tasks'
  >('onboarding');
  const [crmSubTab, setCrmSubTab] = useState<'visits' | 'crm'>('visits');
  const [patrolSubTab, setPatrolSubTab] = useState<
    'patrol' | 'gate' | 'inventory'
  >('patrol');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const [signOutBusy, setSignOutBusy] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [toastMsg, setToastMsg] = useState('');
  const [seeding, setSeeding] = useState(false);
  const [queuedCount, setQueuedCount] = useState(() => getOfflineQueue().length);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  // Geofence Auto-Logout & Auto Sign-In State
  const [geofenceLocked, setGeofenceLocked] = useState(false);
  const [liveGps, setLiveGps] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [simulatedGps, setSimulatedGps] = useState<{
    lat: number;
    lng: number;
  } | null>(null);
  const [gpsError, setGpsError] = useState('');
  const [checkingGps, setCheckingGps] = useState(false);
  const [exitCountdown, setExitCountdown] = useState<number | null>(null);
  const autoActionInFlightRef = useRef(false);

  // Two-Stage Employee Mobile App Authorization State
  const [myMatchedOnboarding, setMyMatchedOnboarding] =
    useState<OnboardingCandidate | null>(null);
  const [checkingMobileAuth, setCheckingMobileAuth] = useState(false);

  // Domain State
  const [settings, setSettings] = useState<SystemSettings>(DEFAULT_SETTINGS);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [staff, setStaff] = useState<StaffDirectoryEntry[]>([]);
  const [usersList, setUsersList] = useState<UserAccount[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [patrols, setPatrols] = useState<PatrolLog[]>([]);
  const [gatePasses, setGatePasses] = useState<GatePass[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [shifts, setShifts] = useState<ShiftSchedule[]>([]);
  const [tasks, setTasks] = useState<OperationalTask[]>([]);
  const [leads, setLeads] = useState<CrmLead[]>([]);
  const [siteVisits, setSiteVisits] = useState<SiteVisit[]>([]);
  const [onboarding, setOnboarding] = useState<OnboardingCandidate[]>([]);
  const [payroll, setPayroll] = useState<PayrollSlip[]>([]);
  const [loans, setLoans] = useState<LoanRequest[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [appraisals, setAppraisals] = useState<AppraisalRecord[]>([]);
  const [messages, setMessages] = useState<CommMessage[]>([]);
  const [notifications, setNotifications] = useState<PushNotification[]>([]);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(''), 4000);
  }, []);

  // Listen for Google Maps Platform quota exhaustion events (Case A Tier 1 & Tier 2)
  useEffect(() => {
    const onQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
    };
  }, []);

  // Sync Dark Mode to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('securise_theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore
    }
  }, [darkMode]);

  // Keep active company logo synced for all generated PDF reports
  useEffect(() => {
    setActiveCompanyLogoUrl(
      settings.webLogoUrl || settings.mobileLogoUrl || COMPANY_DEFAULT.defaultLogo
    );
  }, [settings.webLogoUrl, settings.mobileLogoUrl]);

  // Load non-sensitive public portal branding & APK download URL before sign-in
  useEffect(() => {
    let active = true;
    getDoc(doc(db, 'settings', 'public_portal'))
      .then((snap) => {
        if (!active || !snap.exists()) return;
        const pub = snap.data() as Partial<SystemSettings>;
        setSettings((prev) => ({
          ...prev,
          ...(typeof pub.companyName === 'string' && pub.companyName
            ? { companyName: pub.companyName }
            : {}),
          ...(typeof pub.webLogoUrl === 'string' && pub.webLogoUrl
            ? { webLogoUrl: pub.webLogoUrl }
            : {}),
          ...(typeof pub.mobileLogoUrl === 'string' && pub.mobileLogoUrl
            ? { mobileLogoUrl: pub.mobileLogoUrl }
            : {}),
          ...(typeof pub.appDownloadUrl === 'string'
            ? { appDownloadUrl: pub.appDownloadUrl }
            : {}),
          ...(typeof pub.apkDownloadUrl === 'string'
            ? { apkDownloadUrl: pub.apkDownloadUrl }
            : {}),
        }));
      })
      .catch(() => {
        // Ignore if public_portal doc is not yet initialized
      });
    return () => {
      active = false;
    };
  }, []);

  // Auth Listener & Profile Bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFbUser(user);
      if (!user) {
        setCurrentUser(null);
        setAuthReady(true);
        return;
      }

      try {
        const uid = sanitizeId(user.uid);
        const userRef = doc(db, 'users', uid);
        const snap = await getDoc(userRef);
        const isRootAdmin = ADMIN_EMAILS.has(
          (user.email || '').toLowerCase()
        );

        let profile: UserAccount;
        const fullAdminPerms: PermissionKey[] = [
          'view_only',
          'view_and_download',
          'manual_attendance',
          'approve_gate_pass',
          'manage_preonboarding',
          'approve_onboarding',
          'manage_payroll',
          'manage_branches',
        ];
        const defaultBranchId = 'hq_mumbai';

        if (!snap.exists()) {
          const empCode = isRootAdmin
            ? 'SEC-HQ-001'
            : `SEC-${Math.floor(1000 + Math.random() * 9000)}`;
          profile = {
            uid,
            empCode,
            name: user.displayName || user.email?.split('@')[0] || 'Staff Member',
            email: user.email || '',
            phone: isRootAdmin ? COMPANY_DEFAULT.phone : '',
            role: isRootAdmin ? 'admin' : 'employee',
            designation: isRootAdmin ? 'Operations Director' : 'Security Officer',
            department: isRootAdmin ? 'HR & Payroll' : 'Field Security',
            primaryBranchId: defaultBranchId,
            branchIds: [defaultBranchId],
            permissions: isRootAdmin ? fullAdminPerms : [],
            joiningDate: new Date().toISOString().slice(0, 10),
            status: 'active',
            salaryBase: isRootAdmin ? 65000 : 22000,
            avatarUrl:
              user.photoURL ||
              '/src/assets/images/avatar_branch_manager_1797268415570.jpg',
            biometricEnabled: true,
            mobileAppAuthorized: isRootAdmin,
            preOnboardingDone: isRootAdmin,
          };

          await setDoc(userRef, {
            ...profile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });

          await setDoc(doc(db, 'staff_directory', uid), {
            uid,
            empCode: profile.empCode,
            name: profile.name,
            role: profile.role,
            designation: profile.designation,
            department: profile.department,
            primaryBranchId: profile.primaryBranchId,
            status: profile.status,
            avatarUrl: profile.avatarUrl || '',
            updatedAt: serverTimestamp(),
          });
        } else {
          profile = snap.data() as UserAccount;
          if (isRootAdmin && profile.role !== 'admin') {
            profile = {
              ...profile,
              role: 'admin',
              permissions: fullAdminPerms,
            };
            await updateDoc(userRef, {
              role: 'admin',
              permissions: fullAdminPerms,
              updatedAt: serverTimestamp(),
            });
            await updateDoc(doc(db, 'staff_directory', uid), {
              role: 'admin',
              updatedAt: serverTimestamp(),
            });
          }
        }

        if (isRootAdmin) {
          const adminSnap = await getDoc(doc(db, 'admins', uid));
          if (!adminSnap.exists()) {
            await setDoc(doc(db, 'admins', uid), {
              uid,
              email: profile.email || user.email || '',
              createdAt: serverTimestamp(),
            });
          }
          const settingsSnap = await getDoc(doc(db, 'settings', 'branding'));
          if (!settingsSnap.exists()) {
            await setDoc(doc(db, 'settings', 'branding'), {
              ...DEFAULT_SETTINGS,
              updatedByUid: uid,
              updatedAt: serverTimestamp(),
            });
          }
          const pubPortalSnap = await getDoc(
            doc(db, 'settings', 'public_portal')
          );
          if (!pubPortalSnap.exists()) {
            const baseSettings = settingsSnap.exists()
              ? (settingsSnap.data() as Partial<SystemSettings>)
              : DEFAULT_SETTINGS;
            await setDoc(doc(db, 'settings', 'public_portal'), {
              key: 'public_portal',
              companyName: baseSettings.companyName || DEFAULT_SETTINGS.companyName,
              webLogoUrl: baseSettings.webLogoUrl || DEFAULT_SETTINGS.webLogoUrl,
              mobileLogoUrl:
                baseSettings.mobileLogoUrl || DEFAULT_SETTINGS.mobileLogoUrl,
              appDownloadUrl: baseSettings.appDownloadUrl || '',
              apkDownloadUrl: baseSettings.apkDownloadUrl || '',
              updatedByUid: uid,
              updatedAt: serverTimestamp(),
            });
          }
          const hqSnap = await getDoc(doc(db, 'branches', defaultBranchId));
          if (!hqSnap.exists()) {
            await setDoc(doc(db, 'branches', defaultBranchId), {
              name: 'Mumbai Corporate HQ',
              code: 'MUM-HQ',
              address: 'Bandra Kurla Complex, Mumbai, MH',
              lat: 19.0652,
              lng: 72.8681,
              radiusMeters: 250,
              qrToken: 'SEC-QR-MUMHQ-101',
              managerUid: uid,
              managerName: profile.name,
              status: 'active',
              createdByUid: uid,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
        setCurrentUser(profile);
        try {
          const lockedFlag =
            localStorage.getItem(`securise_geofence_lock_${profile.uid}`) ===
            '1';
          setGeofenceLocked(lockedFlag);
        } catch {
          // Ignore storage error
        }
      } catch (err) {
        console.error('Auth bootstrap error:', err);
        setAuthError(
          err instanceof Error ? err.message : 'Failed to initialize user profile.'
        );
      } finally {
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const isRestrictedMobileRole =
    Boolean(currentUser) &&
    (currentUser!.role === 'employee' ||
      currentUser!.role === 'guard' ||
      currentUser!.role === 'supervisor');

  const verifyMobileAuthorization = useCallback(async () => {
    if (!fbUser || !currentUser) return;
    if (
      currentUser.role !== 'employee' &&
      currentUser.role !== 'guard' &&
      currentUser.role !== 'supervisor'
    ) {
      setCheckingMobileAuth(false);
      return;
    }
    setCheckingMobileAuth(true);
    try {
      const uSnap = await getDoc(doc(db, 'users', currentUser.uid));
      if (uSnap.exists()) {
        setCurrentUser(uSnap.data() as UserAccount);
      }
      const userEmail = (currentUser.email || fbUser.email || '').trim();
      const emailCandidates = Array.from(
        new Set([userEmail, userEmail.toLowerCase()].filter(Boolean))
      );
      let matched: OnboardingCandidate | null = null;
      for (const em of emailCandidates) {
        const q = query(
          collection(db, 'onboarding'),
          where('email', '==', em),
          limit(5)
        );
        const snap = await getDocs(q);
        if (!snap.empty) {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OnboardingCandidate, 'id'>),
          }));
          matched =
            list.find((c) => c.status === 'approved') ||
            list.find((c) => c.status === 'pending_approval') ||
            list[0];
          break;
        }
      }
      setMyMatchedOnboarding(matched);
    } catch {
      // Keep prior matched state on transient network error
    } finally {
      setCheckingMobileAuth(false);
    }
  }, [fbUser, currentUser?.uid, currentUser?.email, currentUser?.role]);

  useEffect(() => {
    if (!authReady || !fbUser || !currentUser) return;
    if (!isRestrictedMobileRole) {
      setMyMatchedOnboarding(null);
      setCheckingMobileAuth(false);
      return;
    }
    verifyMobileAuthorization();
  }, [authReady, fbUser, currentUser?.uid, isRestrictedMobileRole, verifyMobileAuthorization]);

  // Live listen to own user doc so HR/Admin authorization unlocks immediately
  useEffect(() => {
    if (!authReady || !fbUser || !currentUser?.uid) return;
    return onSnapshot(doc(db, 'users', currentUser.uid), (snap) => {
      if (snap.exists()) {
        setCurrentUser(snap.data() as UserAccount);
      }
    });
  }, [authReady, fbUser, currentUser?.uid]);

  const isDeactivatedUser = useMemo(() => {
    if (!currentUser || currentUser.role === 'admin') return false;
    if (currentUser.status === 'inactive') return true;
    if (myMatchedOnboarding?.accountStatus === 'inactive') return true;
    return false;
  }, [currentUser, myMatchedOnboarding]);

  const isMobileAppAuthorized = useMemo(() => {
    if (!currentUser) return false;
    if (isDeactivatedUser) return false;
    if (!isRestrictedMobileRole) return true;
    if (currentUser.mobileAppAuthorized === true) return true;
    if (
      myMatchedOnboarding &&
      myMatchedOnboarding.status === 'approved' &&
      myMatchedOnboarding.accountStatus !== 'inactive' &&
      myMatchedOnboarding.preOnboardingDoneByManagement !== false &&
      (myMatchedOnboarding.finalApprovedByRole === 'admin' ||
        myMatchedOnboarding.finalApprovedByRole === 'hr')
    ) {
      return true;
    }
    return false;
  }, [currentUser, isDeactivatedUser, isRestrictedMobileRole, myMatchedOnboarding]);

  // Firestore Real-Time Listeners (Strictly RBAC-scoped & suspended when geofenceLocked or unauthorized)
  useEffect(() => {
    if (!authReady || !fbUser || !currentUser) return;
    const uid = currentUser.uid;
    const isAdminOrMgr =
      currentUser.role === 'admin' ||
      currentUser.role === 'hr' ||
      currentUser.role === 'branch_manager' ||
      currentUser.role === 'supervisor';
    const isClient = currentUser.role === 'client';
    const hasViewOnly = currentUser.permissions.includes('view_only');
    const hasViewDownload = currentUser.permissions.includes('view_and_download');

    const unsubs: (() => void)[] = [];

    // 1. Settings (Branding readable by any verified user)
    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'branding'),
        (snap) => {
          if (snap.exists()) {
            const loaded = snap.data() as SystemSettings;
            const cleaned = sanitizeSettings(
              {
                ...DEFAULT_SETTINGS,
                ...loaded,
                webLogoUrl:
                  typeof loaded.webLogoUrl === 'string'
                    ? loaded.webLogoUrl
                    : COMPANY_DEFAULT.defaultLogo,
                mobileLogoUrl:
                  typeof loaded.mobileLogoUrl === 'string'
                    ? loaded.mobileLogoUrl
                    : COMPANY_DEFAULT.defaultLogo,
              },
              loaded.updatedByUid || 'system'
            );
            setSettings(cleaned);
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'settings/branding')
      )
    );

    if (!isMobileAppAuthorized) {
      return () => {
        unsubs.forEach((u) => u());
      };
    }

    // 2. Branches
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'branches'),
          where('status', 'in', ['active', 'inactive']),
          limit(50)
        ),
        (snap) => {
          setBranches(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Branch, 'id'>) }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'branches')
      )
    );

    if (geofenceLocked) {
      return () => {
        unsubs.forEach((u) => u());
      };
    }

    // 3. Staff Directory
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'staff_directory'),
          where('status', 'in', ['active', 'inactive', 'pending']),
          limit(80)
        ),
        (snap) => {
          setStaff(
            snap.docs.map((d) => d.data() as StaffDirectoryEntry)
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'staff_directory')
      )
    );

    // 4. Users list (Managers/Admin only)
    if (isAdminOrMgr) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(80)),
          (snap) => {
            setUsersList(snap.docs.map((d) => d.data() as UserAccount));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'users')
        )
      );
    }

    // 5. Attendance
    if (!isClient || hasViewDownload) {
      const attQuery =
        isAdminOrMgr || hasViewDownload
          ? query(collection(db, 'attendance'), limit(100))
          : query(collection(db, 'attendance'), where('uid', '==', uid), limit(100));
      unsubs.push(
        onSnapshot(
          attQuery,
          (snap) => {
            const list = snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<AttendanceRecord, 'id'>),
            }));
            list.sort((a, b) => b.dateStr.localeCompare(a.dateStr));
            setAttendance(list);
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'attendance')
        )
      );
    }

    // 6. Patrol Logs
    if (!isClient || hasViewOnly || hasViewDownload) {
      const patrolQ =
        isAdminOrMgr || hasViewOnly || hasViewDownload
          ? query(collection(db, 'patrol_logs'), limit(80))
          : query(
              collection(db, 'patrol_logs'),
              where('guardUid', '==', uid),
              limit(80)
            );
      unsubs.push(
        onSnapshot(
          patrolQ,
          (snap) => {
            setPatrols(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<PatrolLog, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'patrol_logs')
        )
      );
    }

    // 7. Gate Passes
    const tsMs = (val: unknown): number => {
      if (!val) return 0;
      if (typeof val === 'object' && val !== null && 'toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
        return (val as { toMillis: () => number }).toMillis();
      }
      if (typeof val === 'string') {
        const ms = Date.parse(val);
        return Number.isFinite(ms) ? ms : 0;
      }
      return 0;
    };
    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'gate_passes'),
          where('status', 'in', [
            'pending',
            'approved',
            'declined',
            'checked_in',
            'checked_out',
          ]),
          limit(80)
        ),
        (snap) => {
          const list = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<GatePass, 'id'>),
          }));
          list.sort(
            (a, b) =>
              Math.max(tsMs(b.updatedAt), tsMs(b.createdAt)) -
              Math.max(tsMs(a.updatedAt), tsMs(a.createdAt))
          );
          setGatePasses(list);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'gate_passes')
      )
    );

    // 8. Inventory (Staff only)
    if (!isClient) {
      unsubs.push(
        onSnapshot(
          query(
            collection(db, 'inventory'),
            where('condition', 'in', ['operational', 'maintenance', 'retired']),
            limit(80)
          ),
          (snap) => {
            setInventory(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<InventoryItem, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'inventory')
        )
      );

      // 9. Shifts
      const shiftsQ = isAdminOrMgr
        ? query(collection(db, 'shifts'), limit(80))
        : query(
            collection(db, 'shifts'),
            where('assignedUid', '==', uid),
            limit(80)
          );
      unsubs.push(
        onSnapshot(
          shiftsQ,
          (snap) => {
            setShifts(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<ShiftSchedule, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'shifts')
        )
      );

      // 10. Tasks
      const tasksQ = isAdminOrMgr
        ? query(collection(db, 'tasks'), limit(80))
        : query(
            collection(db, 'tasks'),
            where('assignedToUid', '==', uid),
            limit(80)
          );
      unsubs.push(
        onSnapshot(
          tasksQ,
          (snap) => {
            setTasks(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<OperationalTask, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'tasks')
        )
      );

      // 11. CRM Leads
      const leadsQ = isAdminOrMgr
        ? query(collection(db, 'crm_leads'), limit(80))
        : query(
            collection(db, 'crm_leads'),
            where('assignedToUid', '==', uid),
            limit(80)
          );
      unsubs.push(
        onSnapshot(
          leadsQ,
          (snap) => {
            setLeads(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<CrmLead, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'crm_leads')
        )
      );

      // 12. Onboarding
      const onbQ =
        isAdminOrMgr ||
        currentUser.permissions.includes('approve_onboarding') ||
        currentUser.permissions.includes('manage_preonboarding')
          ? query(collection(db, 'onboarding'), limit(60))
          : query(
              collection(db, 'onboarding'),
              where('createdByUid', '==', uid),
              limit(60)
            );
      unsubs.push(
        onSnapshot(
          onbQ,
          (snap) => {
            setOnboarding(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<OnboardingCandidate, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'onboarding')
        )
      );

      // 13. Payroll
      const payQ =
        currentUser.role === 'admin' ||
        currentUser.role === 'hr' ||
        currentUser.permissions.includes('manage_payroll')
          ? query(collection(db, 'payroll'), limit(80))
          : query(
              collection(db, 'payroll'),
              where('uid', '==', uid),
              limit(80)
            );
      unsubs.push(
        onSnapshot(
          payQ,
          (snap) => {
            setPayroll(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<PayrollSlip, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'payroll')
        )
      );

      // 14. Loans
      const loanQ =
        isAdminOrMgr || currentUser.permissions.includes('manage_payroll')
          ? query(collection(db, 'loans'), limit(60))
          : query(collection(db, 'loans'), where('uid', '==', uid), limit(60));
      unsubs.push(
        onSnapshot(
          loanQ,
          (snap) => {
            setLoans(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<LoanRequest, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'loans')
        )
      );

      // 15. Leaves
      const leaveQ = isAdminOrMgr
        ? query(collection(db, 'leaves'), limit(60))
        : query(collection(db, 'leaves'), where('uid', '==', uid), limit(60));
      unsubs.push(
        onSnapshot(
          leaveQ,
          (snap) => {
            setLeaves(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<LeaveRequest, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'leaves')
        )
      );

      // 16. Appraisals
      const appQ = isAdminOrMgr
        ? query(collection(db, 'appraisals'), limit(60))
        : query(
            collection(db, 'appraisals'),
            where('uid', '==', uid),
            limit(60)
          );
      unsubs.push(
        onSnapshot(
          appQ,
          (snap) => {
            setAppraisals(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<AppraisalRecord, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'appraisals')
        )
      );
    }

    // 17. Site Visits (Staff + Clients with view permissions)
    if (!isClient || hasViewOnly || hasViewDownload) {
      const visitsQ =
        isAdminOrMgr || hasViewOnly || hasViewDownload
          ? query(collection(db, 'site_visits'), limit(60))
          : query(
              collection(db, 'site_visits'),
              where('agentUid', '==', uid),
              limit(60)
            );
      unsubs.push(
        onSnapshot(
          visitsQ,
          (snap) => {
            setSiteVisits(
              snap.docs.map((d) => ({
                id: d.id,
                ...(d.data() as Omit<SiteVisit, 'id'>),
              }))
            );
          },
          (err) => handleFirestoreError(err, OperationType.LIST, 'site_visits')
        )
      );
    }

    // 18. Broadcast / Safety Messages
    const msgQ =
      currentUser.role === 'admin' || currentUser.role === 'hr'
        ? query(collection(db, 'messages'), limit(40))
        : query(
            collection(db, 'messages'),
            where('type', 'in', ['emergency_broadcast', 'safety_alert']),
            limit(30)
          );
    unsubs.push(
      onSnapshot(
        msgQ,
        (snap) => {
          setMessages(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<CommMessage, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'messages')
      )
    );

    // 19. Push Notifications
    const notifQ = query(
      collection(db, 'notifications'),
      where('targetUid', 'in', [uid, 'all']),
      limit(40)
    );
    unsubs.push(
      onSnapshot(
        notifQ,
        (snap) => {
          setNotifications(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<PushNotification, 'id'>),
            }))
          );
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'notifications')
      )
    );

    return () => {
      unsubs.forEach((u) => u());
    };
  }, [authReady, fbUser, currentUser, geofenceLocked, isMobileAppAuthorized]);

  // Geofence Policy & Assigned Branches Calculation
  const isGeofencePolicyEnforced = useMemo(() => {
    if (!currentUser) return false;
    if (simulatedGps !== null) return true;
    if (settings.geofenceAutoLogoutEnabled === false) return false;
    const enforcedRoles: UserRole[] = settings.geofenceAutoLogoutRoles ?? [
      'employee',
      'guard',
      'supervisor',
    ];
    return enforcedRoles.includes(currentUser.role);
  }, [currentUser, settings, simulatedGps]);

  const assignedBranches = useMemo(() => {
    if (!currentUser || branches.length === 0) return [];
    const ids = new Set<string>([
      ...(currentUser.branchIds || []),
      currentUser.primaryBranchId,
    ]);
    const matched = branches.filter(
      (b) => b.status === 'active' && ids.has(b.id)
    );
    return matched;
  }, [currentUser, branches]);

  const effectiveGps = simulatedGps || liveGps;

  const geofenceStatus = useMemo(() => {
    if (assignedBranches.length === 0 || !effectiveGps) {
      return {
        nearestBranch: assignedBranches[0] || null,
        distanceMeters: null as number | null,
        insideAssignedSite: true,
      };
    }
    let nearestBranch = assignedBranches[0];
    let minDistance = haversineMeters(
      nearestBranch.lat,
      nearestBranch.lng,
      effectiveGps.lat,
      effectiveGps.lng
    );
    let insideAssignedSite = minDistance <= nearestBranch.radiusMeters;

    for (let i = 1; i < assignedBranches.length; i++) {
      const b = assignedBranches[i];
      const d = haversineMeters(
        b.lat,
        b.lng,
        effectiveGps.lat,
        effectiveGps.lng
      );
      if (d <= b.radiusMeters) {
        insideAssignedSite = true;
      }
      if (d < minDistance) {
        minDistance = d;
        nearestBranch = b;
      }
    }
    return {
      nearestBranch,
      distanceMeters: minDistance,
      insideAssignedSite,
    };
  }, [assignedBranches, effectiveGps]);

  // Continuous Live GPS Watch for Geofence Auto-Logout & Auto Sign-In
  useEffect(() => {
    if (!authReady || !fbUser || !currentUser || !isMobileAppAuthorized) return;
    if (!isGeofencePolicyEnforced && !geofenceLocked) return;
    if (simulatedGps !== null) return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsError('Geolocation is unavailable in this browser.');
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        setGpsError('');
        setLiveGps({ lat: pos.coords.latitude, lng: pos.coords.longitude });
      },
      (err) => {
        setGpsError(
          err.code === 1
            ? 'Location permission is required for site radius verification.'
            : 'Unable to read live GPS coordinates. Retrying...'
        );
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 12000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [authReady, fbUser, currentUser, isGeofencePolicyEnforced, geofenceLocked, simulatedGps]);

  // Handle Out-of-Radius Grace Countdown -> Auto-Logout
  useEffect(() => {
    if (
      !currentUser ||
      !isGeofencePolicyEnforced ||
      geofenceLocked ||
      assignedBranches.length === 0 ||
      !effectiveGps
    ) {
      setExitCountdown(null);
      return;
    }

    if (geofenceStatus.insideAssignedSite) {
      setExitCountdown(null);
      return;
    }

    // Start 10-second countdown if not already running
    setExitCountdown((prev) => (prev === null ? 10 : prev));
    const timer = setInterval(() => {
      setExitCountdown((prev) => {
        if (prev === null) return null;
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [
    currentUser,
    isGeofencePolicyEnforced,
    geofenceLocked,
    assignedBranches.length,
    effectiveGps,
    geofenceStatus.insideAssignedSite,
  ]);

  // Execute Auto-Logout + Auto-Checkout when countdown reaches 0
  useEffect(() => {
    if (
      exitCountdown !== 0 ||
      !currentUser ||
      geofenceLocked ||
      autoActionInFlightRef.current
    ) {
      return;
    }
    autoActionInFlightRef.current = true;

    const performAutoLogout = async () => {
      try {
        const now = new Date();
        const today = now.toISOString().slice(0, 10);
        const nowTime = now.toTimeString().slice(0, 5);
        const nowIso = now.toISOString();
        const openRec = attendance.find(
          (r) =>
            r.uid === currentUser.uid &&
            r.dateStr === today &&
            !r.checkOutTime &&
            r.status !== 'absent'
        );
        if (openRec) {
          const stats = calculateWorkedDutyStats({
            checkInTime: openRec.checkInTime,
            checkOutTime: nowTime,
            checkInIso: openRec.checkInIso,
            checkOutIso: nowIso,
            assignedDutyHours:
              openRec.assignedDutyHours || currentUser.assignedDutyHours || 8,
          });
          await updateDoc(doc(db, 'attendance', openRec.id), {
            checkOutTime: nowTime,
            checkOutIso: nowIso,
            ...(effectiveGps
              ? {
                  checkOutLat: effectiveGps.lat,
                  checkOutLng: effectiveGps.lng,
                  checkOutDistanceMeters: geofenceStatus.distanceMeters ?? 0,
                  checkOutWithinGeofence: false,
                  lastLiveLat: effectiveGps.lat,
                  lastLiveLng: effectiveGps.lng,
                  lastLiveLocationAt: nowIso,
                }
              : {}),
            assignedDutyHours: stats.assignedDutyHours,
            workedMinutes: stats.workedMinutes,
            workedHours: stats.workedHours,
            status: stats.status,
            updatedAt: serverTimestamp(),
          });
        }
        if (currentUser.role !== 'client' && geofenceStatus.nearestBranch) {
          const notifId = createRecordId('notif');
          await setDoc(doc(db, 'notifications', notifId), {
            targetUid: 'all',
            branchId: geofenceStatus.nearestBranch.id,
            category: 'safety',
            title: `Geofence Auto-Logout: ${currentUser.name}`,
            body: `${currentUser.name} (${currentUser.empCode}) exited ${geofenceStatus.nearestBranch.name} radius (${geofenceStatus.distanceMeters ?? 0}m). Session locked.`,
            read: false,
            createdByUid: currentUser.uid,
            createdAt: serverTimestamp(),
          });
        }
      } catch {
        // Still enforce session lock even if network write fails
      } finally {
        try {
          localStorage.setItem(`securise_geofence_lock_${currentUser.uid}`, '1');
        } catch {
          // Ignore
        }
        setExitCountdown(null);
        setGeofenceLocked(true);
        autoActionInFlightRef.current = false;
      }
    };

    performAutoLogout();
  }, [exitCountdown, currentUser, geofenceLocked, attendance, geofenceStatus]);

  // Execute Automatic Re-Sign-In + Auto Check-In when Employee Re-Enters Assigned Radius
  useEffect(() => {
    if (
      !currentUser ||
      !geofenceLocked ||
      assignedBranches.length === 0 ||
      !effectiveGps ||
      !geofenceStatus.insideAssignedSite ||
      !geofenceStatus.nearestBranch ||
      autoActionInFlightRef.current
    ) {
      return;
    }
    autoActionInFlightRef.current = true;

    const performAutoSignIn = async () => {
      const matchedBranch = geofenceStatus.nearestBranch!;
      const dist = geofenceStatus.distanceMeters ?? 0;
      try {
        localStorage.removeItem(`securise_geofence_lock_${currentUser.uid}`);
      } catch {
        // Ignore
      }
      setSimulatedGps(null);
      setGeofenceLocked(false);

      try {
        if (currentUser.role !== 'client') {
          const now = new Date();
          const today = now.toISOString().slice(0, 10);
          const timeStr = now.toTimeString().slice(0, 5);
          const isLate = now.getHours() >= 10;

          // Check server/cache if user already has an open active check-in today (single-field query avoids composite index)
          const existingQ = query(
            collection(db, 'attendance'),
            where('uid', '==', currentUser.uid),
            limit(20)
          );
          const existingSnap = await getDocs(existingQ);
          const hasOpenShift = existingSnap.docs.some((d) => {
            const data = d.data() as AttendanceRecord;
            return (
              data.dateStr === today &&
              !data.checkOutTime &&
              data.status !== 'absent'
            );
          });

          if (!hasOpenShift) {
            const attId = createRecordId('att');
            const nowIso = now.toISOString();
            const targetDutyHours = currentUser.assignedDutyHours || 8;
            await setDoc(doc(db, 'attendance', attId), {
              uid: currentUser.uid,
              empName: currentUser.name,
              empCode: currentUser.empCode,
              branchId: matchedBranch.id,
              dateStr: today,
              checkInTime: timeStr,
              checkInIso: nowIso,
              checkOutTime: '',
              method: 'geofence',
              status: 'in_duty',
              assignedDutyHours: targetDutyHours,
              lat: effectiveGps.lat,
              lng: effectiveGps.lng,
              lastLiveLat: effectiveGps.lat,
              lastLiveLng: effectiveGps.lng,
              lastLiveLocationAt: nowIso,
              withinGeofence: true,
              distanceMeters: dist,
              selfieUrl: '',
              modifiedBy: '',
              deviceTimestamp: nowIso,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        }
        showToast(
          `Entered ${matchedBranch.name} radius (${dist}m) — Automatically signed back in.`
        );
        triggerBrowserPush(
          'Automatic Site Sign-In',
          `Entered ${matchedBranch.name} radius (${dist}m). Session restored.`
        );
      } catch {
        showToast(
          `Entered ${matchedBranch.name} radius — Session automatically restored.`
        );
      } finally {
        autoActionInFlightRef.current = false;
      }
    };

    performAutoSignIn();
  }, [
    currentUser,
    geofenceLocked,
    assignedBranches.length,
    effectiveGps,
    geofenceStatus,
    showToast,
  ]);

  // Flush Offline Queue when online
  const flushOfflineQueue = useCallback(async () => {
    const queue = getOfflineQueue();
    if (queue.length === 0 || !navigator.onLine) return;
    try {
      for (const item of queue) {
        if (item.operation === 'update') {
          await updateDoc(doc(db, item.collectionName, item.docId), {
            ...item.payload,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, item.collectionName, item.docId), {
            ...item.payload,
            createdAt: serverTimestamp(),
            ...(item.collectionName === 'attendance'
              ? { updatedAt: serverTimestamp() }
              : {}),
          });
        }
      }
      clearOfflineQueue();
      setQueuedCount(0);
      showToast(`Synced ${queue.length} offline field record(s) to cloud.`);
    } catch (err) {
      console.error('Offline sync failed:', err);
    }
  }, [showToast]);

  useEffect(() => {
    if (isOnline && queuedCount > 0 && fbUser) {
      flushOfflineQueue();
    }
  }, [isOnline, queuedCount, fbUser, flushOfflineQueue]);

  // Auth Actions
  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError('');
    try {
      await signInWithPopup(auth, googleProvider);
      if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google authentication cancelled.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleCredentialLogin = async (joiningId: string, pass: string) => {
    try {
      const q = query(
        collection(db, 'onboarding'),
        where('generatedJoiningId', '==', joiningId),
        where('generatedTempPass', '==', pass),
        limit(1)
      );
      const res = await getDocs(q);
      if (!res.empty) {
        const cand = res.docs[0].data() as OnboardingCandidate;
        if (cand.status === 'declined' || cand.accountStatus === 'inactive') {
          setAuthError(
            'Your employee account has been deactivated by HR or Super Admin. Contact your administrator.'
          );
          return false;
        }
        await handleGoogleLogin();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  };

  const handleAdminCredentialLogin = async (adminId: string, pass: string) => {
    setAuthLoading(true);
    setAuthError('');
    try {
      const passHash = await hashSecretSha256(pass);
      try {
        sessionStorage.setItem(
          'securise_pending_admin_auth',
          JSON.stringify({ adminId: adminId.trim(), passHash })
        );
      } catch {
        // Ignore storage error
      }
      if (adminId.includes('@')) {
        try {
          await signInWithEmailAndPassword(auth, adminId.trim(), pass);
          return true;
        } catch {
          // Fall back to Google SSO if Email/Password provider isn't active for this user
        }
      }
      await signInWithPopup(auth, googleProvider);
      return true;
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'Admin authentication could not be completed.'
      );
      return false;
    } finally {
      setAuthLoading(false);
    }
  };

  // Resolve pending Admin credential verification once signed in as Super Admin
  useEffect(() => {
    if (!currentUser || currentUser.role !== 'admin') return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem('securise_pending_admin_auth');
    } catch {
      return;
    }
    if (!raw) return;
    // Wait until settings from Firestore have resolved if password hash is set or adminLoginId exists
    try {
      const parsed = JSON.parse(raw) as { adminId: string; passHash: string };
      sessionStorage.removeItem('securise_pending_admin_auth');
      if (settings.adminPasswordHash) {
        const expectedId = (settings.adminLoginId || '').trim().toLowerCase();
        const enteredId = parsed.adminId.trim().toLowerCase();
        if (
          (!expectedId || expectedId === enteredId) &&
          parsed.passHash === settings.adminPasswordHash
        ) {
          sessionStorage.setItem(
            `securise_admin_unlocked_${currentUser.uid}`,
            '1'
          );
          setActiveTab('admin');
          showToast('Admin Panel Login ID & Password verified.');
        } else {
          sessionStorage.removeItem(
            `securise_admin_unlocked_${currentUser.uid}`
          );
          setActiveTab('admin');
          showToast(
            'Admin ID/Password mismatch — verify credentials to unlock Admin Panel.'
          );
        }
      } else {
        setActiveTab('admin');
        showToast(
          'Signed in. Set your Admin Panel Password in Logos, Admin ID & App QR.'
        );
      }
    } catch {
      // Ignore malformed JSON
    }
  }, [currentUser, settings.adminLoginId, settings.adminPasswordHash, showToast]);

  // Route directly to Admin Panel when opened via ?admin=1 direct login link
  useEffect(() => {
    if (!currentUser || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1') {
      if (currentUser.role === 'admin') {
        setActiveTab('admin');
      }
      const cleanUrl = new URL(window.location.href);
      cleanUrl.searchParams.delete('admin');
      window.history.replaceState({}, '', cleanUrl.toString());
    }
  }, [currentUser]);

  // Helper to push notification
  const sendPushNotification = async (
    targetUid: string,
    category: PushNotification['category'],
    title: string,
    body: string,
    branchId = ''
  ) => {
    if (!currentUser) return;
    const id = createRecordId('notif');
    try {
      await setDoc(doc(db, 'notifications', id), {
        targetUid,
        branchId,
        category,
        title,
        body,
        read: false,
        createdByUid: currentUser.uid,
        createdAt: serverTimestamp(),
      });
      triggerBrowserPush(title, body);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `notifications/${id}`);
    }
  };

  // Explicit Demo Operations Seeder (<= 10 docs, user triggered)
  const handleSeedDemoData = async () => {
    if (!currentUser) return;
    setSeeding(true);
    try {
      const batch = writeBatch(db);
      const branch2Id = 'br_delhi_ncr';
      const branch3Id = 'br_bengaluru_tech';
      const [b2Snap, b3Snap] = await Promise.all([
        getDoc(doc(db, 'branches', branch2Id)),
        getDoc(doc(db, 'branches', branch3Id)),
      ]);

      if (!b2Snap.exists()) {
        batch.set(doc(db, 'branches', branch2Id), {
          name: 'Delhi NCR Cyber Hub',
          code: 'DEL-NCR',
          address: 'DLF Cyber City Phase II, Gurugram',
          lat: 28.495,
          lng: 77.0895,
          radiusMeters: 200,
          qrToken: 'SEC-QR-DELNCR-202',
          managerUid: currentUser.uid,
          managerName: currentUser.name,
          status: 'active',
          createdByUid: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (!b3Snap.exists()) {
        batch.set(doc(db, 'branches', branch3Id), {
          name: 'Bengaluru Tech Park',
          code: 'BLR-TP',
          address: 'Outer Ring Road, Bellandur, Bengaluru',
          lat: 12.9279,
          lng: 77.6762,
          radiusMeters: 250,
          qrToken: 'SEC-QR-BLRTP-303',
          managerUid: currentUser.uid,
          managerName: currentUser.name,
          status: 'active',
          createdByUid: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      const seedBranchId = branches[0]?.id || branch2Id;
      const today = new Date().toISOString().slice(0, 10);
      const nowIso = new Date().toISOString();
      batch.set(doc(db, 'attendance', createRecordId('att')), {
        uid: currentUser.uid,
        empName: currentUser.name,
        empCode: currentUser.empCode,
        branchId: seedBranchId,
        dateStr: today,
        checkInTime: '08:55',
        checkInIso: nowIso,
        checkOutTime: '',
        method: 'selfie',
        status: 'in_duty',
        assignedDutyHours: currentUser.assignedDutyHours || 8,
        lat: 19.0652,
        lng: 72.8681,
        lastLiveLat: 19.0652,
        lastLiveLng: 72.8681,
        lastLiveLocationAt: nowIso,
        withinGeofence: true,
        distanceMeters: 18,
        selfieUrl: '/src/assets/images/avatar_branch_manager_1797268415570.jpg',
        modifiedBy: '',
        deviceTimestamp: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'patrol_logs', createRecordId('patrol')), {
        guardUid: currentUser.uid,
        guardName: currentUser.name,
        branchId: seedBranchId,
        checkpointName: 'Main Perimeter Gate',
        qrVerified: true,
        lat: 19.0654,
        lng: 72.8684,
        withinGeofence: true,
        notes: 'Perimeter barrier & CCTV feed verified.',
        status: 'verified',
        patrolTime: '23:15',
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'gate_passes', createRecordId('gp')), {
        branchId: seedBranchId,
        passType: 'visitor',
        visitorName: 'Rohan Deshmukh',
        phone: '9820011223',
        company: 'Apex Facility Audit',
        purpose: 'Quarterly Fire & Safety Audit',
        vehicleNo: 'MH-01-CD-4412',
        hostName: currentUser.name,
        qrCode: 'GP-MUMHQ-4412',
        status: 'pending',
        approvedByName: '',
        createdByUid: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'inventory', createRecordId('inv')), {
        branchId: seedBranchId,
        itemName: 'Motorola VHF Walkie-Talkie Set',
        category: 'Communication',
        serialCode: 'SEC-VHF-09',
        quantity: 12,
        assignedToName: 'Alpha Shift Desk',
        condition: 'operational',
        updatedByUid: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(doc(db, 'site_visits', createRecordId('visit')), {
        agentUid: currentUser.uid,
        agentName: currentUser.name,
        branchId: seedBranchId,
        clientName: 'Meridian Corporate Towers',
        clientEmail: 'facilities@meridiantowers.in',
        lat: 19.0652,
        lng: 72.8681,
        photoUrl: '/src/assets/images/premises_site_north_1797268415849.jpg',
        discussionPoints:
          'Reviewed night patrol SLA compliance and barrier gate staffing for Tower B.',
        actionItems: 'Deploy 2 additional QR checkpoints at Loading Bay.',
        reportSent: true,
        visitDate: today,
        createdAt: serverTimestamp(),
      });

      await batch.commit();
      showToast('Sample multi-branch operations loaded successfully.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'batch_seed');
    } finally {
      setSeeding(false);
    }
  };

  // Unread notifications count
  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  // Active open attendance record for currently signed-in user
  const myActiveOpenRecord = useMemo(
    () =>
      currentUser
        ? attendance.find(
            (r) =>
              r.uid === currentUser.uid &&
              !r.checkOutTime &&
              r.status !== 'absent'
          ) || null
        : null,
    [attendance, currentUser]
  );

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Initializing SECURISE SERVICES workspace...
        </div>
      </div>
    );
  }

  if (!fbUser || !currentUser) {
    return (
      <LoginView
        onGoogleLogin={handleGoogleLogin}
        onCredentialLogin={handleCredentialLogin}
        onAdminCredentialLogin={handleAdminCredentialLogin}
        loading={authLoading}
        errorMsg={authError}
        logoUrl={settings.webLogoUrl}
        appDownloadUrl={settings.appDownloadUrl}
        apkDownloadUrl={settings.apkDownloadUrl}
        companyName={settings.companyName}
      />
    );
  }

  if (isRestrictedMobileRole && checkingMobileAuth && !isMobileAppAuthorized) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-300">
          Verifying Employee Mobile Application Authorization...
        </div>
      </div>
    );
  }

  if ((isRestrictedMobileRole && !isMobileAppAuthorized) || isDeactivatedUser) {
    return (
      <MobileAuthPendingScreen
        currentUser={currentUser}
        matchedOnboarding={myMatchedOnboarding}
        companyName={settings.companyName}
        logoUrl={settings.mobileLogoUrl || settings.webLogoUrl}
        checking={checkingMobileAuth}
        onRefreshStatus={verifyMobileAuthorization}
        onSignOut={async () => {
          await signOut(auth);
        }}
      />
    );
  }

  if (geofenceLocked) {
    return (
      <GeofenceLockScreen
        currentUser={currentUser}
        nearestBranch={geofenceStatus.nearestBranch}
        distanceMeters={geofenceStatus.distanceMeters}
        currentGps={effectiveGps}
        gpsError={gpsError}
        checkingGps={checkingGps}
        isSimulated={simulatedGps !== null}
        companyName={settings.companyName}
        logoUrl={settings.webLogoUrl}
        onRetryGps={() => {
          if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setGpsError('Geolocation is unavailable in this browser.');
            return;
          }
          setCheckingGps(true);
          setSimulatedGps(null);
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              setLiveGps({
                lat: pos.coords.latitude,
                lng: pos.coords.longitude,
              });
              setGpsError('');
              setCheckingGps(false);
            },
            (err) => {
              setGpsError(
                err.code === 1
                  ? 'Location permission is required to verify your site radius.'
                  : 'Unable to fetch current GPS position. Please try again.'
              );
              setCheckingGps(false);
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
          );
        }}
        onSimulateReEnter={
          geofenceStatus.nearestBranch
            ? () => {
                setSimulatedGps({
                  lat: geofenceStatus.nearestBranch!.lat,
                  lng: geofenceStatus.nearestBranch!.lng,
                });
              }
            : undefined
        }
        onFullSignOut={async () => {
          try {
            localStorage.removeItem(`securise_geofence_lock_${currentUser.uid}`);
          } catch {
            // Ignore
          }
          setSimulatedGps(null);
          setGeofenceLocked(false);
          await signOut(auth);
        }}
      />
    );
  }

  const isClient = currentUser.role === 'client';

  const allNavItems: {
    id: ActiveTab;
    label: string;
    shortLabel: string;
    icon: React.FC<{ className?: string }>;
    hidden?: boolean;
  }[] = [
    {
      id: 'dashboard',
      label: 'Command Dashboard',
      shortLabel: 'Home',
      icon: LayoutDashboard,
    },
    {
      id: 'attendance',
      label: 'Attendance & Geofence',
      shortLabel: 'Attend',
      icon: Camera,
      hidden:
        isClient && !currentUser.permissions.includes('view_and_download'),
    },
    {
      id: 'branches',
      label: 'Branches & QR Setup',
      shortLabel: 'Branches',
      icon: Building2,
      hidden: isClient,
    },
    {
      id: 'patrol_gate',
      label: 'Night Patrol & Gate',
      shortLabel: 'Patrol',
      icon: ShieldAlert,
    },
    {
      id: 'workforce',
      label: 'Onboarding & Workforce',
      shortLabel: 'Staff',
      icon: Users,
      hidden: isClient,
    },
    {
      id: 'payroll',
      label: 'Payroll, Loans & Tax',
      shortLabel: 'Payroll',
      icon: Wallet,
      hidden: isClient,
    },
    {
      id: 'crm_visits',
      label: 'CRM & Site Visits',
      shortLabel: 'Visits',
      icon: Briefcase,
    },
    {
      id: 'admin',
      label: 'Admin & Permissions',
      shortLabel: 'Admin',
      icon: Settings,
      hidden: currentUser.role !== 'admin',
    },
  ];
  const navItems = allNavItems.filter((item) => !item.hidden);

  const activeNavTitle =
    navItems.find((n) => n.id === activeTab)?.label || 'Command Dashboard';

  // Shared Operations & Approval Handlers
  const handleUpdateGatePassStatus = async (
    passId: string,
    status: GatePass['status'],
    declineReason?: string
  ) => {
    try {
      const targetPass = gatePasses.find((g) => g.id === passId);
      const actorName = (currentUser.name || 'Security Staff').slice(0, 120);
      const nowIso = new Date().toISOString();
      const updatePayload: Record<string, unknown> = {
        status,
        updatedAt: serverTimestamp(),
      };
      if (status === 'approved' || status === 'declined') {
        updatePayload.approvedByName = actorName;
      }
      if (status === 'checked_in') {
        updatePayload.checkInTime = nowIso;
        updatePayload.checkInByName = actorName;
      }
      if (status === 'checked_out') {
        updatePayload.checkOutTime = nowIso;
        updatePayload.checkOutByName = actorName;
      }
      if (status === 'declined') {
        updatePayload.declineReason = (
          declineReason || 'Declined by concern person'
        ).slice(0, 240);
        updatePayload.guardAlertUnread = true;
      }
      await updateDoc(doc(db, 'gate_passes', passId), updatePayload);
      const who = targetPass?.visitorName || 'Visitor';
      const typeLbl = (targetPass?.passType || 'visitor').toUpperCase();
      if (status === 'declined') {
        const concernInfo =
          targetPass?.hostName ||
          targetPass?.concernPersonPhone ||
          currentUser.name;
        await sendPushNotification(
          'all',
          'safety',
          `GATE ENTRY CANCELLED: ${who}`,
          `${typeLbl} entry cancelled — Concern person (${concernInfo}) declined Pass ${targetPass?.qrCode || passId}.${declineReason ? ` Reason: ${declineReason}` : ''}`,
          targetPass?.branchId || ''
        );
        showToast(
          `Gate pass declined — ${typeLbl.toLowerCase()} entry cancelled & guards notified!`
        );
      } else if (status === 'approved') {
        showToast(
          `${typeLbl} pass approved for ${who} — ready for Gate Check In.`
        );
      } else if (status === 'checked_in') {
        showToast(`${typeLbl} ${who} checked in at gate.`);
      } else if (status === 'checked_out') {
        showToast(`${typeLbl} ${who} checked out from premises.`);
      } else {
        showToast(`Gate pass marked ${status.replace('_', ' ')}.`);
      }
    } catch (err) {
      console.error('Gate pass update error:', err);
      const msg = err instanceof Error ? err.message : String(err);
      showToast(
        msg.toLowerCase().includes('permission')
          ? 'Gate pass update denied — ensure your staff account is active and verified.'
          : `Unable to update gate pass status: ${msg}`
      );
    }
  };

  const handleApproveOnboarding = async (
    candidateId: string,
    decision: 'approved' | 'declined',
    joiningId?: string,
    tempPass?: string
  ) => {
    if (currentUser.role !== 'admin' && currentUser.role !== 'hr') {
      showToast('Final pre-onboarding approval is restricted to HR or Super Admin only.');
      return;
    }
    const approverRole: 'admin' | 'hr' =
      currentUser.role === 'hr' ? 'hr' : 'admin';
    try {
      const candidate = onboarding.find((c) => c.id === candidateId);
      const nextAccountStatus = decision === 'approved' ? 'active' : 'inactive';
      await updateDoc(doc(db, 'onboarding', candidateId), {
        status: decision,
        accountStatus: nextAccountStatus,
        generatedJoiningId:
          joiningId || candidate?.generatedJoiningId || '',
        generatedTempPass: tempPass || candidate?.generatedTempPass || '',
        approvedByUid: currentUser.uid,
        finalApprovedByUid: currentUser.uid,
        finalApprovedByName: currentUser.name,
        finalApprovedByRole: approverRole,
        updatedAt: serverTimestamp(),
      });

      const matchedUser = candidate
        ? usersList.find(
            (u) =>
              u.preOnboardingId === candidateId ||
              (candidate.email &&
                u.email.toLowerCase() === candidate.email.toLowerCase())
          )
        : undefined;
      if (matchedUser && candidate && !(matchedUser.role === 'admin' && currentUser.role !== 'admin')) {
        if (decision === 'approved') {
          const nextBranches = (matchedUser.branchIds || []).includes(
            candidate.branchId
          )
            ? matchedUser.branchIds
            : [...(matchedUser.branchIds || []), candidate.branchId].slice(
                0,
                20
              );
          await updateDoc(doc(db, 'users', matchedUser.uid), {
            status: 'active',
            mobileAppAuthorized: true,
            preOnboardingDone: true,
            preOnboardingId: candidateId,
            preOnboardingByName:
              candidate.preOnboardingByName || 'Management Team',
            finalApprovedByUid: currentUser.uid,
            finalApprovedByRole: approverRole,
            primaryBranchId: candidate.branchId,
            branchIds: nextBranches,
            designation: candidate.designation,
            department: candidate.department,
            joiningDate: candidate.joiningDate || matchedUser.joiningDate || '',
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'staff_directory', matchedUser.uid), {
            status: 'active',
            primaryBranchId: candidate.branchId,
            designation: candidate.designation,
            department: candidate.department,
            updatedAt: serverTimestamp(),
          });
        } else {
          await updateDoc(doc(db, 'users', matchedUser.uid), {
            status: 'inactive',
            mobileAppAuthorized: false,
            updatedAt: serverTimestamp(),
          });
          await updateDoc(doc(db, 'staff_directory', matchedUser.uid), {
            status: 'inactive',
            updatedAt: serverTimestamp(),
          });
        }
      }

      const issuedId = joiningId || candidate?.generatedJoiningId || '';
      showToast(
        decision === 'approved'
          ? `Approved & Activated by ${approverRole.toUpperCase()}! Joining ID ${issuedId} ready to dispatch.`
          : 'Applicant declined & account deactivated.'
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `onboarding/${candidateId}`
      );
    }
  };

  const handleToggleOnboardingActiveStatus = async (
    candidateId: string,
    nextStatus: 'active' | 'inactive'
  ) => {
    if (currentUser.role !== 'admin' && currentUser.role !== 'hr') {
      showToast('Only HR or Super Admin can activate or deactivate employees.');
      return;
    }
    const candidate = onboarding.find((c) => c.id === candidateId);
    if (!candidate) return;
    if (candidate.status !== 'approved') {
      showToast('Approve the onboarding dossier before toggling active status.');
      return;
    }
    try {
      const matchedUser = usersList.find(
        (u) =>
          u.preOnboardingId === candidateId ||
          (candidate.email &&
            u.email.toLowerCase() === candidate.email.toLowerCase())
      );
      if (matchedUser?.role === 'admin' && currentUser.role !== 'admin') {
        showToast('Only Super Admin can change status of an Admin account.');
        return;
      }
      await updateDoc(doc(db, 'onboarding', candidateId), {
        accountStatus: nextStatus,
        updatedAt: serverTimestamp(),
      });
      if (matchedUser) {
        await updateDoc(doc(db, 'users', matchedUser.uid), {
          status: nextStatus,
          mobileAppAuthorized: nextStatus === 'active',
          updatedAt: serverTimestamp(),
        });
        await updateDoc(doc(db, 'staff_directory', matchedUser.uid), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      showToast(
        nextStatus === 'active'
          ? `${candidate.fullName} activated — mobile app & login enabled.`
          : `${candidate.fullName} deactivated — mobile app & login blocked.`
      );
    } catch (err) {
      handleFirestoreError(
        err,
        OperationType.UPDATE,
        `onboarding/${candidateId}`
      );
    }
  };

  const handleToggleUserActiveStatus = async (
    targetUid: string,
    nextStatus: 'active' | 'inactive'
  ) => {
    if (currentUser.role !== 'admin' && currentUser.role !== 'hr') {
      showToast('Only HR or Super Admin can activate or deactivate accounts.');
      return;
    }
    const targetUser = usersList.find((u) => u.uid === targetUid);
    if (!targetUser) return;
    if (targetUser.role === 'admin' && currentUser.role !== 'admin') {
      showToast('Only Super Admin can modify an Admin account.');
      return;
    }
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        status: nextStatus,
        mobileAppAuthorized: nextStatus === 'active',
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'staff_directory', targetUid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      const matchedCand = onboarding.find(
        (c) =>
          c.id === targetUser.preOnboardingId ||
          c.email.toLowerCase() === targetUser.email.toLowerCase()
      );
      if (matchedCand && matchedCand.status === 'approved') {
        await updateDoc(doc(db, 'onboarding', matchedCand.id), {
          accountStatus: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }
      showToast(
        nextStatus === 'active'
          ? `${targetUser.name} account activated.`
          : `${targetUser.name} account deactivated.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  const handleDecideLoan = async (
    loanId: string,
    status: 'approved' | 'declined'
  ) => {
    try {
      await updateDoc(doc(db, 'loans', loanId), {
        status,
        approvedByUid: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      showToast(`Loan ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `loans/${loanId}`);
    }
  };

  const handleDecideLeave = async (
    leaveId: string,
    status: 'approved' | 'declined'
  ) => {
    try {
      await updateDoc(doc(db, 'leaves', leaveId), {
        status,
        reviewedByUid: currentUser.uid,
        updatedAt: serverTimestamp(),
      });
      showToast(`Leave ${status}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `leaves/${leaveId}`);
    }
  };

  const handleCreateBranch = async (
    data: Omit<Branch, 'id' | 'createdByUid' | 'createdAt' | 'updatedAt'>
  ) => {
    const baseId = sanitizeId(`br_${data.code.toLowerCase()}`);
    let id = baseId;
    try {
      const existingSnap = await getDoc(doc(db, 'branches', baseId));
      if (existingSnap.exists()) {
        id = sanitizeId(`${baseId}_${Date.now().toString(36).slice(-4)}`);
      }
      await setDoc(doc(db, 'branches', id), {
        ...data,
        createdByUid: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      showToast(`Branch ${data.name} created with QR & geofence.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `branches/${id}`);
    }
  };

  const handleUpdateBranchRadius = async (
    branchId: string,
    radiusMeters: number
  ) => {
    try {
      await updateDoc(doc(db, 'branches', branchId), {
        radiusMeters,
        updatedAt: serverTimestamp(),
      });
      showToast(`Updated branch geofence radius to ${radiusMeters}m.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `branches/${branchId}`);
    }
  };

  const handleUpdateBranchLocation = async (
    branchId: string,
    location: { address: string; lat: number; lng: number }
  ) => {
    try {
      await updateDoc(doc(db, 'branches', branchId), {
        address: location.address,
        lat: location.lat,
        lng: location.lng,
        updatedAt: serverTimestamp(),
      });
      showToast('Branch Google Maps coordinates and address updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `branches/${branchId}`);
    }
  };

  const handleAssignStaffBranch = async (
    staffUid: string,
    branchId: string
  ) => {
    try {
      const uRef = doc(db, 'users', staffUid);
      const uSnap = await getDoc(uRef);
      const existingBranches: string[] = uSnap.exists()
        ? uSnap.data().branchIds || []
        : [];
      const nextBranches = existingBranches.includes(branchId)
        ? existingBranches
        : [...existingBranches, branchId].slice(0, 20);
      await updateDoc(uRef, {
        primaryBranchId: branchId,
        branchIds: nextBranches,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'staff_directory', staffUid), {
        primaryBranchId: branchId,
        updatedAt: serverTimestamp(),
      });
      showToast('Employee assigned to branch successfully.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${staffUid}`);
    }
  };

  const saveSettingsAsAdmin = async (
    patch: Partial<SystemSettings>,
    toastMessage: string
  ) => {
    const actorUid = auth.currentUser?.uid || currentUser.uid;
    const cleaned = sanitizeSettings({ ...settings, ...patch }, actorUid);
    try {
      await setDoc(doc(db, 'settings', 'branding'), {
        ...cleaned,
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'settings', 'public_portal'), {
        key: 'public_portal',
        companyName: cleaned.companyName,
        webLogoUrl: cleaned.webLogoUrl,
        mobileLogoUrl: cleaned.mobileLogoUrl,
        appDownloadUrl: cleaned.appDownloadUrl || '',
        apkDownloadUrl: cleaned.apkDownloadUrl || '',
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      });
      setSettings(cleaned);
      showToast(toastMessage);
    } catch (err) {
      console.error('saveSettingsAsAdmin rejected payload summary:', {
        actorUid,
        role: currentUser.role,
        keys: Object.keys(cleaned),
        keyVal: cleaned.key,
        companyLen: cleaned.companyName?.length || 0,
        emailLen: cleaned.contactEmail?.length || 0,
        phoneLen: cleaned.contactPhone?.length || 0,
        webLogoLen: cleaned.webLogoUrl?.length || 0,
        mobileLogoLen: cleaned.mobileLogoUrl?.length || 0,
        patrolCount: cleaned.patrolCheckpoints?.length || 0,
        firstPatrol: cleaned.patrolCheckpoints?.[0] || null,
        complianceCount: cleaned.payrollComplianceItems?.length || 0,
        firstCompliance: cleaned.payrollComplianceItems?.[0] || null,
        visitChecklistCount: cleaned.visitChecklistItems?.length || 0,
        firstVisitCheck: cleaned.visitChecklistItems?.[0] || null,
        roles: cleaned.geofenceAutoLogoutRoles || [],
        adminLoginIdLen: cleaned.adminLoginId?.length || 0,
      });
      handleFirestoreError(err, OperationType.WRITE, 'settings/branding');
    }
  };

  const handleSaveShiftTemplates = async (nextTemplates: ShiftTemplate[]) => {
    await saveSettingsAsAdmin(
      { shiftTemplates: nextTemplates },
      'Shift templates updated.'
    );
  };

  const handleCreateShift = async (
    data: Omit<ShiftSchedule, 'id' | 'createdByUid' | 'createdAt'>
  ) => {
    const id = createRecordId('shift');
    try {
      await setDoc(doc(db, 'shifts', id), {
        ...data,
        createdByUid: currentUser.uid,
        createdAt: serverTimestamp(),
      });
      showToast(`Shift assigned to ${data.assignedName}.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `shifts/${id}`);
    }
  };

  const handleCreateMultipleShifts = async (
    items: Omit<ShiftSchedule, 'id' | 'createdByUid' | 'createdAt'>[]
  ) => {
    if (items.length === 0) return;
    try {
      const chunkSize = 400;
      for (let i = 0; i < items.length; i += chunkSize) {
        const batch = writeBatch(db);
        const slice = items.slice(i, i + chunkSize);
        for (const item of slice) {
          const id = createRecordId('shift');
          batch.set(doc(db, 'shifts', id), {
            ...item,
            createdByUid: currentUser.uid,
            createdAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }
      showToast(`Created ${items.length} shift assignment(s) successfully.`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'shifts');
    }
  };

  const handleDeleteShift = async (shiftId: string) => {
    try {
      await deleteDoc(doc(db, 'shifts', shiftId));
      showToast('Shift removed from roster.');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `shifts/${shiftId}`);
    }
  };

  const handleAssignDutyHours = async (staffUid: string, dutyHours: number) => {
    const safeHours = Number.isFinite(dutyHours)
      ? Math.min(24, Math.max(1, Math.round(dutyHours * 100) / 100))
      : 8;
    const targetStaff =
      staff.find((s) => s.uid === staffUid) ||
      usersList.find((u) => u.uid === staffUid);
    if (targetStaff?.role === 'admin' && currentUser.role !== 'admin') {
      showToast('Only Super Admin can change duty hours for an Admin account.');
      return;
    }
    try {
      await updateDoc(doc(db, 'users', staffUid), {
        assignedDutyHours: safeHours,
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'staff_directory', staffUid), {
        assignedDutyHours: safeHours,
        updatedAt: serverTimestamp(),
      });
      const today = new Date().toISOString().slice(0, 10);
      const openRecord = attendance.find(
        (r) =>
          r.uid === staffUid &&
          r.dateStr === today &&
          !r.checkOutTime &&
          r.status !== 'absent'
      );
      if (openRecord) {
        await updateDoc(doc(db, 'attendance', openRecord.id), {
          assignedDutyHours: safeHours,
          updatedAt: serverTimestamp(),
        });
      }
      showToast(
        `Assigned ${safeHours} hrs/day duty requirement to ${targetStaff?.name || 'employee'}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${staffUid}`);
    }
  };

  const canManageCompliance =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.permissions.includes('manage_payroll');
  const canManageOpsLists =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor';

  const handleSaveComplianceItems = async (items: PayrollComplianceItem[]) => {
    const cleanItems = items.slice(0, 40).map((c, idx) => ({
      id: String(c.id || `cmp_${idx}`).slice(0, 64),
      name: String(c.name || 'Compliance Item').trim().slice(0, 80) || 'Compliance Item',
      category: c.category === 'earning' ? ('earning' as const) : ('deduction' as const),
      calcType:
        c.calcType === 'percent_gross' || c.calcType === 'fixed'
          ? c.calcType
          : ('percent_basic' as const),
      value: Math.max(0, Number(c.value) || 0),
      enabled: c.enabled !== false,
    }));
    if (currentUser.role === 'admin') {
      await saveSettingsAsAdmin(
        { payrollComplianceItems: cleanItems },
        'Payslip compliance configuration saved.'
      );
      return;
    }
    const actorUid = auth.currentUser?.uid || currentUser.uid;
    try {
      await updateDoc(doc(db, 'settings', 'branding'), {
        payrollComplianceItems: cleanItems,
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      });
      setSettings((prev) => ({ ...prev, payrollComplianceItems: cleanItems }));
      showToast('Payslip compliance configuration saved.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'settings/branding');
    }
  };

  const handleSaveVisitChecklist = async (items: string[]) => {
    const cleanItems = items
      .map((v) => String(v || '').trim().slice(0, 180))
      .filter(Boolean)
      .slice(0, 40);
    if (currentUser.role === 'admin') {
      await saveSettingsAsAdmin(
        { visitChecklistItems: cleanItems },
        'Site visit checklist updated.'
      );
      return;
    }
    const actorUid = auth.currentUser?.uid || currentUser.uid;
    try {
      await updateDoc(doc(db, 'settings', 'branding'), {
        visitChecklistItems: cleanItems,
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      });
      setSettings((prev) => ({ ...prev, visitChecklistItems: cleanItems }));
      showToast('Site visit checklist updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'settings/branding');
    }
  };

  const handleSavePatrolCheckpoints = async (items: PatrolCheckpointConfig[]) => {
    const cleanItems = items.slice(0, 60).map((cp, idx) => ({
      id: String(cp.id || `cp_${idx}`).slice(0, 64),
      name: String(cp.name || 'Checkpoint').trim().slice(0, 120) || 'Checkpoint',
      branchId: String(cp.branchId || 'all').trim().slice(0, 128) || 'all',
      qrCode: String(cp.qrCode || '').slice(0, 120),
      ...(typeof cp.alarmEnabled === 'boolean'
        ? { alarmEnabled: cp.alarmEnabled }
        : {}),
      ...(cp.patrolStartTime
        ? { patrolStartTime: String(cp.patrolStartTime).slice(0, 5) }
        : {}),
      ...(cp.patrolEndTime
        ? { patrolEndTime: String(cp.patrolEndTime).slice(0, 5) }
        : {}),
      ...(cp.alarmIntervalHours === 0 ||
      cp.alarmIntervalHours === 1 ||
      cp.alarmIntervalHours === 2
        ? { alarmIntervalHours: cp.alarmIntervalHours }
        : {}),
    }));
    if (currentUser.role === 'admin') {
      await saveSettingsAsAdmin(
        { patrolCheckpoints: cleanItems },
        'Night patrol checkpoints updated.'
      );
      return;
    }
    const actorUid = auth.currentUser?.uid || currentUser.uid;
    try {
      await updateDoc(doc(db, 'settings', 'branding'), {
        patrolCheckpoints: cleanItems,
        updatedByUid: actorUid,
        updatedAt: serverTimestamp(),
      });
      setSettings((prev) => ({ ...prev, patrolCheckpoints: cleanItems }));
      showToast('Night patrol checkpoints updated.');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, 'settings/branding');
    }
  };

  const hrNow = new Date().getHours();
  const timeGreeting =
    hrNow < 12
      ? 'Good Morning'
      : hrNow < 17
      ? 'Good Afternoon'
      : 'Good Evening';

  const handleMobileRefreshStatus = async () => {
    const pos = await getCurrentGpsPosition();
    setLiveGps({ lat: pos.lat, lng: pos.lng });
    if (queuedCount > 0 && navigator.onLine) {
      await flushOfflineQueue();
    } else {
      showToast('Live GPS & attendance status refreshed.');
    }
  };

  const handleMobileSyncStatus = async () => {
    const pos = await getCurrentGpsPosition();
    setLiveGps({ lat: pos.lat, lng: pos.lng });
    if (queuedCount > 0 && navigator.onLine) {
      await flushOfflineQueue();
    } else {
      showToast(
        navigator.onLine
          ? 'All records synced with cloud database.'
          : `Offline: ${queuedCount} record(s) queued for sync.`
      );
    }
  };

  const performAttendancePunchOut = async (
    rec: AttendanceRecord,
    gpsOverride?: {
      lat: number;
      lng: number;
      withinGeofence: boolean;
      distanceMeters: number;
    }
  ) => {
    const gpsPos = gpsOverride
      ? { lat: gpsOverride.lat, lng: gpsOverride.lng }
      : await getCurrentGpsPosition();
    const branch =
      branches.find((b) => b.id === rec.branchId) || branches[0];
    const dist = gpsOverride
      ? gpsOverride.distanceMeters
      : branch
      ? haversineMeters(branch.lat, branch.lng, gpsPos.lat, gpsPos.lng)
      : 0;
    const within = gpsOverride
      ? gpsOverride.withinGeofence
      : branch
      ? dist <= branch.radiusMeters
      : true;
    const now = new Date();
    const nowTime = now.toTimeString().slice(0, 5);
    const nowIso = now.toISOString();
    const todayShift = shifts.find(
      (s) => s.assignedUid === rec.uid && s.dateStr === rec.dateStr
    );
    const fallbackAssigned =
      todayShift?.dutyHours ??
      (todayShift
        ? calculateShiftHoursFromTimes(todayShift.startTime, todayShift.endTime)
        : currentUser.assignedDutyHours || 8);
    const stats = calculateWorkedDutyStats({
      checkInTime: rec.checkInTime,
      checkOutTime: nowTime,
      checkInIso: rec.checkInIso,
      checkOutIso: nowIso,
      assignedDutyHours: rec.assignedDutyHours || fallbackAssigned,
    });

    const punchOutPayload = {
      checkOutTime: nowTime,
      checkOutIso: nowIso,
      checkOutLat: gpsPos.lat,
      checkOutLng: gpsPos.lng,
      checkOutWithinGeofence: within,
      checkOutDistanceMeters: dist,
      assignedDutyHours: stats.assignedDutyHours,
      workedMinutes: stats.workedMinutes,
      workedHours: stats.workedHours,
      status: stats.status,
      lastLiveLat: gpsPos.lat,
      lastLiveLng: gpsPos.lng,
      lastLiveLocationAt: nowIso,
    };

    if (!navigator.onLine) {
      const next = pushOfflineQueue({
        id: createRecordId('out'),
        collectionName: 'attendance',
        docId: rec.id,
        operation: 'update',
        payload: punchOutPayload,
        label: `Punch Out (${nowTime})`,
        queuedAt: nowIso,
      });
      setQueuedCount(next.length);
      setAttendance((prev) =>
        prev.map((row) =>
          row.id === rec.id ? { ...row, ...punchOutPayload } : row
        )
      );
      showToast(
        `Offline mode: Punched Out at ${nowTime} (${stats.workedHours}h) queued for sync.`
      );
      return;
    }

    try {
      await updateDoc(doc(db, 'attendance', rec.id), {
        ...punchOutPayload,
        updatedAt: serverTimestamp(),
      });
      setAttendance((prev) =>
        prev.map((row) =>
          row.id === rec.id ? { ...row, ...punchOutPayload } : row
        )
      );
      showToast(
        `Punched Out at ${nowTime} · ${stats.workedHours}h / ${stats.assignedDutyHours}h -> Marked ${stats.status.replace('_', ' ').toUpperCase()}.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `attendance/${rec.id}`);
    }
  };

  const handlePunchOutAndSignOut = async (
    rec: AttendanceRecord,
    gpsOverride?: {
      lat: number;
      lng: number;
      withinGeofence: boolean;
      distanceMeters: number;
    }
  ) => {
    setSignOutBusy(true);
    try {
      await performAttendancePunchOut(rec, gpsOverride);
      setSignOutConfirmOpen(false);
      await signOut(auth);
    } finally {
      setSignOutBusy(false);
    }
  };

  const handleRequestSignOut = async () => {
    if (myActiveOpenRecord && currentUser.role !== 'client') {
      setSignOutConfirmOpen(true);
      return;
    }
    await signOut(auth);
  };

  const handleMobileSubTabNavigate = (tab: ActiveTab, subTab: string) => {
    if (tab === 'payroll') {
      setPayrollSubTab(subTab as 'payslips' | 'loans' | 'leaves' | 'appraisals');
    } else if (tab === 'workforce') {
      setWorkforceSubTab(
        subTab as
          | 'onboarding'
          | 'onboarded_employees'
          | 'directory'
          | 'shifts_tasks'
      );
    } else if (tab === 'crm_visits') {
      setCrmSubTab(subTab as 'visits' | 'crm');
    } else if (tab === 'patrol_gate') {
      setPatrolSubTab(subTab as 'patrol' | 'gate' | 'inventory');
    }
    setActiveTab(tab);
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <div className="flex-1 flex flex-col lg:flex-row">
      {/* Desktop Sidebar (256px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 z-30">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-200 dark:border-slate-800">
          <div className="bg-white rounded-lg p-0.5 border border-slate-200 shrink-0">
            <img
              src={settings.webLogoUrl || COMPANY_DEFAULT.defaultLogo}
              alt={settings.companyName}
              className="w-9 h-8 object-contain"
              referrerPolicy="no-referrer"
            />
          </div>
          <span className="text-sm font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
            {settings.companyName}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-slate-900 dark:bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
            {currentUser.name}
          </div>
          <div className="capitalize">
            {currentUser.role.replace('_', ' ')} · {currentUser.empCode}
          </div>
          {isGeofencePolicyEnforced && geofenceStatus.nearestBranch && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              <MapPin className="w-3 h-3 shrink-0" />
              <span className="truncate">
                {geofenceStatus.nearestBranch.code}
                {geofenceStatus.distanceMeters !== null
                  ? ` · ${geofenceStatus.distanceMeters}m / ${geofenceStatus.nearestBranch.radiusMeters}m`
                  : ' · Geofence Active'}
              </span>
            </div>
          )}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1">
            <div className="flex items-center gap-1.5 truncate">
              <Mail className="w-3 h-3 shrink-0" />
              <span className="truncate">{settings.contactEmail}</span>
            </div>
            <div className="flex items-center gap-1.5 tabular-nums">
              <Phone className="w-3 h-3 shrink-0" />
              <span>+91 {settings.contactPhone}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen pb-20 lg:pb-0">
        {/* Top Header */}
        <header className="sticky top-0 z-30 h-16 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 lg:px-8 flex items-center justify-between gap-3">
          {/* Mobile Header Left: Greeting + Avatar on Home, Back + Title on sub-pages */}
          <div className="flex lg:hidden items-center gap-3 min-w-0">
            {activeTab === 'dashboard' ? (
              <>
                <button
                  type="button"
                  onClick={() => setMobileProfileOpen(true)}
                  aria-label="Open profile and account menu"
                  className="w-11 h-11 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 active:scale-95 transition-transform"
                >
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      {currentUser.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setMobileProfileOpen(true)}
                  className="text-left min-w-0"
                >
                  <p className="text-xs font-normal text-slate-600 dark:text-slate-400 leading-tight">
                    {timeGreeting}
                  </p>
                  <p className="text-base font-bold text-slate-900 dark:text-white leading-tight truncate">
                    {currentUser.name}
                  </p>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setActiveTab('dashboard')}
                  aria-label="Back to Home"
                  className="min-h-[44px] min-w-[44px] -ml-2 flex items-center justify-center rounded-full text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" />
                </button>
                <h1 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {activeNavTitle}
                </h1>
              </>
            )}
          </div>

          {/* Desktop Header Left */}
          <div className="hidden lg:flex items-center gap-3 min-w-0">
            <h1 className="text-base font-semibold text-slate-900 dark:text-white truncate">
              {activeNavTitle}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton
                apkDownloadUrl={settings.apkDownloadUrl}
                appDownloadUrl={settings.appDownloadUrl}
              />
            </div>

            {/* Notification Center Trigger */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="relative min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full lg:rounded-lg lg:border lg:border-slate-200 lg:dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Bell className="w-5 h-5 lg:w-4 lg:h-4 fill-slate-700 dark:fill-slate-200 lg:fill-none" />
                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 lg:-top-1 lg:-right-1 rounded-full bg-red-600 text-white text-[10px] font-bold px-1.5 leading-4 tabular-nums">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl p-4 z-50">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Operations Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 mt-1">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-slate-500">
                        All caught up.
                      </p>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="py-2.5 text-xs space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {n.title}
                            </span>
                            {!n.read && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateDoc(doc(db, 'notifications', n.id), {
                                    read: true,
                                  })
                                }
                                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                              >
                                Mark read
                              </button>
                            )}
                          </div>
                          <p className="text-slate-600 dark:text-slate-300">
                            {n.body}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label="Toggle Dark Mode"
              className="hidden lg:flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {darkMode ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleRequestSignOut}
              aria-label="Sign Out"
              className="hidden lg:inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </header>

        {/* Geofence Exit Auto-Logout Countdown Banner */}
        {exitCountdown !== null && geofenceStatus.nearestBranch && (
          <div className="mx-4 lg:mx-8 mt-4 rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-800 dark:text-red-200">
            <div>
              <strong>Outside Assigned Site Radius:</strong>{' '}
              {geofenceStatus.distanceMeters ?? 0}m from{' '}
              {geofenceStatus.nearestBranch.name} (max{' '}
              {geofenceStatus.nearestBranch.radiusMeters}m). Auto-logout &
              check-out in <strong className="tabular-nums">{exitCountdown}s</strong>.
            </div>
            {simulatedGps && (
              <button
                type="button"
                onClick={() => {
                  setSimulatedGps(null);
                  setExitCountdown(null);
                }}
                className="rounded-lg border border-red-400 dark:border-red-700 px-2.5 py-1 text-[11px] font-semibold hover:bg-red-100 dark:hover:bg-red-900/50"
              >
                Cancel Simulation
              </button>
            )}
          </div>
        )}

        {/* Toast Banner */}
        {toastMsg && (
          <div className="mx-4 lg:mx-8 mt-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/60 px-4 py-2.5 text-xs font-medium text-blue-800 dark:text-blue-200">
            {toastMsg}
          </div>
        )}

        {/* Active Module Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && (
            <>
              <div className="lg:hidden">
                <MobileHomeDashboard
                  currentUser={currentUser}
                  branches={branches}
                  staff={staff}
                  usersList={usersList}
                  attendance={attendance}
                  shifts={shifts}
                  patrols={patrols}
                  gatePasses={gatePasses}
                  onboarding={onboarding}
                  loans={loans}
                  leaves={leaves}
                  siteVisits={siteVisits}
                  leads={leads}
                  messages={messages}
                  queuedCount={queuedCount}
                  online={isOnline}
                  geofenceStatus={geofenceStatus}
                  onRefreshStatus={handleMobileRefreshStatus}
                  onSyncStatus={handleMobileSyncStatus}
                  onPunchOutActive={(rec) => performAttendancePunchOut(rec)}
                  onPunchOutAndSignOut={(rec) => handlePunchOutAndSignOut(rec)}
                  onOpenAttendanceAction={(action) => {
                    setAttendanceQuickAction(action);
                    setActiveTab('attendance');
                  }}
                  onNavigate={setActiveTab}
                  onNavigateSubTab={handleMobileSubTabNavigate}
                  companyName={settings.companyName}
                  companyEmail={settings.contactEmail}
                  companyPhone={settings.contactPhone}
                  logoUrl={
                    settings.mobileLogoUrl ||
                    settings.webLogoUrl ||
                    COMPANY_DEFAULT.defaultLogo
                  }
                  appDownloadUrl={settings.appDownloadUrl}
                  apkDownloadUrl={settings.apkDownloadUrl}
                  onApproveOnboarding={handleApproveOnboarding}
                  onToggleOnboardingStatus={handleToggleOnboardingActiveStatus}
                  onUpdateGatePassStatus={handleUpdateGatePassStatus}
                  onDecideLoan={handleDecideLoan}
                  onDecideLeave={handleDecideLeave}
                />
              </div>
              <div className="hidden lg:block">
                <DashboardModule
                  currentUser={currentUser}
                  branches={branches}
                  staff={staff}
                  usersList={usersList}
                  attendance={attendance}
                  patrols={patrols}
                  gatePasses={gatePasses}
                  onboarding={onboarding}
                  loans={loans}
                  leaves={leaves}
                  siteVisits={siteVisits}
                  leads={leads}
                  protocols={settings.protocols}
                  messages={messages}
                  focusedGatePassId={focusedGatePassId}
                  onClearFocusedGatePass={() => {
                    setFocusedGatePassId(null);
                    if (
                      typeof window !== 'undefined' &&
                      window.location.search.includes('gatePassId')
                    ) {
                      const url = new URL(window.location.href);
                      url.searchParams.delete('gatePassId');
                      window.history.replaceState({}, '', url.toString());
                    }
                  }}
                  onApproveOnboarding={handleApproveOnboarding}
                  onToggleOnboardingStatus={handleToggleOnboardingActiveStatus}
                  onUpdateGatePassStatus={handleUpdateGatePassStatus}
                  onDecideLoan={handleDecideLoan}
                  onDecideLeave={handleDecideLeave}
                  companyName={settings.companyName}
                  companyEmail={settings.contactEmail}
                  companyPhone={settings.contactPhone}
                  logoUrl={settings.webLogoUrl || COMPANY_DEFAULT.defaultLogo}
                  appDownloadUrl={settings.appDownloadUrl}
                  apkDownloadUrl={settings.apkDownloadUrl}
                  onNavigate={setActiveTab}
                  onSeedDemoData={handleSeedDemoData}
                  seeding={seeding}
                />
              </div>
            </>
          )}

          {activeTab === 'branches' && (
            <BranchesModule
              currentUser={currentUser}
              branches={branches}
              staff={staff}
              attendance={attendance}
              companyName={settings.companyName}
              companyEmail={settings.contactEmail}
              companyPhone={settings.contactPhone}
              onCreateBranch={
                currentUser.role === 'admin' ? handleCreateBranch : undefined
              }
              onUpdateBranchRadius={
                currentUser.role === 'admin'
                  ? handleUpdateBranchRadius
                  : undefined
              }
              onUpdateBranchLocation={
                currentUser.role === 'admin'
                  ? handleUpdateBranchLocation
                  : undefined
              }
            />
          )}

          {activeTab === 'attendance' && (
            <AttendanceModule
              currentUser={currentUser}
              branches={branches}
              staff={staff}
              usersList={usersList}
              shifts={shifts}
              attendance={attendance}
              strictGeofencePunch={Boolean(settings.strictGeofencePunch)}
              quickAction={attendanceQuickAction}
              onClearQuickAction={() => setAttendanceQuickAction(null)}
              onToggleStrictGeofence={
                currentUser.role === 'admin'
                  ? async (enabled) => {
                      await saveSettingsAsAdmin(
                        { strictGeofencePunch: enabled },
                        enabled
                          ? 'Strict Geofence Punch enforcement enabled.'
                          : 'Strict Geofence Punch enforcement set to warning-only.'
                      );
                    }
                  : undefined
              }
              onAssignDutyHours={handleAssignDutyHours}
              companyName={settings.companyName}
              companyEmail={settings.contactEmail}
              companyPhone={settings.contactPhone}
              companyLogoUrl={
                settings.webLogoUrl ||
                settings.mobileLogoUrl ||
                COMPANY_DEFAULT.defaultLogo
              }
              onRecordAttendance={async (data) => {
                const id = createRecordId('att');
                if (!navigator.onLine) {
                  const next = pushOfflineQueue({
                    id,
                    collectionName: 'attendance',
                    docId: id,
                    payload: data as unknown as Record<string, unknown>,
                    label: `Punch In (${data.method})`,
                    queuedAt: new Date().toISOString(),
                  });
                  setQueuedCount(next.length);
                  setAttendance((prev) => [
                    { id, ...data },
                    ...prev,
                  ]);
                  showToast('Offline mode: Punch In queued locally for auto-sync.');
                  return;
                }
                try {
                  await setDoc(doc(db, 'attendance', id), {
                    ...data,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  showToast(
                    data.status === 'in_duty'
                      ? `Punched In (${data.method.toUpperCase()}) — Live duty timer started (${data.assignedDutyHours || 8}h target).`
                      : `Attendance recorded (${data.method.toUpperCase()}).`
                  );
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `attendance/${id}`);
                }
              }}
              onCheckOut={(rec, gps) => performAttendancePunchOut(rec, gps)}
              onPunchOutAndSignOut={(rec, gps) =>
                handlePunchOutAndSignOut(rec, gps)
              }
              onUpdateLiveLocation={async (recordId, lat, lng) => {
                try {
                  await updateDoc(doc(db, 'attendance', recordId), {
                    lastLiveLat: lat,
                    lastLiveLng: lng,
                    lastLiveLocationAt: new Date().toISOString(),
                    updatedAt: serverTimestamp(),
                  });
                } catch {
                  // Silent fail on periodic background GPS sync
                }
              }}
              onManualOverride={async (
                recordId,
                status,
                checkInTime,
                checkOutTime,
                assignedDutyHours
              ) => {
                const existing = attendance.find((a) => a.id === recordId);
                const targetHours =
                  assignedDutyHours || existing?.assignedDutyHours || 8;
                const shouldCompute =
                  status !== 'absent' &&
                  status !== 'in_duty' &&
                  Boolean(checkInTime) &&
                  Boolean(checkOutTime);
                const stats = shouldCompute
                  ? calculateWorkedDutyStats({
                      checkInTime,
                      checkOutTime,
                      assignedDutyHours: targetHours,
                    })
                  : null;
                try {
                  await updateDoc(doc(db, 'attendance', recordId), {
                    status,
                    checkInTime,
                    checkOutTime,
                    assignedDutyHours: targetHours,
                    workedMinutes: stats ? stats.workedMinutes : 0,
                    workedHours: stats ? stats.workedHours : 0,
                    method: 'manual',
                    modifiedBy: `${currentUser.name} (${currentUser.empCode})`,
                    updatedAt: serverTimestamp(),
                  });
                  showToast('Manual attendance & duty hours override saved.');
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.UPDATE,
                    `attendance/${recordId}`
                  );
                }
              }}
            />
          )}

          {activeTab === 'patrol_gate' && (
            <PatrolAndGateModule
              currentUser={currentUser}
              branches={branches}
              patrols={patrols}
              gatePasses={gatePasses}
              inventory={inventory}
              patrolCheckpoints={
                settings.patrolCheckpoints || DEFAULT_PATROL_CHECKPOINTS
              }
              onSavePatrolCheckpoints={
                canManageOpsLists ? handleSavePatrolCheckpoints : undefined
              }
              companyName={settings.companyName}
              companyEmail={settings.contactEmail}
              companyPhone={settings.contactPhone}
              initialSubTab={focusedGatePassId ? 'gate' : patrolSubTab}
              focusedGatePassId={focusedGatePassId}
              onClearFocusedGatePass={() => {
                setFocusedGatePassId(null);
                if (typeof window !== 'undefined' && window.location.search.includes('gatePassId')) {
                  const url = new URL(window.location.href);
                  url.searchParams.delete('gatePassId');
                  window.history.replaceState({}, '', url.toString());
                }
              }}
              onLogPatrol={async (data) => {
                const id = createRecordId('patrol');
                if (!navigator.onLine) {
                  const next = pushOfflineQueue({
                    id,
                    collectionName: 'patrol_logs',
                    docId: id,
                    payload: data as unknown as Record<string, unknown>,
                    label: `Patrol (${data.checkpointName})`,
                    queuedAt: new Date().toISOString(),
                  });
                  setQueuedCount(next.length);
                  setPatrols((prev) => [{ id, ...data }, ...prev]);
                  showToast('Offline mode: Patrol log queued locally.');
                  return;
                }
                try {
                  await setDoc(doc(db, 'patrol_logs', id), {
                    ...data,
                    createdAt: serverTimestamp(),
                  });
                  showToast(`Patrol checkpoint logged (${data.status}).`);
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.CREATE,
                    `patrol_logs/${id}`
                  );
                }
              }}
              onCreateGatePass={async (data, customId) => {
                const id = customId || createRecordId('gp');
                try {
                  await setDoc(doc(db, 'gate_passes', id), {
                    ...data,
                    createdByUid: currentUser.uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  showToast(
                    data.concernPersonPhone
                      ? `Gate pass ${data.qrCode} created & WhatsApp approval ready for ${data.concernPersonPhone}.`
                      : `Gate pass ${data.qrCode} issued.`
                  );
                  return id;
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.CREATE,
                    `gate_passes/${id}`
                  );
                  return null;
                }
              }}
              onUpdateGatePassStatus={handleUpdateGatePassStatus}
              onAcknowledgeDeclineAlert={async (passId) => {
                try {
                  await updateDoc(doc(db, 'gate_passes', passId), {
                    guardAlertUnread: false,
                    updatedAt: serverTimestamp(),
                  });
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.UPDATE,
                    `gate_passes/${passId}`
                  );
                }
              }}
              onAddInventory={async (data) => {
                const id = createRecordId('inv');
                try {
                  await setDoc(doc(db, 'inventory', id), {
                    ...data,
                    updatedByUid: currentUser.uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  showToast(`Added ${data.itemName} to branch inventory.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `inventory/${id}`);
                }
              }}
              onUpdateInventoryQty={async (itemId, quantity) => {
                try {
                  await updateDoc(doc(db, 'inventory', itemId), {
                    quantity,
                    updatedByUid: currentUser.uid,
                    updatedAt: serverTimestamp(),
                  });
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.UPDATE,
                    `inventory/${itemId}`
                  );
                }
              }}
            />
          )}

          {activeTab === 'workforce' && (
            <WorkforceModule
              currentUser={currentUser}
              branches={branches}
              staff={staff}
              designations={settings.designations}
              departments={settings.departments}
              onboarding={onboarding}
              shifts={shifts}
              tasks={tasks}
              messages={messages}
              companyName={settings.companyName}
              companyEmail={settings.contactEmail}
              companyPhone={settings.contactPhone}
              logoUrl={settings.mobileLogoUrl || settings.webLogoUrl || COMPANY_DEFAULT.defaultLogo}
              appDownloadUrl={settings.appDownloadUrl}
              apkDownloadUrl={settings.apkDownloadUrl}
              initialSubTab={workforceSubTab}
              onApproveOnboarding={handleApproveOnboarding}
              onToggleOnboardingStatus={handleToggleOnboardingActiveStatus}
              onSubmitOnboarding={async (data) => {
                const id = createRecordId('cand');
                const normalizedEmail = data.email.trim().toLowerCase();
                const payload = {
                  ...data,
                  email: normalizedEmail,
                  status: 'pending_approval' as const,
                  accountStatus: 'pending' as const,
                  preOnboardingDoneByManagement: true,
                  preOnboardingByUid: currentUser.uid,
                  preOnboardingByName: currentUser.name,
                  preOnboardingByRole: currentUser.role,
                  createdByUid: currentUser.uid,
                };
                try {
                  await setDoc(doc(db, 'onboarding', id), {
                    ...payload,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  await sendPushNotification(
                    'all',
                    'approval',
                    'New Pre-Onboarding Final Approval Request',
                    `${data.fullName} (${data.designation}) pre-onboarded by ${currentUser.name}. Pending HR / Super Admin approval in Dashboard.`,
                    data.branchId
                  );
                  showToast('Complete employee data saved & submitted for HR / Super Admin approval.');
                  return { id, ...payload };
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.CREATE,
                    `onboarding/${id}`
                  );
                  return null;
                }
              }}
              onUpdateShiftStatus={async (shiftId, status) => {
                try {
                  await updateDoc(doc(db, 'shifts', shiftId), { status });
                  showToast(`Shift status updated to ${status}.`);
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.UPDATE,
                    `shifts/${shiftId}`
                  );
                }
              }}
              onCreateTask={async (data) => {
                const id = createRecordId('task');
                try {
                  await setDoc(doc(db, 'tasks', id), {
                    ...data,
                    createdByUid: currentUser.uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  await sendPushNotification(
                    data.assignedToUid,
                    'task',
                    `New Task Reminder: ${data.title}`,
                    `Priority: ${data.priority.toUpperCase()} · Due ${data.dueDate || 'Today'}`,
                    data.branchId
                  );
                  showToast(`Task assigned & push reminder sent to ${data.assignedToName}.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `tasks/${id}`);
                }
              }}
              onUpdateTaskStatus={async (taskId, status) => {
                try {
                  await updateDoc(doc(db, 'tasks', taskId), {
                    status,
                    updatedAt: serverTimestamp(),
                  });
                } catch (err) {
                  handleFirestoreError(err, OperationType.UPDATE, `tasks/${taskId}`);
                }
              }}
              onSendMessage={async (data) => {
                const id = createRecordId('msg');
                try {
                  await setDoc(doc(db, 'messages', id), {
                    senderUid: currentUser.uid,
                    senderName: currentUser.name,
                    recipientUid: data.recipientUid || '',
                    branchId: currentUser.primaryBranchId || '',
                    type: data.type,
                    title: data.title || '',
                    body: data.body,
                    createdAt: serverTimestamp(),
                  });
                  if (data.type === 'emergency_broadcast') {
                    await sendPushNotification(
                      'all',
                      'safety',
                      data.title || 'Emergency Broadcast',
                      data.body
                    );
                  }
                  showToast('Message transmitted.');
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `messages/${id}`);
                }
              }}
            />
          )}

          {activeTab === 'payroll' && (
            <PayrollModule
              currentUser={currentUser}
              branches={branches}
              staff={staff}
              attendance={attendance}
              payroll={payroll}
              loans={loans}
              leaves={leaves}
              appraisals={appraisals}
              complianceItems={
                settings.payrollComplianceItems || DEFAULT_COMPLIANCE_ITEMS
              }
              onSaveComplianceItems={
                canManageCompliance ? handleSaveComplianceItems : undefined
              }
              companyName={settings.companyName}
              companyEmail={settings.contactEmail}
              companyPhone={settings.contactPhone}
              initialSubTab={payrollSubTab}
              onGeneratePayslip={async (data) => {
                const id = createRecordId('pay');
                try {
                  await setDoc(doc(db, 'payroll', id), {
                    ...data,
                    createdByUid: currentUser.uid,
                    createdAt: serverTimestamp(),
                  });
                  await sendPushNotification(
                    data.uid,
                    'payroll',
                    `Salary Slip Issued (${data.monthStr})`,
                    `Net payable INR ${data.netPay.toLocaleString('en-IN')} is available in your portal.`,
                    data.branchId
                  );
                  showToast(`Payslip generated for ${data.empName}.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `payroll/${id}`);
                }
              }}
              onRequestLoan={async (data) => {
                const id = createRecordId('loan');
                try {
                  await setDoc(doc(db, 'loans', id), {
                    ...data,
                    uid: currentUser.uid,
                    empName: currentUser.name,
                    status: 'pending',
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  showToast('Loan application submitted for Dashboard verification.');
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `loans/${id}`);
                }
              }}
              onRequestLeave={async (data) => {
                const id = createRecordId('leave');
                try {
                  await setDoc(doc(db, 'leaves', id), {
                    ...data,
                    uid: currentUser.uid,
                    empName: currentUser.name,
                    status: 'pending',
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  showToast('Leave request submitted for Dashboard verification.');
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `leaves/${id}`);
                }
              }}
              onCreateAppraisal={async (data) => {
                const id = createRecordId('appr');
                try {
                  await setDoc(doc(db, 'appraisals', id), {
                    ...data,
                    reviewerUid: currentUser.uid,
                    createdAt: serverTimestamp(),
                  });
                  showToast(`Appraisal saved for ${data.empName}.`);
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.CREATE,
                    `appraisals/${id}`
                  );
                }
              }}
            />
          )}

          {activeTab === 'crm_visits' && (
            <CrmAndVisitsModule
              currentUser={currentUser}
              branches={branches}
              staff={staff}
              leads={leads}
              siteVisits={siteVisits}
              visitChecklistItems={
                settings.visitChecklistItems || DEFAULT_VISIT_CHECKLIST
              }
              onSaveVisitChecklist={
                canManageOpsLists ? handleSaveVisitChecklist : undefined
              }
              companyName={settings.companyName}
              companyEmail={settings.contactEmail}
              companyPhone={settings.contactPhone}
              initialSubTab={crmSubTab}
              onCreateLead={async (data) => {
                const id = createRecordId('lead');
                try {
                  await setDoc(doc(db, 'crm_leads', id), {
                    ...data,
                    createdByUid: currentUser.uid,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                  await sendPushNotification(
                    data.assignedToUid,
                    'lead',
                    `New CRM Lead Assigned: ${data.company}`,
                    `Contact ${data.clientName} · Est. INR ${(data.estimatedValue || 0).toLocaleString('en-IN')}`,
                    data.branchId
                  );
                  showToast(`Lead created & push alert sent to ${data.assignedToName}.`);
                } catch (err) {
                  handleFirestoreError(err, OperationType.CREATE, `crm_leads/${id}`);
                }
              }}
              onUpdateLeadStage={async (leadId, stage) => {
                try {
                  await updateDoc(doc(db, 'crm_leads', leadId), {
                    stage,
                    updatedAt: serverTimestamp(),
                  });
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.UPDATE,
                    `crm_leads/${leadId}`
                  );
                }
              }}
              onCreateSiteVisit={async (data) => {
                const id = createRecordId('visit');
                if (!navigator.onLine) {
                  const next = pushOfflineQueue({
                    id,
                    collectionName: 'site_visits',
                    docId: id,
                    payload: {
                      ...data,
                      agentUid: currentUser.uid,
                      agentName: currentUser.name,
                    },
                    label: `Site Visit (${data.clientName})`,
                    queuedAt: new Date().toISOString(),
                  });
                  setQueuedCount(next.length);
                  setSiteVisits((prev) => [
                    {
                      id,
                      ...data,
                      agentUid: currentUser.uid,
                      agentName: currentUser.name,
                    },
                    ...prev,
                  ]);
                  showToast('Offline mode: Site visit saved locally for sync.');
                  return;
                }
                try {
                  await setDoc(doc(db, 'site_visits', id), {
                    ...data,
                    agentUid: currentUser.uid,
                    agentName: currentUser.name,
                    createdAt: serverTimestamp(),
                  });
                  await sendPushNotification(
                    'all',
                    'lead',
                    `Site Visit Report Logged: ${data.clientName}`,
                    `Field Agent ${currentUser.name} submitted geo-tagged visit notes.`,
                    data.branchId
                  );
                  showToast('Site visit logged & report dispatched to management.');
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.CREATE,
                    `site_visits/${id}`
                  );
                }
              }}
              onMarkVisitReportSent={async (visitId) => {
                try {
                  await updateDoc(doc(db, 'site_visits', visitId), {
                    reportSent: true,
                  });
                } catch {
                  // Ignore if already sent
                }
              }}
            />
          )}

          {activeTab === 'admin' && currentUser.role === 'admin' && (
            <AdminAndSettingsModule
              currentUser={currentUser}
              settings={settings}
              usersList={usersList}
              branches={branches}
              staff={staff}
              shifts={shifts}
              onboarding={onboarding}
              onCreateBranch={handleCreateBranch}
              onUpdateBranchRadius={handleUpdateBranchRadius}
              onUpdateBranchLocation={handleUpdateBranchLocation}
              onAssignStaffBranch={handleAssignStaffBranch}
              onAssignDutyHours={handleAssignDutyHours}
              onSaveShiftTemplates={handleSaveShiftTemplates}
              onCreateShift={handleCreateShift}
              onCreateMultipleShifts={handleCreateMultipleShifts}
              onDeleteShift={handleDeleteShift}
              onSimulateExitRadius={() => {
                const target = assignedBranches[0] || branches[0];
                if (!target) {
                  showToast('Create or assign a branch first to test geofence auto-logout.');
                  return;
                }
                setSimulatedGps({
                  lat: target.lat + 0.02,
                  lng: target.lng + 0.02,
                });
                showToast(
                  `Simulating GPS outside ${target.name} (${target.radiusMeters}m radius). Auto-logout countdown started.`
                );
              }}
              onSaveSettings={async (next) => {
                await saveSettingsAsAdmin(
                  next,
                  'Organization settings updated.'
                );
              }}
              onUpdateUserRbac={async (
                targetUid,
                role,
                permissions,
                mobileAppAuthorized
              ) => {
                try {
                  const updatePayload: Record<string, unknown> = {
                    role,
                    permissions,
                    updatedAt: serverTimestamp(),
                  };
                  if (typeof mobileAppAuthorized === 'boolean') {
                    updatePayload.mobileAppAuthorized = mobileAppAuthorized;
                    if (mobileAppAuthorized) {
                      updatePayload.finalApprovedByUid = currentUser.uid;
                      updatePayload.finalApprovedByRole = 'admin';
                    }
                  }
                  await updateDoc(doc(db, 'users', targetUid), updatePayload);
                  await updateDoc(doc(db, 'staff_directory', targetUid), {
                    role,
                    updatedAt: serverTimestamp(),
                  });
                  showToast('Access permissions & mobile authorization updated.');
                } catch (err) {
                  handleFirestoreError(
                    err,
                    OperationType.UPDATE,
                    `users/${targetUid}`
                  );
                }
              }}
              onToggleUserActiveStatus={handleToggleUserActiveStatus}
              onPublishProtocol={async (protocol) => {
                const nextProtocols = [protocol, ...settings.protocols].slice(
                  0,
                  30
                );
                await saveSettingsAsAdmin(
                  { protocols: nextProtocols },
                  'Safety protocol published & real-time alert sent.'
                );
                await sendPushNotification(
                  'all',
                  'safety',
                  `Safety Protocol Update: ${protocol.title}`,
                  protocol.summary
                );
              }}
              onRemoveProtocol={async (protocolId) => {
                const nextProtocols = settings.protocols.filter(
                  (p) => p.id !== protocolId
                );
                await saveSettingsAsAdmin(
                  { protocols: nextProtocols },
                  'Safety protocol removed.'
                );
              }}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Thumb-Zone Navigation (<= 15% height cap) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-16 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center">
        {navItems.slice(0, 4).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setMobileMenuOpen(false);
              }}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen((v) => !v)}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
            mobileMenuOpen
              ? 'text-red-600 dark:text-red-400'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu className="w-5 h-5" />
          <span>Modules</span>
        </button>
      </nav>

      {/* Mobile Profile, Branch & Theme Sheet */}
      {mobileProfileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end">
          <div className="w-full rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-2xl">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto" />
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-12 h-12 rounded-full overflow-hidden border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                  {currentUser.avatarUrl ? (
                    <img
                      src={currentUser.avatarUrl}
                      alt={currentUser.name}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <span className="text-sm font-bold text-slate-700 dark:text-slate-200">
                      {currentUser.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {currentUser.name}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 capitalize truncate">
                    {currentUser.role.replace('_', ' ')} · {currentUser.empCode} · {currentUser.assignedDutyHours || 8}h duty
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileProfileOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500"
                aria-label="Close profile menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 text-xs space-y-1">
              <p className="font-semibold text-slate-800 dark:text-slate-200">
                {settings.companyName}
              </p>
              <p className="text-slate-500 dark:text-slate-400">
                {settings.contactEmail} · +91 {settings.contactPhone}
              </p>
              {geofenceStatus.nearestBranch && (
                <p className="text-emerald-700 dark:text-emerald-400 font-medium pt-0.5">
                  Site: {geofenceStatus.nearestBranch.name}
                  {geofenceStatus.distanceMeters !== null
                    ? ` · ${geofenceStatus.distanceMeters}m / ${geofenceStatus.nearestBranch.radiusMeters}m`
                    : ''}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <PWAInstallButton
                apkDownloadUrl={settings.apkDownloadUrl}
                appDownloadUrl={settings.appDownloadUrl}
              />
              <button
                type="button"
                onClick={() => setDarkMode((d) => !d)}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                {darkMode ? (
                  <>
                    <Sun className="w-4 h-4 text-amber-400" />
                    Light Mode
                  </>
                ) : (
                  <>
                    <Moon className="w-4 h-4" />
                    Dark Mode
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileProfileOpen(false);
                  void handleRequestSignOut();
                }}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-3 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Sheet Drawer for Remaining Modules */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-end">
          <div className="w-full rounded-t-3xl bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="w-10 h-1.5 bg-slate-300 dark:bg-slate-700 rounded-full mx-auto -mt-2" />
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                All Modules · {settings.companyName}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`min-h-[48px] flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs font-medium text-left ${
                      activeTab === item.id
                        ? 'border-red-500 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {signOutConfirmOpen && myActiveOpenRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white">
                  Punch Out for the Day &amp; Sign Out?
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  You punched in at{' '}
                  <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                    {myActiveOpenRecord.checkInTime || '--:--'}
                  </strong>{' '}
                  on{' '}
                  <strong className="text-slate-800 dark:text-slate-200 tabular-nums">
                    {myActiveOpenRecord.dateStr}
                  </strong>
                  . Choose how you want to log out:
                </p>
              </div>
              <button
                type="button"
                disabled={signOutBusy}
                onClick={() => setSignOutConfirmOpen(false)}
                aria-label="Close sign out confirmation"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={signOutBusy}
                onClick={() => handlePunchOutAndSignOut(myActiveOpenRecord)}
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                <LogOut className="w-4 h-4" />
                {signOutBusy
                  ? 'Recording Punch Out & Signing Out...'
                  : 'Punch Out for the Day & Sign Out'}
              </button>
              <button
                type="button"
                disabled={signOutBusy}
                onClick={async () => {
                  setSignOutConfirmOpen(false);
                  await signOut(auth);
                }}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                Sign Out Without Punching Out
              </button>
              <button
                type="button"
                disabled={signOutBusy}
                onClick={() => setSignOutConfirmOpen(false)}
                className="w-full min-h-[40px] rounded-xl py-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"
              >
                Stay Logged In
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator queuedCount={queuedCount} onSyncNow={flushOfflineQueue} />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApplication />
    </ErrorBoundary>
  );
}
