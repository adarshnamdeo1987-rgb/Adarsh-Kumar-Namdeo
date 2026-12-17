import React, { useEffect, useState } from 'react';
import {
  Building2,
  Check,
  Crosshair,
  MapPin,
  Plus,
  Ruler,
} from 'lucide-react';
import { Branch, UserAccount } from '../types/hrms';
import { getCurrentGpsPosition } from '../utils/helpers';
import {
  BranchGoogleMap,
  MapMarkedLocationPayload,
  SelectedGooglePlace,
} from './BranchGoogleMap';

interface BranchCreationWorkspaceProps {
  currentUser: UserAccount;
  branches: Branch[];
  selectedBranchId?: string;
  onSelectBranch?: (branchId: string) => void;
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
  mapHeightClassName?: string;
}

function suggestBranchCode(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9\s]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w.slice(0, 4).toUpperCase())
    .join('-');
}

export const BranchCreationWorkspace: React.FC<BranchCreationWorkspaceProps> = ({
  currentUser,
  branches,
  selectedBranchId,
  onSelectBranch,
  onCreateBranch,
  onUpdateBranchRadius,
  onUpdateBranchLocation,
  mapHeightClassName = 'h-[360px] sm:h-[400px]',
}) => {
  const canManageBranches =
    currentUser.role === 'admin' && Boolean(onCreateBranch);

  const [branchName, setBranchName] = useState('');
  const [branchCode, setBranchCode] = useState('');
  const [branchAddress, setBranchAddress] = useState('');
  const [nameEditedManually, setNameEditedManually] = useState(false);
  const [addressEditedManually, setAddressEditedManually] = useState(false);

  const [branchLat, setBranchLat] = useState(() =>
    String(branches[0]?.lat ?? 19.076)
  );
  const [branchLng, setBranchLng] = useState(() =>
    String(branches[0]?.lng ?? 72.8777)
  );
  const [branchRadius, setBranchRadius] = useState('150');
  const [savingBranch, setSavingBranch] = useState(false);
  const [pickedGooglePlace, setPickedGooglePlace] =
    useState<SelectedGooglePlace | null>(null);
  const [draftRadii, setDraftRadii] = useState<Record<string, string>>({});

  useEffect(() => {
    setDraftRadii((prev) => {
      const next = { ...prev };
      branches.forEach((b) => {
        if (next[b.id] === undefined) {
          next[b.id] = String(b.radiusMeters || 150);
        }
      });
      return next;
    });
  }, [branches]);

  const parsedLat = Number(branchLat);
  const parsedLng = Number(branchLng);
  const parsedRadius = Number(branchRadius);

  const safePreviewCoords = canManageBranches
    ? {
        lat: Number.isFinite(parsedLat) ? parsedLat : 19.076,
        lng: Number.isFinite(parsedLng) ? parsedLng : 72.8777,
        radiusMeters: Number.isFinite(parsedRadius)
          ? Math.min(50000, Math.max(20, parsedRadius))
          : 150,
      }
    : null;

  const handleApplyPlace = (place: SelectedGooglePlace) => {
    setPickedGooglePlace(place);
    setBranchName(place.name.slice(0, 120));
    setBranchAddress((place.address || place.name).slice(0, 240));
    setBranchLat(String(place.lat));
    setBranchLng(String(place.lng));
    setNameEditedManually(false);
    setAddressEditedManually(false);
    if (!branchCode.trim()) {
      const autoCode = suggestBranchCode(place.name);
      if (autoCode) setBranchCode(autoCode);
    }
  };

  const handlePreviewChange = (update: MapMarkedLocationPayload) => {
    setBranchLat(String(update.lat));
    setBranchLng(String(update.lng));
    setBranchRadius(String(update.radiusMeters));

    if (
      update.source === 'search' ||
      update.source === 'map_click' ||
      update.source === 'pin_drag' ||
      update.source === 'gps'
    ) {
      if (update.suggestedAddress || update.suggestedName) {
        const nameCandidate =
          update.suggestedName ||
          update.suggestedAddress?.split(',')[0] ||
          'Branch Location';
        const addrCandidate =
          update.suggestedAddress ||
          update.suggestedName ||
          `GPS ${update.lat}, ${update.lng}`;

        setPickedGooglePlace({
          placeId: '',
          name: nameCandidate,
          address: addrCandidate,
          lat: update.lat,
          lng: update.lng,
        });

        if (!nameEditedManually || !branchName.trim()) {
          setBranchName(nameCandidate.slice(0, 120));
          if (!branchCode.trim()) {
            const autoCode = suggestBranchCode(nameCandidate);
            if (autoCode) setBranchCode(autoCode);
          }
        }
        if (!addressEditedManually || !branchAddress.trim()) {
          setBranchAddress(addrCandidate.slice(0, 240));
        }
      } else {
        setPickedGooglePlace({
          placeId: '',
          name: branchName.trim() || 'Marked Map Pin',
          address: `GPS ${update.lat}, ${update.lng}`,
          lat: update.lat,
          lng: update.lng,
        });
      }
    }
  };

  const handleSubmitBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateBranch) return;
    if (!branchName.trim() || !branchCode.trim() || !branchAddress.trim()) {
      return;
    }
    setSavingBranch(true);
    try {
      const safeLat = Number.isFinite(parsedLat)
        ? Math.min(90, Math.max(-90, parsedLat))
        : 19.076;
      const safeLng = Number.isFinite(parsedLng)
        ? Math.min(180, Math.max(-180, parsedLng))
        : 72.8777;
      const safeRadius = Number.isFinite(parsedRadius)
        ? Math.min(50000, Math.max(20, Math.round(parsedRadius)))
        : 150;
      const cleanCode = branchCode.trim().toUpperCase().slice(0, 24);
      await onCreateBranch({
        name: branchName.trim().slice(0, 120),
        code: cleanCode,
        address: branchAddress.trim().slice(0, 240),
        lat: Number(safeLat.toFixed(6)),
        lng: Number(safeLng.toFixed(6)),
        radiusMeters: safeRadius,
        qrToken: `SEC-QR-${cleanCode}-${Math.floor(100 + Math.random() * 900)}`,
        managerUid: currentUser.uid,
        managerName: currentUser.name,
        status: 'active',
      });
      setBranchName('');
      setBranchCode('');
      setBranchAddress('');
      setNameEditedManually(false);
      setAddressEditedManually(false);
    } finally {
      setSavingBranch(false);
    }
  };

  return (
    <div className="space-y-6">
      <BranchGoogleMap
        branches={branches}
        selectedBranchId={selectedBranchId}
        onSelectBranch={onSelectBranch}
        previewCoords={safePreviewCoords}
        onPreviewChange={canManageBranches ? handlePreviewChange : undefined}
        showRadiusControls={canManageBranches}
        applyButtonLabel="Fill Branch Form with Exact Location"
        onApplyPlace={canManageBranches ? handleApplyPlace : undefined}
        heightClassName={mapHeightClassName}
        title={
          canManageBranches
            ? 'Branch Map Location Finder & Geofence Radius Builder'
            : 'Live Branches Area Map & Google Maps Search'
        }
        subtitle={
          canManageBranches
            ? 'Search any branch location on Google Maps or click anywhere on the map to drop a pin, drag the radius circle handle to set meters, and create the branch below.'
            : 'Inspect active branch geofence boundaries on Google Maps, click any pin to select a branch, or search any address.'
        }
      />

      {canManageBranches && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {/* Create Branch Form synced with Map Pin & Radius */}
          <form
            onSubmit={handleSubmitBranch}
            className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Plus className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Create New Geofenced Branch
                </h3>
              </div>
              <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                Map Pin Synced
              </span>
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Branch Name
                </label>
                <input
                  type="text"
                  required
                  value={branchName}
                  onChange={(e) => {
                    setBranchName(e.target.value);
                    setNameEditedManually(true);
                  }}
                  placeholder="Mumbai BKC Tower"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Code
                </label>
                <input
                  type="text"
                  required
                  value={branchCode}
                  onChange={(e) => setBranchCode(e.target.value)}
                  placeholder="MUM-BKC"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white uppercase"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Site Address (Auto-filled from Map or Edit Manually)
              </label>
              <input
                type="text"
                required
                value={branchAddress}
                onChange={(e) => {
                  setBranchAddress(e.target.value);
                  setAddressEditedManually(true);
                }}
                placeholder="Click map or search above to mark address..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Latitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={branchLat}
                  onChange={(e) => setBranchLat(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Longitude
                </label>
                <input
                  type="number"
                  step="any"
                  value={branchLng}
                  onChange={(e) => setBranchLng(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Radius (m)
                </label>
                <input
                  type="number"
                  min={20}
                  max={50000}
                  value={branchRadius}
                  onChange={(e) => setBranchRadius(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const pos = await getCurrentGpsPosition();
                  setBranchLat(String(pos.lat));
                  setBranchLng(String(pos.lng));
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                <Crosshair className="w-3.5 h-3.5" />
                Capture Device GPS
              </button>
              <button
                type="submit"
                disabled={savingBranch}
                className="rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap"
              >
                {savingBranch ? 'Creating...' : 'Create Branch & QR'}
              </button>
            </div>
          </form>

          {/* Existing Branches & Custom Map Radius / Pin Update */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Configured Branches &amp; Geofence Radius ({branches.length})
                </h3>
              </div>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Select a branch or apply marked map pin &amp; radius
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {branches.map((b) => {
                const draftVal = draftRadii[b.id] ?? String(b.radiusMeters);
                const draftNum = Number(draftVal);
                const isSelected = selectedBranchId === b.id;
                return (
                  <div
                    key={b.id}
                    className={`py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                      isSelected ? 'bg-blue-50/40 dark:bg-blue-950/20 -mx-2 px-2 rounded-lg' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectBranch?.(b.id);
                          setBranchLat(String(b.lat));
                          setBranchLng(String(b.lng));
                          setBranchRadius(String(b.radiusMeters));
                        }}
                        className="font-semibold text-left text-slate-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400"
                      >
                        {b.name} ({b.code})
                      </button>
                      <div className="text-slate-500 truncate mt-0.5">
                        {b.address} · GPS {b.lat}, {b.lng}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0 tabular-nums">
                      {onUpdateBranchRadius && (
                        <div className="flex items-center gap-1">
                          <Ruler className="w-3.5 h-3.5 text-slate-400" />
                          <input
                            type="number"
                            min={20}
                            max={50000}
                            value={draftVal}
                            onChange={(e) =>
                              setDraftRadii((prev) => ({
                                ...prev,
                                [b.id]: e.target.value,
                              }))
                            }
                            aria-label={`Radius in meters for ${b.name}`}
                            className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 text-xs text-slate-900 dark:text-white"
                          />
                          <span className="text-[11px] text-slate-500">m</span>
                          <button
                            type="button"
                            disabled={
                              !Number.isFinite(draftNum) ||
                              draftNum < 20 ||
                              draftNum > 50000
                            }
                            onClick={() =>
                              onUpdateBranchRadius(
                                b.id,
                                Math.min(50000, Math.max(20, Math.round(draftNum)))
                              )
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-blue-600 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
                          >
                            <Check className="w-3 h-3" />
                            Save Radius
                          </button>
                        </div>
                      )}

                      {onUpdateBranchLocation &&
                        Number.isFinite(parsedLat) &&
                        Number.isFinite(parsedLng) && (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBranchLocation(b.id, {
                                address:
                                  pickedGooglePlace?.address ||
                                  pickedGooglePlace?.name ||
                                  b.address,
                                lat: Number(parsedLat.toFixed(6)),
                                lng: Number(parsedLng.toFixed(6)),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100"
                          >
                            <MapPin className="w-3 h-3" />
                            Apply Marked Pin
                          </button>
                        )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
