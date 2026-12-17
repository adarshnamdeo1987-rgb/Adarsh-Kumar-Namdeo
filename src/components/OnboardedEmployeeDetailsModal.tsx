import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Download,
  FileText,
  KeyRound,
  Mail,
  MessageCircle,
  MessageSquare,
  Phone,
  Power,
  QrCode,
  ShieldCheck,
  Smartphone,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { OnboardingCandidate } from '../types/hrms';
import {
  COMPANY_DEFAULT,
  buildEmployeeSmsDispatchUrl,
  buildEmployeeWhatsAppDispatchUrl,
  buildOnboardingCredentialsText,
  exportJoiningFormPdf,
  exportNewEmployeeAppQrPdf,
  generateJoiningCredentials,
  resolveAppBaseUrl,
  resolveDirectApkLink,
} from '../utils/helpers';

export interface OnboardedEmployeeDetailsModalProps {
  candidate: OnboardingCandidate;
  branchName: string;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  logoUrl?: string;
  appDownloadUrl?: string;
  apkDownloadUrl?: string;
  canApproveAndManageStatus: boolean;
  onApproveOnboarding?: (
    candidateId: string,
    decision: 'approved' | 'declined',
    joiningId?: string,
    tempPass?: string
  ) => Promise<void>;
  onToggleActiveStatus?: (
    candidateId: string,
    nextStatus: 'active' | 'inactive'
  ) => Promise<void>;
  onClose: () => void;
}

export const OnboardedEmployeeDetailsModal: React.FC<
  OnboardedEmployeeDetailsModalProps
