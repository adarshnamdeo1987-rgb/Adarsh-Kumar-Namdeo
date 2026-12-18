import React, { useMemo, useState } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  MapPin,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  Branch,
  StaffDirectoryEntry,
  UserAccount,
} from '../types/hrms';
import {
  AttendanceStatusCode,
  exportBranchAttendanceRegisterPdf,
  formatMinutesAsHm,
  getBranchAssignedEmployees,
  getPaidHolidayForDate,
  getPaidHolidaysForYear,
  resolveAttendanceCodeForDay,
} from '../utils/helpers';

export interface AttendanceCalendarViewProps {
  currentUser: UserAccount;
  branches: Branch[];
  staff?: StaffDirectoryEntry[];
  usersList?: UserAccount[];
  attendance: AttendanceRecord[];
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyLogoUrl?: string;
  initialBranchId?: string;
  initialDate?: string;
  isModal?: boolean;
  onClose?: () => void;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function getCodeBadgeClass(code: AttendanceStatusCode): string {
  switch (code) {
    case 'P':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800';
    case 'A':
      return 'bg-red-100 text-red-800 border-red-200 dark:bg-red-950/70 dark:text-red-300 dark:border-red-800';
    case 'L':
      return 'bg-amber-100 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800';
    case 'H':
      return 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-950/70 dark:text-orange-300 dark:border-orange-800';
    case 'PH':
      return 'bg-indigo-100 text-indigo-800 border-indigo-200 dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-800';
    default:
      return 'bg-slate-100 text-slate-400 border-slate-200 dark:bg-slate-800 dark:text-slate-500 dark:border-slate-700';
  }
}

function getDayCellSurfaceClass(code: AttendanceStatusCode, isSelected: boolean): string {
  const base = isSelected
    ? 'ring-2 ring-blue-600 dark:ring-blue-400 ring-offset-1 dark:ring-offset-slate-900'
    : 'hover:border-slate-300 dark:hover:border-slate-600';
  if (code === 'PH') {
    return `${base} bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800/70`;
  }
  if (code === 'A') {
    return `${base} bg-red-50/40 dark:bg-red-950/15 border-slate-200 dark:border-slate-800`;
  }
  return `${base} bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800`;
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function formatReadableDate(dateStr: string): string {
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function formatShortHolidayDate(dateStr: string): string {
  const dt = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return dt.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export const AttendanceCalendarView: React.FC<AttendanceCalendarViewProps> = ({
  currentUser,
  branches,
  staff = [],
  usersList = [],
  attendance,
  companyName,
  companyEmail,
  companyPhone,
  companyLogoUrl,
  initialBranchId,
  initialDate,
  isModal = false,
  onClose,
}) => {
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const startDateObj = useMemo(() => {
    const candidate = initialDate && /^\d{4}-\d{2}-\d{2}/.test(initialDate) ? initialDate.slice(0, 10) : todayStr;
    const d = new Date(`${candidate}T00:00:00`);
    return Number.isNaN(d.getTime()) ? new Date() : d;
  }, [initialDate, todayStr]);

  const canViewBranch =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor';
  const canDownloadReport =
    currentUser.role !== 'client' ||
    currentUser.permissions.includes('view_and_download');

  const [scope, setScope] = useState<'my' | 'branch'>(
    canViewBranch && initialBranchId && initialBranchId !== 'all' ? 'branch' : 'my'
  );
  const [selectedBranchId, setSelectedBranchId] = useState<string>(() => {
    if (initialBranchId && initialBranchId !== 'all') return initialBranchId;
    return currentUser.primaryBranchId || '';
  });
  const [viewYear, setViewYear] = useState(startDateObj.getFullYear());
  const [viewMonth, setViewMonth] = useState(startDateObj.getMonth()); // 0-indexed
  const [selectedDate, setSelectedDate] = useState(
    initialDate && /^\d{4}-\d{2}-\d{2}/.test(initialDate)
      ? initialDate.slice(0, 10)
      : todayStr
  );
  const [downloadingType, setDownloadingType] = useState<'day' | 'month' | null>(null);

  const currentYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const years: number[] = [];
    for (let y = currentYear - 3; y <= currentYear + 5; y += 1) {
      years.push(y);
    }
    return years;
  }, [currentYear]);

  const branchMap = useMemo(
    () => new Map(branches.map((b) => [b.id, b])),
    [branches]
  );

  const selectedBranch = useMemo(
    () => (selectedBranchId ? branchMap.get(selectedBranchId) || null : null),
    [branchMap, selectedBranchId]
  );

  const monthStartStr = `${viewYear}-${pad2(viewMonth + 1)}-01`;
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const monthEndStr = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(daysInMonth)}`;
  const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();

  const monthDates = useMemo(() => {
    const list: string[] = [];
    for (let day = 1; day <= daysInMonth; day += 1) {
      list.push(`${viewYear}-${pad2(viewMonth + 1)}-${pad2(day)}`);
    }
    return list;
  }, [viewYear, viewMonth, daysInMonth]);

  const yearHolidays = useMemo(
    () => getPaidHolidaysForYear(viewYear),
    [viewYear]
  );

  // Best record lookup per `${uid}|${dateStr}`
  const myRecordByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendance) {
      if (r.uid !== currentUser.uid) continue;
      const prev = map.get(r.dateStr);
      if (!prev) {
        map.set(r.dateStr, r);
        continue;
      }
      const prevScore = prev.status === 'absent' ? 0 : prev.checkOutTime ? 2 : 1;
      const currScore = r.status === 'absent' ? 0 : r.checkOutTime ? 2 : 1;
      if (currScore >= prevScore) map.set(r.dateStr, r);
    }
    return map;
  }, [attendance, currentUser.uid]);

  const branchRecordLookup = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    if (!selectedBranchId) return map;
    for (const r of attendance) {
      if (r.branchId !== selectedBranchId) continue;
      const key = `${r.uid}|${r.dateStr}`;
      const prev = map.get(key);
      if (!prev) {
        map.set(key, r);
        continue;
      }
      const prevScore = prev.status === 'absent' ? 0 : prev.checkOutTime ? 2 : 1;
      const currScore = r.status === 'absent' ? 0 : r.checkOutTime ? 2 : 1;
      if (currScore >= prevScore) map.set(key, r);
    }
    return map;
  }, [attendance, selectedBranchId]);

  const branchEmployees = useMemo(() => {
    if (!selectedBranchId) return [];
    return getBranchAssignedEmployees({
      branchId: selectedBranchId,
      staff,
      usersList,
      attendance,
      fromDate: monthStartStr,
      toDate: monthEndStr,
    });
  }, [selectedBranchId, staff, usersList, attendance, monthStartStr, monthEndStr]);

  // My Calendar monthly resolution
  const myMonthResolved = useMemo(() => {
    const map = new Map<string, ReturnType<typeof resolveAttendanceCodeForDay>>();
    for (const d of monthDates) {
      map.set(
        d,
        resolveAttendanceCodeForDay({
          dateStr: d,
          record: myRecordByDate.get(d) || null,
          assignedDutyHours: currentUser.assignedDutyHours || 8,
          todayStr,
        })
      );
    }
    return map;
  }, [monthDates, myRecordByDate, currentUser.assignedDutyHours, todayStr]);

  // Branch View per-day summary counts
  const branchDaySummaries = useMemo(() => {
    const map = new Map<
      string,
      { P: number; A: number; L: number; H: number; PH: number }
    >();
    if (!selectedBranchId || branchEmployees.length === 0) return map;
    for (const d of monthDates) {
      const counts = { P: 0, A: 0, L: 0, H: 0, PH: 0 };
      for (const emp of branchEmployees) {
        const res = resolveAttendanceCodeForDay({
          dateStr: d,
          record: branchRecordLookup.get(`${emp.uid}|${d}`) || null,
          assignedDutyHours: emp.assignedDutyHours,
          todayStr,
        });
        if (res.code !== '-') {
          counts[res.code] += 1;
        }
      }
      map.set(d, counts);
    }
    return map;
  }, [selectedBranchId, branchEmployees, monthDates, branchRecordLookup, todayStr]);

  // Header summary totals for current month
  const monthSummary = useMemo(() => {
    const totals = { P: 0, A: 0, L: 0, H: 0, PH: 0 };
    if (scope === 'my') {
      myMonthResolved.forEach((res) => {
        if (res.code !== '-') totals[res.code] += 1;
      });
    } else {
      branchDaySummaries.forEach((c) => {
        totals.P += c.P;
        totals.A += c.A;
        totals.L += c.L;
        totals.H += c.H;
        totals.PH += c.PH;
      });
    }
    return totals;
  }, [scope, myMonthResolved, branchDaySummaries]);

  const selectedDayHoliday = getPaidHolidayForDate(selectedDate);
  const selectedDayMyInfo = useMemo(
    () =>
      resolveAttendanceCodeForDay({
        dateStr: selectedDate,
        record: myRecordByDate.get(selectedDate) || null,
        assignedDutyHours: currentUser.assignedDutyHours || 8,
        todayStr,
      }),
    [selectedDate, myRecordByDate, currentUser.assignedDutyHours, todayStr]
  );

  const selectedDayBranchRows = useMemo(() => {
    if (!selectedBranchId) return [];
    const emps = getBranchAssignedEmployees({
      branchId: selectedBranchId,
      staff,
      usersList,
      attendance,
      fromDate: selectedDate,
      toDate: selectedDate,
    });
    return emps.map((emp) => ({
      emp,
      res: resolveAttendanceCodeForDay({
        dateStr: selectedDate,
        record: branchRecordLookup.get(`${emp.uid}|${selectedDate}`) || null,
        assignedDutyHours: emp.assignedDutyHours,
        todayStr,
      }),
    }));
  }, [selectedBranchId, staff, usersList, attendance, selectedDate, branchRecordLookup, todayStr]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    const now = new Date();
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
    setSelectedDate(todayStr);
  };

  const handleJumpHoliday = (dateStr: string) => {
    const dt = new Date(`${dateStr}T00:00:00`);
    if (Number.isNaN(dt.getTime())) return;
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
    setSelectedDate(dateStr);
  };

  const canDownloadBranchPdf = Boolean(selectedBranch && selectedDate);

  const handleExportDayPdf = async () => {
    if (!selectedBranch || !selectedDate) return;
    setDownloadingType('day');
    try {
      const emps = getBranchAssignedEmployees({
        branchId: selectedBranch.id,
        staff,
        usersList,
        attendance,
        fromDate: selectedDate,
        toDate: selectedDate,
      });
      await exportBranchAttendanceRegisterPdf({
        branch: selectedBranch,
        fromDate: selectedDate,
        toDate: selectedDate,
        employees: emps,
        records: attendance,
        companyName,
        email: companyEmail,
        phone: companyPhone,
        logoUrl: companyLogoUrl,
      });
    } finally {
      setDownloadingType(null);
    }
  };

  const handleExportMonthPdf = async () => {
    if (!selectedBranch) return;
    setDownloadingType('month');
    try {
      await exportBranchAttendanceRegisterPdf({
        branch: selectedBranch,
        fromDate: monthStartStr,
        toDate: monthEndStr,
        employees: branchEmployees,
        records: attendance,
        companyName,
        email: companyEmail,
        phone: companyPhone,
        logoUrl: companyLogoUrl,
      });
    } finally {
      setDownloadingType(null);
    }
  };

  return (
    <div
      className={
        isModal
          ? 'flex flex-col max-h-[90vh] w-full rounded-t-3xl sm:rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden'
          : 'rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden'
      }
    >
      {/* Header */}
      <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white truncate">
              Daily Attendance Calendar
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              P, A, L, H &amp; PH Paid Holidays for every year
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Attendance Calendar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
        {/* Controls Row: Scope toggle, Month/Year nav */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {canViewBranch ? (
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1 self-start">
              <button
                type="button"
                onClick={() => setScope('my')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                  scope === 'my'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                My Attendance
              </button>
              <button
                type="button"
                onClick={() => setScope('branch')}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors ${
                  scope === 'branch'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                Branch View
              </button>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>
                {branchMap.get(currentUser.primaryBranchId || '')?.name ||
                  'Assigned Branch'}
                {' · '}
                {currentUser.assignedDutyHours || 8}h Shift
              </span>
            </div>
          )}

          {/* Month & Year Controls */}
          <div className="flex items-center gap-1.5 self-start sm:self-auto flex-wrap">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous Month"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <div className="px-2.5 text-xs sm:text-sm font-bold text-slate-900 dark:text-white min-w-[92px] text-center">
              {MONTH_NAMES[viewMonth]}
            </div>
            <select
              aria-label="Select Calendar Year"
              value={viewYear}
              onChange={(e) => setViewYear(Number(e.target.value))}
              className="min-h-[38px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 text-xs font-semibold text-slate-900 dark:text-white tabular-nums"
            >
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next Month"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleJumpToday}
              className="min-h-[38px] px-2.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/60 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/60"
            >
              Today
            </button>
          </div>
        </div>

        {/* Branch Selector & Gated Attendance PDF Bar */}
        {(scope === 'branch' || canDownloadReport) && canViewBranch && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/50 p-3 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-1">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Select Branch for Attendance View &amp; PDF Download
                </label>
                <select
                  value={selectedBranchId}
                  onChange={(e) => setSelectedBranchId(e.target.value)}
                  className="w-full min-h-[40px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-medium text-slate-900 dark:text-white"
                >
                  <option value="">-- Select a Branch (Required for PDF) --</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>
              {canDownloadReport && (
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!canDownloadBranchPdf || downloadingType !== null}
                    onClick={handleExportDayPdf}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloadingType === 'day' ? 'Generating...' : 'Day PDF'}
                  </button>
                  <button
                    type="button"
                    disabled={!canDownloadBranchPdf || downloadingType !== null}
                    onClick={handleExportMonthPdf}
                    className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-emerald-600 px-3 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloadingType === 'month' ? 'Generating...' : 'Month PDF'}
                  </button>
                </div>
              )}
            </div>
            {!selectedBranch ? (
              <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                Select a specific Branch above to enable Attendance PDF download for all assigned employees (P, A, L, H, PH).
              </p>
            ) : (
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                Ready for <strong className="text-slate-900 dark:text-white">{selectedBranch.name}</strong> ·{' '}
                <span className="tabular-nums font-semibold">{branchEmployees.length}</span> assigned employees · Day PDF exports <span className="tabular-nums font-medium">{selectedDate}</span>, Month PDF exports full <span className="font-medium">{MONTH_NAMES[viewMonth]} {viewYear}</span> Muster Roll.
              </p>
            )}
          </div>
        )}

        {/* Code Legend + Monthly Summary */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { code: 'P', text: 'Present' },
              { code: 'A', text: 'Absent' },
              { code: 'L', text: 'Late' },
              { code: 'H', text: 'Half Day' },
              { code: 'PH', text: 'Paid Holiday' },
            ] as Array<{ code: Exclude<AttendanceStatusCode, '-'>; text: string }>
          ).map((item) => (
            <span
              key={item.code}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold ${getCodeBadgeClass(item.code)}`}
            >
              <span>{item.code}</span>
              <span className="font-medium opacity-85">{item.text}</span>
              <span className="tabular-nums font-bold pl-0.5">
                ({monthSummary[item.code]})
              </span>
            </span>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="grid grid-cols-7 bg-slate-100/90 dark:bg-slate-800/80 border-b border-slate-200 dark:border-slate-700">
            {WEEKDAY_LABELS.map((wd) => (
              <div
                key={wd}
                className={`py-2 text-center text-[11px] font-bold uppercase tracking-wide ${
                  wd === 'Sun'
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-px bg-slate-200/70 dark:bg-slate-800">
            {Array.from({ length: firstDayWeekday }).map((_, idx) => (
              <div
                key={`pad-${idx}`}
                className="min-h-[54px] sm:min-h-[64px] bg-slate-50/70 dark:bg-slate-950/40"
              />
            ))}

            {monthDates.map((dStr) => {
              const dayNum = Number(dStr.slice(8, 10));
              const isToday = dStr === todayStr;
              const isSelected = dStr === selectedDate;
              const holiday = getPaidHolidayForDate(dStr);
              const myRes = myMonthResolved.get(dStr);
              const branchCounts = branchDaySummaries.get(dStr);

              const cellCode: AttendanceStatusCode = holiday
                ? 'PH'
                : scope === 'my'
                ? myRes?.code || '-'
                : '-';

              return (
                <button
                  key={dStr}
                  type="button"
                  onClick={() => setSelectedDate(dStr)}
                  className={`min-h-[54px] sm:min-h-[64px] p-1 sm:p-1.5 flex flex-col items-center justify-between border text-center transition-colors relative ${getDayCellSurfaceClass(
                    cellCode,
                    isSelected
                  )}`}
                >
                  <span
                    className={`text-[11px] sm:text-xs font-bold leading-none tabular-nums ${
                      isToday
                        ? 'px-1.5 py-0.5 rounded-full bg-blue-600 text-white'
                        : 'text-slate-800 dark:text-slate-100'
                    }`}
                  >
                    {dayNum}
                  </span>

                  {scope === 'my' ? (
                    <span
                      className={`mt-1 inline-flex items-center justify-center min-w-[24px] px-1 py-0.5 rounded border text-[10px] font-bold leading-none ${getCodeBadgeClass(
                        myRes?.code || '-'
                      )}`}
                    >
                      {myRes?.code || '-'}
                    </span>
                  ) : holiday ? (
                    <span
                      className={`mt-1 inline-flex items-center justify-center min-w-[24px] px-1 py-0.5 rounded border text-[10px] font-bold leading-none ${getCodeBadgeClass(
                        'PH'
                      )}`}
                    >
                      PH
                    </span>
                  ) : !selectedBranch ? (
                    <span className="text-[10px] text-slate-400">-</span>
                  ) : branchCounts && dStr <= todayStr ? (
                    <div className="flex flex-wrap justify-center gap-0.5 text-[9px] font-bold leading-none tabular-nums">
                      {branchCounts.P + branchCounts.L > 0 && (
                        <span className="px-1 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                          P{branchCounts.P + branchCounts.L}
                        </span>
                      )}
                      {branchCounts.A > 0 && (
                        <span className="px-1 py-0.5 rounded bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">
                          A{branchCounts.A}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span className="text-[10px] text-slate-400">-</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Paid Holidays for Selected Year */}
        <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-900 bg-indigo-50/50 dark:bg-indigo-950/25 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-900 dark:text-indigo-200">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
            Paid Holidays (PH) — {viewYear} Calendar
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {yearHolidays.map((h) => (
              <button
                key={h.dateStr}
                type="button"
                onClick={() => handleJumpHoliday(h.dateStr)}
                className={`rounded-lg border px-2.5 py-2 text-left transition-colors ${
                  selectedDate === h.dateStr
                    ? 'border-indigo-500 bg-indigo-100 dark:bg-indigo-900/60'
                    : 'border-indigo-200/80 dark:border-indigo-800 bg-white dark:bg-slate-900 hover:bg-indigo-50 dark:hover:bg-indigo-950/60'
                }`}
              >
                <div className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                  {formatShortHolidayDate(h.dateStr)}
                </div>
                <div className="text-[11px] font-medium text-slate-700 dark:text-slate-200 truncate">
                  {h.name}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Selected Day Details Panel */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {formatReadableDate(selectedDate)}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {scope === 'my'
                  ? 'Your daily attendance status & punch timings'
                  : selectedBranch
                  ? `${selectedBranch.name} — All Assigned Employees (${selectedDayBranchRows.length})`
                  : 'Choose a branch above to inspect daily staff attendance'}
              </p>
            </div>
            {scope === 'my' && (
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold ${getCodeBadgeClass(
                  selectedDayMyInfo.code
                )}`}
              >
                {selectedDayMyInfo.code} · {selectedDayMyInfo.label}
              </span>
            )}
          </div>

          {selectedDayHoliday && (
            <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/50 px-3 py-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
              PH — Paid Holiday: {selectedDayHoliday.name} ({selectedDayHoliday.dateStr})
            </div>
          )}

          {scope === 'my' ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-2.5">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Punch In
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {selectedDayMyInfo.record?.checkInTime || '--:--'}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-2.5">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Punch Out
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {selectedDayMyInfo.record?.checkOutTime ||
                    (selectedDayMyInfo.record?.checkInTime &&
                    selectedDayMyInfo.record.status !== 'absent'
                      ? 'On Duty'
                      : '--:--')}
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-2.5">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Worked / Duty
                </p>
                <p className="text-sm font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {selectedDayMyInfo.record &&
                  typeof selectedDayMyInfo.record.workedMinutes === 'number'
                    ? formatMinutesAsHm(selectedDayMyInfo.record.workedMinutes)
                    : selectedDayMyInfo.workedHours !== null
                    ? `${selectedDayMyInfo.workedHours.toFixed(1)}h`
                    : '-'}{' '}
                  <span className="text-[11px] font-medium text-slate-500">
                    / {selectedDayMyInfo.assignedDutyHours}h
                  </span>
                </p>
              </div>
              <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 p-2.5">
                <p className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                  Geofence
                </p>
                <p className="text-xs font-bold text-slate-900 dark:text-white mt-1 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  {selectedDayMyInfo.record
                    ? selectedDayMyInfo.record.withinGeofence
                      ? 'Verified'
                      : 'Outside'
                    : selectedDayMyInfo.code === 'PH'
                    ? 'Paid Off'
                    : '-'}
                </p>
              </div>
            </div>
          ) : !selectedBranch ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              Select a specific Branch above to view every assigned employee&apos;s attendance status for {selectedDate}.
            </div>
          ) : selectedDayBranchRows.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-300 dark:border-slate-700 p-4 text-center text-xs text-slate-500 dark:text-slate-400">
              No active employees are assigned to {selectedBranch.name} yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[280px] overflow-y-auto">
              {selectedDayBranchRows.map(({ emp, res }) => (
                <div
                  key={emp.uid}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 dark:text-white truncate">
                      {emp.name}{' '}
                      <span className="text-[11px] font-normal text-slate-500">
                        ({emp.empCode})
                      </span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                      In: {res.record?.checkInTime || '-'} · Out:{' '}
                      {res.record?.checkOutTime ||
                        (res.record?.checkInTime && res.record.status !== 'absent'
                          ? 'On Duty'
                          : '-')}{' '}
                      · Duty: {res.assignedDutyHours}h
                    </p>
                  </div>
                  <span
                    className={`shrink-0 inline-flex items-center justify-center min-w-[34px] px-2 py-1 rounded-lg border text-[11px] font-bold ${getCodeBadgeClass(
                      res.code
                    )}`}
                    title={res.label}
                  >
                    {res.code}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
