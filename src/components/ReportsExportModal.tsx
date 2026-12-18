import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  Clock,
  Download,
  FileDown,
  FileSpreadsheet,
  MapPin,
  QrCode,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import {
  AttendanceRecord,
  Branch,
  CrmLead,
  GatePass,
  PatrolLog,
  SiteVisit,
  StaffDirectoryEntry,
  UserAccount,
} from '../types/hrms';
import {
  exportAllSiteVisitsPdf,
  exportBranchAttendanceRegisterPdf,
  exportCrmLeadsPdf,
  exportCsv,
  exportGatePassReportPdf,
  exportPatrolLogsPdf,
  fetchLocalApkManifest,
  formatApkFileSize,
  getBranchAssignedEmployees,
  getDatesInRange,
  getPaidHolidayForDate,
  LocalApkManifest,
  resolveAttendanceCodeForDay,
  resolveDirectApkLink,
} from '../utils/helpers';
import { AndroidApkInstallModal } from './PWABanner';

export type AttendancePunchFilter =
  | 'all'
  | 'completed_inout'
  | 'active_in_only'
  | 'with_punch_in'
  | 'absent_only';

interface ReportsExportModalProps {
  currentUser: UserAccount;
  branches: Branch[];
  staff?: StaffDirectoryEntry[];
  usersList?: UserAccount[];
  attendance: AttendanceRecord[];
  siteVisits: SiteVisit[];
  gatePasses: GatePass[];
  leads: CrmLead[];
  patrols: PatrolLog[];
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  companyLogoUrl?: string;
  appDownloadUrl?: string;
  apkDownloadUrl?: string;
  onClose: () => void;
}

function toIsoDateStr(val: unknown): string {
  if (!val) return '';
  if (typeof val === 'string') {
    if (/^\d{4}-\d{2}-\d{2}/.test(val)) return val.slice(0, 10);
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
  }
  if (
    typeof val === 'object' &&
    val !== null &&
    'seconds' in val &&
    typeof (val as { seconds: number }).seconds === 'number'
  ) {
    return new Date((val as { seconds: number }).seconds * 1000)
      .toISOString()
      .slice(0, 10);
  }
  return '';
}

function getGatePassDateStr(gp: GatePass): string {
  return (
    toIsoDateStr(gp.checkInTime) ||
    toIsoDateStr(gp.checkOutTime) ||
    toIsoDateStr(gp.whatsappSentAt) ||
    toIsoDateStr(gp.createdAt) ||
    toIsoDateStr(gp.updatedAt)
  );
}