> = ({
  candidate: c,
  branchName,
  companyName,
  companyEmail,
  companyPhone,
  logoUrl,
  appDownloadUrl,
  apkDownloadUrl,
  canApproveAndManageStatus,
  onApproveOnboarding,
  onToggleActiveStatus,
  onClose,
}) => {
  const [busyAction, setBusyAction] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const [copiedCreds, setCopiedCreds] = useState(false);
  const [previewDocUrl, setPreviewDocUrl] = useState<string | null>(null);

  const portalUrl = useMemo(
    () => resolveAppBaseUrl(appDownloadUrl),
    [appDownloadUrl]
  );
  const apkLinks = useMemo(
    () => resolveDirectApkLink(apkDownloadUrl, appDownloadUrl),
    [apkDownloadUrl, appDownloadUrl]
  );

  const isApproved = c.status === 'approved';
  const isDeclined = c.status === 'declined';
  const effectiveAccountStatus: 'active' | 'inactive' | 'pending' =
    c.accountStatus ||
    (isApproved ? 'active' : isDeclined ? 'inactive' : 'pending');
  const isEmployeeActive = isApproved && effectiveAccountStatus === 'active';

  const hasCredentials = Boolean(c.generatedJoiningId && c.generatedTempPass);
  const dispatchParams = useMemo(
    () => ({
      phone: c.phone,
      companyName,
      employeeName: c.fullName,
      branchName,
      joiningId: c.generatedJoiningId || '',
      tempPass: c.generatedTempPass || '',
      apkUrl: apkLinks.effectiveUrl,
      portalUrl,
    }),
    [
      c.phone,
      c.fullName,
      c.generatedJoiningId,
      c.generatedTempPass,
      companyName,
      branchName,
      apkLinks.effectiveUrl,
      portalUrl,
    ]
  );

  const whatsappUrl = useMemo(
    () => buildEmployeeWhatsAppDispatchUrl(dispatchParams),
    [dispatchParams]
  );
  const smsUrl = useMemo(
    () => buildEmployeeSmsDispatchUrl(dispatchParams),
    [dispatchParams]
  );
  const credentialsMessageText = useMemo(
    () => buildOnboardingCredentialsText(dispatchParams),
    [dispatchParams]
  );
  const emailUrl = useMemo(() => {
    const subject = `${companyName} — Official Login Credentials & Android APK Link (${c.generatedJoiningId || 'Onboarding'})`;
    return `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(
      subject
    )}&body=${encodeURIComponent(credentialsMessageText)}`;
  }, [companyName, c.email, c.generatedJoiningId, credentialsMessageText]);

  const handleApprove = async () => {
    if (!onApproveOnboarding) return;
    setBusyAction(true);
    try {
      const creds = hasCredentials
        ? {
            joiningId: c.generatedJoiningId!,
            tempPass: c.generatedTempPass!,
          }
        : generateJoiningCredentials();
      await onApproveOnboarding(
        c.id,
        'approved',
        creds.joiningId,
        creds.tempPass
      );
    } finally {
      setBusyAction(false);
    }
  };

  const handleDecline = async () => {
    if (!onApproveOnboarding) return;
    setBusyAction(true);
    try {
      await onApproveOnboarding(c.id, 'declined');
    } finally {
      setBusyAction(false);
    }
  };

  const handleToggleActive = async (nextStatus: 'active' | 'inactive') => {
    if (!onToggleActiveStatus) return;
    setBusyAction(true);
    try {
      await onToggleActiveStatus(c.id, nextStatus);
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-3 sm:p-5">
      <div className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60">
          <div className="flex items-center gap-3.5 min-w-0">
            <img
              src={
                c.employeePhotoUrl ||
                '/src/assets/images/avatar_field_officer_1797268416156.jpg'
              }
              alt={c.fullName}
              className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white truncate">
                  {c.fullName}
                </h3>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-semibold capitalize ${
                    isApproved
                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                      : isDeclined
                      ? 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                  }`}
                >
                  {c.status.replace('_', ' ')}
                </span>
                {isApproved && (
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                      isEmployeeActive
                        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    {isEmployeeActive ? 'Active' : 'Deactivated'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                {c.designation} · {c.department} · {branchName}
              </p>
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Phone className="w-3 h-3" />
                  {c.phone}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Mail className="w-3 h-3" />
                  {c.email}
                </span>
                <span>Joining: {c.joiningDate || 'TBD'}</span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close employee details"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Approval & Active / Deactivate Controls */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <UserCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                Employee Approval & Account Status Control
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Pre-onboarded by{' '}
                <strong>{c.preOnboardingByName || 'Management Team'}</strong>
                {c.finalApprovedByName
                  ? ` · Approved by ${c.finalApprovedByName} (${(c.finalApprovedByRole || 'admin').toUpperCase()})`
                  : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {canApproveAndManageStatus ? (
                <>
                  {(!isApproved || isDeclined) && onApproveOnboarding && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleApprove}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isDeclined ? 'Re-Approve & Activate' : 'Approve & Activate'}
                    </button>
                  )}

                  {c.status === 'pending_approval' && onApproveOnboarding && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={handleDecline}
                      className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/60 disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Decline
                    </button>
                  )}

                  {isApproved && onToggleActiveStatus && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        handleToggleActive(
                          isEmployeeActive ? 'inactive' : 'active'
                        )
                      }
                      className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
                        isEmployeeActive
                          ? 'border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50'
                          : 'bg-emerald-600 text-white hover:bg-emerald-700'
                      }`}
                    >
                      <Power className="w-3.5 h-3.5" />
                      {isEmployeeActive
                        ? 'Deactivate Employee'
                        : 'Activate Employee'}
                    </button>
                  )}
                </>
              ) : (
                <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                  Only HR or Super Admin can approve or change active status
                </span>
              )}
            </div>
          </div>

          {/* Direct APK Link + Login ID & Password Dispatch to Provided Mobile Number */}
          <div className="rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/20 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-white">
                <Smartphone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Direct APK Link + Login ID & Password Dispatch
              </div>
              <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                Mobile: <strong>{c.phone}</strong>
              </span>
            </div>

            {hasCredentials ? (
              <>
                <div className="grid sm:grid-cols-3 gap-2.5 text-xs">
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
                    <div className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                      Login / Joining ID
                    </div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                      {c.generatedJoiningId}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
                    <div className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                      Password
                    </div>
                    <div className="font-mono font-bold text-slate-900 dark:text-white mt-0.5">
                      {c.generatedTempPass}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2">
                    <div className="text-[10px] uppercase text-slate-500 dark:text-slate-400">
                      Android APK / App Link
                    </div>
                    <div className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 truncate mt-0.5">
                      {apkLinks.effectiveUrl}
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    Send APK + Login via WhatsApp
                  </a>

                  <a
                    href={smsUrl}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Send APK + Login via Message (SMS)
                  </a>

                  <a
                    href={emailUrl}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Email
                  </a>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          credentialsMessageText
                        );
                        setCopiedMsg(true);
                        setTimeout(() => setCopiedMsg(false), 2500);
                      } catch {
                        // Ignore
                      }
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedMsg ? 'Message Copied!' : 'Copy Full Message'}
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          `Login ID: ${c.generatedJoiningId} | Password: ${c.generatedTempPass} | APK: ${apkLinks.effectiveUrl}`
                        );
                        setCopiedCreds(true);
                        setTimeout(() => setCopiedCreds(false), 2500);
                      } catch {
                        // Ignore
                      }
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    {copiedCreds ? 'ID/Pass Copied!' : 'Copy ID & Pass'}
                  </button>
                </div>

                {!isEmployeeActive && (
                  <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                    Note: This employee is currently deactivated. Re-activate them above before they attempt mobile login.
                  </p>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Approve this employee above to generate their unique Joining Login ID & Password and unlock instant WhatsApp / SMS credential dispatch to <strong>{c.phone}</strong>.
              </p>
            )}
          </div>

          {/* Complete 13-Point Onboarding Dossier Details */}
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <h4 className="font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                KYC, Statutory & Identity Details
              </h4>
              <div className="space-y-1 text-slate-600 dark:text-slate-300">
                <div>
                  <strong>Date of Birth:</strong> {c.dob || 'N/A'}
                </div>
                <div>
                  <strong>Aadhaar Number:</strong> {c.aadharNumber || 'N/A'}
                </div>
                <div>
                  <strong>PAN Number:</strong> {c.panNumber || 'N/A'}
                </div>
                <div>
                  <strong>PF / UAN Number:</strong> {c.pfNumber || 'N/A'}
                </div>
                <div>
                  <strong>ESIC Number:</strong> {c.esicNumber || 'N/A'}
                </div>
                <div>
                  <strong>Police Verification:</strong>{' '}
                  <span
                    className={
                      c.policeVerificationAvailable
                        ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                        : 'text-amber-600 dark:text-amber-400 font-semibold'
                    }
                  >
                    {c.policeVerificationAvailable
                      ? 'Verified / Available'
                      : 'Pending / Not Provided'}
                  </span>
                </div>
                <div>
                  <strong>Previous Employer:</strong>{' '}
                  {c.previousCompanyName || 'Fresher / N/A'}
                  {c.previousCompanyPhone ? ` (${c.previousCompanyPhone})` : ''}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
              <h4 className="font-semibold text-slate-900 dark:text-white">
                Family, Nominee & Banking Details
              </h4>
              <div className="space-y-1 text-slate-600 dark:text-slate-300">
                <div>
                  <strong>Father / Mother:</strong> {c.fatherName || '-'} /{' '}
                  {c.motherName || '-'}
                </div>
                <div>
                  <strong>Spouse / Children:</strong> {c.wifeName || '-'} ·{' '}
                  {(c.childrenNames || []).length > 0
                    ? (c.childrenNames || []).join(', ')
                    : 'None'}
                </div>
                <div>
                  <strong>Nominee:</strong> {c.nomineeName || '-'} (
                  {c.nomineePercentage ?? 0}%)
                </div>
                <div>
                  <strong>Emergency Contact:</strong> {c.emergencyContact || '-'}
                </div>
                <div>
                  <strong>Family Address:</strong> {c.familyAddress || '-'}
                </div>
                <div className="pt-1 border-t border-slate-100 dark:border-slate-800">
                  <strong>Bank:</strong> {c.bankName || '-'} (
                  {c.bankBranchName || '-'})
                </div>
                <div>
                  <strong>A/C & IFSC:</strong> {c.bankAccountNumber || '-'} ·{' '}
                  {c.ifscCode || '-'}
                </div>
              </div>
            </div>
          </div>

          {/* 2 Reference Relatives */}
          {(c.relatives || []).some((r) => r.name || r.phone) && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
              <h4 className="font-semibold text-slate-900 dark:text-white">
                Character & Emergency Reference Relatives
              </h4>
              <div className="grid sm:grid-cols-2 gap-3">
                {(c.relatives || []).map((rel, idx) =>
                  rel.name || rel.phone ? (
                    <div
                      key={idx}
                      className="rounded-lg bg-slate-50 dark:bg-slate-800/60 p-2.5 text-slate-700 dark:text-slate-300"
                    >
                      <div className="font-semibold">
                        Reference {idx + 1}: {rel.name || '-'}
                      </div>
                      <div>Phone: {rel.phone || '-'}</div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {rel.address || '-'}
                      </div>
                    </div>
                  ) : null
                )}
              </div>
            </div>
          )}

          {/* Captured Documents & Signatures */}
          <div className="grid sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <h4 className="font-semibold text-slate-900 dark:text-white">
                Submitted Documents ({(c.documents || []).length})
              </h4>
              {(c.documents || []).length === 0 ? (
                <p className="text-slate-500 dark:text-slate-400">
                  No supporting document files attached.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2.5">
                  {(c.documents || []).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setPreviewDocUrl(d.dataUrl)}
                      className="w-24 text-left rounded-lg border border-slate-200 dark:border-slate-700 p-1.5 bg-slate-50 dark:bg-slate-800 hover:border-blue-500 transition-colors"
                    >
                      {d.dataUrl.startsWith('data:image') ? (
                        <img
                          src={d.dataUrl}
                          alt={d.label}
                          className="w-full h-14 object-cover rounded"
                        />
                      ) : (
                        <div className="w-full h-14 flex items-center justify-center rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-medium">
                          Document
                        </div>
                      )}
                      <div className="text-[10px] truncate mt-1 font-medium text-slate-700 dark:text-slate-200">
                        {d.label}
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5">
              <h4 className="font-semibold text-slate-900 dark:text-white">
                Physical Joining Signatures
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[11px] text-slate-500 mb-1">
                    Employee Signature
                  </span>
                  {c.employeeSignatureUrl ? (
                    <img
                      src={c.employeeSignatureUrl}
                      alt="Employee signature"
                      className="h-14 w-full object-contain rounded bg-white border border-slate-200 p-1"
                    />
                  ) : (
                    <div className="h-14 rounded border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[11px] text-slate-400">
                      Not Signed
                    </div>
                  )}
                </div>
                <div>
                  <span className="block text-[11px] text-slate-500 mb-1">
                    Field Officer ({c.fieldOfficerName || 'Officer'})
                  </span>
                  {c.fieldOfficerSignatureUrl ? (
                    <img
                      src={c.fieldOfficerSignatureUrl}
                      alt="Field officer signature"
                      className="h-14 w-full object-contain rounded bg-white border border-slate-200 p-1"
                    />
                  ) : (
                    <div className="h-14 rounded border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[11px] text-slate-400">
                      Not Signed
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {previewDocUrl && (
            <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4">
              <div className="relative max-w-xl w-full rounded-2xl bg-white dark:bg-slate-900 p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-white">
                    Document Preview
                  </span>
                  <button
                    type="button"
                    onClick={() => setPreviewDocUrl(null)}
                    className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                {previewDocUrl.startsWith('data:image') ? (
                  <img
                    src={previewDocUrl}
                    alt="Document Preview"
                    className="w-full max-h-[70vh] object-contain rounded-lg bg-slate-100 dark:bg-slate-950"
                  />
                ) : (
                  <div className="py-6 text-center space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Preview unavailable inline for this file type.
                    </p>
                    <a
                      href={previewDocUrl}
                      download="employee-document"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download Document File
                    </a>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Action Bar */}
        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                exportJoiningFormPdf(
                  c,
                  branchName,
                  companyName,
                  companyEmail,
                  companyPhone
                )
              }
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <FileText className="w-3.5 h-3.5" />
              Download Full Employee PDF
            </button>
            {hasCredentials && (
              <button
                type="button"
                onClick={() =>
                  exportNewEmployeeAppQrPdf({
                    installUrl: apkLinks.effectiveUrl,
                    logoUrl: logoUrl || COMPANY_DEFAULT.defaultLogo,
                    companyName,
                    companyEmail,
                    companyPhone,
                    employeeName: c.fullName,
                    joiningId: c.generatedJoiningId,
                    tempPass: c.generatedTempPass,
                    branchName,
                  })
                }
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <QrCode className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                Download APK QR + Login PDF
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
