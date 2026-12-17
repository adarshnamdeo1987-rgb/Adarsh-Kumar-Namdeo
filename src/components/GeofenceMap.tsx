import React from 'react';
import { Branch, PatrolLog } from '../types/hrms';
import { haversineMeters } from '../utils/helpers';

interface GeofenceMapProps {
  branch: Branch;
  currentGps?: { lat: number; lng: number } | null;
  patrols: PatrolLog[];
}

export const GeofenceMap: React.FC<GeofenceMapProps> = ({
  branch,
  currentGps,
  patrols,
}) => {
  const distanceToCenter = currentGps
    ? haversineMeters(branch.lat, branch.lng, currentGps.lat, currentGps.lng)
    : 0;
  const inside = distanceToCenter <= branch.radiusMeters;

  // Map relative lat/lng offsets into SVG 280x200 coordinate space
  const toSvgPoint = (lat: number, lng: number) => {
    const scaleDeg = Math.max(0.002, (branch.radiusMeters / 111000) * 1.6);
    const dx = ((lng - branch.lng) / scaleDeg) * 70;
    const dy = (-(lat - branch.lat) / scaleDeg) * 70;
    return {
      x: Math.max(20, Math.min(260, 140 + dx)),
      y: Math.max(20, Math.min(180, 100 + dy)),
    };
  };

  const userPt = currentGps ? toSvgPoint(currentGps.lat, currentGps.lng) : null;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
      <div className="flex items-center justify-between gap-3 mb-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-white">
            Geofence Perimeter · {branch.name}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Center {branch.lat.toFixed(4)}, {branch.lng.toFixed(4)} · Radius{' '}
            {branch.radiusMeters}m
          </p>
        </div>
        {currentGps && (
          <span
            className={`text-xs font-medium tabular-nums ${
              inside
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-red-600 dark:text-red-400'
            }`}
          >
            {inside ? 'Inside Perimeter' : 'Outside Perimeter'} ({distanceToCenter}m)
          </span>
        )}
      </div>

      <svg
        viewBox="0 0 280 200"
        className="w-full h-48 rounded-lg bg-slate-950 border border-slate-800"
        role="img"
        aria-label={`Geofence radar for ${branch.name}`}
      >
        {/* Coordinate Grid */}
        <line x1="140" y1="0" x2="140" y2="200" stroke="#1E293B" strokeWidth="1" />
        <line x1="0" y1="100" x2="280" y2="100" stroke="#1E293B" strokeWidth="1" />
        <circle cx="140" cy="100" r="88" fill="none" stroke="#1E293B" strokeWidth="1" strokeDasharray="3 3" />

        {/* Active Geofence Radius */}
        <circle
          cx="140"
          cy="100"
          r="56"
          fill="rgba(29, 78, 216, 0.14)"
          stroke="#3B82F6"
          strokeWidth="1.5"
        />

        {/* Branch HQ Pin */}
        <circle cx="140" cy="100" r="5" fill="#F8FAFC" stroke="#1D4ED8" strokeWidth="2" />
        <text x="148" y="96" fill="#CBD5E1" fontSize="8" fontFamily="monospace">
          {branch.code}
        </text>

        {/* Recent Patrol Checkpoints */}
        {patrols.slice(0, 6).map((p, i) => {
          const pt =
            p.lat && p.lng
              ? toSvgPoint(p.lat, p.lng)
              : {
                  x: 140 + Math.cos(i * 1.1) * 35,
                  y: 100 + Math.sin(i * 1.1) * 35,
                };
          return (
            <g key={p.id}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r="3.5"
                fill={p.withinGeofence ? '#10B981' : '#F59E0B'}
              />
            </g>
          );
        })}

        {/* Current Live Device Position */}
        {userPt && (
          <g>
            <circle
              cx={userPt.x}
              cy={userPt.y}
              r="7"
              fill={inside ? 'rgba(16,185,129,0.28)' : 'rgba(239,68,68,0.28)'}
            />
            <circle
              cx={userPt.x}
              cy={userPt.y}
              r="3.5"
              fill={inside ? '#10B981' : '#EF4444'}
            />
          </g>
        )}
      </svg>

      <div className="mt-2.5 flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
        <span>White dot: Branch Anchor</span>
        <span>Blue ring: {branch.radiusMeters}m Geofence</span>
        <span>Green dot: Verified Checkpoint / GPS</span>
      </div>
    </div>
  );
};
