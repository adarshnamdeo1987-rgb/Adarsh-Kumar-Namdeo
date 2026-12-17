import React, { useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  CreditCard,
  MessageSquare,
  Siren,
  CalendarClock,
  CheckSquare,
  Send,
  FileText,
  CheckCircle2,
  Camera,
  Upload,
  Eye,
  Landmark,
  ShieldCheck,
  X,
  Lock,
  Download,
  QrCode,
  Smartphone,
  Copy,
  Mail,
  MessageCircle,
  Power,
  Search,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  Branch,
  CommMessage,
  OnboardingCandidate,
  OnboardingDocument,
  OnboardingRelative,
  OperationalTask,
  ShiftSchedule,
  StaffDirectoryEntry,
  UserAccount,
} from '../types/hrms';
import {
  COMPANY_DEFAULT,
  buildEmployeeSmsDispatchUrl,
  buildEmployeeWhatsAppDispatchUrl,
  buildOnboardingCredentialsText,
  calculateShiftHoursFromTimes,
  compressImageFileToDataUrl,
  createRecordId,
  exportIdCardPdf,
  exportJoiningFormPdf,
  exportNewEmployeeAppQrPdf,
  generateJoiningCredentials,
  generateQrDataUrl,
  getAppInstallUrl,
  resolveAppBaseUrl,
  resolveDirectApkLink,
} from '../utils/helpers';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { SignaturePad } from '../components/SignaturePad';
import { AndroidApkInstallModal } from '../components/PWABanner';
import { OnboardedEmployeeDetailsModal } from '../components/OnboardedEmployeeDetailsModal';

interface WorkforceModuleProps {
  currentUser: UserAccount;
  branches: Branch[];
  staff: StaffDirectoryEntry[];
  designations: string[];
  departments: string[];
  onboarding: OnboardingCandidate[];
  shifts: ShiftSchedule[];
  tasks: OperationalTask[];
  messages: CommMessage[];
  onSubmitOnboarding: (
    data: Omit<
      OnboardingCandidate,
      'id' | 'status' | 'createdByUid' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<OnboardingCandidate | null>;
  onApproveOnboarding?: (
    candidateId: string,
    decision: 'approved' | 'declined',
    joiningId?: string,
    tempPass?: string
  ) => Promise<void>;
  onToggleOnboardingStatus?: (
    candidateId: string,
    nextStatus: 'active' | 'inactive'
  ) => Promise<void>;
  onUpdateShiftStatus: (
    shiftId: string,
    status: ShiftSchedule['status']
  ) => Promise<void>;
  onCreateTask: (
    data: Omit<OperationalTask, 'id' | 'createdByUid' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateTaskStatus: (
    taskId: string,
    status: OperationalTask['status']
  ) => Promise<void>;
  onSendMessage: (data: {
    type: CommMessage['type'];
    recipientUid?: string;
    title?: string;
    body: string;
  }) => Promise<void>;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  logoUrl?: string;
  appDownloadUrl?: string;
  apkDownloadUrl?: string;
  initialSubTab?:
    | 'onboarding'
    | 'onboarded_employees'
    | 'directory'
    | 'shifts_tasks';
}

const DOC_LABEL_PRESETS = [
  'Aadhaar Card',
  'PAN Card',
  'Bank Passbook / Cancelled Cheque',
  'Police Verification Certificate',
  'Education / Experience Certificate',
  'Other Supporting Document',
];

export const WorkforceModule: React.FC<WorkforceModuleProps> = ({
  currentUser,
  branches,
  staff,
  designations,
  departments,
  onboarding,
  shifts,
  tasks,
  messages,
  onSubmitOnboarding,
  onApproveOnboarding,
  onToggleOnboardingStatus,
  onUpdateShiftStatus,
  onCreateTask,
  onUpdateTaskStatus,
  onSendMessage,
  companyName,
  companyEmail,
  companyPhone,
  logoUrl,
  appDownloadUrl,
  apkDownloadUrl,
  initialSubTab,
}) => {
  const [subTab, setSubTab] = useState<
    'onboarding' | 'onboarded_employees' | 'directory' | 'shifts_tasks'
  >(initialSubTab || 'onboarding');

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);
  const [showNewEmpQrModal, setShowNewEmpQrModal] = useState(false);
  const [newEmpQrDataUrl, setNewEmpQrDataUrl] = useState('');
  const [copiedApkLink, setCopiedApkLink] = useState(false);
  const [showApkGuideModal, setShowApkGuideModal] = useState(false);
  const [selectedEmployeeForDetails, setSelectedEmployeeForDetails] =
    useState<OnboardingCandidate | null>(null);
  const [empSearch, setEmpSearch] = useState('');
  const [empStatusFilter, setEmpStatusFilter] = useState<
    'all' | 'pending_approval' | 'active' | 'inactive' | 'declined'
  >('all');

  const canApproveAndManageStatus =
    currentUser.role === 'admin' || currentUser.role === 'hr';

  const portalUrl = useMemo(
    () => resolveAppBaseUrl(appDownloadUrl),
    [appDownloadUrl]
  );
  const resolvedInstallUrl = useMemo(
    () => getAppInstallUrl(appDownloadUrl),
    [appDownloadUrl]
  );
  const apkLinks = useMemo(
    () => resolveDirectApkLink(apkDownloadUrl, appDownloadUrl),
    [apkDownloadUrl, appDownloadUrl]
  );

  useEffect(() => {
    if (!showNewEmpQrModal) return;
    generateQrDataUrl(resolvedInstallUrl).then(setNewEmpQrDataUrl);
  }, [showNewEmpQrModal, resolvedInstallUrl]);

  const canSubmitPreOnboarding =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor' ||
    currentUser.permissions.includes('manage_preonboarding');

  // Pre-Onboarding Form (13-point comprehensive checklist)
  const [fullName, setFullName] = useState('');
  const [dob, setDob] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [branchId, setBranchId] = useState(
    currentUser.primaryBranchId || branches[0]?.id || ''
  );
  const [designation, setDesignation] = useState(
    designations[0] || 'Security Officer'
  );
  const [department, setDepartment] = useState(
    departments[0] || 'Field Security'
  );
  const [joiningDate, setJoiningDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [aadharNumber, setAadharNumber] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [pfNumber, setPfNumber] = useState('');
  const [esicNumber, setEsicNumber] = useState('');
  const [previousCompanyName, setPreviousCompanyName] = useState('');
  const [previousCompanyPhone, setPreviousCompanyPhone] = useState('');

  // 8. Family & Nominee Details
  const [fatherName, setFatherName] = useState('');
  const [motherName, setMotherName] = useState('');
  const [wifeName, setWifeName] = useState('');
  const [childrenCount, setChildrenCount] = useState(0);
  const [childrenNames, setChildrenNames] = useState<string[]>([
    '',
    '',
    '',
    '',
    '',
  ]);
  const [familyAddress, setFamilyAddress] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [nomineeName, setNomineeName] = useState('');
  const [nomineePercentage, setNomineePercentage] = useState('100');

  // 9. Two Relatives
  const [relative1, setRelative1] = useState<OnboardingRelative>({
    name: '',
    phone: '',
    address: '',
  });
  const [relative2, setRelative2] = useState<OnboardingRelative>({
    name: '',
    phone: '',
    address: '',
  });

  // 10. Police Verification
  const [policeVerificationAvailable, setPoliceVerificationAvailable] =
    useState(false);

  // 11. Live Photo & Documents Capture / Upload
  const [employeePhotoUrl, setEmployeePhotoUrl] = useState('');
  const [documents, setDocuments] = useState<OnboardingDocument[]>([]);
  const [docLabel, setDocLabel] = useState(DOC_LABEL_PRESETS[0]);
  const [captureTarget, setCaptureTarget] = useState<
    null | 'employee_photo' | 'document_photo'
  >(null);
  const [docUploadMsg, setDocUploadMsg] = useState('');

  // 12. Bank Account Details
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankBranchName, setBankBranchName] = useState('');

  // 13. Dual Signatures
  const [employeeSignatureUrl, setEmployeeSignatureUrl] = useState('');
  const [fieldOfficerName, setFieldOfficerName] = useState(currentUser.name);
  const [fieldOfficerSignatureUrl, setFieldOfficerSignatureUrl] = useState('');

  const [submittingOnboarding, setSubmittingOnboarding] = useState(false);
  const [expandedCandidateId, setExpandedCandidateId] = useState<string | null>(
    null
  );
  const [lastSavedCandidate, setLastSavedCandidate] =
    useState<OnboardingCandidate | null>(null);

  // Directory Messaging & Broadcast
  const [msgTargetUid, setMsgTargetUid] = useState(staff[0]?.uid || '');
  const [msgBody, setMsgBody] = useState('');
  const [alertTitle, setAlertTitle] = useState('');
  const [alertBody, setAlertBody] = useState('');

  // Shift Roster Filter & Task Form
  const [shiftFilterBranch, setShiftFilterBranch] = useState('all');

  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskAssigneeUid, setTaskAssigneeUid] = useState(staff[0]?.uid || '');
  const [taskPriority, setTaskPriority] =
    useState<OperationalTask['priority']>('medium');
  const [taskDue, setTaskDue] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  const activeChildren = childrenNames
    .slice(0, childrenCount)
    .map((n) => n.trim())
    .filter(Boolean);

