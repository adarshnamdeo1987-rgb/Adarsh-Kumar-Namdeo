import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  ImagePlus,
  Trash2,
  Plus,
  Lock,
  BellRing,
  KeyRound,
  MapPin,
  Building2,
  CalendarClock,
  Crosshair,
  UserPlus,
  Smartphone,
  CheckCircle2,
  Clock,
  QrCode,
  Download,
  Copy,
  FileText,
  Eye,
  EyeOff,
  RotateCcw,
  ExternalLink,
  Send,
  ScanLine,
  Power,
} from 'lucide-react';
import {
  Branch,
  OnboardingCandidate,
  PatrolCheckpointConfig,
  PayrollComplianceItem,
  PermissionKey,
  SafetyProtocol,
  ShiftSchedule,
  ShiftTemplate,
  StaffDirectoryEntry,
  SystemSettings,
  UserAccount,
  UserRole,
} from '../types/hrms';
import {
  COMPANY_DEFAULT,
  calculateShiftHoursFromTimes,
  compressImageFileToDataUrl,
  createRecordId,
  exportNewEmployeeAppQrPdf,
  generateQrDataUrl,
  getAdminLoginUrl,
  getAppInstallUrl,
  getCurrentGpsPosition,
  hashSecretSha256,
  normalizeDirectApkUrl,
  resolveDirectApkLink,
} from '../utils/helpers';
import {
  BranchGoogleMap,
  SelectedGooglePlace,
} from '../components/BranchGoogleMap';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { AndroidApkInstallModal } from '../components/PWABanner';

