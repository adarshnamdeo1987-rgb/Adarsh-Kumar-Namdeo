export type UserRole =
  | 'admin'
  | 'hr'
  | 'branch_manager'
  | 'supervisor'
  | 'guard'
  | 'employee'
  | 'client';

export type PermissionKey =
  | 'view_only'
  | 'view_and_download'
  | 'manual_attendance'
  | 'approve_gate_pass'
  | 'manage_preonboarding'
  | 'approve_onboarding'
  | 'manage_payroll'
  | 'manage_branches';

export interface UserAccount {
  uid: string;
  empCode: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  designation: string;
  department: string;
  primaryBranchId: string;
  branchIds: string[];
  permissions: PermissionKey[];
  joiningDate?: string;
  status: 'active' | 'inactive' | 'pending';
  salaryBase?: number;
  avatarUrl?: string;
  biometricEnabled?: boolean;
  mobileAppAuthorized?: boolean;
  preOnboardingDone?: boolean;
  preOnboardingId?: string;
  preOnboardingByName?: string;
  finalApprovedByUid?: string;
  finalApprovedByRole?: 'admin' | 'hr';
  assignedDutyHours?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StaffDirectoryEntry {
  uid: string;
  empCode: string;
  name: string;
  role: UserRole;
  designation: string;
  department: string;
  primaryBranchId: string;
  status: 'active' | 'inactive' | 'pending';
  avatarUrl?: string;
  assignedDutyHours?: number;
  updatedAt?: unknown;
}

export interface SafetyProtocol {
  id: string;
  title: string;
  category: string;
  summary: string;
  audience: 'all' | 'employees' | 'clients';
  updatedAt: string;
}

export interface ShiftTemplate {
  id: string;
  name: string;
  startTime: string;
  endTime: string;
  dutyHours?: number;
}

export interface PayrollComplianceItem {
  id: string;
  name: string;
  category: 'deduction' | 'earning';
  calcType: 'percent_basic' | 'percent_gross' | 'fixed';
  value: number;
  enabled: boolean;
}

export interface PayrollAppliedCompliance {
  id: string;
  name: string;
  category: 'deduction' | 'earning';
  amount: number;
}

export type PatrolAlarmInterval = 0 | 1 | 2;

export interface PatrolAlarmSchedule {
  enabled: boolean;
  startTime: string; // HH:MM (24-hour)
  endTime: string;   // HH:MM (24-hour, wraps overnight if <= startTime)
  intervalHours: PatrolAlarmInterval; // 0 = start time only, 1 = every 1 hr, 2 = every 2 hrs
  soundEnabled: boolean;
  notifyEnabled: boolean;
}

export interface PatrolCheckpointConfig {
  id: string;
  name: string;
  branchId: string;
  qrCode?: string;
  alarmEnabled?: boolean;
  patrolStartTime?: string;
  patrolEndTime?: string;
  alarmIntervalHours?: PatrolAlarmInterval;
}

export interface SystemSettings {
  key: string;
  companyName: string;
  contactEmail: string;
  contactPhone: string;
  webLogoUrl: string;
  mobileLogoUrl: string;
  designations: string[];
  departments: string[];
  protocols: SafetyProtocol[];
  shiftTemplates?: ShiftTemplate[];
  payrollComplianceItems?: PayrollComplianceItem[];
  visitChecklistItems?: string[];
  patrolCheckpoints?: PatrolCheckpointConfig[];
  geofenceAutoLogoutEnabled?: boolean;
  geofenceAutoLogoutRoles?: UserRole[];
  strictGeofencePunch?: boolean;
  adminLoginId?: string;
  adminPasswordHash?: string;
  adminPanelPassLockEnabled?: boolean;
  appDownloadUrl?: string;
  apkDownloadUrl?: string;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface Branch {
  id: string;
  name: string;
  code: string;
  address: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  qrToken: string;
  managerUid?: string;
  managerName?: string;
  status: 'active' | 'inactive';
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AttendanceRecord {
  id: string;
  uid: string;
  empName: string;
  empCode: string;
  branchId: string;
  dateStr: string;
  checkInTime?: string;
  checkOutTime?: string;
  checkInIso?: string;
  checkOutIso?: string;
  method: 'selfie' | 'qr' | 'biometric' | 'manual' | 'geofence';
  status: 'present' | 'absent' | 'late' | 'half_day' | 'in_duty';
  lat?: number;
  lng?: number;
  withinGeofence: boolean;
  distanceMeters?: number;
  checkOutLat?: number;
  checkOutLng?: number;
  checkOutDistanceMeters?: number;
  checkOutWithinGeofence?: boolean;
  assignedDutyHours?: number;
  workedMinutes?: number;
  workedHours?: number;
  lastLiveLat?: number;
  lastLiveLng?: number;
  lastLiveLocationAt?: string;
  selfieUrl?: string;
  modifiedBy?: string;
  deviceTimestamp?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PatrolLog {
  id: string;
  guardUid: string;
  guardName: string;
  branchId: string;
  checkpointName: string;
  qrVerified: boolean;
  lat?: number;
  lng?: number;
  withinGeofence: boolean;
  notes?: string;
  status: 'verified' | 'flagged';
  patrolTime: string;
  createdAt?: unknown;
}

export interface GatePass {
  id: string;
  branchId: string;
  passType: 'visitor' | 'vendor' | 'delivery';
  visitorName: string;
  phone?: string;
  company?: string;
  purpose: string;
  vehicleNo?: string;
  hostName?: string;
  concernPersonPhone?: string;
  whatsappSent?: boolean;
  whatsappSentAt?: string;
  qrCode: string;
  status: 'pending' | 'approved' | 'declined' | 'checked_in' | 'checked_out';
  approvedByName?: string;
  declineReason?: string;
  guardAlertUnread?: boolean;
  checkInTime?: string;
  checkOutTime?: string;
  checkInByName?: string;
  checkOutByName?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface InventoryItem {
  id: string;
  branchId: string;
  itemName: string;
  category: string;
  serialCode?: string;
  quantity: number;
  assignedToName?: string;
  condition: 'operational' | 'maintenance' | 'retired';
  updatedByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ShiftSchedule {
  id: string;
  branchId: string;
  title: string;
  startTime: string;
  endTime: string;
  dutyHours?: number;
  assignedUid: string;
  assignedName: string;
  dateStr: string;
  status: 'scheduled' | 'active' | 'completed';
  createdByUid: string;
  createdAt?: unknown;
}

export interface OperationalTask {
  id: string;
  branchId: string;
  title: string;
  description?: string;
  assignedToUid: string;
  assignedToName: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  dueDate?: string;
  status: 'pending' | 'in_progress' | 'completed';
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CrmLead {
  id: string;
  clientName: string;
  company: string;
  phone?: string;
  email?: string;
  branchId: string;
  stage: 'new' | 'contacted' | 'site_survey' | 'proposal' | 'won' | 'lost';
  assignedToUid: string;
  assignedToName: string;
  estimatedValue?: number;
  notes?: string;
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VisitChecklistEntry {
  label: string;
  checked: boolean;
}

export interface SiteVisit {
  id: string;
  agentUid: string;
  agentName: string;
  branchId: string;
  clientName: string;
  clientEmail?: string;
  lat?: number;
  lng?: number;
  photoUrl?: string;
  discussionPoints: string;
  actionItems?: string;
  checklistItems?: VisitChecklistEntry[];
  reportSent: boolean;
  visitDate: string;
  createdAt?: unknown;
}

export interface OnboardingRelative {
  name: string;
  phone: string;
  address: string;
}

export interface OnboardingDocument {
  id: string;
  label: string;
  dataUrl: string;
  fileName?: string;
  capturedAt: string;
}

export interface OnboardingCandidate {
  id: string;
  fullName: string;
  dob?: string;
  email: string;
  phone: string;
  branchId: string;
  designation: string;
  department: string;
  joiningDate?: string;
  aadharNumber?: string;
  panNumber?: string;
  pfNumber?: string;
  esicNumber?: string;
  previousCompanyName?: string;
  previousCompanyPhone?: string;
  fatherName?: string;
  motherName?: string;
  wifeName?: string;
  childrenNames?: string[];
  familyAddress?: string;
  emergencyContact?: string;
  nomineeName?: string;
  nomineePercentage?: number;
  relatives?: OnboardingRelative[];
  policeVerificationAvailable?: boolean;
  idDocNumber?: string;
  employeePhotoUrl?: string;
  documents?: OnboardingDocument[];
  bankAccountNumber?: string;
  ifscCode?: string;
  bankName?: string;
  bankBranchName?: string;
  employeeSignatureUrl?: string;
  fieldOfficerName?: string;
  fieldOfficerSignatureUrl?: string;
  checklistCompleted?: string[];
  status: 'pending_approval' | 'approved' | 'declined';
  accountStatus?: 'active' | 'inactive' | 'pending';
  generatedJoiningId?: string;
  generatedTempPass?: string;
  approvedByUid?: string;
  preOnboardingDoneByManagement?: boolean;
  preOnboardingByUid?: string;
  preOnboardingByName?: string;
  preOnboardingByRole?: string;
  finalApprovedByUid?: string;
  finalApprovedByName?: string;
  finalApprovedByRole?: 'admin' | 'hr';
  createdByUid: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PayrollSlip {
  id: string;
  uid: string;
  empName: string;
  empCode: string;
  branchId: string;
  monthStr: string;
  presentDays?: number;
  basicPay: number;
  allowances?: number;
  overtimePay?: number;
  pfDeduction?: number;
  taxTds?: number;
  loanEmiDeduction?: number;
  complianceItems?: PayrollAppliedCompliance[];
  totalComplianceEarnings?: number;
  totalComplianceDeductions?: number;
  netPay: number;
  status: 'draft' | 'processed' | 'paid';
  createdByUid: string;
  createdAt?: unknown;
}

export interface LoanRequest {
  id: string;
  uid: string;
  empName: string;
  branchId: string;
  amount: number;
  tenureMonths: number;
  monthlyEmi: number;
  reason: string;
  status: 'pending' | 'approved' | 'declined' | 'repaid';
  approvedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LeaveRequest {
  id: string;
  uid: string;
  empName: string;
  branchId: string;
  leaveType: 'casual' | 'sick' | 'earned' | 'emergency';
  startDate: string;
  endDate: string;
  reason: string;
  status: 'pending' | 'approved' | 'declined';
  reviewedByUid?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AppraisalRecord {
  id: string;
  uid: string;
  empName: string;
  branchId: string;
  cycle: string;
  score: number;
  attendanceScore?: number;
  disciplineScore?: number;
  patrolScore?: number;
  reviewerNotes?: string;
  reviewerUid: string;
  createdAt?: unknown;
}

export interface CommMessage {
  id: string;
  senderUid: string;
  senderName: string;
  recipientUid?: string;
  branchId?: string;
  type: 'direct' | 'emergency_broadcast' | 'safety_alert';
  title?: string;
  body: string;
  createdAt?: unknown;
}

export interface PushNotification {
  id: string;
  targetUid: string;
  branchId?: string;
  category: 'lead' | 'task' | 'safety' | 'approval' | 'payroll';
  title: string;
  body: string;
  read: boolean;
  createdByUid: string;
  createdAt?: unknown;
}

export interface OfflineQueuedWrite {
  id: string;
  collectionName: string;
  docId: string;
  payload: Record<string, unknown>;
  label: string;
  queuedAt: string;
  operation?: 'set' | 'update';
}

export type ActiveTab =
  | 'dashboard'
  | 'attendance'
  | 'branches'
  | 'patrol_gate'
  | 'workforce'
  | 'payroll'
  | 'crm_visits'
  | 'admin';
