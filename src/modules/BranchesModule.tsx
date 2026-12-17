import React, { useEffect, useState } from 'react';
import { Building2, MapPin, QrCode, Download, ShieldCheck } from 'lucide-react';
import {
  AttendanceRecord,
  Branch,
  StaffDirectoryEntry,
  UserAccount,
} from '../types/hrms';
import {
  exportAttendancePdf,
  exportCsv,
  generateQrDataUrl,
} from '../utils/helpers';
import { BranchCreationWorkspace } from '../components/BranchCreationWorkspace';

interface BranchesModuleProps {
  currentUser: UserAccount;
  branches: Branch[];
  staff: StaffDirectoryEntry[];
  attendance: AttendanceRecord[];
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  onCreateBranch?: (
    data: Omit<Branch, 'id' | 'createdByUid' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateBranchRadius?: (
    branchId: string,
    radiusMeters: number
  ) => Promise<void>;
  onUpdateBranchLocation?: (
    branchId: string,
    location: { address: string; lat: number; lng: number }
  ) => Promise<void>;
}

export const BranchesModule: React.FC<BranchesModuleProps> = ({
  currentUser,
  branches,
  staff,
  attendance,
  companyName,
  companyEmail,
  companyPhone,
  onCreateBranch,
  onUpdateBranchRadius,
  onUpdateBranchLocation,
}) => {
  const [selectedBranchId, setSelectedBranchId] = useState<string>(
    branches[0]?.id || ''
  );
  const [qrImages, setQrImages] = useState<
    Record<string, { attendanceQr: string; visitQr: string }>
  >({});

  useEffect(() => {
    if (!selectedBranchId && branches[0]?.id) {
      setSelectedBranchId(branches[0].id);
    }
  }, [branches, selectedBranchId]);

  useEffect(() => {
    let active = true;
    async function buildQrs() {
      const next: Record<string, { attendanceQr: string; visitQr: string }> = {};
      for (const b of branches) {
        const att = await generateQrDataUrl(
          `SECURISE:ATTENDANCE:${b.id}:${b.qrToken}`
        );
        const visit = await generateQrDataUrl(
          `SECURISE:SITE_VISIT:${b.id}:${b.qrToken}`
        );
        next[b.id] = { attendanceQr: att, visitQr: visit };
      }
      if (active) setQrImages(next);
    }
    if (branches.length > 0) buildQrs();
    return () => {
      active = false;
    };
  }, [branches]);

  const selectedBranch = branches.find((b) => b.id === selectedBranchId) || branches[0];
  const branchStaff = staff.filter((s) => s.primaryBranchId === selectedBranch?.id);
  const branchAttendance = attendance.filter((a) => a.branchId === selectedBranch?.id);

  const handleExportBranchPdf = () => {
    if (!selectedBranch) return;
    exportAttendancePdf(
      branchAttendance,
      branches,
      'Branch Attendance Export',
      selectedBranch.name,
      companyName,
      companyEmail,
      companyPhone
    );
  };

  const handleExportBranchCsv = () => {
    if (!selectedBranch) return;
    exportCsv(
      `branch-attendance-${selectedBranch.code}.csv`,
      [
        'Date',
        'Emp Code',
        'Name',
        'Punch In',
        'Punch Out',
        'Worked Hrs',
        'Assigned Hrs',
        'Method',
        'In Geofence',
        'Out Geofence',
        'Status',
      ],
      branchAttendance.map((r) => [
        r.dateStr,
        r.empCode,
        r.empName,
        r.checkInTime || '-',
        r.checkOutTime || '-',
        r.workedHours !== undefined ? String(r.workedHours) : '-',
        String(r.assignedDutyHours || 8),
        r.method,
        r.withinGeofence ? 'Inside' : 'Outside',
        r.checkOutTime
          ? r.checkOutWithinGeofence !== false
            ? 'Inside'
            : 'Outside'
          : '-',
        r.status,
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Branches Directory & QR Stations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Inspect active geofenced branches, download branch attendance & site-visit QR posters, view assigned personnel, and export branch registers.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs text-slate-600 dark:text-slate-300">
          <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>
            {currentUser.role === 'admin'
              ? 'Find or mark any spot on the map below to set radius & create branches'
              : 'Branch setup & assignments are managed by Super Admin'}
          </span>
        </div>
      </div>

      <BranchCreationWorkspace
        currentUser={currentUser}
        branches={branches}
        selectedBranchId={selectedBranch?.id}
        onSelectBranch={(id) => setSelectedBranchId(id)}
        onCreateBranch={onCreateBranch}
        onUpdateBranchRadius={onUpdateBranchRadius}
        onUpdateBranchLocation={onUpdateBranchLocation}
        mapHeightClassName="h-[360px] sm:h-[420px]"
      />

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Branch Directory & QR Station ({branches.length})
            </h3>
          </div>
          {selectedBranch && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportBranchCsv}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Branch CSV
              </button>
              <button
                type="button"
                onClick={handleExportBranchPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Branch PDF
              </button>
            </div>
          )}
        </div>

        {branches.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-500">
            No branches configured yet. Super Admin can create branches inside Admin & Permissions.
          </p>
        ) : (
          <>
            <div className="mt-4 flex flex-wrap gap-2">
              {branches.map((b) => (
                <button
                  key={b.id}
                  type="button"
                  onClick={() => setSelectedBranchId(b.id)}
                  className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    selectedBranch?.id === b.id
                      ? 'bg-slate-900 dark:bg-blue-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {b.name} ({b.code})
                </button>
              ))}
            </div>

            {selectedBranch && (
              <div className="mt-6 space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-slate-400" />
                    <span>{selectedBranch.address}</span>
                  </div>
                  <div className="flex items-center gap-3 tabular-nums">
                    <span>
                      GPS: {selectedBranch.lat}, {selectedBranch.lng}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Geofence Radius: {selectedBranch.radiusMeters}m</span>
                  </div>
                </div>

                {/* Dual QR Display: Attendance QR + Site Visit QR */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-4">
                    {qrImages[selectedBranch.id]?.attendanceQr ? (
                      <img
                        src={qrImages[selectedBranch.id].attendanceQr}
                        alt="Branch Attendance QR"
                        className="w-24 h-24 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-24 h-24 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <QrCode className="w-8 h-8 text-slate-400" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                        Branch Attendance QR
                      </h4>
                      <p className="mt-1 text-[11px] font-mono text-slate-500 truncate">
                        {selectedBranch.qrToken}
                      </p>
                      {qrImages[selectedBranch.id]?.attendanceQr && (
                        <a
                          href={qrImages[selectedBranch.id].attendanceQr}
                          download={`attendance-qr-${selectedBranch.code}.png`}
                          className="mt-2 inline-block text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Download QR PNG
                        </a>
                      )}
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-4">
                    {qrImages[selectedBranch.id]?.visitQr ? (
                      <img
                        src={qrImages[selectedBranch.id].visitQr}
                        alt="Branch Site Visit QR"
                        className="w-24 h-24 rounded-lg border border-slate-200 bg-white p-1 shrink-0"
                      />
                    ) : (
                      <div className="w-24 h-24 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        <QrCode className="w-8 h-8 text-slate-400" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                        Site Visit & Patrol QR
                      </h4>
                      <p className="mt-1 text-[11px] font-mono text-slate-500 truncate">
                        VISIT:{selectedBranch.code}
                      </p>
                      {qrImages[selectedBranch.id]?.visitQr && (
                        <a
                          href={qrImages[selectedBranch.id].visitQr}
                          download={`site-visit-qr-${selectedBranch.code}.png`}
                          className="mt-2 inline-block text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                        >
                          Download Visit QR
                        </a>
                      )}
                    </div>
                  </div>
                </div>

                {/* Assigned Staff List */}
                <div>
                  <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                    Assigned Staff at {selectedBranch.name} ({branchStaff.length})
                  </h4>
                  <div className="flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-300">
                    {branchStaff.length === 0 ? (
                      <span className="text-slate-400">
                        No employees assigned as primary branch yet.
                      </span>
                    ) : (
                      branchStaff.map((s) => (
                        <span key={s.uid} className="tabular-nums">
                          {s.name} ({s.empCode})
                        </span>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
