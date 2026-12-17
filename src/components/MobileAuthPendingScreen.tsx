import React from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  Clock,
  RefreshCw,
  LogOut,
  XCircle,
} from 'lucide-react';
import { OnboardingCandidate, UserAccount } from '../types/hrms';
import { COMPANY_DEFAULT } from '../utils/helpers';

interface MobileAuthPendingScreenProps {
  currentUser: UserAccount;
  matchedOnboarding: OnboardingCandidate | null;
  companyName: string;
  logoUrl?: string;
  checking: boolean;
  onRefreshStatus: () => void;
  onSignOut: () => Promise<void>;
}

export const MobileAuthPendingScreen: React.FC<MobileAuthPendingScreenProps> = ({
  currentUser,
  matchedOnboarding,
  companyName,
  logoUrl,
  checking,
  onRefreshStatus,
  onSignOut,
}) => {
  const isDeactivated =
    currentUser.status === 'inactive' ||
    matchedOnboarding?.accountStatus === 'inactive';
  const stage1Done = Boolean(
    currentUser.preOnboardingDone ||
      matchedOnboarding?.preOnboardingDoneByManagement
  );
  const stage2Declined = matchedOnboarding?.status === 'declined';
  const stage2Done = Boolean(
    currentUser.mobileAppAuthorized &&
      (currentUser.finalApprovedByRole === 'hr' ||
        currentUser.finalApprovedByRole === 'admin')
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-lg p-6 sm:p-8 space-y-6">
        <div className="flex items-center gap-3.5 pb-4 border-b border-slate-100 dark:border-slate-800">
          <img
            src={logoUrl || COMPANY_DEFAULT.defaultLogo}
            alt={companyName}
            className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            referrerPolicy="no-referrer"
          />
          <div>
            <h1 className="text-base font-bold text-slate-900 dark:text-white">
              {companyName}
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isDeactivated
                ? 'Employee Account Deactivated'
                : 'Employee Mobile Application Authorization Gate'}
            </p>
          </div>
        </div>

        {isDeactivated ? (
          <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 p-4 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="text-xs text-red-900 dark:text-red-200 space-y-1">
              <div className="font-semibold">
                Your Employee Access Has Been Deactivated
              </div>
              <p className="leading-relaxed">
                HR or Super Admin has marked this employee profile as <strong>Inactive / Deactivated</strong>. Contact your branch supervisor or HR to re-activate your login access.
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-900 dark:text-amber-200 space-y-1">
              <div className="font-semibold">
                Mobile Application Access Pending Authorization
              </div>
              <p className="leading-relaxed">
                Employee mobile access is strictly locked until your 13-point Pre-Onboarding is completed by an authorized Management Team member and final approval is granted by HR or Super Admin.
              </p>
            </div>
          </div>
        )}

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 p-4 space-y-2 text-xs">
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Employee</span>
            <span className="font-semibold text-slate-900 dark:text-white">
              {currentUser.name} ({currentUser.empCode})
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Account Email</span>
            <span className="text-slate-700 dark:text-slate-200 truncate">
              {currentUser.email}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-slate-500 dark:text-slate-400">Assigned Role</span>
            <span className="capitalize font-medium text-slate-700 dark:text-slate-200">
              {currentUser.role.replace('_', ' ')}
            </span>
          </div>
        </div>

        {/* 2-Stage Verification Progress */}
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            {stage1Done ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <Clock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-0.5">
              <div className="font-semibold text-slate-900 dark:text-white">
                Stage 1: Management Team Pre-Onboarding (13-Point Checklist)
              </div>
              <p className="text-slate-600 dark:text-slate-400">
                {stage1Done
                  ? `Completed by ${matchedOnboarding?.preOnboardingByName || currentUser.preOnboardingByName || 'Authorized Management Team'}`
                  : 'Pending submission by your authorized Management Team / Field Officer.'}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
            {stage2Declined ? (
              <XCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            ) : stage2Done ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <Clock className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
            )}
            <div className="text-xs space-y-0.5">
              <div className="font-semibold text-slate-900 dark:text-white">
                Stage 2: HR or Super Admin Final Approval
              </div>
              <p className="text-slate-600 dark:text-slate-400">
                {stage2Declined
                  ? 'Your onboarding application was declined by HR / Super Admin. Contact branch administration.'
                  : stage2Done
                  ? 'Final approval granted. Refreshing portal access...'
                  : 'Awaiting final verification & approval on Command Dashboard from HR or Super Admin.'}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={checking}
            onClick={onRefreshStatus}
            className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
            {checking ? 'Checking Approval...' : 'Refresh Authorization Status'}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </div>
    </div>
  );
};