  const checklistStatuses = [
    { num: 1, label: 'Name of Employee', done: Boolean(fullName.trim()) },
    { num: 2, label: 'Date of Birth', done: Boolean(dob.trim()) },
    { num: 3, label: 'Mobile No.', done: phone.trim().length >= 5 },
    { num: 4, label: 'Aadhar Number', done: Boolean(aadharNumber.trim()) },
    { num: 5, label: 'PAN Card Number', done: Boolean(panNumber.trim()) },
    {
      num: 6,
      label: 'PF & ESIC No.',
      done: Boolean(pfNumber.trim() || esicNumber.trim()),
    },
    {
      num: 7,
      label: 'Previous Company & Mobile',
      done: Boolean(
        previousCompanyName.trim() || previousCompanyPhone.trim()
      ),
    },
    {
      num: 8,
      label: 'Family, Children, Address & Nominee',
      done: Boolean(
        fatherName.trim() &&
          motherName.trim() &&
          familyAddress.trim() &&
          emergencyContact.trim() &&
          nomineeName.trim()
      ),
    },
    {
      num: 9,
      label: '2 Relatives Name, Mobile & Address',
      done: Boolean(
        relative1.name.trim() &&
          relative1.phone.trim() &&
          relative2.name.trim() &&
          relative2.phone.trim()
      ),
    },
    {
      num: 10,
      label: 'Police Verification Option',
      done: true,
    },
    {
      num: 11,
      label: 'Live Photo & Documents',
      done: Boolean(employeePhotoUrl && documents.length > 0),
    },
    {
      num: 12,
      label: 'Bank Account Details',
      done: Boolean(
        bankAccountNumber.trim() &&
          ifscCode.trim() &&
          bankName.trim() &&
          bankBranchName.trim()
      ),
    },
    {
      num: 13,
      label: 'Employee & Field Officer Signatures',
      done: Boolean(employeeSignatureUrl && fieldOfficerSignatureUrl),
    },
  ];

  const completedChecklistCount = checklistStatuses.filter((s) => s.done).length;

