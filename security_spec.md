# Security Specification — SECURISE SERVICES HRMS & Security Operations

## 1. Data Invariants
1. **Master Gate & Verified Auth**: Every read/write requires `request.auth != null`, and every write requires `request.auth.token.email_verified == true`.
2. **Anti-Privilege-Escalation**: Non-admin users self-registering in `/users/{userId}` are strictly constrained to `role == 'employee'` and `permissions.size() == 0`. Only `isAdmin()` can assign elevated roles (`admin`, `branch_manager`, `supervisor`) or modify `permissions`.
3. **PII Isolation**: Sensitive financial/tax/address data resides in `/users/{userId}/private/{docId}` readable ONLY by `isOwner(userId) || isAdmin()`. `/users/{userId}` reads are restricted to owner, branch manager, or admin. Non-PII operational directory entries reside in `/staff_directory/{userId}`.
4. **Immutable Ownership & Timestamps**: `createdAt`, `uid`/`ownerId`/`createdByUid` cannot be altered after creation. All `createdAt` and `updatedAt` timestamps must match `request.time`.
5. **Terminal State Locking**: Approved/declined onboarding requests, paid payroll slips, and checked-out gate passes cannot be silently mutated by non-admin staff.
6. **Path Variable & Payload Size Hardening**: All document IDs enforce `isValidId(id)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars). Every string and array enforces explicit `.size()` bounds.

## 2. The "Dirty Dozen" Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Writing `/attendance/att_1` with `request.auth == null`.
2. **Unverified Email Spoof**: Admin email `operations.security@securise.in` with `email_verified: false` attempting to update `/settings/branding`.
3. **Self-Privilege Escalation**: Regular user creating `/users/{myUid}` with `role: 'admin'` or `permissions: ['manage_payroll']`.
4. **Shadow Field Injection**: Creating `/branches/br_1` with valid fields plus ghost key `isRootOverride: true`.
5. **ID Poisoning**: Creating `/tasks/<200-char-invalid-$id>` violating `isValidId()`.
6. **Identity Spoofing on Attendance**: Employee A submitting `/attendance/att_2` with `uid: 'employee_b_uid'`.
7. **Unauthorized Manual Attendance Override**: Standard `guard` updating another employee's attendance record without `manual_attendance` permission.
8. **Cross-User PII Scrape**: Standard employee reading `/users/otherUid/private/pii`.
9. **Unauthorized Payroll Forgery**: Standard employee creating `/payroll/pay_1` with inflated `netPay: 999999`.
10. **Self-Approval of Loan/Onboarding**: Employee updating `/loans/loan_1` status from `pending` to `approved` without manager/admin role.
11. **Terminal State Tampering**: Non-admin updating `/onboarding/cand_1` after `status == 'approved'` to change `generatedJoiningId`.
12. **Blanket Query Scrape**: Unregistered user attempting `list` on `/branches` or `/crm_leads`.