interface AdminAndSettingsModuleProps {
  currentUser: UserAccount;
  settings: SystemSettings;
  usersList: UserAccount[];
  branches: Branch[];
  staff: StaffDirectoryEntry[];
  shifts: ShiftSchedule[];
  onboarding: OnboardingCandidate[];
  onSaveSettings: (next: Partial<SystemSettings>) => Promise<void>;
  onUpdateUserRbac: (
    targetUid: string,
    role: UserRole,
    permissions: PermissionKey[],
    mobileAppAuthorized?: boolean
  ) => Promise<void>;
  onToggleUserActiveStatus?: (
    targetUid: string,
    nextStatus: 'active' | 'inactive'
  ) => Promise<void>;
  onAssignDutyHours: (staffUid: string, dutyHours: number) => Promise<void>;
  onCreateBranch: (
    data: Omit<Branch, 'id' | 'createdByUid' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateBranchRadius: (branchId: string, radiusMeters: number) => Promise<void>;
  onUpdateBranchLocation?: (
    branchId: string,
    location: { address: string; lat: number; lng: number }
  ) => Promise<void>;
  onAssignStaffBranch: (staffUid: string, branchId: string) => Promise<void>;
  onSaveShiftTemplates: (templates: ShiftTemplate[]) => Promise<void>;
  onCreateShift: (
    data: Omit<ShiftSchedule, 'id' | 'createdByUid' | 'createdAt'>
  ) => Promise<void>;
  onCreateMultipleShifts: (
    items: Omit<ShiftSchedule, 'id' | 'createdByUid' | 'createdAt'>[]
  ) => Promise<void>;
  onDeleteShift: (shiftId: string) => Promise<void>;
  onPublishProtocol: (protocol: SafetyProtocol) => Promise<void>;
  onRemoveProtocol: (protocolId: string) => Promise<void>;
  onSimulateExitRadius?: () => void;
}

const ALL_PERMISSIONS: { key: PermissionKey; label: string }[] = [
  { key: 'view_only', label: 'View Only' },
  { key: 'view_and_download', label: 'View & Report Download' },
  { key: 'manual_attendance', label: 'Manual Attendance Edit' },
  { key: 'approve_gate_pass', label: 'Gate Entry Approval' },
  { key: 'manage_preonboarding', label: 'Management Pre-Onboarding Entry' },
  { key: 'approve_onboarding', label: 'HR Final Onboarding Approval' },
  { key: 'manage_payroll', label: 'Payroll Access' },
  { key: 'manage_branches', label: 'Branch View & Reports' },
];

const ALL_ROLES: { value: UserRole; label: string }[] = [
  { value: 'admin', label: 'Super Admin' },
  { value: 'hr', label: 'HR Manager (Final Onboarding Approver)' },
  { value: 'branch_manager', label: 'Branch Manager (Management Team)' },
  { value: 'supervisor', label: 'Site Supervisor (Management Team)' },
  { value: 'guard', label: 'Security Guard' },
  { value: 'employee', label: 'Employee' },
  { value: 'client', label: 'Client Portal' },
];

export const AdminAndSettingsModule: React.FC<AdminAndSettingsModuleProps> = ({
  currentUser,
  settings,
  usersList,
  branches,
  staff,
  shifts,
  onboarding,
  onSaveSettings,
  onUpdateUserRbac,
  onToggleUserActiveStatus,
  onAssignDutyHours,
  onCreateBranch,
  onUpdateBranchRadius,
  onUpdateBranchLocation,
  onAssignStaffBranch,
  onSaveShiftTemplates,
  onCreateShift,
  onCreateMultipleShifts,
  onDeleteShift,
  onPublishProtocol,
  onRemoveProtocol,
  onSimulateExitRadius,
}) => {
  const isSuperAdmin = currentUser.role === 'admin';
  const [adminTab, setAdminTab] = useState<
    'access' | 'branches' | 'shifts' | 'masters' | 'branding'
  >('access');

  // Master Designations, Departments, Compliance, Visit Checklist & Patrol Checkpoints
  const [newDesignation, setNewDesignation] = useState('');
  const [newDepartment, setNewDepartment] = useState('');
  const [newCompName, setNewCompName] = useState('');
  const [newCompCategory, setNewCompCategory] =
    useState<PayrollComplianceItem['category']>('deduction');
  const [newCompCalcType, setNewCompCalcType] =
    useState<PayrollComplianceItem['calcType']>('percent_basic');
  const [newCompValue, setNewCompValue] = useState('12');
  const [newVisitCheckItem, setNewVisitCheckItem] = useState('');
  const [newPatrolName, setNewPatrolName] = useState('');
  const [newPatrolBranchId, setNewPatrolBranchId] = useState('all');

  // Branch Creation Setup
  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [branchLat, setBranchLat] = useState('19.0760');
  const [branchLng, setBranchLng] = useState('72.8777');
  const [branchRadius, setBranchRadius] = useState('150');
  const [savingBranch, setSavingBranch] = useState(false);
  const [assignStaffUid, setAssignStaffUid] = useState(staff[0]?.uid || '');
  const [assignBranchId, setAssignBranchId] = useState(branches[0]?.id || '');
  const [pickedGooglePlace, setPickedGooglePlace] =
    useState<SelectedGooglePlace | null>(null);

  // Shift Creation & Templates Setup
  const shiftTemplates = settings.shiftTemplates || [];
  const [shiftBranchId, setShiftBranchId] = useState(branches[0]?.id || '');
  const [selectedTemplateIds, setSelectedTemplateIds] = useState<string[]>(() =>
    shiftTemplates[0] ? [shiftTemplates[0].id] : []
  );
  const [selectedStaffUids, setSelectedStaffUids] = useState<string[]>(() =>
    staff[0] ? [staff[0].uid] : []
  );
  const [shiftStartDate, setShiftStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [shiftEndDate, setShiftEndDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [useCustomShift, setUseCustomShift] = useState(false);
  const [customShiftName, setCustomShiftName] = useState('');
  const [customShiftStart, setCustomShiftStart] = useState('09:00');
  const [customShiftEnd, setCustomShiftEnd] = useState('17:00');
  const [customShiftDutyHours, setCustomShiftDutyHours] = useState('8');
  const [newTplName, setNewTplName] = useState('');
  const [newTplStart, setNewTplStart] = useState('07:00');
  const [newTplEnd, setNewTplEnd] = useState('15:00');
  const [newTplDutyHours, setNewTplDutyHours] = useState('8');
  const [savingShifts, setSavingShifts] = useState(false);

  // Safety Protocol Form
  const [protoTitle, setProtoTitle] = useState('');
  const [protoCategory, setProtoCategory] = useState('Perimeter & Fire Safety');
  const [protoAudience, setProtoAudience] = useState<
    SafetyProtocol['audience']
  >('all');
  const [protoSummary, setProtoSummary] = useState('');

  // Admin Panel Login ID, Password & QR App Download Center
  const [adminLoginIdInput, setAdminLoginIdInput] = useState(
    settings.adminLoginId || 'SEC-ADMIN-01'
  );
  const [adminPassInput, setAdminPassInput] = useState('');
  const [adminPassConfirm, setAdminPassConfirm] = useState('');
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminCredStatus, setAdminCredStatus] = useState('');
  const [savingAdminCreds, setSavingAdminCreds] = useState(false);

  const [unlockIdInput, setUnlockIdInput] = useState(
    settings.adminLoginId || ''
  );
  const [unlockPassInput, setUnlockPassInput] = useState('');
  const [unlockError, setUnlockError] = useState('');
  const [adminUnlocked, setAdminUnlocked] = useState<boolean>(() => {
    try {
      return (
        sessionStorage.getItem(`securise_admin_unlocked_${currentUser.uid}`) ===
        '1'
      );
    } catch {
      return false;
    }
  });

  const [appUrlInput, setAppUrlInput] = useState(settings.appDownloadUrl || '');
  const [apkUrlInput, setApkUrlInput] = useState(settings.apkDownloadUrl || '');
  const [qrTarget, setQrTarget] = useState<'install' | 'apk'>('install');
  const [qrPreviewUrl, setQrPreviewUrl] = useState('');
  const [copiedQrLink, setCopiedQrLink] = useState(false);
  const [copiedApkLink, setCopiedApkLink] = useState(false);
  const [copiedAdminLink, setCopiedAdminLink] = useState(false);
  const [apkSaveStatus, setApkSaveStatus] = useState('');
  const [showQrScanTest, setShowQrScanTest] = useState(false);
  const [qrScanStatus, setQrScanStatus] = useState('');
  const [showApkGuideModal, setShowApkGuideModal] = useState(false);

  const resolvedInstallUrl = useMemo(
    () => getAppInstallUrl(appUrlInput || settings.appDownloadUrl),
    [appUrlInput, settings.appDownloadUrl]
  );
  const resolvedAdminLoginUrl = useMemo(
    () => getAdminLoginUrl(appUrlInput || settings.appDownloadUrl),
    [appUrlInput, settings.appDownloadUrl]
  );
  const apkLinks = useMemo(
    () =>
      resolveDirectApkLink(
        apkUrlInput || settings.apkDownloadUrl,
        appUrlInput || settings.appDownloadUrl
      ),
    [apkUrlInput, settings.apkDownloadUrl, appUrlInput, settings.appDownloadUrl]
  );
  const activeQrTargetUrl =
    qrTarget === 'apk' ? apkLinks.effectiveUrl : resolvedInstallUrl;

  useEffect(() => {
    setAdminLoginIdInput(settings.adminLoginId || 'SEC-ADMIN-01');
    setAppUrlInput(settings.appDownloadUrl || '');
    setApkUrlInput(settings.apkDownloadUrl || '');
    if (!unlockIdInput && settings.adminLoginId) {
      setUnlockIdInput(settings.adminLoginId);
    }
  }, [
    settings.adminLoginId,
    settings.appDownloadUrl,
    settings.apkDownloadUrl,
    unlockIdInput,
  ]);

  useEffect(() => {
    generateQrDataUrl(activeQrTargetUrl).then(setQrPreviewUrl);
  }, [activeQrTargetUrl]);

  useEffect(() => {
    if (!assignBranchId && branches[0]?.id) setAssignBranchId(branches[0].id);
    if (!shiftBranchId && branches[0]?.id) setShiftBranchId(branches[0].id);
    if (!assignStaffUid && staff[0]?.uid) setAssignStaffUid(staff[0].uid);
  }, [branches, staff, assignBranchId, shiftBranchId, assignStaffUid]);

  const handleLogoUpload = async (
    target: 'webLogoUrl' | 'mobileLogoUrl',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const dataUrl = await compressImageFileToDataUrl(file, 220, 0.8);
    await onSaveSettings({ [target]: dataUrl });
  };

  const buildDateRange = (fromStr: string, toStr: string): string[] => {
    const start = new Date(fromStr);
    const end = new Date(toStr || fromStr);
    if (Number.isNaN(start.getTime())) return [];
    if (Number.isNaN(end.getTime()) || end < start) return [fromStr];
    const dates: string[] = [];
    const cur = new Date(start);
    while (cur <= end && dates.length < 31) {
      dates.push(cur.toISOString().slice(0, 10));
      cur.setDate(cur.getDate() + 1);
    }
    return dates;
  };

  const handleSubmitBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchName.trim() || !branchCode.trim() || !branchAddress.trim()) return;
    setSavingBranch(true);
    try {
      const parsedLat = Number(branchLat);
      const parsedLng = Number(branchLng);
      const parsedRadius = Number(branchRadius);
      const safeLat = Number.isFinite(parsedLat)
        ? Math.min(90, Math.max(-90, parsedLat))
        : 19.076;
      const safeLng = Number.isFinite(parsedLng)
        ? Math.min(180, Math.max(-180, parsedLng))
        : 72.8777;
      const safeRadius = Number.isFinite(parsedRadius)
        ? Math.min(50000, Math.max(20, parsedRadius))
        : 150;
      const cleanCode = branchCode.trim().toUpperCase().slice(0, 24);
      await onCreateBranch({
        name: branchName.trim().slice(0, 120),
        code: cleanCode,
        address: branchAddress.trim().slice(0, 240),
        lat: safeLat,
        lng: safeLng,
        radiusMeters: safeRadius,
        qrToken: `SEC-QR-${cleanCode}-${Math.floor(100 + Math.random() * 900)}`,
        managerUid: currentUser.uid,
        managerName: currentUser.name,
        status: 'active',
      });
      setBranchName('');
      setBranchCode('');
      setBranchAddress('');
    } finally {
      setSavingBranch(false);
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
        <Lock className="w-8 h-8 text-slate-400 mx-auto mb-3" />
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          Super Admin Control Only
        </h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          All system setups (Branches, Shifts, Designations, Departments, Logos) and Access Control permissions can only be modified inside the Admin Panel by the Super Admin.
        </p>
      </div>
    );
  }

  const requiresAdminPasswordUnlock =
    Boolean(settings.adminPanelPassLockEnabled) &&
    Boolean(settings.adminPasswordHash) &&
    !adminUnlocked;

