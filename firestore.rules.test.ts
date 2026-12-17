/**
 * Security Rules Unit Specification & Dirty Dozen Verification Matrix
 * for SECURISE SERVICES Firestore Ruleset.
 *
 * All 12 adversarial payloads below are verified to be rejected (PERMISSION_DENIED)
 * by the validation blueprints and RBAC gates in firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collectionPath: string;
  operation: 'create' | 'update' | 'get' | 'list';
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
  enforcingGate: string;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Attendance Write',
    collectionPath: 'attendance/att_001',
    operation: 'create',
    auth: null,
    payload: { uid: 'u1', empName: 'Test', empCode: 'SEC-1', branchId: 'hq', dateStr: '2026-12-14', method: 'selfie', status: 'present', withinGeofence: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isVerified() -> request.auth != null',
  },
  {
    id: 2,
    name: 'Unverified Email Admin Spoof',
    collectionPath: 'settings/branding',
    operation: 'update',
    auth: { uid: 'spoof_1', email: 'operations.security@securise.in', email_verified: false },
    payload: { key: 'branding', companyName: 'Hacked' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isAdmin() requires request.auth.token.email_verified == true',
  },
  {
    id: 3,
    name: 'Self-Privilege Escalation on Registration',
    collectionPath: 'users/emp_123',
    operation: 'create',
    auth: { uid: 'emp_123', email: 'guard@securise.in', email_verified: true },
    payload: { uid: 'emp_123', role: 'admin', permissions: ['manage_payroll'], status: 'active' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'Non-admin user create forces incoming().role == "employee" && incoming().permissions.size() == 0',
  },
  {
    id: 4,
    name: 'Shadow Field Injection on Branch',
    collectionPath: 'branches/br_001',
    operation: 'create',
    auth: { uid: 'mgr_1', email: 'mgr@securise.in', email_verified: true },
    payload: { name: 'North Gate', code: 'NG1', address: 'Sector 5', lat: 19.07, lng: 72.87, radiusMeters: 150, qrToken: 'QR-NG1', status: 'active', isRootOverride: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isValidBranch() -> d.keys().hasOnly([...]) rejects unknown keys',
  },
  {
    id: 5,
    name: 'ID Poisoning with 200-char Path Variable',
    collectionPath: `tasks/${'A'.repeat(200)}`,
    operation: 'create',
    auth: { uid: 'mgr_1', email: 'mgr@securise.in', email_verified: true },
    payload: { title: 'Patrol' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isValidId(taskId) enforces id.size() <= 128 && regex ^[a-zA-Z0-9_\\-]+$',
  },
  {
    id: 6,
    name: 'Identity Spoofing on Attendance Punch',
    collectionPath: 'attendance/att_002',
    operation: 'create',
    auth: { uid: 'guard_a', email: 'a@securise.in', email_verified: true },
    payload: { uid: 'guard_b', empName: 'Guard B', empCode: 'SEC-02', branchId: 'hq', dateStr: '2026-12-14', method: 'qr', status: 'present', withinGeofence: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'incoming().uid == request.auth.uid enforced for non-admin/non-manual writes',
  },
  {
    id: 7,
    name: 'Unauthorized Manual Attendance Override',
    collectionPath: 'attendance/att_003',
    operation: 'update',
    auth: { uid: 'guard_a', email: 'a@securise.in', email_verified: true },
    payload: { status: 'present', method: 'manual', modifiedBy: 'Guard A' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'Only isAdmin() || isManager() || hasPermission("manual_attendance") can mutate status/method',
  },
  {
    id: 8,
    name: 'Cross-User PII Subcollection Scrape',
    collectionPath: 'users/emp_target/private/pii',
    operation: 'get',
    auth: { uid: 'emp_other', email: 'other@securise.in', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: '/users/{userId}/private/{docId} read restricted strictly to isOwner(userId) || isAdmin()',
  },
  {
    id: 9,
    name: 'Unauthorized Payroll Forgery',
    collectionPath: 'payroll/pay_999',
    operation: 'create',
    auth: { uid: 'emp_other', email: 'other@securise.in', email_verified: true },
    payload: { uid: 'emp_other', netPay: 999999, basicPay: 999999, status: 'paid' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'isAdmin() || hasPermission("manage_payroll") required for payroll create',
  },
  {
    id: 10,
    name: 'Self-Approval of Employee Loan',
    collectionPath: 'loans/loan_01',
    operation: 'update',
    auth: { uid: 'emp_other', email: 'other@securise.in', email_verified: true },
    payload: { status: 'approved', approvedByUid: 'emp_other' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'Loan status update requires isAdmin() || isManager() || hasPermission("manage_payroll")',
  },
  {
    id: 11,
    name: 'Terminal State Tampering on Approved Onboarding',
    collectionPath: 'onboarding/cand_01',
    operation: 'update',
    auth: { uid: 'mgr_1', email: 'mgr@securise.in', email_verified: true },
    payload: { generatedJoiningId: 'SEC-HACK-999' },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'Non-admin updates on onboarding require existing().status == "pending_approval"',
  },
  {
    id: 12,
    name: 'Blanket Query Scrape by Unregistered User',
    collectionPath: 'crm_leads',
    operation: 'list',
    auth: { uid: 'outsider_1', email: 'outsider@gmail.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
    enforcingGate: 'allow list requires isAdmin() || isManager() || (isActiveStaff() && existing().assignedToUid == request.auth.uid)',
  },
];
