import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Download,
  Landmark,
  CalendarOff,
  Award,
  Plus,
  Trash2,
  ShieldCheck,
} from 'lucide-react';
import {
  AppraisalRecord,
  AttendanceRecord,
  Branch,
  LeaveRequest,
  LoanRequest,
  PayrollAppliedCompliance,
  PayrollComplianceItem,
  PayrollSlip,
  StaffDirectoryEntry,
  UserAccount,
} from '../types/hrms';
import { createRecordId, exportPayslipPdf } from '../utils/helpers';

interface PayrollModuleProps {
  currentUser: UserAccount;
  branches: Branch[];
  staff: StaffDirectoryEntry[];
  attendance: AttendanceRecord[];
  payroll: PayrollSlip[];
  loans: LoanRequest[];
  leaves: LeaveRequest[];
  appraisals: AppraisalRecord[];
  complianceItems: PayrollComplianceItem[];
  onSaveComplianceItems?: (items: PayrollComplianceItem[]) => Promise<void>;
  onGeneratePayslip: (
    data: Omit<PayrollSlip, 'id' | 'createdByUid' | 'createdAt'>
  ) => Promise<void>;
  onRequestLoan: (
    data: Omit<
      LoanRequest,
      'id' | 'uid' | 'empName' | 'status' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onRequestLeave: (
    data: Omit<
      LeaveRequest,
      'id' | 'uid' | 'empName' | 'status' | 'createdAt' | 'updatedAt'
    >
  ) => Promise<void>;
  onCreateAppraisal: (
    data: Omit<AppraisalRecord, 'id' | 'reviewerUid' | 'createdAt'>
  ) => Promise<void>;
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  initialSubTab?: 'payslips' | 'loans' | 'leaves' | 'appraisals';
}

export const PayrollModule: React.FC<PayrollModuleProps> = ({
  currentUser,
  branches,
  staff,
  attendance,
  payroll,
  loans,
  leaves,
  appraisals,
  complianceItems,
  onSaveComplianceItems,
  onGeneratePayslip,
  onRequestLoan,
  onRequestLeave,
  onCreateAppraisal,
  companyName,
  companyEmail,
  companyPhone,
  initialSubTab,
}) => {
  const [subTab, setSubTab] = useState<
    'payslips' | 'loans' | 'leaves' | 'appraisals'
  >(initialSubTab || 'payslips');

  React.useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const canManagePayroll =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.permissions.includes('manage_payroll');
  const canApproveHr =
    currentUser.role === 'admin' ||
    currentUser.role === 'hr' ||
    currentUser.role === 'branch_manager' ||
    currentUser.role === 'supervisor';

  // Payroll Form
  const [payUid, setPayUid] = useState(staff[0]?.uid || currentUser.uid);
  const [monthStr, setMonthStr] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [basicPay, setBasicPay] = useState('22000');
  const [allowances, setAllowances] = useState('4500');
  const [overtimePay, setOvertimePay] = useState('1500');

  // Compliance Rule Add Form
  const [compName, setCompName] = useState('');
  const [compCategory, setCompCategory] =
    useState<PayrollComplianceItem['category']>('deduction');
  const [compCalcType, setCompCalcType] =
    useState<PayrollComplianceItem['calcType']>('percent_basic');
  const [compValue, setCompValue] = useState('12');

  // Loan Form
  const [loanAmount, setLoanAmount] = useState('25000');
  const [tenureMonths, setTenureMonths] = useState('10');
  const [loanReason, setLoanReason] = useState('');

  // Leave Form
  const [leaveType, setLeaveType] =
    useState<LeaveRequest['leaveType']>('casual');
  const [startDate, setStartDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [endDate, setEndDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [leaveReason, setLeaveReason] = useState('');

  // Appraisal Form
  const [appUid, setAppUid] = useState(staff[0]?.uid || currentUser.uid);
  const [cycle, setCycle] = useState('Q4 2026');
  const [attendanceScore, setAttendanceScore] = useState('92');
  const [disciplineScore, setDisciplineScore] = useState('90');
  const [patrolScore, setPatrolScore] = useState('88');
  const [reviewerNotes, setReviewerNotes] = useState('');

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  const liveCalculation = useMemo(() => {
    const base = Math.max(0, Number(basicPay) || 0);
    const allow = Math.max(0, Number(allowances) || 0);
    const ot = Math.max(0, Number(overtimePay) || 0);
    const baseGross = base + allow + ot;

    const applied: PayrollAppliedCompliance[] = complianceItems
      .filter((c) => c.enabled)
      .map((c) => {
        const amt =
          c.calcType === 'percent_basic'
            ? Math.round(base * (c.value / 100))
            : c.calcType === 'percent_gross'
            ? Math.round(baseGross * (c.value / 100))
            : Math.round(c.value);
        return {
          id: c.id,
          name: c.name,
          category: c.category,
          amount: Math.max(0, amt),
        };
      });

    const totalComplianceEarnings = applied
      .filter((a) => a.category === 'earning')
      .reduce((acc, a) => acc + a.amount, 0);
    const totalComplianceDeductions = applied
      .filter((a) => a.category === 'deduction')
      .reduce((acc, a) => acc + a.amount, 0);

    const activeLoanEmi = loans
      .filter((l) => l.uid === payUid && l.status === 'approved')
      .reduce((acc, l) => acc + l.monthlyEmi, 0);

    const netPay = Math.max(
      0,
      baseGross +
        totalComplianceEarnings -
        totalComplianceDeductions -
        activeLoanEmi
    );

    return {
      base,
      allow,
      ot,
      baseGross,
      applied,
      totalComplianceEarnings,
      totalComplianceDeductions,
      activeLoanEmi,
      netPay,
    };
  }, [basicPay, allowances, overtimePay, complianceItems, loans, payUid]);

  const handleAddComplianceItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveComplianceItems) return;
    const clean = compName.trim();
    if (!clean || complianceItems.length >= 40) return;
    const newItem: PayrollComplianceItem = {
      id: createRecordId('comp'),
      name: clean.slice(0, 80),
      category: compCategory,
      calcType: compCalcType,
      value: Math.max(0, Number(compValue) || 0),
      enabled: true,
    };
    await onSaveComplianceItems([...complianceItems, newItem]);
    setCompName('');
  };

  const handleRunPayroll = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = staff.find((s) => s.uid === payUid);
    if (!target) return;

    const pfTotal = liveCalculation.applied
      .filter(
        (a) =>
          a.category === 'deduction' &&
          (a.name.toLowerCase().includes('pf') ||
            a.name.toLowerCase().includes('provident'))
      )
      .reduce((acc, a) => acc + a.amount, 0);
    const otherDedTotal = Math.max(
      0,
      liveCalculation.totalComplianceDeductions - pfTotal
    );

    const presentDays = attendance.filter(
      (a) =>
        a.uid === target.uid &&
        a.dateStr.startsWith(monthStr) &&
        a.status !== 'absent'
    ).length;

    await onGeneratePayslip({
      uid: target.uid,
      empName: target.name,
      empCode: target.empCode,
      branchId: target.primaryBranchId,
      monthStr,
      presentDays: presentDays || 26,
      basicPay: liveCalculation.base,
      allowances: liveCalculation.allow,
      overtimePay: liveCalculation.ot,
      pfDeduction: pfTotal,
      taxTds: otherDedTotal,
      loanEmiDeduction: liveCalculation.activeLoanEmi,
      complianceItems: liveCalculation.applied,
      totalComplianceEarnings: liveCalculation.totalComplianceEarnings,
      totalComplianceDeductions: liveCalculation.totalComplianceDeductions,
      netPay: liveCalculation.netPay,
      status: 'processed',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Payroll, Compliance Rules, Loans & Appraisals
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Add or remove statutory & custom compliance rules (PF, ESIC, PT, TDS, LWF, Bonus), auto-calculate EMI recovery, and issue PDF payslips.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'payslips', label: 'Payroll & Slips' },
              { id: 'loans', label: 'Loans' },
              { id: 'leaves', label: 'Time Off' },
              { id: 'appraisals', label: 'Appraisals' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id)}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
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

      {/* TAB 1: PAYROLL & SALARY SLIPS */}
      {subTab === 'payslips' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {canManagePayroll && (
            <div className="lg:col-span-5 space-y-5">
              {/* Compliance Configuration Panel (Add / Remove / Toggle) */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Payslip Compliance Components ({complianceItems.length})
                    </h3>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    {complianceItems.filter((c) => c.enabled).length} Active
                  </span>
                </div>

                {onSaveComplianceItems && (
                  <form onSubmit={handleAddComplianceItem} className="space-y-2">
                    <div className="grid grid-cols-12 gap-2">
                      <input
                        type="text"
                        required
                        value={compName}
                        onChange={(e) => setCompName(e.target.value)}
                        placeholder="Compliance name (e.g. ESIC 0.75%, LWF, Bonus)"
                        className="col-span-12 sm:col-span-6 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-xs text-slate-900 dark:text-white"
                      />
                      <select
                        value={compCategory}
                        onChange={(e) =>
                          setCompCategory(
                            e.target.value as PayrollComplianceItem['category']
                          )
                        }
                        className="col-span-4 sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-[11px] text-slate-900 dark:text-white"
                      >
                        <option value="deduction">Deduct</option>
                        <option value="earning">Earn (+)</option>
                      </select>
                      <select
                        value={compCalcType}
                        onChange={(e) =>
                          setCompCalcType(
                            e.target.value as PayrollComplianceItem['calcType']
                          )
                        }
                        className="col-span-4 sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-[11px] text-slate-900 dark:text-white"
                      >
                        <option value="percent_basic">% Basic</option>
                        <option value="percent_gross">% Gross</option>
                        <option value="fixed">INR</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        required
                        value={compValue}
                        onChange={(e) => setCompValue(e.target.value)}
                        className="col-span-4 sm:col-span-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs tabular-nums text-slate-900 dark:text-white"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50 dark:bg-blue-950/50 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 hover:bg-blue-100 dark:hover:bg-blue-950"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Compliance Rule to Payslips
                    </button>
                  </form>
                )}

                <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-52 overflow-y-auto">
                  {complianceItems.map((c) => (
                    <div
                      key={c.id}
                      className="py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <label className="flex items-center gap-2 min-w-0 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={c.enabled}
                          disabled={!onSaveComplianceItems}
                          onChange={() =>
                            onSaveComplianceItems?.(
                              complianceItems.map((x) =>
                                x.id === c.id ? { ...x, enabled: !x.enabled } : x
                              )
                            )
                          }
                          className="rounded border-slate-300 text-blue-600 shrink-0"
                        />
                        <div className="min-w-0">
                          <div
                            className={`font-medium truncate ${
                              c.enabled
                                ? 'text-slate-900 dark:text-white'
                                : 'text-slate-400 line-through'
                            }`}
                          >
                            {c.name}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {c.category === 'earning' ? '+ Earning' : '- Deduction'} ·{' '}
                            {c.calcType === 'fixed'
                              ? `INR ${c.value}`
                              : `${c.value}% of ${c.calcType === 'percent_gross' ? 'Gross' : 'Basic'}`}
                          </div>
                        </div>
                      </label>
                      {onSaveComplianceItems && (
                        <button
                          type="button"
                          aria-label={`Remove ${c.name}`}
                          onClick={() =>
                            onSaveComplianceItems(
                              complianceItems.filter((x) => x.id !== c.id)
                            )
                          }
                          className="p-1 text-slate-400 hover:text-red-500 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                  {complianceItems.length === 0 && (
                    <p className="py-4 text-center text-[11px] text-slate-500">
                      No compliance rules active. Add PF, ESIC, PT, TDS, or custom allowances above.
                    </p>
                  )}
                </div>
              </div>

              {/* Generate Monthly Payroll Form */}
              <form
                onSubmit={handleRunPayroll}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3.5"
              >
                <div className="flex items-center gap-2">
                  <Wallet className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Generate Monthly Payroll
                  </h3>
                </div>
                <select
                  value={payUid}
                  onChange={(e) => setPayUid(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                >
                  {staff.map((s) => (
                    <option key={s.uid} value={s.uid}>
                      {s.name} ({s.empCode})
                    </option>
                  ))}
                </select>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Pay Month
                  </label>
                  <input
                    type="month"
                    value={monthStr}
                    onChange={(e) => setMonthStr(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Basic (INR)
                    </label>
                    <input
                      type="number"
                      value={basicPay}
                      onChange={(e) => setBasicPay(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Allowances
                    </label>
                    <input
                      type="number"
                      value={allowances}
                      onChange={(e) => setAllowances(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Overtime
                    </label>
                    <input
                      type="number"
                      value={overtimePay}
                      onChange={(e) => setOvertimePay(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </div>
                </div>

                {/* Live Payslip Compliance Breakdown Preview */}
                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-[11px]">
                  <div className="flex justify-between font-semibold text-slate-800 dark:text-slate-200">
                    <span>Base + Allow + OT</span>
                    <span className="tabular-nums">
                      INR {liveCalculation.baseGross.toLocaleString('en-IN')}
                    </span>
                  </div>
                  {liveCalculation.applied.map((a) => (
                    <div
                      key={a.id}
                      className={`flex justify-between tabular-nums ${
                        a.category === 'earning'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      <span>{a.name}</span>
                      <span>
                        {a.category === 'earning' ? '+' : '-'}INR{' '}
                        {a.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                  {liveCalculation.activeLoanEmi > 0 && (
                    <div className="flex justify-between tabular-nums text-red-600 dark:text-red-400">
                      <span>Approved Loan EMI</span>
                      <span>
                        -INR {liveCalculation.activeLoanEmi.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                  <div className="pt-1.5 border-t border-slate-200 dark:border-slate-700 flex justify-between text-xs font-bold text-slate-900 dark:text-white">
                    <span>Estimated Net Payable</span>
                    <span className="tabular-nums text-emerald-700 dark:text-emerald-400">
                      INR {liveCalculation.netPay.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Compute & Issue Salary Slip
                </button>
              </form>
            </div>
          )}

          <div
            className={`${
              canManagePayroll ? 'lg:col-span-7' : 'lg:col-span-12'
            } rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6`}
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Salary Slips & Compliance Breakdown ({payroll.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4 font-medium">Employee</th>
                    <th className="py-2 pr-4 font-medium">Month</th>
                    <th className="py-2 pr-4 font-medium text-right">Earnings</th>
                    <th className="py-2 pr-4 font-medium text-right">Deductions</th>
                    <th className="py-2 pr-4 font-medium text-right">Net Pay</th>
                    <th className="py-2 font-medium text-right">Slip PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {payroll.map((sl) => {
                    const compEarn =
                      typeof sl.totalComplianceEarnings === 'number'
                        ? sl.totalComplianceEarnings
                        : (sl.complianceItems || [])
                            .filter((c) => c.category === 'earning')
                            .reduce((a, b) => a + b.amount, 0);
                    const compDed =
                      typeof sl.totalComplianceDeductions === 'number'
                        ? sl.totalComplianceDeductions
                        : (sl.complianceItems && sl.complianceItems.length > 0
                            ? sl.complianceItems
                                .filter((c) => c.category === 'deduction')
                                .reduce((a, b) => a + b.amount, 0)
                            : (sl.pfDeduction || 0) + (sl.taxTds || 0));
                    const grossVal =
                      sl.basicPay +
                      (sl.allowances || 0) +
                      (sl.overtimePay || 0) +
                      compEarn;
                    const dedVal = compDed + (sl.loanEmiDeduction || 0);

                    return (
                      <tr key={sl.id}>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-slate-900 dark:text-white">
                            {sl.empName}
                          </div>
                          <div className="text-[11px] text-slate-500 tabular-nums">
                            {sl.empCode} · {sl.presentDays ?? 26} days
                          </div>
                          {sl.complianceItems && sl.complianceItems.length > 0 && (
                            <div className="text-[10px] text-slate-400 mt-0.5 truncate max-w-[200px]">
                              {sl.complianceItems.map((c) => c.name).join(', ')}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4 tabular-nums text-slate-700 dark:text-slate-300">
                          {sl.monthStr}
                        </td>
                        <td className="py-3 pr-4 text-right tabular-nums text-slate-700 dark:text-slate-300">
                          {grossVal.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 pr-4 text-right tabular-nums text-red-600 dark:text-red-400">
                          -{dedVal.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 pr-4 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                          INR {sl.netPay.toLocaleString('en-IN')}
                        </td>
                        <td className="py-3 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              exportPayslipPdf(
                                sl,
                                branchMap.get(sl.branchId) || sl.branchId,
                                companyName,
                                companyEmail,
                                companyPhone
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Download className="w-3.5 h-3.5" />
                            PDF
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {payroll.length === 0 && (
                <p className="py-10 text-center text-xs text-slate-500">
                  No salary slips generated yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: LOANS */}
      {subTab === 'loans' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const amt = Number(loanAmount) || 0;
              const months = Math.max(1, Number(tenureMonths) || 1);
              if (amt <= 0 || !loanReason.trim()) return;
              await onRequestLoan({
                branchId: currentUser.primaryBranchId || branches[0]?.id || 'hq',
                amount: amt,
                tenureMonths: months,
                monthlyEmi: Math.round(amt / months),
                reason: loanReason.trim(),
              });
              setLoanReason('');
            }}
            className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <Landmark className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Apply for Staff Advance / Loan
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Amount (INR)
                </label>
                <input
                  type="number"
                  value={loanAmount}
                  onChange={(e) => setLoanAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  Tenure (Months)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={tenureMonths}
                  onChange={(e) => setTenureMonths(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              Estimated Monthly EMI: INR{' '}
              {Math.round(
                (Number(loanAmount) || 0) / Math.max(1, Number(tenureMonths) || 1)
              ).toLocaleString('en-IN')}
            </p>
            <textarea
              rows={2}
              required
              value={loanReason}
              onChange={(e) => setLoanReason(e.target.value)}
              placeholder="Purpose / Emergency details..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 py-2.5 text-xs font-semibold text-white"
            >
              Submit Loan Request
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Loan Applications & Active EMIs ({loans.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {loans.map((l) => (
                <div
                  key={l.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {l.empName} · INR {l.amount.toLocaleString('en-IN')}
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      EMI: INR {l.monthlyEmi.toLocaleString('en-IN')}/mo × {l.tenureMonths}m ·{' '}
                      {l.reason}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`capitalize font-semibold ${
                        l.status === 'approved'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : l.status === 'declined'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {l.status === 'pending'
                        ? 'Pending Verification in Dashboard'
                        : l.status}
                    </span>
                  </div>
                </div>
              ))}
              {loans.length === 0 && (
                <p className="py-10 text-center text-xs text-slate-500">
                  No loan applications found.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LEAVES / TIME OFF */}
      {subTab === 'leaves' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!leaveReason.trim()) return;
              await onRequestLeave({
                branchId: currentUser.primaryBranchId || branches[0]?.id || 'hq',
                leaveType,
                startDate,
                endDate,
                reason: leaveReason.trim(),
              });
              setLeaveReason('');
            }}
            className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <CalendarOff className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Request Time Off
              </h3>
            </div>
            <select
              value={leaveType}
              onChange={(e) =>
                setLeaveType(e.target.value as LeaveRequest['leaveType'])
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            >
              <option value="casual">Casual Leave</option>
              <option value="sick">Sick Leave</option>
              <option value="earned">Earned Leave</option>
              <option value="emergency">Emergency Leave</option>
            </select>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              />
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
              />
            </div>
            <textarea
              rows={2}
              required
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="Reason for leave..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              className="w-full rounded-lg bg-blue-600 py-2.5 text-xs font-semibold text-white"
            >
              Submit Leave Request
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Time-Off Requests ({leaves.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {leaves.map((lv) => (
                <div
                  key={lv.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white capitalize">
                      {lv.empName} · {lv.leaveType} Leave
                    </div>
                    <div className="text-slate-500 tabular-nums">
                      {lv.startDate} to {lv.endDate} · {lv.reason}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`capitalize font-semibold ${
                        lv.status === 'approved'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : lv.status === 'declined'
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-amber-600 dark:text-amber-400'
                      }`}
                    >
                      {lv.status === 'pending'
                        ? 'Pending Verification in Dashboard'
                        : lv.status}
                    </span>
                  </div>
                </div>
              ))}
              {leaves.length === 0 && (
                <p className="py-10 text-center text-xs text-slate-500">
                  No leave requests submitted yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PERFORMANCE APPRAISALS */}
      {subTab === 'appraisals' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {canApproveHr && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const target = staff.find((s) => s.uid === appUid);
                if (!target) return;
                const a = Number(attendanceScore) || 0;
                const d = Number(disciplineScore) || 0;
                const p = Number(patrolScore) || 0;
                const overall = Math.round((a + d + p) / 3);
                await onCreateAppraisal({
                  uid: target.uid,
                  empName: target.name,
                  branchId: target.primaryBranchId,
                  cycle,
                  score: overall,
                  attendanceScore: a,
                  disciplineScore: d,
                  patrolScore: p,
                  reviewerNotes: reviewerNotes.trim(),
                });
                setReviewerNotes('');
              }}
              className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Record Performance Appraisal
                </h3>
              </div>
              <select
                value={appUid}
                onChange={(e) => setAppUid(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
              >
                {staff.map((s) => (
                  <option key={s.uid} value={s.uid}>
                    {s.name} ({s.empCode})
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={cycle}
                onChange={(e) => setCycle(e.target.value)}
                placeholder="Appraisal Cycle (e.g. Q4 2026)"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Attendance
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={attendanceScore}
                    onChange={(e) => setAttendanceScore(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Discipline
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={disciplineScore}
                    onChange={(e) => setDisciplineScore(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-500 mb-1">
                    Patrol/Duty
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={patrolScore}
                    onChange={(e) => setPatrolScore(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs tabular-nums text-slate-900 dark:text-white"
                  />
                </div>
              </div>
              <textarea
                rows={2}
                value={reviewerNotes}
                onChange={(e) => setReviewerNotes(e.target.value)}
                placeholder="Supervisor evaluation comments..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 py-2.5 text-xs font-semibold text-white"
              >
                Save Appraisal
              </button>
            </form>
          )}

          <div
            className={`${
              canApproveHr ? 'lg:col-span-8' : 'lg:col-span-12'
            } rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6`}
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Performance Appraisal Records ({appraisals.length})
            </h3>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {appraisals.map((ap) => (
                <div
                  key={ap.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {ap.empName} · {ap.cycle}
                    </div>
                    <div className="text-slate-500 tabular-nums mt-0.5">
                      Attendance {ap.attendanceScore ?? ap.score}/100 · Discipline{' '}
                      {ap.disciplineScore ?? ap.score}/100 · Duty {ap.patrolScore ?? ap.score}/100
                    </div>
                    {ap.reviewerNotes && (
                      <p className="text-slate-600 dark:text-slate-300 mt-1">
                        {ap.reviewerNotes}
                      </p>
                    )}
                  </div>
                  <div className="text-right tabular-nums">
                    <span className="text-lg font-bold text-blue-600 dark:text-blue-400">
                      {ap.score}
                    </span>
                    <span className="text-slate-400"> / 100</span>
                  </div>
                </div>
              ))}
              {appraisals.length === 0 && (
                <p className="py-10 text-center text-xs text-slate-500">
                  No appraisal reviews logged yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