export const ReportsExportModal: React.FC<ReportsExportModalProps> = ({
  currentUser,
  branches,
  staff = [],
  usersList = [],
  attendance,
  siteVisits,
  gatePasses,
  leads,
  patrols,
  companyName,
  companyEmail,
  companyPhone,
  companyLogoUrl,
  appDownloadUrl,
  apkDownloadUrl,
  onClose,
}) => {
  const isClient = currentUser.role === 'client';
  const canDownload =
    !isClient || currentUser.permissions.includes('view_and_download');

  const [showApkModal, setShowApkModal] = useState(false);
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

  const apkLinks = useMemo(
    () => resolveDirectApkLink(apkDownloadUrl || localApk?.downloadPath, appDownloadUrl),
    [apkDownloadUrl, localApk?.downloadPath, appDownloadUrl]
  );

  const [branchId, setBranchId] = useState('all');
  const [fromDate, setFromDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [toDate, setToDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const [punchFilter, setPunchFilter] =
    useState<AttendancePunchFilter>('all');
  const [gateTypeFilter, setGateTypeFilter] = useState<
    'all' | 'visitor' | 'vendor' | 'delivery'
  >('all');
  const [gateStatusFilter, setGateStatusFilter] = useState<
    'all' | GatePass['status']
  >('all');
  const [crmStageFilter, setCrmStageFilter] = useState<
    'all' | CrmLead['stage']
  >('all');

  const branchMap = useMemo(
    () => new Map(branches.map((b) => [b.id, b.name])),
    [branches]
  );

  const selectedBranch = useMemo(
    () =>
      branchId !== 'all'
        ? branches.find((b) => b.id === branchId) || null
        : null,
    [branches, branchId]
  );

  const selectedBranchLabel =
    branchId === 'all' ? 'All Branches' : branchMap.get(branchId) || branchId;

  const isDateRangeValid = Boolean(fromDate && toDate && fromDate <= toDate);
  const canDownloadAttendancePdf = Boolean(selectedBranch && isDateRangeValid);

  const selectedDates = useMemo(
    () => (isDateRangeValid ? getDatesInRange(fromDate, toDate) : []),
    [isDateRangeValid, fromDate, toDate]
  );

  const holidaysInRange = useMemo(
    () =>
      selectedDates
        .map((d) => getPaidHolidayForDate(d))
        .filter((h): h is NonNullable<typeof h> => h !== null),
    [selectedDates]
  );

  const branchAssignedEmployees = useMemo(() => {
    if (!selectedBranch || !isDateRangeValid) return [];
    return getBranchAssignedEmployees({
      branchId: selectedBranch.id,
      staff,
      usersList,
      attendance,
      fromDate,
      toDate,
    });
  }, [selectedBranch, isDateRangeValid, staff, usersList, attendance, fromDate, toDate]);

  const [packNotice, setPackNotice] = useState('');

  const filteredAttendance = useMemo(() => {
    return attendance.filter((r) => {
      if (branchId !== 'all' && r.branchId !== branchId) return false;
      if (fromDate && r.dateStr < fromDate) return false;
      if (toDate && r.dateStr > toDate) return false;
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
  }, [attendance, branchId, fromDate, toDate, punchFilter]);

  const filteredVisits = useMemo(() => {
    return siteVisits.filter((v) => {
      if (branchId !== 'all' && v.branchId !== branchId) return false;
      if (fromDate && v.visitDate && v.visitDate < fromDate) return false;
      if (toDate && v.visitDate && v.visitDate > toDate) return false;
      return true;
    });
  }, [siteVisits, branchId, fromDate, toDate]);

  const filteredGatePasses = useMemo(() => {
    return gatePasses.filter((gp) => {
      if (branchId !== 'all' && gp.branchId !== branchId) return false;
      if (gateTypeFilter !== 'all' && gp.passType !== gateTypeFilter) return false;
      if (gateStatusFilter !== 'all' && gp.status !== gateStatusFilter) {
        return false;
      }
      const d = getGatePassDateStr(gp);
      if (d) {
        if (fromDate && d < fromDate) return false;
        if (toDate && d > toDate) return false;
      }
      return true;
    });
  }, [gatePasses, branchId, gateTypeFilter, gateStatusFilter, fromDate, toDate]);

  const filteredLeads = useMemo(() => {
    return leads.filter((ld) => {
      if (branchId !== 'all' && ld.branchId !== branchId) return false;
      if (crmStageFilter !== 'all' && ld.stage !== crmStageFilter) return false;
      return true;
    });
  }, [leads, branchId, crmStageFilter]);

  const filteredPatrols = useMemo(() => {
    return patrols.filter((p) => {
      if (branchId !== 'all' && p.branchId !== branchId) return false;
      return true;
    });
  }, [patrols, branchId]);

  const handleDownloadAttendancePdf = async () => {
    if (!selectedBranch || !isDateRangeValid) {
      setPackNotice(
        'Select a specific Branch and valid Date range to download the Attendance Report PDF (P, A, L, H, PH).'
      );
      return;
    }
    setPackNotice('');
    await exportBranchAttendanceRegisterPdf({
      branch: selectedBranch,
      fromDate,
      toDate,
      employees: branchAssignedEmployees,
      records: attendance,
      companyName,
      email: companyEmail,
      phone: companyPhone,
      logoUrl: companyLogoUrl,
    });
  };

  const handleDownloadAttendanceCsv = () => {
    if (!selectedBranch || !isDateRangeValid) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const lookup = new Map<string, AttendanceRecord>();
    for (const r of attendance) {
      if (r.branchId !== selectedBranch.id) continue;
      const key = `${r.uid}|${r.dateStr}`;
      const prev = lookup.get(key);
      if (!prev) {
        lookup.set(key, r);
        continue;
      }
      const prevScore = prev.status === 'absent' ? 0 : prev.checkOutTime ? 2 : 1;
      const currScore = r.status === 'absent' ? 0 : r.checkOutTime ? 2 : 1;
      if (currScore >= prevScore) lookup.set(key, r);
    }
    const rows: Array<Array<string | number>> = [];
    for (const dateStr of selectedDates) {
      for (const emp of branchAssignedEmployees) {
        const rec = lookup.get(`${emp.uid}|${dateStr}`) || null;
        const res = resolveAttendanceCodeForDay({
          dateStr,
          record: rec,
          assignedDutyHours: emp.assignedDutyHours,
          todayStr,
        });
        rows.push([
          dateStr,
          emp.empCode,
          emp.name,
          selectedBranch.name,
          res.code,
          res.label,
          res.record?.checkInTime || '-',
          res.record?.checkOutTime ||
            (res.record?.checkInTime && res.record.status !== 'absent'
              ? 'On Duty'
              : '-'),
          res.assignedDutyHours,
          res.workedHours !== null ? res.workedHours : '-',
        ]);
      }
    }
    exportCsv(
      `securise-attendance-${selectedBranch.code}-${fromDate}-to-${toDate}.csv`,
      [
        'Date',
        'Emp ID',
        'Name',
        'Branch',
        'Code (P/A/L/H/PH)',
        'Status / Paid Holiday',
        'Punch In',
        'Punch Out',
        'Assigned Hrs',
        'Worked Hrs',
      ],
      rows
    );
  };

  const handleDownloadVisitsPdf = async () => {
    await exportAllSiteVisitsPdf(
      filteredVisits,
      branches,
      `${selectedBranchLabel} · ${fromDate} to ${toDate}`,
      companyName,
      companyEmail,
      companyPhone,
      companyLogoUrl
    );
  };

  const handleDownloadGatePdf = async () => {
    await exportGatePassReportPdf(
      filteredGatePasses,
      branches,
      `${selectedBranchLabel} · ${gateTypeFilter.toUpperCase()} · ${gateStatusFilter.toUpperCase()} · ${fromDate} to ${toDate}`,
      companyName,
      companyEmail,
      companyPhone,
      companyLogoUrl
    );
  };

  const handleDownloadCrmPdf = async () => {
    await exportCrmLeadsPdf(
      filteredLeads,
      branches,
      `${selectedBranchLabel} · Stage: ${crmStageFilter.replace('_', ' ').toUpperCase()}`,
      companyName,
      companyEmail,
      companyPhone,
      companyLogoUrl
    );
  };

  const handleDownloadPatrolPdf = async () => {
    await exportPatrolLogsPdf(
      filteredPatrols,
      branches,
      `${selectedBranchLabel}`,
      companyName,
      companyEmail,
      companyPhone,
      companyLogoUrl
    );
  };

  const handleDownloadAllPdfs = async () => {
    if (!isClient) {
      if (canDownloadAttendancePdf) {
        await handleDownloadAttendancePdf();
      } else {
        setPackNotice(
          'Attendance PDF was skipped because a specific Branch & Date range is required. Other reports are downloading now.'
        );
      }
    }
    await handleDownloadVisitsPdf();
    await handleDownloadGatePdf();
    if (!isClient) {
      await handleDownloadCrmPdf();
      await handleDownloadPatrolPdf();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-950/60 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
              <FileDown className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                All Reports PDF Download Center
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Export Attendance (Punch In &amp; Out), Site Visits, Gate Pass Entry/Exit, CRM &amp; Patrol reports in PDF.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Reports Center"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {!canDownload ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-4 text-xs text-amber-800 dark:text-amber-300">
              Report downloads are disabled for your current account permissions. Contact your administrator to enable View &amp; Report Download.
            </div>
          ) : (
            <>
              {/* Shared Filter Controls */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200">
                    <Calendar className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Shared Report Filters (Branch &amp; Date Range)
                  </span>
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => {
                        const t = new Date().toISOString().slice(0, 10);
                        setFromDate(t);
                        setToDate(t);
                        setPackNotice('');
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const base = fromDate ? new Date(`${fromDate}T00:00:00`) : new Date();
                        const y = Number.isNaN(base.getTime()) ? new Date().getFullYear() : base.getFullYear();
                        const m = Number.isNaN(base.getTime()) ? new Date().getMonth() : base.getMonth();
                        const last = new Date(y, m + 1, 0).getDate();
                        const mm = String(m + 1).padStart(2, '0');
                        setFromDate(`${y}-${mm}-01`);
                        setToDate(`${y}-${mm}-${String(last).padStart(2, '0')}`);
                        setPackNotice('');
                      }}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      Full Month
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadAllPdfs}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-90"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download All Reports (PDF Pack)
                    </button>
                  </div>
                </div>
                {packNotice && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                    {packNotice}
                  </div>
                )}

                <div className="grid sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Branch / Site
                    </label>
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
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
                      From Date
                    </label>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      To Date
                    </label>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>

              <div className="grid md:grid-cols-2 gap-4">
                {/* 1. ATTENDANCE REPORT (BRANCH + DATE GATED, P/A/L/H/PH) */}
                {!isClient && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between space-y-3">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            Attendance Register PDF (P, A, L, H, PH)
                          </h4>
                        </div>
                        <span className="rounded-md bg-blue-50 dark:bg-blue-950 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:text-blue-300 tabular-nums shrink-0">
                          {canDownloadAttendancePdf
                            ? `${branchAssignedEmployees.length} assigned`
                            : `${filteredAttendance.length} logs`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Downloads <strong>all employees assigned</strong> to the selected branch using codes: <strong>P</strong> Present, <strong>A</strong> Absent, <strong>L</strong> Late, <strong>H</strong> Half Day (duty hrs), <strong>PH</strong> Paid Holiday (26 Jan, 1 May, 15 Aug, 2 Oct).
                      </p>

                      {holidaysInRange.length > 0 && isDateRangeValid && (
                        <div className="rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/35 px-2.5 py-1.5 text-[11px] font-medium text-indigo-800 dark:text-indigo-200">
                          Paid Holidays (PH) in range:{' '}
                          {holidaysInRange
                            .map((h) => `${h.dateStr} (${h.name})`)
                            .join(' · ')}
                        </div>
                      )}

                      {!canDownloadAttendancePdf ? (
                        <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-[11px] font-medium text-amber-800 dark:text-amber-300">
                          Select a specific Branch and Date(s) above to download the Attendance Report PDF (P, A, L, H, PH).
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                            View Filter (On-Screen Summary)
                          </label>
                          <select
                            value={punchFilter}
                            onChange={(e) =>
                              setPunchFilter(e.target.value as AttendancePunchFilter)
                            }
                            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                          >
                            <option value="all">Full Assigned Register (P, A, L, H, PH)</option>
                            <option value="completed_inout">
                              Punch In &amp; Punch Out Completed
                            </option>
                            <option value="active_in_only">
                              Punch In Only (Active / Missing Punch Out)
                            </option>
                            <option value="with_punch_in">All With Punch In</option>
                            <option value="absent_only">Absent Only</option>
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={!canDownloadAttendancePdf}
                        onClick={handleDownloadAttendancePdf}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Attendance PDF
                      </button>
                      <button
                        type="button"
                        disabled={!canDownloadAttendancePdf}
                        onClick={handleDownloadAttendanceCsv}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        CSV
                      </button>
                    </div>
                  </div>
                )}

                {/* 2. GATE PASS ENTRY / EXIT REPORT WITH ALL DETAILS */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between space-y-3">
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <QrCode className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          Gate Pass Entry / Exit Report
                        </h4>
                      </div>
                      <span className="rounded-md bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 tabular-nums">
                        {filteredGatePasses.length} passes
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Complete visitor, vendor &amp; delivery log: pass code, vehicle, purpose, concern person, approver, Check-In/Out times, staff &amp; stay duration.
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={gateTypeFilter}
                        onChange={(e) =>
                          setGateTypeFilter(
                            e.target.value as 'all' | 'visitor' | 'vendor' | 'delivery'
                          )
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="all">All Types</option>
                        <option value="visitor">Visitor</option>
                        <option value="vendor">Vendor</option>
                        <option value="delivery">Delivery</option>
                      </select>
                      <select
                        value={gateStatusFilter}
                        onChange={(e) =>
                          setGateStatusFilter(
                            e.target.value as 'all' | GatePass['status']
                          )
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="all">All Statuses</option>
                        <option value="approved">Approved</option>
                        <option value="checked_in">Checked In (Inside)</option>
                        <option value="checked_out">Checked Out (Exited)</option>
                        <option value="pending">Pending Approval</option>
                        <option value="declined">Declined / Cancelled</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDownloadGatePdf}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Gate Pass PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportCsv(
                          `securise-gate-pass-entry-exit-${fromDate}-to-${toDate}.csv`,
                          [
                            'Pass Code',
                            'Type',
                            'Branch',
                            'Visitor / Vendor',
                            'Company',
                            'Visitor Mobile',
                            'Vehicle No.',
                            'Purpose',
                            'Concern Person',
                            'Concern Mobile',
                            'WhatsApp Sent',
                            'Approved By',
                            'Check-In Time',
                            'Check-In By',
                            'Check-Out Time',
                            'Check-Out By',
                            'Status',
                            'Decline Reason',
                          ],
                          filteredGatePasses.map((gp) => [
                            gp.qrCode,
                            gp.passType,
                            branchMap.get(gp.branchId) || gp.branchId,
                            gp.visitorName,
                            gp.company || '',
                            gp.phone || '',
                            gp.vehicleNo || '',
                            gp.purpose,
                            gp.hostName || '',
                            gp.concernPersonPhone || '',
                            gp.whatsappSent ? 'Yes' : 'No',
                            gp.approvedByName || '',
                            gp.checkInTime || '',
                            gp.checkInByName || '',
                            gp.checkOutTime || '',
                            gp.checkOutByName || '',
                            gp.status,
                            gp.declineReason || '',
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      CSV
                    </button>
                  </div>
                </div>

                {/* 3. SITE VISIT REPORT */}
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between space-y-3">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <MapPin className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          Field Site Visit Report
                        </h4>
                      </div>
                      <span className="rounded-md bg-amber-50 dark:bg-amber-950 px-2 py-0.5 text-[11px] font-semibold text-amber-700 dark:text-amber-300 tabular-nums">
                        {filteredVisits.length} visits
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Consolidated geo-tagged field client visits, discussion points, action items, checklist score, and report dispatch status.
                    </p>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={handleDownloadVisitsPdf}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Visit Report PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportCsv(
                          `securise-site-visits-${fromDate}-to-${toDate}.csv`,
                          [
                            'Date',
                            'Client',
                            'Client Email',
                            'Branch',
                            'Agent',
                            'GPS',
                            'Discussion',
                            'Action Items',
                            'Checklist',
                            'Status',
                          ],
                          filteredVisits.map((v) => [
                            v.visitDate,
                            v.clientName,
                            v.clientEmail || '',
                            branchMap.get(v.branchId) || v.branchId,
                            v.agentName,
                            `${v.lat ?? ''}, ${v.lng ?? ''}`,
                            v.discussionPoints,
                            v.actionItems || '',
                            (v.checklistItems || [])
                              .map((c) => `${c.label}: ${c.checked ? 'Yes' : 'No'}`)
                              .join('; '),
                            v.reportSent ? 'Dispatched' : 'Logged',
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      CSV
                    </button>
                  </div>
                </div>

                {/* 4. CRM PIPELINE REPORT */}
                {!isClient && (
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col justify-between space-y-3">
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Briefcase className="w-4 h-4 text-purple-600 dark:text-purple-400 shrink-0" />
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            CRM Pipeline &amp; Leads Report
                          </h4>
                        </div>
                        <span className="rounded-md bg-purple-50 dark:bg-purple-950 px-2 py-0.5 text-[11px] font-semibold text-purple-700 dark:text-purple-300 tabular-nums">
                          {filteredLeads.length} leads
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Organization pipeline value, won deals, stages, assigned owners, contact info, and requirement summaries.
                      </p>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                          Pipeline Stage Filter
                        </label>
                        <select
                          value={crmStageFilter}
                          onChange={(e) =>
                            setCrmStageFilter(
                              e.target.value as 'all' | CrmLead['stage']
                            )
                          }
                          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                        >
                          <option value="all">All Pipeline Stages</option>
                          <option value="new">New Lead</option>
                          <option value="contacted">Contacted</option>
                          <option value="site_survey">Site Survey</option>
                          <option value="proposal">Proposal Sent</option>
                          <option value="won">Won / Active Client</option>
                          <option value="lost">Lost</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={handleDownloadCrmPdf}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:opacity-90"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download CRM Report PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          exportCsv(
                            `securise-crm-leads-${Date.now()}.csv`,
                            [
                              'Organization',
                              'Decision Maker',
                              'Branch',
                              'Phone',
                              'Email',
                              'Stage',
                              'Assignee',
                              'Estimated Value (INR)',
                              'Notes',
                            ],
                            filteredLeads.map((ld) => [
                              ld.company,
                              ld.clientName,
                              branchMap.get(ld.branchId) || ld.branchId,
                              ld.phone || '',
                              ld.email || '',
                              ld.stage,
                              ld.assignedToName,
                              ld.estimatedValue || 0,
                              ld.notes || '',
                            ])
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        CSV
                      </button>
                    </div>
                  </div>
                )}

                {/* 5. NIGHT PATROL CHECKPOINT REPORT */}
                {!isClient && (
                  <div className="md:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                        <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                          Night Patrol Checkpoint Report ({filteredPatrols.length} logs)
                        </h4>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Guard patrol verification timestamps, QR scan confirmation, GPS zone status, and observation notes.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleDownloadPatrolPdf}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download Patrol PDF
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          exportCsv(
                            `securise-night-patrol-${Date.now()}.csv`,
                            [
                              'Guard',
                              'Branch',
                              'Checkpoint',
                              'Time',
                              'QR Verified',
                              'Within Geofence',
                              'Notes',
                              'Status',
                            ],
                            filteredPatrols.map((p) => [
                              p.guardName,
                              branchMap.get(p.branchId) || p.branchId,
                              p.checkpointName,
                              p.patrolTime,
                              p.qrVerified ? 'Yes' : 'No',
                              p.withinGeofence ? 'Inside' : 'Outside',
                              p.notes || '',
                              p.status,
                            ])
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <FileSpreadsheet className="w-3.5 h-3.5" />
                        CSV
                      </button>
                    </div>
                  </div>
                )}

                {/* 6. ANDROID APP & APK DOWNLOAD */}
                <div className="md:col-span-2 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/25 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        Android App &amp; APK Download (Admin &amp; Employee)
                      </h4>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      {apkLinks.isDirectBinaryUrl
                        ? localApk && !apkDownloadUrl
                          ? `Download ${localApk.fileName} (v${localApk.versionName}${localApk.sizeBytes ? ` · ${formatApkFileSize(localApk.sizeBytes)}` : ''}) directly from this portal.`
                          : 'Download the hosted Android APK file directly for Admin and Employee Android phones.'
                        : 'Install the mobile app immediately on Android/iOS or run npm run apk:build / GitHub Actions to generate SecurityGuardManagement.apk.'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {apkLinks.isDirectBinaryUrl ? (
                      <a
                        href={apkLinks.directFileUrl}
                        target={apkLinks.directFileUrl.startsWith('/downloads/') ? undefined : '_blank'}
                        rel="noopener noreferrer"
                        download={localApk && !apkDownloadUrl ? localApk.fileName : 'SECURISE-SERVICES.apk'}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download APK
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowApkModal(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Get / Build APK
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {showApkModal && (
        <AndroidApkInstallModal
          apkDownloadUrl={apkDownloadUrl}
          appDownloadUrl={appDownloadUrl}
          companyName={companyName}
          logoUrl={companyLogoUrl}
          onClose={() => setShowApkModal(false)}
        />
      )}
    </div>
  );
};