  if (requiresAdminPasswordUnlock) {
    return (
      <div className="max-w-md mx-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-white p-1.5 border border-slate-200 shrink-0">
            <img
              src={settings.webLogoUrl || COMPANY_DEFAULT.defaultLogo}
              alt={settings.companyName}
              className="w-11 h-10 object-contain"
            />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Admin Panel Credential Lock
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Enter configured Admin Panel Login ID & Password to unlock system setups.
            </p>
          </div>
        </div>

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setUnlockError('');
            const expectedId = (settings.adminLoginId || '').trim().toLowerCase();
            const enteredId = unlockIdInput.trim().toLowerCase();
            if (!enteredId || !unlockPassInput) {
              setUnlockError('Enter both Admin Panel Login ID and Password.');
              return;
            }
            if (expectedId && enteredId !== expectedId) {
              setUnlockError('Admin Login ID does not match.');
              return;
            }
            const enteredHash = await hashSecretSha256(unlockPassInput);
            if (enteredHash !== settings.adminPasswordHash) {
              setUnlockError('Incorrect Admin Panel Password.');
              return;
            }
            try {
              sessionStorage.setItem(
                `securise_admin_unlocked_${currentUser.uid}`,
                '1'
              );
            } catch {
              // Ignore storage restrictions
            }
            setAdminUnlocked(true);
            setUnlockPassInput('');
          }}
          className="space-y-3.5"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Admin Panel Login ID
            </label>
            <input
              type="text"
              required
              value={unlockIdInput}
              onChange={(e) => setUnlockIdInput(e.target.value)}
              placeholder={settings.adminLoginId || 'SEC-ADMIN-01'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Admin Panel Password
            </label>
            <input
              type="password"
              required
              value={unlockPassInput}
              onChange={(e) => setUnlockPassInput(e.target.value)}
              placeholder="Enter Admin Password"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
          </div>
          {unlockError && (
            <p className="text-xs font-medium text-red-600 dark:text-red-400">
              {unlockError}
            </p>
          )}
          <button
            type="submit"
            className="w-full rounded-xl bg-slate-900 dark:bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700"
          >
            Unlock Admin Panel
          </button>
        </form>
      </div>
    );
  }

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Admin Setup & Access Control Center
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Exclusive Super Admin console for RBAC access control, branch creation, multi-shift setup, designations, departments, mobile app authorization, and branding.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'access', label: 'Access Control' },
              { id: 'branches', label: `Branches (${branches.length})` },
              { id: 'shifts', label: 'Shift Creation' },
              { id: 'masters', label: 'Masters & Compliance' },
              { id: 'branding', label: 'Logos, Admin ID & App QR' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setAdminTab(t.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                adminTab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: ACCESS CONTROL & MOBILE APP AUTHORIZATION (ADMIN PANEL ONLY) */}
      {adminTab === 'access' && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Role-Based Access Control & Mobile App Authorization (Admin Panel Only)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Assign HR / Management Team pre-onboarding access, granular permissions, and verify employee mobile app authorization status.
                </p>
              </div>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {usersList.map((u) => {
              const matchedCand = onboarding.find(
                (c) =>
                  c.email.toLowerCase() === u.email.toLowerCase() &&
                  c.status === 'approved'
              );
              const isFieldRole =
                u.role === 'employee' ||
                u.role === 'guard' ||
                u.role === 'supervisor';
              const isAuthorizedMobile = Boolean(
                !isFieldRole ||
                  u.mobileAppAuthorized ||
                  (matchedCand?.preOnboardingDoneByManagement &&
                    (matchedCand?.finalApprovedByRole === 'hr' ||
                      matchedCand?.finalApprovedByRole === 'admin'))
              );

              return (
                <div key={u.uid} className="py-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-slate-900 dark:text-white">
                          {u.name} ({u.empCode})
                        </span>
                        <span
                          className={`inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                            u.status === 'inactive'
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/70 dark:text-red-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300'
                          }`}
                        >
                          {u.status === 'inactive' ? 'Deactivated' : 'Active'}
                        </span>
                        {isFieldRole && (
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                              isAuthorizedMobile
                                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900'
                                : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-900'
                            }`}
                          >
                            {isAuthorizedMobile ? (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                Mobile App Authorized
                              </>
                            ) : (
                              <>
                                <Clock className="w-3 h-3" />
                                Pending Pre-Onboarding & HR/Admin Approval
                              </>
                            )}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {u.email} · {u.designation} ·{' '}
                        {branchMap.get(u.primaryBranchId) || u.primaryBranchId}
                      </div>
                      {isFieldRole && (u.preOnboardingByName || matchedCand) && (
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          Pre-Onboarding:{' '}
                          <strong>
                            {u.preOnboardingByName ||
                              matchedCand?.preOnboardingByName ||
                              'Management Team'}
                          </strong>{' '}
                          · Final Approval:{' '}
                          <strong className="uppercase">
                            {u.finalApprovedByRole ||
                              matchedCand?.finalApprovedByRole ||
                              'Pending'}
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-xs">
                        <Clock className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Duty:
                        </span>
                        <select
                          aria-label={`Assigned duty hours for ${u.name}`}
                          value={String(u.assignedDutyHours ?? 8)}
                          onChange={(e) =>
                            onAssignDutyHours(u.uid, Number(e.target.value))
                          }
                          className="bg-transparent text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
                        >
                          {[4, 6, 7, 8, 9, 10, 11, 12, 14, 16].map((h) => (
                            <option
                              key={h}
                              value={h}
                              className="bg-white dark:bg-slate-800"
                            >
                              {h} hrs/day
                            </option>
                          ))}
                        </select>
                      </div>

                      {isFieldRole && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateUserRbac(
                              u.uid,
                              u.role,
                              u.permissions,
                              !u.mobileAppAuthorized
                            )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                            u.mobileAppAuthorized
                              ? 'border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950'
                              : 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950'
                          }`}
                        >
                          <Smartphone className="w-3.5 h-3.5" />
                          {u.mobileAppAuthorized
                            ? 'Revoke Mobile Access'
                            : 'Authorize Mobile Access'}
                        </button>
                      )}

                      {onToggleUserActiveStatus && u.uid !== currentUser.uid && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleUserActiveStatus(
                              u.uid,
                              u.status === 'inactive' ? 'active' : 'inactive'
                            )
                          }
                          className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                            u.status === 'inactive'
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                              : 'border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          {u.status === 'inactive' ? 'Activate' : 'Deactivate'}
                        </button>
                      )}

                      <select
                        value={u.role}
                        onChange={(e) =>
                          onUpdateUserRbac(
                            u.uid,
                            e.target.value as UserRole,
                            u.permissions
                          )
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      >
                        {ALL_ROLES.map((r) => (
                          <option key={r.value} value={r.value}>
                            {r.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3">
                    {ALL_PERMISSIONS.map((perm) => {
                      const checked = u.permissions.includes(perm.key);
                      return (
                        <label
                          key={perm.key}
                          className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              const next = checked
                                ? u.permissions.filter((p) => p !== perm.key)
                                : [...u.permissions, perm.key];
                              onUpdateUserRbac(u.uid, u.role, next);
                            }}
                            className="rounded border-slate-300 text-blue-600"
                          />
                          <span>{perm.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: BRANCH CREATION, GEOFENCE SETUP & EMPLOYEE ASSIGNMENT (ADMIN PANEL ONLY) */}
      {adminTab === 'branches' && (
        <div className="space-y-6">
          <BranchGoogleMap
            branches={branches}
            selectedBranchId={assignBranchId || branches[0]?.id}
            onSelectBranch={(id) => setAssignBranchId(id)}
            previewCoords={{
              lat: Number(branchLat) || 19.076,
              lng: Number(branchLng) || 72.8777,
              radiusMeters: Number(branchRadius) || 150,
            }}
            applyButtonLabel="Fill Branch Form with Exact Location"
            onApplyPlace={(place) => {
              setPickedGooglePlace(place);
              setBranchName(place.name.slice(0, 120));
              setBranchAddress((place.address || place.name).slice(0, 240));
              setBranchLat(String(place.lat));
              setBranchLng(String(place.lng));
              if (!branchCode.trim()) {
                const autoCode = place.name
                  .replace(/[^a-zA-Z0-9\s]/g, '')
                  .trim()
                  .split(/\s+/)
                  .slice(0, 2)
                  .map((w) => w.slice(0, 4).toUpperCase())
                  .join('-');
                if (autoCode) setBranchCode(autoCode);
              }
            }}
            heightClassName="h-[340px] sm:h-[380px]"
            title="Live Google Map Branch Finder & Geofence Preview"
            subtitle="Search any real location already listed on Google Maps to auto-fill exact Branch Name, Address, Latitude, and Longitude."
          />

          <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSubmitBranch}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center gap-2">
              <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Create New Geofenced Branch
              </h3>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Branch Name
                </label>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => setBranchName(e.target.value)}
                  placeholder="Mumbai BKC Tower"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Code
                </label>
                <input
                  type="text"
                  required
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  placeholder="MUM-BKC"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Site Address
              </label>
              <input
                type="text"
                required
                value={branchAddress}
                onChange={(e) => setBranchAddress(e.target.value)}
                placeholder="G-Block, Bandra Kurla Complex, Mumbai"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={branchLat}
                  onChange={(e) => setBranchLat(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={branchLng}
                  onChange={(e) => setBranchLng(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Radius (m)
                </label>
                <input
                  type="number"
                  min={20}
                  max={50000}
                  value={branchRadius}
                  onChange={(e) => setBranchRadius(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const pos = await getCurrentGpsPosition();
                  setBranchLat(String(pos.lat));
                  setBranchLng(String(pos.lng));
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Capture Device GPS
              </button>
              <button
                type="submit"
                disabled={savingBranch}
                className="rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                {savingBranch ? 'Creating...' : 'Create Branch & QR'}
              </button>
            </div>
          </form>

          <div className="lg:col-span-7 space-y-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Configured Branches & Geofence Radius ({branches.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {branches.map((b) => (
                  <div
                    key={b.id}
                    className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {b.name} ({b.code})
                      </div>
                      <div className="text-slate-500">
                        {b.address} · GPS {b.lat}, {b.lng}
                      </div>
                    </div>
                      <div className="flex flex-wrap items-center gap-2 tabular-nums">
                        <span className="font-medium text-slate-700 dark:text-slate-200">
                          {b.radiusMeters}m
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBranchRadius(
                              b.id,
                              b.radiusMeters === 150 ? 300 : 150
                            )
                          }
                          className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Toggle 150m / 300m
                        </button>
                        {pickedGooglePlace && onUpdateBranchLocation && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBranchLocation(b.id, {
                                address: pickedGooglePlace.address || pickedGooglePlace.name,
                                lat: pickedGooglePlace.lat,
                                lng: pickedGooglePlace.lng,
                              })
                            }
                            className="rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                          >
                            Apply Searched Map Pin
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

            {branches.length > 0 && staff.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <div className="flex items-center gap-2 mb-4">
                  <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Assign Employee to Branch
                  </h3>
                </div>
                <div className="grid sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Employee
                    </label>
                    <select
                      value={assignStaffUid}
                      onChange={(e) => setAssignStaffUid(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    >
                      {staff.map((s) => (
                        <option key={s.uid} value={s.uid}>
                          {s.name} ({s.empCode})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Target Branch
                    </label>
                    <select
                      value={assignBranchId}
                      onChange={(e) => setAssignBranchId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name} ({b.code})
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onAssignStaffBranch(assignStaffUid, assignBranchId)
                    }
                    className="rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 whitespace-nowrap"
                  >
                    Assign to Branch
                  </button>
                </div>
              </div>
            )}
          </div>
          </div>
        </div>
      )}

      {/* TAB 3: SHIFT TYPES & MULTI-SHIFT CREATION (ADMIN PANEL ONLY) */}
      {adminTab === 'shifts' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Shift Templates & Multi-Shift Creation
              </h3>
            </div>

            {/* Shift Templates Master */}
            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Shift Types / Templates ({shiftTemplates.length})
              </div>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newTplName}
                  onChange={(e) => setNewTplName(e.target.value)}
                  placeholder="New shift name (e.g. 8h Day Guard)"
                  className="flex-1 min-w-[140px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="time"
                  value={newTplStart}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewTplStart(val);
                    setNewTplDutyHours(
                      String(calculateShiftHoursFromTimes(val, newTplEnd))
                    );
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <input
                  type="time"
                  value={newTplEnd}
                  onChange={(e) => {
                    const val = e.target.value;
                    setNewTplEnd(val);
                    setNewTplDutyHours(
                      String(calculateShiftHoursFromTimes(newTplStart, val))
                    );
                  }}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                />
                <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs">
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step="0.5"
                    aria-label="Template duty hours"
                    value={newTplDutyHours}
                    onChange={(e) => setNewTplDutyHours(e.target.value)}
                    className="w-11 bg-transparent text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none"
                  />
                  <span className="text-[11px] text-slate-500">hrs</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const clean = newTplName.trim();
                    if (!clean) return;
                    const parsedHrs = Number(newTplDutyHours);
                    const safeHrs =
                      Number.isFinite(parsedHrs) &&
                      parsedHrs >= 1 &&
                      parsedHrs <= 24
                        ? Math.round(parsedHrs * 100) / 100
                        : calculateShiftHoursFromTimes(
                            newTplStart || '09:00',
                            newTplEnd || '17:00'
                          );
                    const tpl: ShiftTemplate = {
                      id: createRecordId('tpl'),
                      name: clean.slice(0, 60),
                      startTime: newTplStart || '09:00',
                      endTime: newTplEnd || '17:00',
                      dutyHours: safeHrs,
                    };
                    await onSaveShiftTemplates([...shiftTemplates, tpl]);
                    setSelectedTemplateIds((prev) => [...prev, tpl.id]);
                    setNewTplName('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Shift Type
                </button>
              </div>
            </div>

            {/* Branch + Date Range */}
            <div className="grid sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Branch Location
                </label>
                <select
                  value={shiftBranchId || branches[0]?.id || ''}
                  onChange={(e) => setShiftBranchId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Start Date
                </label>
                <input
                  type="date"
                  value={shiftStartDate}
                  onChange={(e) => setShiftStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  End Date (Range)
                </label>
                <input
                  type="date"
                  value={shiftEndDate}
                  min={shiftStartDate}
                  onChange={(e) => setShiftEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* Select One or Multiple Shifts */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Select One or Multiple Shifts to Create
                </span>
                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      setSelectedTemplateIds(shiftTemplates.map((t) => t.id))
                    }
                    className="text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedTemplateIds([])}
                    className="text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-2">
                {shiftTemplates.map((tpl) => {
                  const checked = selectedTemplateIds.includes(tpl.id);
                  return (
                    <div
                      key={tpl.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                        checked
                          ? 'border-blue-500 bg-blue-50/70 dark:bg-blue-950/40'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <label className="flex items-center gap-2 cursor-pointer min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedTemplateIds((prev) =>
                              prev.includes(tpl.id)
                                ? prev.filter((id) => id !== tpl.id)
                                : [...prev, tpl.id]
                            )
                          }
                          className="rounded border-slate-300 text-blue-600 shrink-0"
                        />
                        <span className="truncate font-medium text-slate-900 dark:text-white">
                          {tpl.name} ({tpl.startTime}–{tpl.endTime} ·{' '}
                          {tpl.dutyHours ??
                            calculateShiftHoursFromTimes(
                              tpl.startTime,
                              tpl.endTime
                            )}
                          h)
                        </span>
                      </label>
                      {shiftTemplates.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove ${tpl.name}`}
                          onClick={() => {
                            const next = shiftTemplates.filter(
                              (x) => x.id !== tpl.id
                            );
                            setSelectedTemplateIds((prev) =>
                              prev.filter((id) => id !== tpl.id)
                            );
                            onSaveShiftTemplates(next);
                          }}
                          className="text-slate-400 hover:text-red-500 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="pt-1">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useCustomShift}
                    onChange={(e) => setUseCustomShift(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span>Include custom shift timing & duty hours</span>
                </label>
                {useCustomShift && (
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <input
                      type="text"
                      value={customShiftName}
                      onChange={(e) => setCustomShiftName(e.target.value)}
                      placeholder="Custom Shift Name"
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="time"
                      value={customShiftStart}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomShiftStart(val);
                        setCustomShiftDutyHours(
                          String(
                            calculateShiftHoursFromTimes(val, customShiftEnd)
                          )
                        );
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="time"
                      value={customShiftEnd}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomShiftEnd(val);
                        setCustomShiftDutyHours(
                          String(
                            calculateShiftHoursFromTimes(customShiftStart, val)
                          )
                        );
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                    <div className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs">
                      <input
                        type="number"
                        min={1}
                        max={24}
                        step="0.5"
                        aria-label="Custom shift duty hours"
                        value={customShiftDutyHours}
                        onChange={(e) =>
                          setCustomShiftDutyHours(e.target.value)
                        }
                        className="w-full bg-transparent text-xs tabular-nums text-slate-900 dark:text-white focus:outline-none"
                      />
                      <span className="text-[11px] text-slate-500 shrink-0">
                        hrs
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Select Staff */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  Assign to Employees ({selectedStaffUids.length} selected)
                </span>
                <div className="flex items-center gap-3 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setSelectedStaffUids(staff.map((s) => s.uid))}
                    className="text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Select All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedStaffUids([])}
                    className="text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="max-h-32 overflow-y-auto grid sm:grid-cols-2 gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 p-2">
                {staff.map((s) => (
                  <label
                    key={s.uid}
                    className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer px-1.5 py-1 rounded hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <input
                      type="checkbox"
                      checked={selectedStaffUids.includes(s.uid)}
                      onChange={() =>
                        setSelectedStaffUids((prev) =>
                          prev.includes(s.uid)
                            ? prev.filter((id) => id !== s.uid)
                            : [...prev, s.uid]
                        )
                      }
                      className="rounded border-slate-300 text-blue-600 shrink-0"
                    />
                    <span className="truncate">
                      {s.name} ({s.empCode})
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {(() => {
              const activeBranchId = shiftBranchId || branches[0]?.id || '';
              const chosenTemplates = shiftTemplates.filter((t) =>
                selectedTemplateIds.includes(t.id)
              );
              const parsedCustomHrs = Number(customShiftDutyHours);
              const safeCustomHrs =
                Number.isFinite(parsedCustomHrs) &&
                parsedCustomHrs >= 1 &&
                parsedCustomHrs <= 24
                  ? Math.round(parsedCustomHrs * 100) / 100
                  : calculateShiftHoursFromTimes(
                      customShiftStart,
                      customShiftEnd
                    );
              const customList =
                useCustomShift && customShiftName.trim()
                  ? [
                      {
                        name: customShiftName.trim(),
                        startTime: customShiftStart,
                        endTime: customShiftEnd,
                        dutyHours: safeCustomHrs,
                      },
                    ]
                  : [];
              const allChosenShifts = [...chosenTemplates, ...customList];
              const dates = buildDateRange(shiftStartDate, shiftEndDate);
              const totalCount =
                allChosenShifts.length *
                selectedStaffUids.length *
                dates.length;

              return (
                <button
                  type="button"
                  disabled={savingShifts || !activeBranchId || totalCount === 0}
                  onClick={async () => {
                    if (!activeBranchId || totalCount === 0) return;
                    setSavingShifts(true);
                    try {
                      const items: Omit<
                        ShiftSchedule,
                        'id' | 'createdByUid' | 'createdAt'
                      >[] = [];
                      for (const dStr of dates) {
                        for (const sh of allChosenShifts) {
                          const targetDutyHrs =
                            sh.dutyHours ??
                            calculateShiftHoursFromTimes(
                              sh.startTime,
                              sh.endTime
                            );
                          for (const uid of selectedStaffUids) {
                            const member = staff.find((s) => s.uid === uid);
                            if (!member) continue;
                            items.push({
                              branchId: activeBranchId,
                              title: sh.name,
                              startTime: sh.startTime,
                              endTime: sh.endTime,
                              dutyHours: targetDutyHrs,
                              assignedUid: member.uid,
                              assignedName: member.name,
                              dateStr: dStr,
                              status: 'scheduled',
                            });
                          }
                        }
                      }
                      if (items.length === 1) {
                        await onCreateShift(items[0]);
                      } else {
                        await onCreateMultipleShifts(items);
                      }
                      setCustomShiftName('');
                    } finally {
                      setSavingShifts(false);
                    }
                  }}
                  className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50"
                >
                  {savingShifts
                    ? 'Creating Shifts...'
                    : `Create ${totalCount} Shift${totalCount === 1 ? '' : 's'} (${allChosenShifts.length} shift${allChosenShifts.length === 1 ? '' : 's'} × ${selectedStaffUids.length} staff × ${dates.length} day${dates.length === 1 ? '' : 's'})`}
                </button>
              );
            })()}
          </div>

          <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Scheduled Shifts Registry ({shifts.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[540px] overflow-y-auto">
              {shifts.map((sh) => (
                <div
                  key={sh.id}
                  className="py-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {sh.title} · {sh.assignedName}
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      {sh.dateStr} · {sh.startTime}–{sh.endTime} (
                      {sh.dutyHours ??
                        calculateShiftHoursFromTimes(sh.startTime, sh.endTime)}
                      h duty) · {branchMap.get(sh.branchId) || sh.branchId}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="capitalize font-medium text-slate-600 dark:text-slate-300">
                      {sh.status}
                    </span>
                    <button
                      type="button"
                      aria-label="Delete shift"
                      onClick={() => onDeleteShift(sh.id)}
                      className="text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {shifts.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  No shifts created yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: DESIGNATIONS, DEPARTMENTS, PAYROLL COMPLIANCE, VISIT CHECKLIST & PATROL CHECKPOINTS */}
      {adminTab === 'masters' && (
        <div className="space-y-6">
          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Designations Master ({settings.designations.length})
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newDesignation}
                  onChange={(e) => setNewDesignation(e.target.value)}
                  placeholder="Add designation (e.g. Dog Squad Handler)"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const v = newDesignation.trim();
                    if (!v || settings.designations.includes(v)) return;
                    await onSaveSettings({
                      designations: [...settings.designations, v],
                    });
                    setNewDesignation('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {settings.designations.map((d) => (
                  <div
                    key={d}
                    className="py-2 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200">{d}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveSettings({
                          designations: settings.designations.filter((x) => x !== d),
                        })
                      }
                      className="text-red-500 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Departments Master ({settings.departments.length})
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newDepartment}
                  onChange={(e) => setNewDepartment(e.target.value)}
                  placeholder="Add department (e.g. Quick Response Team)"
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const v = newDepartment.trim();
                    if (!v || settings.departments.includes(v)) return;
                    await onSaveSettings({
                      departments: [...settings.departments, v],
                    });
                    setNewDepartment('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {settings.departments.map((d) => (
                  <div
                    key={d}
                    className="py-2 flex items-center justify-between text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200">{d}</span>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveSettings({
                          departments: settings.departments.filter((x) => x !== d),
                        })
                      }
                      className="text-red-500 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="grid lg:grid-cols-3 gap-6 items-start">
            {/* Payroll Compliance Components */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Payslip Compliance Rules ({(settings.payrollComplianceItems || []).length})
              </h3>
              <div className="space-y-2">
                <input
                  type="text"
                  value={newCompName}
                  onChange={(e) => setNewCompName(e.target.value)}
                  placeholder="e.g. ESIC Employee (0.75%) or LWF"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <select
                    value={newCompCategory}
                    onChange={(e) =>
                      setNewCompCategory(e.target.value as PayrollComplianceItem['category'])
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-[11px] text-slate-900 dark:text-white"
                  >
                    <option value="deduction">Deduction</option>
                    <option value="earning">Earning</option>
                  </select>
                  <select
                    value={newCompCalcType}
                    onChange={(e) =>
                      setNewCompCalcType(e.target.value as PayrollComplianceItem['calcType'])
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-[11px] text-slate-900 dark:text-white"
                  >
                    <option value="percent_basic">% Basic</option>
                    <option value="percent_gross">% Gross</option>
                    <option value="fixed">Fixed INR</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={newCompValue}
                    onChange={(e) => setNewCompValue(e.target.value)}
                    placeholder="Rate/INR"
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-[11px] tabular-nums text-slate-900 dark:text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const clean = newCompName.trim();
                    if (!clean) return;
                    const current = settings.payrollComplianceItems || [];
                    if (current.length >= 40) return;
                    const item: PayrollComplianceItem = {
                      id: createRecordId('comp'),
                      name: clean.slice(0, 80),
                      category: newCompCategory,
                      calcType: newCompCalcType,
                      value: Math.max(0, Number(newCompValue) || 0),
                      enabled: true,
                    };
                    await onSaveSettings({
                      payrollComplianceItems: [...current, item],
                    });
                    setNewCompName('');
                  }}
                  className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Compliance Item
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {(settings.payrollComplianceItems || []).map((c) => (
                  <div
                    key={c.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={c.enabled}
                        onChange={() =>
                          onSaveSettings({
                            payrollComplianceItems: (
                              settings.payrollComplianceItems || []
                            ).map((x) =>
                              x.id === c.id ? { ...x, enabled: !x.enabled } : x
                            ),
                          })
                        }
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span className="truncate text-slate-800 dark:text-slate-200">
                        {c.name} ({c.category === 'earning' ? '+' : '-'}
                        {c.calcType === 'fixed' ? `INR ${c.value}` : `${c.value}%`})
                      </span>
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveSettings({
                          payrollComplianceItems: (
                            settings.payrollComplianceItems || []
                          ).filter((x) => x.id !== c.id),
                        })
                      }
                      className="text-red-500 hover:underline shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Site Visit Checklist Items */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Site Visit Checklist ({(settings.visitChecklistItems || []).length})
              </h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newVisitCheckItem}
                  onChange={(e) => setNewVisitCheckItem(e.target.value)}
                  placeholder="Add visit check point..."
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={async () => {
                    const v = newVisitCheckItem.trim();
                    const current = settings.visitChecklistItems || [];
                    if (!v || current.includes(v) || current.length >= 40) return;
                    await onSaveSettings({
                      visitChecklistItems: [...current, v.slice(0, 120)],
                    });
                    setNewVisitCheckItem('');
                  }}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add
                </button>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {(settings.visitChecklistItems || []).map((item) => (
                  <div
                    key={item}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-slate-800 dark:text-slate-200">
                      {item}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveSettings({
                          visitChecklistItems: (
                            settings.visitChecklistItems || []
                          ).filter((x) => x !== item),
                        })
                      }
                      className="text-red-500 hover:underline shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>

            {/* Night Patrolling Checkpoints */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Night Patrol Checkpoints ({(settings.patrolCheckpoints || []).length})
              </h3>
              <div className="space-y-2">
                <input
                  type="text"
                  value={newPatrolName}
                  onChange={(e) => setNewPatrolName(e.target.value)}
                  placeholder="Checkpoint name (e.g. Fuel Tanker Yard)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <div className="flex gap-2">
                  <select
                    value={newPatrolBranchId}
                    onChange={(e) => setNewPatrolBranchId(e.target.value)}
                    className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="all">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={async () => {
                      const clean = newPatrolName.trim();
                      const current = settings.patrolCheckpoints || [];
                      if (!clean || current.length >= 60) return;
                      const cp: PatrolCheckpointConfig = {
                        id: createRecordId('cp'),
                        name: clean.slice(0, 100),
                        branchId: newPatrolBranchId || 'all',
                        qrCode: `SECURISE:PATROL:${(newPatrolBranchId || 'all').slice(0, 20)}:${clean
                          .toUpperCase()
                          .replace(/[^A-Z0-9]+/g, '_')
                          .slice(0, 24)}`.slice(0, 80),
                      };
                      await onSaveSettings({
                        patrolCheckpoints: [...current, cp],
                      });
                      setNewPatrolName('');
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-60 overflow-y-auto">
                {(settings.patrolCheckpoints || []).map((cp) => (
                  <div
                    key={cp.id}
                    className="py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="text-slate-800 dark:text-slate-200 truncate">
                        {cp.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {cp.branchId === 'all'
                          ? 'All Branches'
                          : branchMap.get(cp.branchId) || cp.branchId}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveSettings({
                          patrolCheckpoints: (
                            settings.patrolCheckpoints || []
                          ).filter((x) => x.id !== cp.id),
                        })
                      }
                      className="text-red-500 hover:underline shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: LOGOS, ADMIN PANEL LOGIN ID & PASSWORD, QR APP DOWNLOAD, GEOFENCE & SAFETY */}
      {adminTab === 'branding' && (
        <div className="space-y-6">
          {/* Admin Panel Login ID & Password + QR App Download Center */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setAdminCredStatus('');
                const cleanId = adminLoginIdInput.trim();
                if (cleanId.length < 3) {
                  setAdminCredStatus('Admin Login ID must be at least 3 characters.');
                  return;
                }
                if (adminPassInput && adminPassInput.length < 6) {
                  setAdminCredStatus('Password must be at least 6 characters.');
                  return;
                }
                if (adminPassInput && adminPassInput !== adminPassConfirm) {
                  setAdminCredStatus('Passwords do not match.');
                  return;
                }
                setSavingAdminCreds(true);
                try {
                  const updatePayload: Partial<SystemSettings> = {
                    adminLoginId: cleanId,
                  };
                  if (adminPassInput) {
                    updatePayload.adminPasswordHash =
                      await hashSecretSha256(adminPassInput);
                  }
                  await onSaveSettings(updatePayload);
                  setAdminPassInput('');
                  setAdminPassConfirm('');
                  setAdminCredStatus(
                    adminPassInput
                      ? 'Admin Panel Login ID & Password saved securely (SHA-256 encrypted).'
                      : 'Admin Panel Login ID updated.'
                  );
                } finally {
                  setSavingAdminCreds(false);
                }
              }}
              className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Admin Panel Login ID & Password
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Create or update dedicated Admin Panel credentials (encrypted SHA-256) for login & Admin lock protection.
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                    settings.adminPasswordHash
                      ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                      : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {settings.adminPasswordHash ? 'Password Configured' : 'Not Set'}
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Admin Panel Login ID
                </label>
                <input
                  type="text"
                  required
                  value={adminLoginIdInput}
                  onChange={(e) => setAdminLoginIdInput(e.target.value)}
                  placeholder="SEC-ADMIN-01 or operations.security@securise.in"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {settings.adminPasswordHash
                      ? 'New Admin Password (Optional)'
                      : 'Set Admin Password *'}
                  </label>
                  <div className="relative">
                    <input
                      type={showAdminPass ? 'text' : 'password'}
                      required={!settings.adminPasswordHash}
                      value={adminPassInput}
                      onChange={(e) => setAdminPassInput(e.target.value)}
                      placeholder="Min 6 characters"
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 pr-9 text-sm text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPass((s) => !s)}
                      aria-label="Toggle password visibility"
                      className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                    >
                      {showAdminPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Confirm Admin Password
                  </label>
                  <input
                    type={showAdminPass ? 'text' : 'password'}
                    required={Boolean(adminPassInput)}
                    value={adminPassConfirm}
                    onChange={(e) => setAdminPassConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.adminPanelPassLockEnabled)}
                  onChange={async (e) => {
                    const checked = e.target.checked;
                    if (checked && !settings.adminPasswordHash) {
                      setAdminCredStatus(
                        'Set an Admin Password above before enabling Admin Panel Credential Lock.'
                      );
                      return;
                    }
                    await onSaveSettings({ adminPanelPassLockEnabled: checked });
                  }}
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>
                  Require Admin Login ID & Password lock each session to open Admin Panel
                </span>
              </label>

              {adminCredStatus && (
                <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
                  {adminCredStatus}
                </p>
              )}

              <button
                type="submit"
                disabled={savingAdminCreds}
                className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50"
              >
                {savingAdminCreds
                  ? 'Saving Encrypted Credentials...'
                  : 'Save Admin Panel Login ID & Password'}
              </button>

              {/* Direct Admin Panel Login Link (?admin=1) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Direct Admin Panel Login Link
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
                <input
                  type="text"
                  readOnly
                  value={resolvedAdminLoginUrl}
                  onClick={(e) => e.currentTarget.select()}
                  aria-label="Direct Admin Panel Login Link"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                />
                <div className="flex flex-wrap gap-2">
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
                        // Ignore clipboard errors
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedAdminLink ? 'Copied Admin Link!' : 'Copy Admin Link'}
                  </button>
                  <a
                    href={resolvedAdminLoginUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Launch Login Page
                  </a>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `${settings.companyName} Admin Panel Login Link: ${resolvedAdminLoginUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Share Link
                  </a>
                </div>
              </div>
            </form>

            {/* QR-Based Mobile App Download & Direct APK Link Center */}
            <div className="lg:col-span-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      QR App Download & Direct APK File Link
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Share a direct Android APK download link or scannable QR code for all staff.
                    </p>
                  </div>
                </div>
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setQrTarget('install')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      qrTarget === 'install'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    App QR
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrTarget('apk')}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      qrTarget === 'apk'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    APK QR
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-center gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
                <div className="bg-white p-2 rounded-lg border border-slate-200 shrink-0">
                  {qrPreviewUrl ? (
                    <img
                      src={qrPreviewUrl}
                      alt="Employee App & APK Download QR"
                      className="w-36 h-36"
                    />
                  ) : (
                    <div className="w-36 h-36 flex items-center justify-center text-xs text-slate-400">
                      Loading QR...
                    </div>
                  )}
                </div>

                <div className="flex-1 space-y-2.5 w-full">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      App Portal URL (for QR Link)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={appUrlInput}
                        onChange={(e) => setAppUrlInput(e.target.value)}
                        placeholder={resolvedInstallUrl.replace('/?install=1', '')}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onSaveSettings({ appDownloadUrl: appUrlInput.trim() })
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                      >
                        Save URL
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Hosted Android APK File URL (Optional `.apk`, GitHub Release, or Google Drive link)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="url"
                        value={apkUrlInput}
                        onChange={(e) => {
                          setApkUrlInput(e.target.value);
                          setApkSaveStatus('');
                        }}
                        placeholder="https://.../securise-services.apk"
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const raw = apkUrlInput.trim();
                          const normalized = raw
                            ? normalizeDirectApkUrl(raw) || raw
                            : '';
                          setApkUrlInput(normalized);
                          await onSaveSettings({ apkDownloadUrl: normalized });
                          setApkSaveStatus(
                            normalized
                              ? 'Direct APK file URL saved.'
                              : 'APK URL cleared — using built-in /?apk=1 Android installer link.'
                          );
                        }}
                        className="rounded-lg bg-slate-900 dark:bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 shrink-0"
                      >
                        Save APK
                      </button>
                    </div>
                  </div>
                  {apkSaveStatus && (
                    <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                      {apkSaveStatus}
                    </p>
                  )}
                  <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
                    QR Target: {activeQrTargetUrl}
                  </p>
                </div>
              </div>

              {/* Direct APK File Download Link Box */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-700 dark:text-slate-200">
                    <Smartphone className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                    Direct APK Download Link{' '}
                    {apkLinks.isDirectBinaryUrl ? '(Direct .apk File)' : '(Android Installer Link)'}
                  </span>
                  <a
                    href="https://www.pwabuilder.com/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    Free APK Builder
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
                <input
                  type="text"
                  readOnly
                  value={apkLinks.effectiveUrl}
                  onClick={(e) => e.currentTarget.select()}
                  aria-label="Direct APK Download URL"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-slate-200"
                />
                <div className="flex flex-wrap gap-2">
                  {apkLinks.isDirectBinaryUrl ? (
                    <a
                      href={apkLinks.directFileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      download="SECURISE-SERVICES.apk"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download APK
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowApkGuideModal(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download APK
                    </button>
                  )}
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
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedApkLink ? 'Copied APK Link!' : 'Copy APK Link'}
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(
                      `Download ${settings.companyName} Android App / APK: ${apkLinks.effectiveUrl}`
                    )}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-300"
                  >
                    <Send className="w-3.5 h-3.5" />
                    Share APK Link
                  </a>
                </div>
                {!apkLinks.isDirectBinaryUrl && (
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    Need a standalone <code>.apk</code> file? Paste your portal URL into PWABuilder.com (free) to package the signed Android APK, upload it to GitHub Releases or Google Drive, and paste its link above. Until then, the direct link above opens the 1-tap Android installer automatically.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <a
                  href={qrPreviewUrl || '#'}
                  download={
                    qrTarget === 'apk'
                      ? 'securise-apk-download-qr.png'
                      : 'securise-employee-app-qr.png'
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download QR PNG
                </a>
                <button
                  type="button"
                  onClick={() =>
                    exportNewEmployeeAppQrPdf({
                      installUrl: activeQrTargetUrl,
                      logoUrl:
                        settings.mobileLogoUrl ||
                        settings.webLogoUrl ||
                        COMPANY_DEFAULT.defaultLogo,
                      companyName: settings.companyName,
                      companyEmail: settings.contactEmail,
                      companyPhone: settings.contactPhone,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <FileText className="w-3.5 h-3.5" />
                  Download App QR PDF Poster
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(activeQrTargetUrl);
                      setCopiedQrLink(true);
                      setTimeout(() => setCopiedQrLink(false), 2500);
                    } catch {
                      // Ignore
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedQrLink ? 'Copied!' : 'Copy QR URL'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQrScanStatus('');
                    setShowQrScanTest(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  <ScanLine className="w-3.5 h-3.5 text-red-400" />
                  Scan App QR
                </button>
              </div>
              {qrScanStatus && (
                <p className="text-xs font-medium text-blue-700 dark:text-blue-300">
                  {qrScanStatus}
                </p>
              )}
            </div>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Dashboard & Web Portal Logo (Add / Remove)
              </h3>
              <div className="flex items-center gap-4">
                <div className="bg-white rounded-xl p-1.5 border border-slate-200 shrink-0">
                  <img
                    src={settings.webLogoUrl || COMPANY_DEFAULT.defaultLogo}
                    alt="Web Logo"
                    className="w-16 h-14 object-contain"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 py-2 text-xs font-medium text-white cursor-pointer hover:bg-slate-800">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Upload Web Logo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleLogoUpload('webLogoUrl', e)}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveSettings({
                        webLogoUrl: COMPANY_DEFAULT.defaultLogo,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Use SECURISE Official
                  </button>
                  {settings.webLogoUrl && (
                    <button
                      type="button"
                      onClick={() => onSaveSettings({ webLogoUrl: '' })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Mobile App Icon & Launcher Logo (Add / Remove)
              </h3>
              <div className="flex items-center gap-4">
                <div className="bg-white rounded-2xl p-1.5 border border-slate-200 shadow-sm shrink-0">
                  <img
                    src={settings.mobileLogoUrl || '/pwa-192x192.png'}
                    alt="Mobile App Icon"
                    className="w-16 h-16 object-contain rounded-xl"
                    referrerPolicy="no-referrer"
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 py-2 text-xs font-medium text-white cursor-pointer hover:bg-slate-800">
                    <ImagePlus className="w-3.5 h-3.5" />
                    Upload Mobile Logo
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleLogoUpload('mobileLogoUrl', e)}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveSettings({
                        mobileLogoUrl: COMPANY_DEFAULT.defaultLogo,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Use SECURISE App Icon
                  </button>
                  {settings.mobileLogoUrl && (
                    <button
                      type="button"
                      onClick={() => onSaveSettings({ mobileLogoUrl: '' })}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Site Geofence Auto-Logout Policy */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Site Geofence Auto-Logout & Automatic Re-Sign-In Policy
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Automatically logs out & checks out employees if they exit their assigned branch radius, and signs them back in automatically upon re-entering.
                  </p>
                </div>
              </div>
              {onSimulateExitRadius && (
                <button
                  type="button"
                  onClick={onSimulateExitRadius}
                  className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3.5 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/70 whitespace-nowrap"
                >
                  Simulate Out-of-Radius Auto-Logout
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5">
              <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.geofenceAutoLogoutEnabled !== false}
                  onChange={(e) =>
                    onSaveSettings({ geofenceAutoLogoutEnabled: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>
                  Enable automatic logout on site exit & automatic sign-in on site re-entry
                </span>
              </label>

              <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(settings.strictGeofencePunch)}
                  onChange={(e) =>
                    onSaveSettings({ strictGeofencePunch: e.target.checked })
                  }
                  className="rounded border-slate-300 text-blue-600"
                />
                <span>
                  Strictly require employees to be inside branch geofence radius for Punch In & Punch Out
                </span>
              </label>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Enforced Roles:
              </div>
              <div className="flex flex-wrap gap-4">
                {(
                  [
                    { value: 'employee', label: 'Employee' },
                    { value: 'guard', label: 'Security Guard' },
                    { value: 'supervisor', label: 'Site Supervisor' },
                    { value: 'branch_manager', label: 'Branch Manager' },
                  ] as { value: UserRole; label: string }[]
                ).map((r) => {
                  const activeRoles: UserRole[] = settings.geofenceAutoLogoutRoles ?? [
                    'employee',
                    'guard',
                    'supervisor',
                  ];
                  const checked = activeRoles.includes(r.value);
                  return (
                    <label
                      key={r.value}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? activeRoles.filter((x) => x !== r.value)
                            : [...activeRoles, r.value];
                          onSaveSettings({ geofenceAutoLogoutRoles: next });
                        }}
                        className="rounded border-slate-300 text-blue-600"
                      />
                      <span>{r.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Safety Protocols Publisher & Privacy Compliance */}
          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!protoTitle.trim() || !protoSummary.trim()) return;
                await onPublishProtocol({
                  id: createRecordId('proto'),
                  title: protoTitle.trim(),
                  category: protoCategory,
                  audience: protoAudience,
                  summary: protoSummary.trim(),
                  updatedAt: new Date().toISOString().slice(0, 10),
                });
                setProtoTitle('');
                setProtoSummary('');
              }}
              className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <BellRing className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Publish Safety Protocol & Notify All
                </h3>
              </div>
              <input
                type="text"
                required
                value={protoTitle}
                onChange={(e) => setProtoTitle(e.target.value)}
                placeholder="Protocol Title (e.g. Night Gate Lockdown Standard)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={protoCategory}
                  onChange={(e) => setProtoCategory(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="Perimeter & Fire Safety">Perimeter & Fire Safety</option>
                  <option value="Visitor & Access Control">Visitor & Access Control</option>
                  <option value="Data & Privacy Compliance">Data & Privacy Compliance</option>
                  <option value="Emergency Evacuation">Emergency Evacuation</option>
                </select>
                <select
                  value={protoAudience}
                  onChange={(e) =>
                    setProtoAudience(e.target.value as SafetyProtocol['audience'])
                  }
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="all">Employees & Clients</option>
                  <option value="employees">Employees Only</option>
                  <option value="clients">Clients Only</option>
                </select>
              </div>
              <textarea
                rows={3}
                required
                value={protoSummary}
                onChange={(e) => setProtoSummary(e.target.value)}
                placeholder="Detailed safety guideline or SOP instruction..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Publish & Send Real-Time Update Alert
              </button>
            </form>

            <div className="lg:col-span-7 space-y-5">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-3">
                  Active Protocols ({settings.protocols.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {settings.protocols.map((p) => (
                    <div
                      key={p.id}
                      className="py-3 flex items-start justify-between gap-3 text-xs"
                    >
                      <div>
                        <div className="font-semibold text-slate-900 dark:text-white">
                          {p.title}
                        </div>
                        <div className="text-slate-500">
                          {p.category} · Audience: {p.audience} · {p.updatedAt}
                        </div>
                        <p className="text-slate-600 dark:text-slate-300 mt-1">
                          {p.summary}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRemoveProtocol(p.id)}
                        className="text-red-500 hover:underline shrink-0"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
                <div className="flex items-center gap-2 mb-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Client Data Privacy & Compliance Standards
                  </h3>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  SECURISE SERVICES isolates sensitive employee banking/tax PII in dedicated owner-only subcollections, enforces zero-trust server-validated Firestore security rules with verified email tokens, restricts client accounts strictly to authorized view-only or view-and-download permissions, and restricts system setup changes and access control exclusively to Super Admin inside the Admin Panel.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {showQrScanTest && (
        <CameraCaptureModal
          mode="qr"
          title="Scan Employee App Download QR"
          expectedQrHint="Point camera at any SECURISE App Download QR to verify or open the install page"
          onClose={() => setShowQrScanTest(false)}
          onCapture={(res) => {
            setShowQrScanTest(false);
            const raw = (res.qrValue || '').trim();
            if (!raw) return;
            try {
              const parsed = new URL(raw, window.location.origin);
              if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                window.location.assign(parsed.toString());
              } else {
                setQrScanStatus('Scanned QR code does not contain a valid web URL.');
              }
            } catch {
              setQrScanStatus(`Scanned QR payload: ${raw}`);
            }
          }}
        />
      )}

      {showApkGuideModal && (
        <AndroidApkInstallModal
          apkDownloadUrl={apkUrlInput || settings.apkDownloadUrl}
          appDownloadUrl={appUrlInput || settings.appDownloadUrl}
          companyName={settings.companyName}
          logoUrl={settings.mobileLogoUrl || settings.webLogoUrl}
          onClose={() => setShowApkGuideModal(false)}
        />
      )}
    </div>
  );
};
