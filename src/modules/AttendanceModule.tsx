import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  QrCode,
  Fingerprint,
  Download,
  LogOut,
  Edit3,
  MapPin,
  Clock,
  Navigation,
  Play,
  ShieldCheck,
  RefreshCw,
  CalendarDays,
  Table2,
} from 'lucide-react';
import {
  AttendanceRecord,
  Branch,
  ShiftSchedule,
  StaffDirectoryEntry,
  UserAccount,
} from '../types/hrms';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { AttendanceCalendarView } from '../components/AttendanceCalendarView';
import {
  SelfieVerificationMeta,
  getStoredWebAuthnCredentialId,
  isWebAuthnSupported,
  registerWebAuthnCredential,
  verifyWebAuthnCredential,
} from '../utils/biometricVerification';
import {
  calculateShiftHoursFromTimes,
  calculateWorkedDutyStats,
  exportBranchAttendanceRegisterPdf,
  exportCsv,
  formatDurationHMS,
  formatMinutesAsHm,
  getBranchAssignedEmployees,
  getCurrentGpsPosition,
  haversineMeters,
} from '../utils/helpers';

interface AttendanceModuleProps {
  currentUser: UserAccount;
  branches: Branch[];
  staff: StaffDirectoryEntry[];
  usersList?: UserAccount[];
  shifts: ShiftSchedule[];
  attendance: AttendanceRecord[];
  strictGeofencePunch?: boolean;
  onToggleStrictGeofence?: (enabled: boolean) => Promise<void>;
  onAssignDutyHours: (staffUid: string, dutyHours: number) => Promise<void>;
  onRecordAttendance: (
    data: Omit<AttendanceRecord, 'id' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onCheckOut: (
    record: AttendanceRecord,
    gps: {
      lat: number;
      lng: number;
      withinGeofence: boolean;
      distanceMeters: number;
    }
  ) => Promise<void>;
  onPunchOutAndSignOut?: (
    record: AttendanceRecord,
    gps: {
      lat: number;
      lng: number;
      withinGeofence: boolean;
      distanceMeters: number;
    }
  ) => Promise<void>;
  onUpdateLiveLocation: (
    recordId: string,
    lat: number,
    lng: number
  ) => Promise<void>;
  onManualOverride: (
    recordId: string,
    status: AttendanceRecord['status'],
    checkInTime: string,
    checkOutTime: string,
    assignedDutyHours?: number
  ) => Promise<void>;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyLogoUrl?: string;
  quickAction?: 'selfie' | 'qr' | 'remote' | null;
  onClearQuickAction?: () => void;
}

function getElapsedSecondsSinceCheckIn(rec: AttendanceRecord, nowMs: number): number {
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

export const AttendanceModule: React.FC<AttendanceModuleProps> = ({
  currentUser,
  branches,
  staff,
  usersList = [],
  shifts,
  attendance,
  strictGeofencePunch = false,
  onToggleStrictGeofence,
  onAssignDutyHours,
  onRecordAttendance,
  onCheckOut,
  onPunchOutAndSignOut,
  onUpdateLiveLocation,
  onManualOverride,
  companyName,
  companyEmail,
  companyPhone,
  companyLogoUrl,
  quickAction,
  onClearQuickAction,
}) => {
  const canManualEdit =
    currentUser.role === 'admin' ||
    currentUser.role === 'branch_manager' ||
    currentUser.permissions.includes('manual_attendance');
  const canAssignDuty =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor';
  const canDownloadAll =
    currentUser.role !== 'client' ||
    currentUser.permissions.includes('view_and_download');

  const [activeBranchId, setActiveBranchId] = useState(
    currentUser.primaryBranchId || branches[0]?.id || ''
  );
  const [filterBranchId, setFilterBranchId] = useState('all');
  const [punchFilter, setPunchFilter] = useState<
    'all' | 'completed_inout' | 'active_in_only' | 'with_punch_in' | 'absent_only'
  >('all');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [viewMode, setViewMode] = useState<'register' | 'calendar'>('register');
  const [cameraMode, setCameraMode] = useState<'selfie' | 'qr' | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [punchError, setPunchError] = useState<string>('');
  const [punching, setPunching] = useState(false);
  const [bioBusy, setBioBusy] = useState(false);
  const [bioEnrolled, setBioEnrolled] = useState<boolean>(() =>
    Boolean(getStoredWebAuthnCredentialId(currentUser.uid))
  );
  const [lastVerificationBadge, setLastVerificationBadge] = useState<string>('');
  const webAuthnAvailable = isWebAuthnSupported();

  // Live Location Watch State
  const [livePos, setLivePos] = useState<{
    lat: number;
    lng: number;
    accuracy: number;
    updatedAt: string;
  } | null>(null);
  const [liveGpsErr, setLiveGpsErr] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastLivePushRef = useRef<number>(0);

  // Duty Hours Assignment Form State
  const [dutyTargetUid, setDutyTargetUid] = useState(staff[0]?.uid || '');
  const [dutyHoursInput, setDutyHoursInput] = useState('8');
  const [savingDutyHours, setSavingDutyHours] = useState(false);

  // Manual Override State
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(
    null
  );
  const [editStatus, setEditStatus] =
    useState<AttendanceRecord['status']>('present');
  const [editIn, setEditIn] = useState('09:00');
  const [editOut, setEditOut] = useState('17:00');
  const [editAssignedHours, setEditAssignedHours] = useState('8');

  // Manual Mark Absent/Present for any staff
  const [manualUid, setManualUid] = useState(staff[0]?.uid || '');
  const [manualStatus, setManualStatus] =
    useState<AttendanceRecord['status']>('present');
  const [manualDate, setManualDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [manualHours, setManualHours] = useState('8');

  useEffect(() => {
    if (!activeBranchId && (currentUser.primaryBranchId || branches[0]?.id)) {
      setActiveBranchId(currentUser.primaryBranchId || branches[0]?.id || '');
    }
  }, [activeBranchId, currentUser.primaryBranchId, branches]);

  useEffect(() => {
    if (!dutyTargetUid && staff[0]?.uid) setDutyTargetUid(staff[0].uid);
    if (!manualUid && staff[0]?.uid) setManualUid(staff[0].uid);
  }, [staff, dutyTargetUid, manualUid]);

  useEffect(() => {
    const selectedStaff = staff.find((s) => s.uid === dutyTargetUid);
    if (selectedStaff?.assignedDutyHours) {
      setDutyHoursInput(String(selectedStaff.assignedDutyHours));
    }
  }, [dutyTargetUid, staff]);

  const selectedBranch =
    branches.find((b) => b.id === activeBranchId) || branches[0];

  const todayStr = new Date().toISOString().slice(0, 10);

  const myStaffEntry = useMemo(
    () => staff.find((s) => s.uid === currentUser.uid),
    [staff, currentUser.uid]
  );

  const myTodayShift = useMemo(() => {
    const todayShifts = shifts.filter(
      (sh) => sh.assignedUid === currentUser.uid && sh.dateStr === todayStr
    );
    return (
      todayShifts.find((s) => s.status === 'active') ||
      todayShifts.find((s) => s.status === 'scheduled') ||
      todayShifts[0] ||
      null
    );
  }, [shifts, currentUser.uid, todayStr]);

  const resolvedDutyHours = useMemo(() => {
    if (myTodayShift?.dutyHours && myTodayShift.dutyHours > 0) {
      return myTodayShift.dutyHours;
    }
    if (myTodayShift) {
      return calculateShiftHoursFromTimes(
        myTodayShift.startTime,
        myTodayShift.endTime
      );
    }
    if (myStaffEntry?.assignedDutyHours && myStaffEntry.assignedDutyHours > 0) {
      return myStaffEntry.assignedDutyHours;
    }
    if (currentUser.assignedDutyHours && currentUser.assignedDutyHours > 0) {
      return currentUser.assignedDutyHours;
    }
    return 8;
  }, [myTodayShift, myStaffEntry, currentUser.assignedDutyHours]);

  // Active Open Shift (punched in, not yet punched out)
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

  // Live 1-second timer tick while punched in
  useEffect(() => {
    if (!activeOpenRecord) return;
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, [activeOpenRecord]);

  // Continuous Live GPS Watch for Punch-In / Punch-Out & Active Tracking
  useEffect(() => {
    if (currentUser.role === 'client') return;
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setLiveGpsErr('Browser geolocation unavailable; fallback anchor coordinates active.');
      return;
    }
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        setLiveGpsErr('');
        setLivePos({
          lat: nextLat,
          lng: nextLng,
          accuracy: Math.round(pos.coords.accuracy || 15),
          updatedAt: new Date().toISOString(),
        });
      },
      (err) => {
        setLiveGpsErr(
          err.code === 1
            ? 'Location permission denied. Enable GPS to verify geofence radius.'
            : 'Acquiring live GPS fix...'
        );
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 12000 }
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [currentUser.role]);

  // Auto-sync live location ping every 2 minutes while on active shift
  useEffect(() => {
    if (!activeOpenRecord || !livePos || !navigator.onLine) return;
    const elapsed = Date.now() - lastLivePushRef.current;
    if (elapsed >= 120000) {
      lastLivePushRef.current = Date.now();
      onUpdateLiveLocation(activeOpenRecord.id, livePos.lat, livePos.lng);
    }
  }, [activeOpenRecord, livePos, onUpdateLiveLocation]);

  const liveDistanceInfo = useMemo(() => {
    if (!selectedBranch || !livePos) return null;
    const dist = haversineMeters(
      selectedBranch.lat,
      selectedBranch.lng,
      livePos.lat,
      livePos.lng
    );
    return {
      distanceMeters: dist,
      withinGeofence: dist <= selectedBranch.radiusMeters,
    };
  }, [selectedBranch, livePos]);

  const handleRefreshLiveGps = async () => {
    const pos = await getCurrentGpsPosition();
    setLivePos({
      lat: pos.lat,
      lng: pos.lng,
      accuracy: pos.accuracy,
      updatedAt: new Date().toISOString(),
    });
    if (selectedBranch) {
      const dist = haversineMeters(
        selectedBranch.lat,
        selectedBranch.lng,
        pos.lat,
        pos.lng
      );
      setGpsStatus(
        `Live GPS synced: ${dist <= selectedBranch.radiusMeters ? 'Inside' : 'Outside'} ${selectedBranch.name} geofence (${dist}m / ${selectedBranch.radiusMeters}m max)`
      );
    }
  };

  useEffect(() => {
    if (!quickAction || currentUser.role === 'client') return;
    if (quickAction === 'selfie') {
      setCameraMode('selfie');
    } else if (quickAction === 'qr') {
      setCameraMode('qr');
    } else if (quickAction === 'remote') {
      handleRefreshLiveGps();
    }
    onClearQuickAction?.();
  }, [quickAction, currentUser.role]);

  const handlePunchIn = async (
    method: 'selfie' | 'qr' | 'biometric' | 'geofence',
    extra?: {
      imageUrl?: string;
      qrValue?: string;
      verification?: SelfieVerificationMeta;
    }
  ) => {
    if (!selectedBranch) return;
    setPunchError('');
    setPunching(true);
    try {
      let bioBadge = extra?.verification?.summary || '';

      if (method === 'biometric') {
        if (!webAuthnAvailable) {
          setPunchError(
            'WebAuthn biometric verification is not supported in this browser. Use Live Selfie Punch In instead.'
          );
          return;
        }
        setBioBusy(true);
        try {
          const enrolled = getStoredWebAuthnCredentialId(currentUser.uid);
          const bioRes = enrolled
            ? await verifyWebAuthnCredential({ uid: currentUser.uid })
            : await registerWebAuthnCredential({
                uid: currentUser.uid,
                name: currentUser.name,
                email: currentUser.email,
                companyName,
              });
          if (bioRes.mode === 'registered') {
            setBioEnrolled(true);
          }
          if (!bioRes.ok) {
            setPunchError(bioRes.message);
            return;
          }
          bioBadge =
            bioRes.mode === 'registered'
              ? 'WebAuthn Passkey Enrolled & Verified'
              : 'WebAuthn Biometric Verified';
        } finally {
          setBioBusy(false);
        }
      }

      const gps = await getCurrentGpsPosition();
      const distanceMeters = haversineMeters(
        selectedBranch.lat,
        selectedBranch.lng,
        gps.lat,
        gps.lng
      );
      const withinGeofence = distanceMeters <= selectedBranch.radiusMeters;
      const now = new Date();
      const timeStr = now.toTimeString().slice(0, 5);
      const nowIso = now.toISOString();

      setLivePos({
        lat: gps.lat,
        lng: gps.lng,
        accuracy: gps.accuracy,
        updatedAt: nowIso,
      });

      if (strictGeofencePunch && !withinGeofence) {
        const msg = `Geofence Locked: You are ${distanceMeters}m from ${selectedBranch.name} (allowed radius ${selectedBranch.radiusMeters}m). Move inside site radius to Punch In.`;
        setPunchError(msg);
        setGpsStatus(msg);
        return;
      }

      setLastVerificationBadge(bioBadge);
      setGpsStatus(
        `Punch-In Recorded: ${withinGeofence ? 'Inside' : 'Outside'} ${selectedBranch.name} geofence (${distanceMeters}m from anchor) · Target ${resolvedDutyHours}h duty${bioBadge ? ` · ${bioBadge}` : ''}`
      );

      await onRecordAttendance({
        uid: currentUser.uid,
        empName: currentUser.name,
        empCode: currentUser.empCode,
        branchId: selectedBranch.id,
        dateStr: nowIso.slice(0, 10),
        checkInTime: timeStr,
        checkOutTime: '',
        checkInIso: nowIso,
        method,
        status: 'in_duty',
        lat: gps.lat,
        lng: gps.lng,
        withinGeofence,
        distanceMeters,
        assignedDutyHours: resolvedDutyHours,
        lastLiveLat: gps.lat,
        lastLiveLng: gps.lng,
        lastLiveLocationAt: nowIso,
        selfieUrl: extra?.imageUrl || '',
        modifiedBy: '',
        deviceTimestamp: nowIso,
      });
    } finally {
      setPunching(false);
    }
  };

  const handlePunchOut = async (
    rec: AttendanceRecord,
    alsoSignOut = false
  ) => {
    const branch =
      branches.find((b) => b.id === rec.branchId) || selectedBranch || null;
    setPunchError('');
    setPunching(true);
    try {
      const gps = await getCurrentGpsPosition();
      const distanceMeters = branch
        ? haversineMeters(branch.lat, branch.lng, gps.lat, gps.lng)
        : 0;
      const withinGeofence = branch
        ? distanceMeters <= branch.radiusMeters
        : true;

      setLivePos({
        lat: gps.lat,
        lng: gps.lng,
        accuracy: gps.accuracy,
        updatedAt: new Date().toISOString(),
      });

      const payload = {
        lat: gps.lat,
        lng: gps.lng,
        withinGeofence,
        distanceMeters,
      };

      if (alsoSignOut && onPunchOutAndSignOut) {
        await onPunchOutAndSignOut(rec, payload);
      } else {
        await onCheckOut(rec, payload);
      }

      const branchLabel = branch ? branch.name : 'Assigned Site';
      setGpsStatus(
        `Punch-Out Recorded for the Day (${
          withinGeofence ? 'Inside' : 'Outside'
        } ${branchLabel} · ${distanceMeters}m). Hours & status evaluated automatically.`
      );
    } catch (err) {
      setPunchError(
        err instanceof Error
          ? err.message
          : 'Unable to record Punch Out. Please try again.'
      );
    } finally {
      setPunching(false);
    }
  };

  const handleManualCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = staff.find((s) => s.uid === manualUid);
    if (!target || !selectedBranch) return;
    const assignedHrs = Math.min(24, Math.max(1, Number(manualHours) || 8));
    const checkIn = manualStatus === 'absent' ? '' : '09:00';
    const checkOut =
      manualStatus === 'absent'
        ? ''
        : manualStatus === 'half_day'
        ? `${String((9 + Math.floor(assignedHrs / 2)) % 24).padStart(2, '0')}:00`
        : `${String((9 + Math.round(assignedHrs)) % 24).padStart(2, '0')}:00`;
    const stats =
      manualStatus === 'absent'
        ? { workedMinutes: 0, workedHours: 0 }
        : calculateWorkedDutyStats({
            checkInTime: checkIn,
            checkOutTime: checkOut,
            assignedDutyHours: assignedHrs,
          });

    await onRecordAttendance({
      uid: target.uid,
      empName: target.name,
      empCode: target.empCode,
      branchId: selectedBranch.id,
      dateStr: manualDate,
      checkInTime: checkIn,
      checkOutTime: checkOut,
      method: 'manual',
      status: manualStatus,
      withinGeofence: true,
      distanceMeters: 0,
      assignedDutyHours: assignedHrs,
      workedMinutes: stats.workedMinutes,
      workedHours: stats.workedHours,
      modifiedBy: `${currentUser.name} (${currentUser.empCode})`,
      deviceTimestamp: new Date().toISOString(),
    });
  };

  const punchFilterLabelMap: Record<typeof punchFilter, string> = {
    all: 'All Punch Records',
    completed_inout: 'Punch In & Punch Out Completed',
    active_in_only: 'Punch In Only (On Duty)',
    with_punch_in: 'All With Punch In',
    absent_only: 'Absent Only',
  };

  const filteredRecords = useMemo(() => {
    return attendance.filter((r) => {
      if (filterBranchId !== 'all' && r.branchId !== filterBranchId) return false;
      if (startDate && r.dateStr < startDate) return false;
      if (endDate && r.dateStr > endDate) return false;
      if (punchFilter === 'completed_inout') {
        return Boolean(r.checkInTime && r.checkOutTime);
      }
      if (punchFilter === 'active_in_only') {
        return Boolean(r.checkInTime && !r.checkOutTime && r.status !== 'absent');
      }
      if (punchFilter === 'with_punch_in') {
        return Boolean(r.checkInTime);
      }
      if (punchFilter === 'absent_only') {
        return r.status === 'absent';
      }
      return true;
    });
  }, [attendance, filterBranchId, startDate, endDate, punchFilter]);

  const myRecords = attendance.filter((r) => r.uid === currentUser.uid);
  const myPresentCount = myRecords.filter(
    (r) => r.status === 'present' || r.status === 'late'
  ).length;
  const myHalfDayCount = myRecords.filter(
    (r) => r.status === 'half_day'
  ).length;
  const myAbsentCount = myRecords.filter((r) => r.status === 'absent').length;

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  // Live Elapsed Duty Counter calculations
  const activeTargetHours = activeOpenRecord?.assignedDutyHours || resolvedDutyHours;
  const activeElapsedSec = activeOpenRecord
    ? getElapsedSecondsSinceCheckIn(activeOpenRecord, nowMs)
    : 0;
  const activeTargetSec = Math.round(activeTargetHours * 3600);
  const activeProgressPct = activeOpenRecord
    ? Math.min(100, Math.round((activeElapsedSec / Math.max(1, activeTargetSec)) * 100))
    : 0;
  const remainingSec = Math.max(0, activeTargetSec - activeElapsedSec);
  const fullDutyMet = activeOpenRecord ? activeElapsedSec >= activeTargetSec : false;
  const halfDutyMet = activeOpenRecord
    ? activeElapsedSec >= activeTargetSec * 0.5
    : false;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Punch In / Punch Out & Live Geofence Tracking
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Live GPS geofencing on Punch In & Punch Out, automatic duty hours counting against assigned shift hours, selfie/QR/biometric verification, and PDF/CSV exports.
          </p>
        </div>

        {/* Personal Present / Half Day / Absent Counter */}
        <div className="flex flex-wrap items-center gap-4 text-xs tabular-nums">
          <span>
            My Present:{' '}
            <strong className="text-emerald-600 dark:text-emerald-400">
              {myPresentCount}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Half Day:{' '}
            <strong className="text-amber-600 dark:text-amber-400">
              {myHalfDayCount}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Absent:{' '}
            <strong className="text-red-600 dark:text-red-400">
              {myAbsentCount}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Assigned Duty:{' '}
            <strong className="text-blue-600 dark:text-blue-400">
              {resolvedDutyHours} hrs
            </strong>
          </span>
        </div>
      </div>

      {/* LIVE PUNCH IN / PUNCH OUT + DUTY HOURS COUNTING CONSOLE */}
      {currentUser.role !== 'client' && (
        <div className="grid lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 7 cols: Punch In/Out & Live Duty Timer */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  <span>
                    {myTodayShift
                      ? `Today's Shift: ${myTodayShift.title} (${myTodayShift.startTime}–${myTodayShift.endTime})`
                      : 'Default Daily Duty Target'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <strong className="text-slate-900 dark:text-white tabular-nums">
                    {activeTargetHours} hrs Assigned
                  </strong>
                </div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1">
                  {activeOpenRecord
                    ? 'Active Duty Session — Hours Counting'
                    : 'Ready to Punch In'}
                </h3>
              </div>

              <div className="w-full sm:w-64">
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Duty Branch & Geofence Anchor
                </label>
                <select
                  value={selectedBranch?.id || ''}
                  onChange={(e) => setActiveBranchId(e.target.value)}
                  disabled={Boolean(activeOpenRecord)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-60"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.radiusMeters}m fence)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeOpenRecord ? (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Punched In at{' '}
                      <strong className="text-slate-900 dark:text-white tabular-nums">
                        {activeOpenRecord.checkInTime}
                      </strong>{' '}
                      via{' '}
                      <span className="uppercase font-medium">
                        {activeOpenRecord.method}
                      </span>
                    </div>
                    <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-slate-900 dark:text-white mt-1">
                      {formatDurationHMS(activeElapsedSec)}
                    </div>
                  </div>
                  <div className="text-right tabular-nums">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      Assigned Target: {activeTargetHours}h 00m
                    </div>
                    <div
                      className={`text-xs font-semibold mt-0.5 ${
                        fullDutyMet
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : halfDutyMet
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-blue-700 dark:text-blue-300'
                      }`}
                    >
                      {fullDutyMet
                        ? 'Target Met — Punch Out marks PRESENT'
                        : `${formatDurationHMS(remainingSec)} left for PRESENT`}
                    </div>
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="w-full h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      fullDutyMet
                        ? 'bg-emerald-600'
                        : halfDutyMet
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                    }`}
                    style={{ width: `${activeProgressPct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-300 tabular-nums">
                  <span>
                    Rule: &ge; {activeTargetHours}h = Present · &ge;{' '}
                    {(activeTargetHours / 2).toFixed(1)}h = Half Day · &lt;{' '}
                    {(activeTargetHours / 2).toFixed(1)}h = Absent
                  </span>
                  <span className="font-semibold">{activeProgressPct}%</span>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    disabled={punching}
                    onClick={() => handlePunchOut(activeOpenRecord, false)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-red-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <LogOut className="w-4 h-4" />
                    {punching ? 'Punching Out...' : 'Punch Out for the Day'}
                  </button>

                  {onPunchOutAndSignOut && (
                    <button
                      type="button"
                      disabled={punching}
                      onClick={() => handlePunchOut(activeOpenRecord, true)}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-800 border border-slate-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      <LogOut className="w-4 h-4 text-red-400" />
                      {punching ? 'Signing Out...' : 'Punch Out & Log Out'}
                    </button>
                  )}

                  {livePos && (
                    <button
                      type="button"
                      onClick={() => {
                        lastLivePushRef.current = Date.now();
                        onUpdateLiveLocation(
                          activeOpenRecord.id,
                          livePos.lat,
                          livePos.lng
                        );
                      }}
                      className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
                    >
                      <Navigation className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                      Ping Live Location
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 text-xs text-slate-600 dark:text-slate-300">
                  Attendance Auto-Rule: Completing{' '}
                  <strong className="text-slate-900 dark:text-white">
                    {resolvedDutyHours} hrs
                  </strong>{' '}
                  between Punch In and Punch Out automatically marks{' '}
                  <strong className="text-emerald-700 dark:text-emerald-400">
                    Present
                  </strong>
                  . Partial completion (&ge; {(resolvedDutyHours / 2).toFixed(1)}h) marks{' '}
                  <strong className="text-amber-600 dark:text-amber-400">
                    Half Day
                  </strong>
                  .
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    disabled={punching || !selectedBranch}
                    onClick={() => handlePunchIn('geofence')}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Play className="w-4 h-4" />
                    Punch In (Geofence GPS)
                  </button>
                  <button
                    type="button"
                    disabled={punching || !selectedBranch}
                    onClick={() => setCameraMode('selfie')}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4" />
                    Live Selfie Punch In
                  </button>
                  <button
                    type="button"
                    disabled={punching || !selectedBranch}
                    onClick={() => setCameraMode('qr')}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <QrCode className="w-4 h-4" />
                    Branch QR Punch In
                  </button>
                  <button
                    type="button"
                    disabled={punching || bioBusy || !selectedBranch}
                    onClick={() => handlePunchIn('biometric')}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Fingerprint className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    {bioBusy
                      ? 'Verifying Biometric...'
                      : bioEnrolled
                      ? 'Biometric Punch In (WebAuthn)'
                      : 'Setup & Biometric Punch In'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200/70 dark:border-blue-900/70 bg-blue-50/50 dark:bg-blue-950/30 px-3 py-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-slate-700 dark:text-slate-300">
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                    <span>
                      Live Selfie uses <strong>Face API / Liveness</strong>
                      {webAuthnAvailable
                        ? bioEnrolled
                          ? ' · WebAuthn Passkey Ready'
                          : ' · WebAuthn Available'
                        : ''}
                    </span>
                  </span>
                  {webAuthnAvailable && !bioEnrolled && (
                    <button
                      type="button"
                      disabled={bioBusy}
                      onClick={async () => {
                        setPunchError('');
                        setBioBusy(true);
                        try {
                          const res = await registerWebAuthnCredential({
                            uid: currentUser.uid,
                            name: currentUser.name,
                            email: currentUser.email,
                            companyName,
                          });
                          if (res.ok) {
                            setBioEnrolled(true);
                            setGpsStatus(res.message);
                          } else {
                            setPunchError(res.message);
                          }
                        } finally {
                          setBioBusy(false);
                        }
                      }}
                      className="font-semibold text-blue-700 dark:text-blue-300 hover:underline whitespace-nowrap"
                    >
                      Register Device Passkey
                    </button>
                  )}
                </div>
              </div>
            )}

            {lastVerificationBadge && !punchError && (
              <div className="inline-flex items-center gap-1.5 self-start rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                {lastVerificationBadge}
              </div>
            )}

            {punchError && (
              <div className="rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                {punchError}
              </div>
            )}

            {gpsStatus && !punchError && (
              <div className="flex items-center gap-2 text-xs text-blue-700 dark:text-blue-300">
                <MapPin className="w-4 h-4 shrink-0" />
                <span>{gpsStatus}</span>
              </div>
            )}
          </div>

          {/* Right 5 cols: Live GPS Location & Geofence Verification Monitor */}
          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Navigation className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Live Location & Geofence Tracker
                </h3>
              </div>
              <button
                type="button"
                onClick={handleRefreshLiveGps}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <RefreshCw className="w-3 h-3" />
                Sync GPS
              </button>
            </div>

            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Live Coordinates
                </span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                  {livePos ? `${livePos.lat}, ${livePos.lng}` : 'Waiting for GPS...'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Distance to {selectedBranch?.code || 'Site'}
                </span>
                <span className="tabular-nums font-semibold text-slate-900 dark:text-white">
                  {liveDistanceInfo
                    ? `${liveDistanceInfo.distanceMeters}m / ${selectedBranch?.radiusMeters || 150}m radius`
                    : '-'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                <span className="text-slate-500 dark:text-slate-400">
                  Geofence Status
                </span>
                <span
                  className={`font-semibold ${
                    liveDistanceInfo?.withinGeofence
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {liveDistanceInfo
                    ? liveDistanceInfo.withinGeofence
                      ? 'Inside Assigned Geofence'
                      : 'Outside Branch Radius'
                    : 'Detecting...'}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-slate-500 dark:text-slate-400">
                  Geofence Punch Mode
                </span>
                {onToggleStrictGeofence && currentUser.role === 'admin' ? (
                  <button
                    type="button"
                    onClick={() => onToggleStrictGeofence(!strictGeofencePunch)}
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold border ${
                      strictGeofencePunch
                        ? 'border-blue-500 bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-300'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    {strictGeofencePunch
                      ? 'Strict Geofence Required'
                      : 'Flag Outside-Zone'}
                  </button>
                ) : (
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {strictGeofencePunch
                      ? 'Strict Geofence Required'
                      : 'Log & Verify Geofence'}
                  </span>
                )}
              </div>
            </div>

            {livePos && (
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1">
                <span className="tabular-nums">
                  Accuracy: ±{livePos.accuracy}m · Updated{' '}
                  {new Date(livePos.updatedAt).toLocaleTimeString()}
                </span>
                <a
                  href={`https://maps.google.com/?q=${livePos.lat},${livePos.lng}`}
                  target="_blank"
                  rel="noreferrer"
                  className="text-blue-600 dark:text-blue-400 font-medium hover:underline"
                >
                  Open Pin
                </a>
              </div>
            )}

            {liveGpsErr && (
              <p className="text-[11px] text-amber-600 dark:text-amber-400">
                {liveGpsErr}
              </p>
            )}
          </div>
        </div>
      )}

      {/* ASSIGN DUTY HOURS PER EMPLOYEE (ADMIN / HR / BRANCH MANAGER / SUPERVISOR) */}
      {canAssignDuty && staff.length > 0 && (
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!dutyTargetUid) return;
            const hrs = Math.min(24, Math.max(1, Number(dutyHoursInput) || 8));
            setSavingDutyHours(true);
            try {
              await onAssignDutyHours(dutyTargetUid, hrs);
            } finally {
              setSavingDutyHours(false);
            }
          }}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-slate-900 dark:text-white">
                Assign Employee Duty Hours (Shift Target for Present Marking)
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Set required daily duty hours (e.g., 8 hrs, 9 hrs, 10 hrs, 12 hrs) per employee. Completion between Punch In & Punch Out marks Present.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {[6, 8, 9, 10, 12].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDutyHoursInput(String(preset))}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold tabular-nums border transition-colors ${
                    Number(dutyHoursInput) === preset
                      ? 'border-blue-600 bg-blue-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset}h
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-4 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Select Employee
              </label>
              <select
                value={dutyTargetUid}
                onChange={(e) => setDutyTargetUid(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {staff.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.name} ({s.empCode}) · Current: {s.assignedDutyHours || 8} hrs
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Duty Hours (1–24 hrs)
              </label>
              <input
                type="number"
                min={1}
                max={24}
                step="0.5"
                required
                value={dutyHoursInput}
                onChange={(e) => setDutyHoursInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs tabular-nums text-slate-900 dark:text-white"
              />
            </div>
            <button
              type="submit"
              disabled={savingDutyHours}
              className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
            >
              {savingDutyHours ? 'Saving...' : 'Assign Duty Hours'}
            </button>
          </div>
        </form>
      )}

      {/* Authorized Manual Attendance Entry */}
      {canManualEdit && branches.length > 0 && staff.length > 0 && (
        <form
          onSubmit={handleManualCreate}
          className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5"
        >
          <h3 className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
            Authorized Manual Attendance Entry
          </h3>
          <div className="grid sm:grid-cols-5 gap-3 items-end">
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Employee
              </label>
              <select
                value={manualUid}
                onChange={(e) => setManualUid(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {staff.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.name} ({s.empCode})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Date
              </label>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Status / Hrs
              </label>
              <div className="flex gap-1.5">
                <select
                  value={manualStatus}
                  onChange={(e) =>
                    setManualStatus(
                      e.target.value as AttendanceRecord['status']
                    )
                  }
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="present">Present</option>
                  <option value="half_day">Half Day</option>
                  <option value="late">Late</option>
                  <option value="absent">Absent</option>
                </select>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={manualHours}
                  onChange={(e) => setManualHours(e.target.value)}
                  title="Assigned Duty Hours"
                  className="w-14 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 transition-colors whitespace-nowrap"
            >
              Record Entry
            </button>
          </div>
        </form>
      )}

      {/* Custom Date Range Filter & Export Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 flex-1">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Branch Filter
              </label>
              <select
                value={filterBranchId}
                onChange={(e) => setFilterBranchId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Punch In / Punch Out Option
              </label>
              <select
                value={punchFilter}
                onChange={(e) =>
                  setPunchFilter(e.target.value as typeof punchFilter)
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Punch Logs</option>
                <option value="completed_inout">Punch In &amp; Out Completed</option>
                <option value="active_in_only">Punch In Only (On Duty)</option>
                <option value="with_punch_in">All With Punch In</option>
                <option value="absent_only">Absent Only</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                From Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                To Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
          </div>

          {canDownloadAll && (
            <div className="flex flex-col items-start xl:items-end gap-1.5 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('register')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      viewMode === 'register'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Table2 className="w-3.5 h-3.5" />
                    Register
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('calendar')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                      viewMode === 'calendar'
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <CalendarDays className="w-3.5 h-3.5" />
                    Calendar
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      `securise-attendance-${startDate}-to-${endDate}.csv`,
                      [
                        'Date',
                        'Emp ID',
                        'Name',
                        'Branch',
                        'Punch In',
                        'Punch Out',
                        'Assigned Hrs',
                        'Worked Hrs',
                        'Method',
                        'In GPS',
                        'Out GPS',
                        'Geofence',
                        'Status',
                      ],
                      filteredRecords.map((r) => [
                        r.dateStr,
                        r.empCode,
                        r.empName,
                        branchMap.get(r.branchId) || r.branchId,
                        r.checkInTime || '-',
                        r.checkOutTime || '-',
                        r.assignedDutyHours || 8,
                        typeof r.workedHours === 'number' ? r.workedHours : '-',
                        r.method,
                        r.lat && r.lng ? `${r.lat},${r.lng}` : '-',
                        r.checkOutLat && r.checkOutLng
                          ? `${r.checkOutLat},${r.checkOutLng}`
                          : '-',
                        r.withinGeofence ? 'Verified' : 'Outside',
                        r.status,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </button>
                <button
                  type="button"
                  disabled={
                    filterBranchId === 'all' ||
                    !startDate ||
                    !endDate ||
                    startDate > endDate
                  }
                  onClick={() => {
                    const branchObj = branches.find((b) => b.id === filterBranchId);
                    if (!branchObj || !startDate || !endDate || startDate > endDate) {
                      return;
                    }
                    const employees = getBranchAssignedEmployees({
                      branchId: branchObj.id,
                      staff,
                      usersList,
                      attendance,
                      fromDate: startDate,
                      toDate: endDate,
                    });
                    exportBranchAttendanceRegisterPdf({
                      branch: branchObj,
                      fromDate: startDate,
                      toDate: endDate,
                      employees,
                      records: attendance,
                      companyName,
                      email: companyEmail,
                      phone: companyPhone,
                      logoUrl: companyLogoUrl,
                    });
                  }}
                  title={
                    filterBranchId === 'all'
                      ? 'Select a specific Branch and Date(s) to download the Attendance PDF'
                      : 'Download Attendance Register PDF (P, A, L, H, PH)'
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Attendance PDF
                </button>
              </div>
              {(filterBranchId === 'all' ||
                !startDate ||
                !endDate ||
                startDate > endDate) && (
                <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  Select a specific Branch and Date range to download Attendance PDF (P, A, L, H, PH).
                </p>
              )}
            </div>
          )}
        </div>

        {/* Calendar Toggle View vs Attendance Register Table */}
        {viewMode === 'calendar' ? (
          <div className="mt-4">
            <AttendanceCalendarView
              currentUser={currentUser}
              branches={branches}
              staff={staff}
              usersList={usersList}
              attendance={attendance}
              companyName={companyName}
              companyEmail={companyEmail}
              companyPhone={companyPhone}
              companyLogoUrl={companyLogoUrl}
              initialBranchId={filterBranchId !== 'all' ? filterBranchId : undefined}
              initialDate={endDate}
            />
          </div>
        ) : (
        <div className="overflow-x-auto mt-4">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2.5 pr-4 font-medium">Employee</th>
                <th className="py-2.5 pr-4 font-medium">Branch</th>
                <th className="py-2.5 pr-4 font-medium">Date</th>
                <th className="py-2.5 pr-4 font-medium">Punch In / Out</th>
                <th className="py-2.5 pr-4 font-medium">Duty Hours</th>
                <th className="py-2.5 pr-4 font-medium">Live GPS & Geofence</th>
                <th className="py-2.5 pr-4 font-medium">Status</th>
                <th className="py-2.5 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {filteredRecords.map((rec) => {
                const assignedHrs = rec.assignedDutyHours || 8;
                const isActiveOpen = !rec.checkOutTime && rec.status !== 'absent';
                const liveElapsedMins = isActiveOpen
                  ? Math.floor(getElapsedSecondsSinceCheckIn(rec, nowMs) / 60)
                  : rec.workedMinutes;

                return (
                  <tr
                    key={rec.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        {rec.selfieUrl && (
                          <img
                            src={rec.selfieUrl}
                            alt={rec.empName}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            referrerPolicy="no-referrer"
                          />
                        )}
                        <div>
                          <div className="font-medium text-slate-900 dark:text-white">
                            {rec.empName}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {rec.empCode}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                      {branchMap.get(rec.branchId) || rec.branchId}
                    </td>
                    <td className="py-3 pr-4 tabular-nums text-slate-600 dark:text-slate-300">
                      {rec.dateStr}
                    </td>
                    <td className="py-3 pr-4 tabular-nums text-slate-700 dark:text-slate-200">
                      <div>
                        {rec.checkInTime || '-'} →{' '}
                        {rec.checkOutTime || 'On Duty'}
                      </div>
                      <div className="text-[11px] text-slate-400 uppercase">
                        {rec.method === 'geofence' ? 'Geofence GPS' : rec.method}
                      </div>
                    </td>
                    <td className="py-3 pr-4 tabular-nums">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {typeof liveElapsedMins === 'number'
                          ? formatMinutesAsHm(liveElapsedMins)
                          : '-'}{' '}
                        <span className="font-normal text-slate-500">
                          / {assignedHrs}h
                        </span>
                      </div>
                      {typeof rec.workedHours === 'number' && (
                        <div className="text-[11px] text-slate-500">
                          {rec.workedHours.toFixed(2)} hrs counted
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-[11px] tabular-nums">
                      <div>
                        <span
                          className={
                            rec.withinGeofence
                              ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                              : 'text-amber-700 dark:text-amber-400 font-medium'
                          }
                        >
                          In: {rec.withinGeofence ? 'Inside' : 'Out'} (
                          {rec.distanceMeters ?? 0}m)
                        </span>
                        {typeof rec.checkOutDistanceMeters === 'number' && (
                          <>
                            <span className="text-slate-400"> · </span>
                            <span
                              className={
                                rec.checkOutWithinGeofence
                                  ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                                  : 'text-amber-700 dark:text-amber-400 font-medium'
                              }
                            >
                              Out: {rec.checkOutWithinGeofence ? 'Inside' : 'Out'} (
                              {rec.checkOutDistanceMeters}m)
                            </span>
                          </>
                        )}
                      </div>
                      {(rec.lastLiveLat || rec.lat) && (
                        <div className="text-slate-400 font-mono">
                          GPS {(rec.lastLiveLat ?? rec.lat)?.toFixed(4)},{' '}
                          {(rec.lastLiveLng ?? rec.lng)?.toFixed(4)}
                        </div>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-semibold capitalize">
                      <span
                        className={
                          rec.status === 'absent'
                            ? 'text-red-600 dark:text-red-400'
                            : rec.status === 'half_day' || rec.status === 'late'
                            ? 'text-amber-600 dark:text-amber-400'
                            : rec.status === 'in_duty'
                            ? 'text-blue-600 dark:text-blue-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {rec.status === 'in_duty'
                          ? 'In Duty'
                          : rec.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 text-right space-x-2 whitespace-nowrap">
                      {rec.uid === currentUser.uid &&
                        !rec.checkOutTime &&
                        rec.status !== 'absent' && (
                          <button
                            type="button"
                            disabled={punching}
                            onClick={() => handlePunchOut(rec)}
                            className="inline-flex items-center gap-1 text-red-600 dark:text-red-400 font-semibold hover:underline"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            Punch Out
                          </button>
                        )}
                      {canManualEdit && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRecord(rec);
                            setEditStatus(rec.status);
                            setEditIn(rec.checkInTime || '09:00');
                            setEditOut(rec.checkOutTime || '17:00');
                            setEditAssignedHours(
                              String(rec.assignedDutyHours || 8)
                            );
                          }}
                          className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 font-medium hover:underline"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Override
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredRecords.length === 0 && (
            <p className="py-10 text-center text-xs text-slate-500">
              No attendance logs found in selected date range.
            </p>
          )}
        </div>
        )}
      </div>

      {/* Camera Modal */}
      {cameraMode && (
        <CameraCaptureModal
          mode={cameraMode}
          title={
            cameraMode === 'selfie'
              ? 'Live Selfie Face & WebAuthn Verification'
              : 'Branch QR Attendance Scan (Punch In)'
          }
          expectedQrHint={selectedBranch?.qrToken}
          currentUserUid={currentUser.uid}
          currentUserName={currentUser.name}
          currentUserEmail={currentUser.email}
          companyName={companyName}
          referencePhotoUrl={currentUser.avatarUrl}
          enableBiometricVerification={cameraMode === 'selfie'}
          onClose={() => {
            setCameraMode(null);
            setBioEnrolled(Boolean(getStoredWebAuthnCredentialId(currentUser.uid)));
          }}
          onCapture={async (res) => {
            const mode = cameraMode;
            setCameraMode(null);
            setBioEnrolled(Boolean(getStoredWebAuthnCredentialId(currentUser.uid)));
            await handlePunchIn(mode, res);
          }}
        />
      )}

      {/* Manual Override Modal */}
      {editingRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-xl space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              Manual Attendance Override · {editingRecord.empName}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Status
                </label>
                <select
                  value={editStatus}
                  onChange={(e) =>
                    setEditStatus(e.target.value as AttendanceRecord['status'])
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  <option value="present">Present</option>
                  <option value="half_day">Half Day</option>
                  <option value="late">Late</option>
                  <option value="in_duty">In Duty</option>
                  <option value="absent">Absent</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Assigned Duty Hrs
                </label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  step="0.5"
                  value={editAssignedHours}
                  onChange={(e) => setEditAssignedHours(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Punch In
                </label>
                <input
                  type="time"
                  value={editIn}
                  onChange={(e) => setEditIn(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Punch Out
                </label>
                <input
                  type="time"
                  value={editOut}
                  onChange={(e) => setEditOut(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const calc = calculateWorkedDutyStats({
                  checkInTime: editIn,
                  checkOutTime: editOut,
                  assignedDutyHours: Number(editAssignedHours) || 8,
                });
                setEditStatus(calc.status);
              }}
              className="w-full rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 py-1.5 text-xs font-medium text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950"
            >
              Auto-Calculate Status from Hours
            </button>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRecord(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await onManualOverride(
                    editingRecord.id,
                    editStatus,
                    editIn,
                    editOut,
                    Number(editAssignedHours) || 8
                  );
                  setEditingRecord(null);
                }}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Save Override
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