  const handleDocumentFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (documents.length >= 6) {
      setDocUploadMsg('Maximum 6 documents allowed per applicant.');
      return;
    }
    setDocUploadMsg('');
    try {
      let dataUrl = '';
      if (file.type.startsWith('image/')) {
        dataUrl = await compressImageFileToDataUrl(file, 360, 0.56);
      } else {
        dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(new Error('File read failed'));
          reader.readAsDataURL(file);
        });
      }
      if (dataUrl.length > 145000) {
        setDocUploadMsg(
          'Document file too large. Please upload a smaller scan or capture photo.'
        );
        return;
      }
      setDocuments((prev) => [
        ...prev,
        {
          id: createRecordId('doc'),
          label: docLabel.trim().slice(0, 80) || 'Document',
          dataUrl,
          fileName: file.name.slice(0, 60),
          capturedAt: new Date().toISOString().slice(0, 10),
        },
      ]);
    } catch {
      setDocUploadMsg('Failed to process uploaded document.');
    }
  };

  const handleOnboardingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || phone.trim().length < 5 || !branchId) return;
    setSubmittingOnboarding(true);
    try {
      const cleanPhoneDigits = phone.replace(/[^0-9]/g, '') || 'staff';
      const resolvedEmail =
        email.trim().length >= 3
          ? email.trim()
          : `${cleanPhoneDigits}@onboarding.securise.in`;
      const nomineePctNum = Math.min(
        100,
        Math.max(0, Number(nomineePercentage) || 0)
      );

      const savedCandidate = await onSubmitOnboarding({
        fullName: fullName.trim().slice(0, 120),
        dob: dob.trim().slice(0, 24),
        email: resolvedEmail.slice(0, 160),
        phone: phone.trim().slice(0, 24),
        branchId,
        designation,
        department,
        joiningDate,
        aadharNumber: aadharNumber.trim().slice(0, 32),
        panNumber: panNumber.trim().toUpperCase().slice(0, 24),
        pfNumber: pfNumber.trim().slice(0, 48),
        esicNumber: esicNumber.trim().slice(0, 48),
        previousCompanyName: previousCompanyName.trim().slice(0, 140),
        previousCompanyPhone: previousCompanyPhone.trim().slice(0, 24),
        fatherName: fatherName.trim().slice(0, 120),
        motherName: motherName.trim().slice(0, 120),
        wifeName: wifeName.trim().slice(0, 120),
        childrenNames: activeChildren.slice(0, 5),
        familyAddress: familyAddress.trim().slice(0, 320),
        emergencyContact: emergencyContact.trim().slice(0, 32),
        nomineeName: nomineeName.trim().slice(0, 120),
        nomineePercentage: nomineePctNum,
        relatives: [
          {
            name: relative1.name.trim().slice(0, 120),
            phone: relative1.phone.trim().slice(0, 24),
            address: relative1.address.trim().slice(0, 300),
          },
          {
            name: relative2.name.trim().slice(0, 120),
            phone: relative2.phone.trim().slice(0, 24),
            address: relative2.address.trim().slice(0, 300),
          },
        ],
        policeVerificationAvailable,
        idDocNumber: (
          aadharNumber.trim() ||
          panNumber.trim() ||
          (policeVerificationAvailable ? 'PV Available' : 'PV Pending')
        ).slice(0, 64),
        employeePhotoUrl,
        documents: documents.slice(0, 6),
        bankAccountNumber: bankAccountNumber.trim().slice(0, 40),
        ifscCode: ifscCode.trim().toUpperCase().slice(0, 24),
        bankName: bankName.trim().slice(0, 120),
        bankBranchName: bankBranchName.trim().slice(0, 120),
        employeeSignatureUrl,
        fieldOfficerName: (fieldOfficerName.trim() || currentUser.name).slice(
          0,
          120
        ),
        fieldOfficerSignatureUrl,
        checklistCompleted: checklistStatuses
          .filter((s) => s.done)
          .map((s) => `${s.num}. ${s.label}`.slice(0, 100)),
      });

      if (savedCandidate) {
        setLastSavedCandidate(savedCandidate);
      }

      setFullName('');
      setDob('');
      setEmail('');
      setPhone('');
      setAadharNumber('');
      setPanNumber('');
      setPfNumber('');
      setEsicNumber('');
      setPreviousCompanyName('');
      setPreviousCompanyPhone('');
      setFatherName('');
      setMotherName('');
      setWifeName('');
      setChildrenCount(0);
      setChildrenNames(['', '', '', '', '']);
      setFamilyAddress('');
      setEmergencyContact('');
      setNomineeName('');
      setNomineePercentage('100');
      setRelative1({ name: '', phone: '', address: '' });
      setRelative2({ name: '', phone: '', address: '' });
      setPoliceVerificationAvailable(false);
      setEmployeePhotoUrl('');
      setDocuments([]);
      setDocUploadMsg('');
      setBankAccountNumber('');
      setIfscCode('');
      setBankName('');
      setBankBranchName('');
      setEmployeeSignatureUrl('');
      setFieldOfficerSignatureUrl('');
    } finally {
      setSubmittingOnboarding(false);
    }
  };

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

  const employeeStats = useMemo(() => {
    const total = onboarding.length;
    const pending = onboarding.filter(
      (c) => c.status === 'pending_approval'
    ).length;
    const active = onboarding.filter(
      (c) =>
        c.status === 'approved' && (c.accountStatus || 'active') === 'active'
    ).length;
    const deactivated = onboarding.filter(
      (c) => c.status === 'approved' && c.accountStatus === 'inactive'
    ).length;
    const declined = onboarding.filter((c) => c.status === 'declined').length;
    return { total, pending, active, deactivated, declined };
  }, [onboarding]);

  const filteredOnboardedEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return onboarding.filter((c) => {
      const effectiveStatus =
        c.status === 'approved'
          ? c.accountStatus || 'active'
          : c.status === 'declined'
          ? 'declined'
          : 'pending_approval';
      if (empStatusFilter !== 'all' && effectiveStatus !== empStatusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        c.fullName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        (c.generatedJoiningId || '').toLowerCase().includes(q) ||
        c.designation.toLowerCase().includes(q)
      );
    });
  }, [onboarding, empSearch, empStatusFilter]);

  const activeDetailsCandidate = useMemo(() => {
    if (!selectedEmployeeForDetails) return null;
    return (
      onboarding.find((c) => c.id === selectedEmployeeForDetails.id) ||
      selectedEmployeeForDetails
    );
  }, [onboarding, selectedEmployeeForDetails]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Workforce, Onboarding & Shift Operations
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Pre-onboarding intake, employee details & active/deactivate lifecycle with WhatsApp & SMS APK + login dispatch.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'onboarding', label: 'Pre-Onboarding' },
              {
                id: 'onboarded_employees',
                label: `Onboarded Employees (${onboarding.length})`,
              },
              { id: 'directory', label: 'Directory & IDs' },
              { id: 'shifts_tasks', label: 'Shifts & Tasks' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                subTab === t.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: PRE-ONBOARDING & COMPLETE EMPLOYEE PDF DOSSIERS */}
      {subTab === 'onboarding' && (
        <div className="space-y-5">
          {/* New Employee QR-Based Mobile App Download Strip */}
          <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/60 dark:bg-blue-950/30 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-white p-1 border border-slate-200 shrink-0">
                <QrCode className="w-7 h-7 text-blue-600" />
              </div>
              <div className="text-xs">
                <div className="font-semibold text-slate-900 dark:text-white">
                  QR-Based Mobile Application Download for New Employees
                </div>
                <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                  Show scannable App QR or print the PDF Install Card for new recruits during joining formalities.
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowNewEmpQrModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700"
              >
                <Smartphone className="w-3.5 h-3.5" />
                Show App QR Code
              </button>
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Download className="w-3.5 h-3.5" />
                Download App QR PDF
              </button>
            </div>
          </div>

          {showNewEmpQrModal && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm p-4">
              <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Scan to Install Employee App
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowNewEmpQrModal(false)}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="flex flex-col items-center rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
                  {newEmpQrDataUrl ? (
                    <img
                      src={newEmpQrDataUrl}
                      alt="Employee App QR"
                      className="w-44 h-44 bg-white p-2 rounded-lg border border-slate-200"
                    />
                  ) : (
                    <div className="w-44 h-44 flex items-center justify-center text-xs text-slate-400">
                      Generating QR...
                    </div>
                  )}
                  <p className="mt-2.5 text-[11px] font-mono text-center text-slate-600 dark:text-slate-300 break-all">
                    {resolvedInstallUrl}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={newEmpQrDataUrl || '#'}
                    download="securise-employee-app-qr.png"
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100"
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
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-2 text-xs font-semibold text-white"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    PDF Poster
                  </button>
                </div>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-slate-200">
                    <span>Direct APK Download Link</span>
                    {apkLinks.isDirectBinaryUrl ? (
                      <a
                        href={apkLinks.directFileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        download="SECURISE-SERVICES.apk"
                        className="text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        Download APK
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setShowApkGuideModal(true)}
                        className="text-emerald-600 dark:text-emerald-400 hover:underline"
                      >
                        Download APK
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
                      className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px] font-mono text-slate-700 dark:text-slate-200"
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
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 shrink-0"
                    >
                      <Copy className="w-3 h-3" />
                      {copiedApkLink ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {lastSavedCandidate && (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-emerald-900 dark:text-emerald-200 space-y-0.5">
                <div className="font-semibold">
                  Complete Employee Pre-Onboarding Data Saved ({lastSavedCandidate.fullName})
                </div>
                <div>
                  13-point dossier saved and queued for HR / Super Admin final approval on Command Dashboard.
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  exportJoiningFormPdf(
                    lastSavedCandidate,
                    branchMap.get(lastSavedCandidate.branchId) ||
                      lastSavedCandidate.branchId,
                    companyName,
                    companyEmail,
                    companyPhone
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap shrink-0"
              >
                <Download className="w-4 h-4" />
                Download Complete Employee Data PDF
              </button>
            </div>
          )}

          <div className="grid xl:grid-cols-12 gap-6 items-start">
            {canSubmitPreOnboarding ? (
              <form
                onSubmit={handleOnboardingSubmit}
                className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <UserPlus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Pre-Onboarding Joining Checklist (13 Points · Management Intake)
                    </h3>
                  </div>
                  <span className="text-xs font-semibold tabular-nums text-blue-600 dark:text-blue-400">
                    {completedChecklistCount} / 13 Verified
                  </span>
                </div>

            {/* Live 13-Point Checklist Tracker */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 p-3">
              {checklistStatuses.map((item) => (
                <div
                  key={item.num}
                  className={`flex items-center gap-1.5 text-[11px] truncate ${
                    item.done
                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <CheckCircle2
                    className={`w-3.5 h-3.5 shrink-0 ${
                      item.done
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-slate-300 dark:text-slate-600'
                    }`}
                  />
                  <span className="truncate">
                    {item.num}. {item.label}
                  </span>
                </div>
              ))}
            </div>

            {/* 1–6. Employee Basic, KYC & Statutory Details */}
            <div className="space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                1–6. Employee Identity, Statutory & Branch Posting
              </h4>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    1. Name of Employee *
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Full Name as per Aadhaar"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    2. Date of Birth
                  </label>
                  <input
                    type="date"
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    3. Mobile No. (WhatsApp) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit Mobile Number"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Email Address (for credential dispatch)
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Optional (auto-assigned if blank)"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    4. Aadhaar Number
                  </label>
                  <input
                    type="text"
                    value={aadharNumber}
                    onChange={(e) => setAadharNumber(e.target.value)}
                    placeholder="12-digit Aadhaar No."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    5. PAN Card Number
                  </label>
                  <input
                    type="text"
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm uppercase text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    6a. PF / UAN Number
                  </label>
                  <input
                    type="text"
                    value={pfNumber}
                    onChange={(e) => setPfNumber(e.target.value)}
                    placeholder="PF / UAN No."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    6b. ESIC Number
                  </label>
                  <input
                    type="text"
                    value={esicNumber}
                    onChange={(e) => setEsicNumber(e.target.value)}
                    placeholder="ESIC Insurance No."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Assigned Branch
                  </label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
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
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Designation
                  </label>
                  <select
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {designations.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Department
                  </label>
                  <select
                    value={department}
                    onChange={(e) => setDepartment(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    {departments.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Joining Date
                  </label>
                  <input
                    type="date"
                    value={joiningDate}
                    onChange={(e) => setJoiningDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* 7. Previous Company Details */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                7. Previous Employment Details
              </h4>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={previousCompanyName}
                  onChange={(e) => setPreviousCompanyName(e.target.value)}
                  placeholder="Previous Company Name (or Fresher)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="tel"
                  value={previousCompanyPhone}
                  onChange={(e) => setPreviousCompanyPhone(e.target.value)}
                  placeholder="Previous Company Contact Mobile No."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* 8. Family Details & Nominee */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                8. Family Details, Children (1–5) & Nominee
              </h4>
              <div className="grid sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={fatherName}
                  onChange={(e) => setFatherName(e.target.value)}
                  placeholder="Father Name"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={motherName}
                  onChange={(e) => setMotherName(e.target.value)}
                  placeholder="Mother Name"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={wifeName}
                  onChange={(e) => setWifeName(e.target.value)}
                  placeholder="Wife / Spouse Name"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 p-3 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Children Details (1 to 5 Children Option)
                  </span>
                  <div className="flex items-center gap-1.5">
                    {[0, 1, 2, 3, 4, 5].map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => setChildrenCount(cnt)}
                        className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                          childrenCount === cnt
                            ? 'bg-blue-600 text-white'
                            : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cnt === 0 ? 'None' : `${cnt}`}
                      </button>
                    ))}
                  </div>
                </div>
                {childrenCount > 0 && (
                  <div className="grid sm:grid-cols-2 gap-2">
                    {Array.from({ length: childrenCount }).map((_, idx) => (
                      <input
                        key={idx}
                        type="text"
                        value={childrenNames[idx]}
                        onChange={(e) => {
                          const next = [...childrenNames];
                          next[idx] = e.target.value;
                          setChildrenNames(next);
                        }}
                        placeholder={`Child ${idx + 1} Full Name`}
                        className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    value={familyAddress}
                    onChange={(e) => setFamilyAddress(e.target.value)}
                    placeholder="Permanent / Family Full Address"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <input
                  type="tel"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="Emergency Contact No."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    value={nomineeName}
                    onChange={(e) => setNomineeName(e.target.value)}
                    placeholder="Nominee Full Name (for PF / Insurance)"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={nomineePercentage}
                    onChange={(e) => setNomineePercentage(e.target.value)}
                    placeholder="Nominee %"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 pr-8 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                  <span className="absolute right-3 top-2.5 text-xs text-slate-400">
                    %
                  </span>
                </div>
              </div>
            </div>

            {/* 9. Two Relatives Reference */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                9. Two Relatives Reference (Name, Mobile & Address)
              </h4>
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Relative 1
                  </div>
                  <input
                    type="text"
                    value={relative1.name}
                    onChange={(e) =>
                      setRelative1((r) => ({ ...r, name: e.target.value }))
                    }
                    placeholder="Relative 1 Name"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="tel"
                    value={relative1.phone}
                    onChange={(e) =>
                      setRelative1((r) => ({ ...r, phone: e.target.value }))
                    }
                    placeholder="Relative 1 Mobile No."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={relative1.address}
                    onChange={(e) =>
                      setRelative1((r) => ({ ...r, address: e.target.value }))
                    }
                    placeholder="Relative 1 Full Address"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                    Relative 2
                  </div>
                  <input
                    type="text"
                    value={relative2.name}
                    onChange={(e) =>
                      setRelative2((r) => ({ ...r, name: e.target.value }))
                    }
                    placeholder="Relative 2 Name"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="tel"
                    value={relative2.phone}
                    onChange={(e) =>
                      setRelative2((r) => ({ ...r, phone: e.target.value }))
                    }
                    placeholder="Relative 2 Mobile No."
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={relative2.address}
                    onChange={(e) =>
                      setRelative2((r) => ({ ...r, address: e.target.value }))
                    }
                    placeholder="Relative 2 Full Address"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>
            </div>

            {/* 10. Police Verification Status */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  10. Police Verification Clearance
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Select whether candidate Police Verification certificate is available at joining.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPoliceVerificationAvailable(true)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    policeVerificationAvailable
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Available (Yes)
                </button>
                <button
                  type="button"
                  onClick={() => setPoliceVerificationAvailable(false)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    !policeVerificationAvailable
                      ? 'bg-amber-600 border-amber-600 text-white'
                      : 'border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  Not Available (No)
                </button>
              </div>
            </div>

            {/* 11. Live Photo & Employee Documents Capture / Upload */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                11. Employee Live Photo & Document Captures / Uploads
              </h4>

              <div className="grid sm:grid-cols-12 gap-4 items-start">
                {/* Live Employee Photo */}
                <div className="sm:col-span-5 rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Employee Live Photo
                  </div>
                  {employeePhotoUrl ? (
                    <div className="relative w-28 h-28 rounded-lg overflow-hidden border border-slate-300 dark:border-slate-700">
                      <img
                        src={employeePhotoUrl}
                        alt="Employee live"
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setEmployeePhotoUrl('')}
                        aria-label="Remove photo"
                        className="absolute top-1 right-1 rounded-full bg-slate-900/80 p-1 text-white"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ) : (
                    <div className="w-28 h-28 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 flex items-center justify-center text-[11px] text-slate-400 text-center px-2">
                      No photo captured
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setCaptureTarget('employee_photo')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <Camera className="w-3.5 h-3.5" />
                    Capture Live Photo
                  </button>
                </div>

                {/* Documents Capture & Upload */}
                <div className="sm:col-span-7 rounded-lg border border-slate-200 dark:border-slate-800 p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                      Employee Documents ({documents.length}/6)
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={docLabel}
                      onChange={(e) => setDocLabel(e.target.value)}
                      className="flex-1 min-w-[150px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    >
                      {DOC_LABEL_PRESETS.map((lbl) => (
                        <option key={lbl} value={lbl}>
                          {lbl}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={documents.length >= 6}
                      onClick={() => setCaptureTarget('document_photo')}
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Capture
                    </button>
                    <label className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Upload
                      <input
                        type="file"
                        accept="image/*,application/pdf"
                        onChange={handleDocumentFileUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {docUploadMsg && (
                    <p className="text-[11px] text-amber-600 dark:text-amber-400">
                      {docUploadMsg}
                    </p>
                  )}

                  {documents.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
                      {documents.map((docItem) => (
                        <div
                          key={docItem.id}
                          className="relative rounded-md border border-slate-200 dark:border-slate-700 p-1.5 bg-slate-50 dark:bg-slate-800/60 space-y-1"
                        >
                          {docItem.dataUrl.startsWith('data:image') ? (
                            <img
                              src={docItem.dataUrl}
                              alt={docItem.label}
                              className="w-full h-14 object-cover rounded"
                            />
                          ) : (
                            <div className="w-full h-14 rounded bg-slate-200 dark:bg-slate-700 flex items-center justify-center text-[10px] font-medium text-slate-600 dark:text-slate-200">
                              PDF / File
                            </div>
                          )}
                          <div className="text-[10px] font-medium text-slate-700 dark:text-slate-200 truncate">
                            {docItem.label}
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setDocuments((prev) =>
                                prev.filter((d) => d.id !== docItem.id)
                              )
                            }
                            aria-label={`Remove ${docItem.label}`}
                            className="absolute top-1 right-1 rounded-full bg-slate-900/80 p-0.5 text-white"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* 12. Bank Account Details */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Landmark className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>12. Bank Account Details</span>
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="Bank Account Number"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                />
                <input
                  type="text"
                  value={ifscCode}
                  onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                  placeholder="IFSC Code (e.g. SBIN0001234)"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm uppercase text-slate-900 dark:text-white tabular-nums"
                />
                <input
                  type="text"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="Bank Name"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={bankBranchName}
                  onChange={(e) => setBankBranchName(e.target.value)}
                  placeholder="Bank Branch Name"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>

            {/* 13. Dual Joining Confirmation Signatures */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>
                  13. Employee Signature & Field Officer Verification Signature
                </span>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <SignaturePad
                  label="Employee Signature"
                  signerSubtitle="Confirming accuracy of joining formalities"
                  value={employeeSignatureUrl}
                  onChange={setEmployeeSignatureUrl}
                />
                <div className="space-y-2">
                  <input
                    type="text"
                    value={fieldOfficerName}
                    onChange={(e) => setFieldOfficerName(e.target.value)}
                    placeholder="Field Officer Full Name"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <SignaturePad
                    label="Field Officer Signature"
                    signerSubtitle="Verifying physical real joining confirmation"
                    value={fieldOfficerSignatureUrl}
                    onChange={setFieldOfficerSignatureUrl}
                  />
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={!branchId || submittingOnboarding}
              className="w-full rounded-lg bg-blue-600 py-3 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
            >
              {submittingOnboarding
                ? 'Saving Complete Employee Data...'
                : `Save Complete Employee Data & Submit for HR/Admin Approval (${completedChecklistCount}/13)`}
            </button>
          </form>
            ) : (
              <div className="xl:col-span-7 rounded-xl border border-amber-200 dark:border-amber-900 bg-white dark:bg-slate-900 p-8 text-center space-y-3">
                <Lock className="w-7 h-7 text-amber-600 dark:text-amber-400 mx-auto" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Management Team Authorization Required for Pre-Onboarding
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  Pre-onboarding data entry is restricted to authorized Management Team members (`manage_preonboarding`). Final employee mobile app authorization is granted solely by HR or Super Admin in Command Dashboard.
                </p>
              </div>
            )}

          {/* Complete Employee Dossiers & PDF Downloads (Approvals live in Dashboard Only) */}
          <div className="xl:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-1">
              Employee Complete Dossiers & PDF Downloads ({onboarding.length})
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-4">
              Final approval & Mobile App authorization are verified by HR or Super Admin exclusively in Command Dashboard.
            </p>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {onboarding.map((c) => {
                const isExpanded = expandedCandidateId === c.id;
                return (
                  <div key={c.id} className="py-4 space-y-3">
                    <div className="flex flex-col gap-3">
                      <div className="flex items-start gap-3">
                        {c.employeePhotoUrl && (
                          <img
                            src={c.employeePhotoUrl}
                            alt={c.fullName}
                            className="w-12 h-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {c.designation} · {c.department} ·{' '}
                              {branchMap.get(c.branchId) || c.branchId}
                            </span>
                            <span
                              className={`text-xs font-semibold capitalize shrink-0 ${
                                c.status === 'approved'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : c.status === 'declined'
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-amber-600 dark:text-amber-400'
                              }`}
                            >
                              {c.status.replace('_', ' ')}
                            </span>
                          </div>
                          <h4 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                            {c.fullName}
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                            {c.phone}
                            {c.dob ? ` · DOB: ${c.dob}` : ''} · Joining:{' '}
                            {c.joiningDate || 'TBD'}
                          </p>
                          <div className="flex flex-wrap gap-2 mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {c.aadharNumber && (
                              <span>Aadhaar: {c.aadharNumber}</span>
                            )}
                            {c.panNumber && <span>PAN: {c.panNumber}</span>}
                            <span>
                              Police Verification:{' '}
                              <strong
                                className={
                                  c.policeVerificationAvailable
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-amber-600 dark:text-amber-400'
                                }
                              >
                                {c.policeVerificationAvailable
                                  ? 'Available'
                                  : 'Not Available'}
                              </strong>
                            </span>
                            <span>
                              Docs: {(c.documents || []).length} · Signatures:{' '}
                              {c.employeeSignatureUrl &&
                              c.fieldOfficerSignatureUrl
                                ? '2/2'
                                : c.employeeSignatureUrl ||
                                  c.fieldOfficerSignatureUrl
                                ? '1/2'
                                : '0/2'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedEmployeeForDetails(c)}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-2.5 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Details & Actions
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
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Employee PDF
                        </button>

                        {c.status === 'pending_approval' &&
                        canApproveAndManageStatus &&
                        onApproveOnboarding ? (
                          <>
                            <button
                              type="button"
                              onClick={() => {
                                const creds = generateJoiningCredentials();
                                onApproveOnboarding(
                                  c.id,
                                  'approved',
                                  creds.joiningId,
                                  creds.tempPass
                                );
                              }}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Approve & Activate
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onApproveOnboarding(c.id, 'declined')
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-800 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Decline
                            </button>
                          </>
                        ) : c.status === 'pending_approval' ? (
                          <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                            Pending HR / Super Admin Approval
                          </span>
                        ) : null}

                        {c.status === 'approved' &&
                          canApproveAndManageStatus &&
                          onToggleOnboardingStatus && (
                            <button
                              type="button"
                              onClick={() =>
                                onToggleOnboardingStatus(
                                  c.id,
                                  (c.accountStatus || 'active') === 'active'
                                    ? 'inactive'
                                    : 'active'
                                )
                              }
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                                (c.accountStatus || 'active') === 'active'
                                  ? 'border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                              {(c.accountStatus || 'active') === 'active'
                                ? 'Deactivate'
                                : 'Activate'}
                            </button>
                          )}
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
                        <div className="grid sm:grid-cols-2 gap-2">
                          <div>
                            <strong>PF / ESIC:</strong> {c.pfNumber || 'N/A'} /{' '}
                            {c.esicNumber || 'N/A'}
                          </div>
                          <div>
                            <strong>Prev. Company:</strong>{' '}
                            {c.previousCompanyName || 'N/A'} (
                            {c.previousCompanyPhone || 'N/A'})
                          </div>
                          <div>
                            <strong>Father / Mother:</strong>{' '}
                            {c.fatherName || '-'} / {c.motherName || '-'}
                          </div>
                          <div>
                            <strong>Spouse / Children:</strong>{' '}
                            {c.wifeName || '-'} ·{' '}
                            {(c.childrenNames || []).length > 0
                              ? (c.childrenNames || []).join(', ')
                              : 'None'}
                          </div>
                          <div>
                            <strong>Nominee:</strong> {c.nomineeName || '-'} (
                            {c.nomineePercentage ?? 0}%)
                          </div>
                          <div>
                            <strong>Emergency Contact:</strong>{' '}
                            {c.emergencyContact || '-'}
                          </div>
                          <div className="sm:col-span-2">
                            <strong>Family Address:</strong>{' '}
                            {c.familyAddress || '-'}
                          </div>
                          <div className="sm:col-span-2">
                            <strong>Bank Account:</strong>{' '}
                            {c.bankAccountNumber || '-'} · IFSC:{' '}
                            {c.ifscCode || '-'} · {c.bankName || '-'} (
                            {c.bankBranchName || '-'})
                          </div>
                        </div>

                        {(c.relatives || []).some((r) => r.name || r.phone) && (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-1">
                            <strong>Relatives Reference:</strong>
                            {(c.relatives || []).map((rel, idx) =>
                              rel.name || rel.phone ? (
                                <div key={idx} className="text-[11px]">
                                  {idx + 1}. {rel.name} ({rel.phone}) —{' '}
                                  {rel.address}
                                </div>
                              ) : null
                            )}
                          </div>
                        )}

                        {(c.documents || []).length > 0 && (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                            <strong className="block mb-1.5">
                              Uploaded Documents:
                            </strong>
                            <div className="flex flex-wrap gap-2">
                              {(c.documents || []).map((d) => (
                                <div
                                  key={d.id}
                                  className="w-20 rounded border border-slate-200 dark:border-slate-700 p-1 bg-white dark:bg-slate-900"
                                >
                                  {d.dataUrl.startsWith('data:image') ? (
                                    <img
                                      src={d.dataUrl}
                                      alt={d.label}
                                      className="w-full h-12 object-cover rounded"
                                    />
                                  ) : (
                                    <div className="w-full h-12 flex items-center justify-center bg-slate-100 dark:bg-slate-800 text-[10px]">
                                      File
                                    </div>
                                  )}
                                  <div className="text-[10px] truncate mt-0.5">
                                    {d.label}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {(c.employeeSignatureUrl ||
                          c.fieldOfficerSignatureUrl) && (
                          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-3">
                            <div>
                              <span className="block text-[11px] font-medium mb-1">
                                Employee Signature
                              </span>
                              {c.employeeSignatureUrl ? (
                                <img
                                  src={c.employeeSignatureUrl}
                                  alt="Employee signature"
                                  className="h-12 w-full object-contain rounded bg-white border border-slate-200"
                                />
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  Pending
                                </span>
                              )}
                            </div>
                            <div>
                              <span className="block text-[11px] font-medium mb-1">
                                Field Officer ({c.fieldOfficerName || 'Officer'})
                              </span>
                              {c.fieldOfficerSignatureUrl ? (
                                <img
                                  src={c.fieldOfficerSignatureUrl}
                                  alt="Field officer signature"
                                  className="h-12 w-full object-contain rounded bg-white border border-slate-200"
                                />
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  Pending
                                </span>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {c.status === 'approved' && c.generatedJoiningId && (
                      <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="text-xs font-mono text-slate-800 dark:text-slate-200">
                          Joining ID: <strong>{c.generatedJoiningId}</strong> ·
                          Temp Password: <strong>{c.generatedTempPass}</strong>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              exportNewEmployeeAppQrPdf({
                                installUrl: resolvedInstallUrl,
                                logoUrl: logoUrl || COMPANY_DEFAULT.defaultLogo,
                                companyName,
                                companyEmail,
                                companyPhone,
                                employeeName: c.fullName,
                                joiningId: c.generatedJoiningId,
                                tempPass: c.generatedTempPass,
                                branchName:
                                  branchMap.get(c.branchId) || c.branchId,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                          >
                            <QrCode className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                            App QR + Login PDF
                          </button>
                          <a
                            href={buildWhatsAppLink(c)}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            Send APK + Login (WhatsApp)
                          </a>
                          <a
                            href={buildSmsLink(c)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                          >
                            <MessageSquare className="w-3.5 h-3.5" />
                            Send APK + Login (Message)
                          </a>
                          <a
                            href={buildEmailLink(c)}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 whitespace-nowrap"
                          >
                            <Send className="w-3.5 h-3.5" />
                            Email
                          </a>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
              {onboarding.length === 0 && (
                <p className="py-10 text-center text-xs text-slate-500">
                  No pre-onboarding applicants queued yet.
                </p>
              )}
            </div>
          </div>
        </div>
        </div>
      )}

      {captureTarget && (
        <CameraCaptureModal
          mode={captureTarget === 'employee_photo' ? 'selfie' : 'photo'}
          title={
            captureTarget === 'employee_photo'
              ? 'Capture Employee Live Joining Photo'
              : `Capture Document Photo — ${docLabel}`
          }
          onCapture={({ imageUrl }) => {
            if (!imageUrl) {
              setCaptureTarget(null);
              return;
            }
            if (captureTarget === 'employee_photo') {
              setEmployeePhotoUrl(imageUrl);
            } else {
              if (documents.length < 6) {
                setDocuments((prev) => [
                  ...prev,
                  {
                    id: createRecordId('doc'),
                    label: docLabel.trim().slice(0, 80) || 'Document',
                    dataUrl: imageUrl,
                    capturedAt: new Date().toISOString().slice(0, 10),
                  },
                ]);
              }
            }
            setCaptureTarget(null);
          }}
          onClose={() => setCaptureTarget(null)}
        />
      )}

      {/* TAB 1B: ONBOARDED EMPLOYEES — DETAILS VIEW, APPROVAL, ACTIVE / DEACTIVATE & DIRECT WHATSAPP/SMS APK+LOGIN DISPATCH */}
      {subTab === 'onboarded_employees' && (
        <div className="space-y-5">
          {/* Summary Stats Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Total Onboarded</span>
                <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {employeeStats.total}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Pending Approval</span>
                <UserCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {employeeStats.pending}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Active Staff</span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {employeeStats.active}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Deactivated</span>
                <Power className="w-4 h-4 text-red-600 dark:text-red-400" />
              </div>
              <p className="mt-1.5 text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {employeeStats.deactivated + employeeStats.declined}
              </p>
            </div>
          </div>

          {/* Search & Status Filters */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                placeholder="Search by name, mobile no., Login ID, or designation..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {(
                [
                  { id: 'all', label: `All (${employeeStats.total})` },
                  {
                    id: 'pending_approval',
                    label: `Pending (${employeeStats.pending})`,
                  },
                  { id: 'active', label: `Active (${employeeStats.active})` },
                  {
                    id: 'inactive',
                    label: `Deactivated (${employeeStats.deactivated})`,
                  },
                  {
                    id: 'declined',
                    label: `Declined (${employeeStats.declined})`,
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setEmpStatusFilter(f.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                    empStatusFilter === f.id
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Onboarded Employees Roster */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 divide-y divide-slate-100 dark:divide-slate-800">
            {filteredOnboardedEmployees.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  No matching onboarded employees found.
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Add new staff in Pre-Onboarding or adjust your search/filter above.
                </p>
              </div>
            ) : (
              filteredOnboardedEmployees.map((c) => {
                const isApproved = c.status === 'approved';
                const isDeclined = c.status === 'declined';
                const isEmployeeActive =
                  isApproved && (c.accountStatus || 'active') === 'active';
                const hasCreds = Boolean(
                  c.generatedJoiningId && c.generatedTempPass
                );
                const candBranch = branchMap.get(c.branchId) || c.branchId;

                return (
                  <div
                    key={c.id}
                    className="p-4 sm:p-5 flex flex-col gap-3.5"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <img
                          src={
                            c.employeePhotoUrl ||
                            '/src/assets/images/avatar_field_officer_1797268416156.jpg'
                          }
                          alt={c.fullName}
                          className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          referrerPolicy="no-referrer"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                              {c.fullName}
                            </h4>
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
                          <div className="text-xs text-slate-600 dark:text-slate-300">
                            {c.designation} · {c.department} · {candBranch}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                            <span>Mobile: {c.phone}</span>
                            <span>Email: {c.email}</span>
                            <span>Joining: {c.joiningDate || 'TBD'}</span>
                            {hasCreds && (
                              <span className="font-mono text-slate-700 dark:text-slate-200">
                                ID: <strong>{c.generatedJoiningId}</strong> · Pass:{' '}
                                <strong>{c.generatedTempPass}</strong>
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setSelectedEmployeeForDetails(c)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/70 dark:bg-blue-950/40 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-900/50"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View Details
                        </button>

                        {canApproveAndManageStatus &&
                          (!isApproved || isDeclined) &&
                          onApproveOnboarding && (
                            <button
                              type="button"
                              onClick={() => {
                                const creds = hasCreds
                                  ? {
                                      joiningId: c.generatedJoiningId!,
                                      tempPass: c.generatedTempPass!,
                                    }
                                  : generateJoiningCredentials();
                                onApproveOnboarding(
                                  c.id,
                                  'approved',
                                  creds.joiningId,
                                  creds.tempPass
                                );
                              }}
                              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              {isDeclined ? 'Re-Approve' : 'Approve & Activate'}
                            </button>
                          )}

                        {canApproveAndManageStatus &&
                          c.status === 'pending_approval' &&
                          onApproveOnboarding && (
                            <button
                              type="button"
                              onClick={() =>
                                onApproveOnboarding(c.id, 'declined')
                              }
                              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Decline
                            </button>
                          )}

                        {canApproveAndManageStatus &&
                          isApproved &&
                          onToggleOnboardingStatus && (
                            <button
                              type="button"
                              onClick={() =>
                                onToggleOnboardingStatus(
                                  c.id,
                                  isEmployeeActive ? 'inactive' : 'active'
                                )
                              }
                              className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                isEmployeeActive
                                  ? 'border border-red-300 dark:border-red-800 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950'
                                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
                              }`}
                            >
                              <Power className="w-3.5 h-3.5" />
                              {isEmployeeActive ? 'Deactivate' : 'Activate'}
                            </button>
                          )}
                      </div>
                    </div>

                    {/* Direct Send APK Link + Login ID & Password to Employee's Provided Mobile Number */}
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                      <div className="text-[11px] text-slate-600 dark:text-slate-300">
                        {hasCreds ? (
                          <span>
                            Send APK Link + Login ID (
                            <strong className="font-mono">
                              {c.generatedJoiningId}
                            </strong>
                            ) & Password (
                            <strong className="font-mono">
                              {c.generatedTempPass}
                            </strong>
                            ) directly to <strong>{c.phone}</strong>
                          </span>
                        ) : (
                          <span>
                            Approve to generate Login ID & Password before sending credentials to <strong>{c.phone}</strong>
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {hasCreds && (
                          <>
                            <a
                              href={buildWhatsAppLink(c)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp (APK + Login)
                            </a>
                            <a
                              href={buildSmsLink(c)}
                              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 whitespace-nowrap"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                              Message / SMS (APK + Login)
                            </a>
                            <a
                              href={buildEmailLink(c)}
                              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              <Mail className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              Email
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                exportNewEmployeeAppQrPdf({
                                  installUrl: apkLinks.effectiveUrl,
                                  logoUrl:
                                    logoUrl || COMPANY_DEFAULT.defaultLogo,
                                  companyName,
                                  companyEmail,
                                  companyPhone,
                                  employeeName: c.fullName,
                                  joiningId: c.generatedJoiningId,
                                  tempPass: c.generatedTempPass,
                                  branchName: candBranch,
                                })
                              }
                              className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                            >
                              <QrCode className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                              QR + Login PDF
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            exportJoiningFormPdf(
                              c,
                              candBranch,
                              companyName,
                              companyEmail,
                              companyPhone
                            )
                          }
                          className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          Employee PDF
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: DIRECTORY, QR ID CARDS, MESSAGING & EMERGENCY BROADCAST */}
      {subTab === 'directory' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Employee Directory & QR ID Cards ({staff.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {staff.map((s) => (
                <div
                  key={s.uid}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={
                        s.avatarUrl ||
                        '/src/assets/images/avatar_field_officer_1797268416156.jpg'
                      }
                      alt={s.name}
                      className="w-10 h-10 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      referrerPolicy="no-referrer"
                    />
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-white">
                        {s.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {s.empCode} · {s.designation} ·{' '}
                        {branchMap.get(s.primaryBranchId) || s.primaryBranchId}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      exportIdCardPdf(
                        s,
                        branchMap.get(s.primaryBranchId) || s.primaryBranchId,
                        companyName
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <CreditCard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Download QR ID Card
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-5 space-y-5">
            {/* Direct Message */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Direct Staff Message
                </h3>
              </div>
              <select
                value={msgTargetUid}
                onChange={(e) => setMsgTargetUid(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {staff.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.name} ({s.empCode})
                  </option>
                ))}
              </select>
              <textarea
                rows={2}
                value={msgBody}
                onChange={(e) => setMsgBody(e.target.value)}
                placeholder="Write operational instruction or direct message..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!msgBody.trim()) return;
                  await onSendMessage({
                    type: 'direct',
                    recipientUid: msgTargetUid,
                    body: msgBody.trim(),
                  });
                  setMsgBody('');
                }}
                className="rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2 text-xs font-semibold text-white"
              >
                Send Direct Message
              </button>
            </div>

            {/* Emergency Alert Broadcast */}
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 p-5 space-y-3">
              <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                <Siren className="w-4 h-4" />
                <h3 className="text-sm font-semibold">
                  Emergency Alert Broadcast
                </h3>
              </div>
              <input
                type="text"
                value={alertTitle}
                onChange={(e) => setAlertTitle(e.target.value)}
                placeholder="Alert Headline (e.g. Gate 2 Perimeter Lockdown)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <textarea
                rows={2}
                value={alertBody}
                onChange={(e) => setAlertBody(e.target.value)}
                placeholder="Broadcast instructions to all active personnel..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  if (!alertBody.trim()) return;
                  await onSendMessage({
                    type: 'emergency_broadcast',
                    title: alertTitle.trim() || 'Emergency Alert Broadcast',
                    body: alertBody.trim(),
                  });
                  setAlertTitle('');
                  setAlertBody('');
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
              >
                Broadcast Emergency Alert
              </button>
            </div>

            {/* Recent Messages */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
              <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                Recent Comms & Broadcasts ({messages.length})
              </h4>
              <div className="space-y-3 max-h-60 overflow-y-auto">
                {messages.slice(0, 8).map((m) => (
                  <div
                    key={m.id}
                    className="border-b border-slate-100 dark:border-slate-800 pb-2.5 last:border-0 text-xs"
                  >
                    <div className="font-medium text-slate-900 dark:text-white">
                      {m.type === 'emergency_broadcast' ? '[EMERGENCY] ' : ''}
                      {m.title || m.senderName}
                    </div>
                    <p className="text-slate-600 dark:text-slate-300 mt-0.5">
                      {m.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: SHIFTS & TASKS */}
      {subTab === 'shifts_tasks' && (
        <div className="grid lg:grid-cols-2 gap-6 items-start">
          {/* Shift Roster (Shift Creation & Templates are managed in Admin Panel) */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Assigned Shift Roster ({shifts.length})
                </h3>
              </div>

              <select
                value={shiftFilterBranch}
                onChange={(e) => setShiftFilterBranch(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
              >
                <option value="all">All Branches</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300">
              Multi-shift creation and shift timing templates are configured exclusively inside Admin & Permissions.
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto">
              {shifts
                .filter(
                  (sh) =>
                    shiftFilterBranch === 'all' ||
                    sh.branchId === shiftFilterBranch
                )
                .map((sh) => (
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
                          calculateShiftHoursFromTimes(
                            sh.startTime,
                            sh.endTime
                          )}
                        h duty) · {branchMap.get(sh.branchId) || sh.branchId}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <select
                        value={sh.status}
                        onChange={(e) =>
                          onUpdateShiftStatus(
                            sh.id,
                            e.target.value as ShiftSchedule['status']
                          )
                        }
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-900 dark:text-white"
                      >
                        <option value="scheduled">Scheduled</option>
                        <option value="active">Active</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  </div>
                ))}
              {shifts.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  No shifts scheduled yet. Super Admin can batch-create shifts in Admin Panel.
                </p>
              )}
            </div>
          </div>

          {/* Operational Tasks */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <CheckSquare className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Site Operational Tasks ({tasks.length})
              </h3>
            </div>

            <div className="space-y-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
              <input
                type="text"
                value={taskTitle}
                onChange={(e) => setTaskTitle(e.target.value)}
                placeholder="Task Title (e.g. Inspect Fire Hydrant Valves)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={taskAssigneeUid}
                  onChange={(e) => setTaskAssigneeUid(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {staff.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.name}
                    </option>
                  ))}
                </select>
                <select
                  value={taskPriority}
                  onChange={(e) =>
                    setTaskPriority(
                      e.target.value as OperationalTask['priority']
                    )
                  }
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
                <input
                  type="date"
                  value={taskDue}
                  onChange={(e) => setTaskDue(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="Instructions..."
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const target = staff.find((s) => s.uid === taskAssigneeUid);
                    if (!taskTitle.trim() || !target || !branchId) return;
                    onCreateTask({
                      branchId,
                      title: taskTitle.trim(),
                      description: taskDesc.trim(),
                      assignedToUid: target.uid,
                      assignedToName: target.name,
                      priority: taskPriority,
                      dueDate: taskDue,
                      status: 'pending',
                    });
                    setTaskTitle('');
                    setTaskDesc('');
                  }}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white whitespace-nowrap"
                >
                  Assign Task
                </button>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {tasks.map((tk) => (
                <div
                  key={tk.id}
                  className="py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {tk.title}
                    </div>
                    <div className="text-slate-500">
                      {tk.assignedToName} · Priority:{' '}
                      <span className="capitalize">{tk.priority}</span> · Due{' '}
                      {tk.dueDate || 'Today'}
                    </div>
                  </div>
                  <select
                    value={tk.status}
                    onChange={(e) =>
                      onUpdateTaskStatus(
                        tk.id,
                        e.target.value as OperationalTask['status']
                      )
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="pending">Pending</option>
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              ))}
              {tasks.length === 0 && (
                <p className="py-8 text-center text-xs text-slate-500">
                  No tasks assigned yet.
                </p>
              )}
            </div>
          </div>
        </div>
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
          canApproveAndManageStatus={canApproveAndManageStatus}
          onApproveOnboarding={onApproveOnboarding}
          onToggleActiveStatus={onToggleOnboardingStatus}
          onClose={() => setSelectedEmployeeForDetails(null)}
        />
      )}
    </div>
  );
};
