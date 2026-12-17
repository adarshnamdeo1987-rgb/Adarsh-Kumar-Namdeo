import React from 'react';
import {
  MapPinOff,
  RefreshCw,
  LogOut,
  ShieldAlert,
  Navigation,
  CheckCircle2,
} from 'lucide-react';
import { Branch, UserAccount } from '../types/hrms';
import { COMPANY_DEFAULT } from '../utils/helpers';
import { GeofenceMap } from './GeofenceMap';

interface GeofenceLockScreenProps {
  currentUser: UserAccount;
  nearestBranch: Branch | null;
  distanceMeters: number | null;
  currentGps: { lat: number; lng: number } | null;
  gpsError: string;
  checkingGps: boolean;
  isSimulated: boolean;
  companyName: string;
  logoUrl?: string;
  onRetryGps: () => void;
  onSimulateReEnter?: () => void;
  onFullSignOut: () => void;
}

export const GeofenceLockScreen: React.FC<GeofenceLockScreenProps> = ({
  currentUser,
  nearestBranch,
  distanceMeters,
  currentGps,
  gpsError,
  checkingGps,
  isSimulated,
  companyName,
  logoUrl,
  onRetryGps,
  onSimulateReEnter,
  onFullSignOut,
}) => {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl overflow-hidden">
        <div className="p-6 sm:p-8 border-b border-slate-200 dark:border-slate-800 bg-red-50/70 dark:bg-red-950/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src={logoUrl || COMPANY_DEFAULT.defaultLogo}
              alt={companyName}
              className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
              referrerPolicy="no-referrer"
            />
            <div>
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400">
                <MapPinOff className="w-4 h-4" />
                Automatic Geofence Logout Active
              </div>
              <h1 className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
                {currentUser.name} ({currentUser.empCode})
              </h1>
            </div>
          </div>

          <button
            type="button"
            onClick={onFullSignOut}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Full Sign Out
          </button>
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <p className="font-semibold text-amber-900 dark:text-amber-200">
                You are outside the assigned site radius. Your session has been automatically logged out and active duty checked out.
              </p>
              <p className="text-amber-800 dark:text-amber-300">
                Live GPS monitoring remains active. As soon as you re-enter your assigned branch perimeter, you will be automatically signed back in.
              </p>
            </div>
          </div>

          {nearestBranch && (
            <div className="grid sm:grid-cols-3 gap-4 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <div className="text-slate-500 dark:text-slate-400">Assigned Branch</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-1">
                  {nearestBranch.name}
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Code: {nearestBranch.code}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <div className="text-slate-500 dark:text-slate-400">Allowed Radius</div>
                <div className="font-semibold text-slate-900 dark:text-white mt-1 tabular-nums">
                  {nearestBranch.radiusMeters} meters
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Site perimeter fence
                </div>
              </div>
              <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50/40 dark:bg-red-950/20 p-3.5">
                <div className="text-red-600 dark:text-red-400">Current Distance</div>
                <div className="font-bold text-red-700 dark:text-red-300 mt-1 tabular-nums">
                  {distanceMeters !== null ? `${distanceMeters} meters` : 'Locating...'}
                </div>
                <div className="text-[11px] text-red-600/80 dark:text-red-400/80 mt-0.5">
                  Return inside {nearestBranch.radiusMeters}m to auto sign in
                </div>
              </div>
            </div>
          )}

          {gpsError && (
            <div className="rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 px-4 py-3 text-xs text-red-700 dark:text-red-300">
              {gpsError}
            </div>
          )}

          {nearestBranch && (
            <GeofenceMap
              branch={nearestBranch}
              currentGps={currentGps}
              patrols={[]}
            />
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
              <Navigation className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <span>
                {isSimulated
                  ? 'GPS Simulation Active (Testing Mode)'
                  : 'Automatic GPS Perimeter Watch Active'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {(isSimulated || currentUser.role === 'admin') && onSimulateReEnter && (
                <button
                  type="button"
                  onClick={onSimulateReEnter}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Simulate Re-Enter Site Radius
                </button>
              )}

              <button
                type="button"
                disabled={checkingGps}
                onClick={onRetryGps}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${checkingGps ? 'animate-spin' : ''}`} />
                {checkingGps ? 'Checking GPS...' : 'Check GPS Now'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
