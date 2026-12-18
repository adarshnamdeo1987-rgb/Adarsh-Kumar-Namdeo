import React, { useEffect, useMemo, useState } from 'react';
import {
  ShieldCheck,
  QrCode,
  Package,
  Truck,
  Crosshair,
  Send,
  BellRing,
  Copy,
  Ban,
  Phone,
  Plus,
  Trash2,
  Download,
  CheckCircle2,
  LogIn,
  LogOut,
  Search,
  Clock,
} from 'lucide-react';
import {
  Branch,
  GatePass,
  InventoryItem,
  PatrolAlarmSchedule,
  PatrolCheckpointConfig,
  PatrolLog,
  UserAccount,
} from '../types/hrms';
import { GeofenceMap } from '../components/GeofenceMap';
import { CameraCaptureModal } from '../components/CameraCaptureModal';
import { NightPatrolAlarmCard } from '../components/NightPatrolAlarmCard';
import {
  createRecordId,
  exportCsv,
  exportGatePassReportPdf,
  exportPatrolLogsPdf,
  generateQrDataUrl,
  getCurrentGpsPosition,
  haversineMeters,
} from '../utils/helpers';

interface PatrolAndGateModuleProps {
  currentUser: UserAccount;
  branches: Branch[];
  patrols: PatrolLog[];
  gatePasses: GatePass[];
  inventory: InventoryItem[];
  patrolCheckpoints: PatrolCheckpointConfig[];
  onSavePatrolCheckpoints?: (items: PatrolCheckpointConfig[]) => Promise<void>;
  companyName?: string;
  companyEmail?: string;
  companyPhone?: string;
  initialSubTab?: 'patrol' | 'gate' | 'inventory';
  focusedGatePassId?: string | null;
  onClearFocusedGatePass?: () => void;
  onLogPatrol: (data: Omit<PatrolLog, 'id' | 'createdAt'>) => Promise<void>;
  onCreateGatePass: (
    data: Omit<GatePass, 'id' | 'createdByUid' | 'createdAt' | 'updatedAt'>,
    customId?: string
  ) => Promise<string | null>;
  onUpdateGatePassStatus: (
    passId: string,
    status: GatePass['status'],
    declineReason?: string
  ) => Promise<void>;
  onAcknowledgeDeclineAlert: (passId: string) => Promise<void>;
  onAddInventory: (
    data: Omit<InventoryItem, 'id' | 'updatedByUid' | 'createdAt' | 'updatedAt'>
  ) => Promise<void>;
  onUpdateInventoryQty: (itemId: string, quantity: number) => Promise<void>;
}

export const PatrolAndGateModule: React.FC<PatrolAndGateModuleProps> = ({
  currentUser,
  branches,
  patrols,
  gatePasses,
  inventory,
  patrolCheckpoints,
  onSavePatrolCheckpoints,
  companyName = 'SECURISE SERVICES',
  companyEmail,
  companyPhone,
  initialSubTab,
  focusedGatePassId,
  onClearFocusedGatePass,
  onLogPatrol,
  onCreateGatePass,
  onUpdateGatePassStatus,
  onAcknowledgeDeclineAlert,
  onAddInventory,
  onUpdateInventoryQty,
}) => {
  const [subTab, setSubTab] = useState<'patrol' | 'gate' | 'inventory'>(
    initialSubTab || 'patrol'
  );

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  const [branchId, setBranchId] = useState(
    currentUser.primaryBranchId || branches[0]?.id || ''
  );
  const [liveGps, setLiveGps] = useState<{ lat: number; lng: number } | null>(
    null
  );
  const [checkpointName, setCheckpointName] = useState(
    patrolCheckpoints[0]?.name || 'Main Perimeter Gate'
  );
  const [newCheckpointName, setNewCheckpointName] = useState('');
  const [newCheckpointScope, setNewCheckpointScope] = useState<'branch' | 'all'>('branch');
  const [savingCheckpoints, setSavingCheckpoints] = useState(false);
  const [checkpointQrUrl, setCheckpointQrUrl] = useState('');
  const [patrolNotes, setPatrolNotes] = useState('');
  const [showQrModal, setShowQrModal] = useState(false);

  // Gate Pass Form
  const [passType, setPassType] = useState<'visitor' | 'vendor' | 'delivery'>(
    'visitor'
  );
  const [visitorName, setVisitorName] = useState('');
  const [visitorPhone, setVisitorPhone] = useState('');
  const [company, setCompany] = useState('');
  const [purpose, setPurpose] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [hostName, setHostName] = useState('');
  const [concernPersonPhone, setConcernPersonPhone] = useState('');
  const [passQrMap, setPassQrMap] = useState<Record<string, string>>({});
  const [lastWhatsappDispatch, setLastWhatsappDispatch] = useState<{
    passId: string;
    qrCode: string;
    visitorName: string;
    passType: GatePass['passType'];
    concernPersonName: string;
    concernPersonPhone: string;
    waUrl: string;
    approvalUrl: string;
  } | null>(null);
  const [copiedPassId, setCopiedPassId] = useState<string | null>(null);
  const [gateFilter, setGateFilter] = useState<
    'all' | 'approved' | 'checked_in' | 'pending' | 'closed'
  >('all');
  const [gateTypeFilter, setGateTypeFilter] = useState<
    'all' | 'visitor' | 'vendor' | 'delivery'
  >('all');
  const [gateSearch, setGateSearch] = useState('');
  const [updatingPassId, setUpdatingPassId] = useState<string | null>(null);

  // Inventory Form
  const [itemName, setItemName] = useState('');
  const [category, setCategory] = useState('Communication');
  const [serialCode, setSerialCode] = useState('');
  const [quantity, setQuantity] = useState('5');
  const [assignedToName, setAssignedToName] = useState('');

  const activeBranch = branches.find((b) => b.id === branchId) || branches[0];
  const canDownloadReports =
    currentUser.role !== 'client' ||
    currentUser.permissions.includes('view_and_download');
  const canManageCheckpoints =
    Boolean(onSavePatrolCheckpoints) &&
    ['admin', 'hr', 'branch_manager', 'supervisor'].includes(currentUser.role);
  const canVerifyGatePass =
    currentUser.role === 'client' ||
    ['admin', 'hr', 'branch_manager', 'supervisor'].includes(currentUser.role) ||
    currentUser.permissions.includes('approve_gate_pass');
  const canCheckInOutGate =
    currentUser.role !== 'client' ||
    currentUser.permissions.includes('approve_gate_pass');

  const handleGateAction = async (
    passId: string,
    nextStatus: GatePass['status'],
    reason?: string
  ) => {
    setUpdatingPassId(passId);
    try {
      await onUpdateGatePassStatus(passId, nextStatus, reason);
    } finally {
      setUpdatingPassId((prev) => (prev === passId ? null : prev));
    }
  };

  const formatPassTime = (iso?: string) => {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString([], {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const availableCheckpoints = useMemo(
    () =>
      patrolCheckpoints.filter(
        (cp) => cp.branchId === 'all' || !activeBranch || cp.branchId === activeBranch.id
      ),
    [patrolCheckpoints, activeBranch]
  );

  useEffect(() => {
    if (
      availableCheckpoints.length > 0 &&
      !availableCheckpoints.some((cp) => cp.name === checkpointName)
    ) {
      setCheckpointName(availableCheckpoints[0].name);
    }
  }, [availableCheckpoints, checkpointName]);

  useEffect(() => {
    let active = true;
    const selectedCp = availableCheckpoints.find((cp) => cp.name === checkpointName);
    const qrPayload =
      selectedCp?.qrCode ||
      `PATROL:${activeBranch?.code || 'HQ'}:${checkpointName || 'Checkpoint'}`;
    generateQrDataUrl(qrPayload).then((url) => {
      if (active) setCheckpointQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [availableCheckpoints, activeBranch?.code, checkpointName]);

  const handleAddPatrolCheckpoint = async () => {
    if (!onSavePatrolCheckpoints || !newCheckpointName.trim()) return;
    const cleanName = newCheckpointName.trim();
    const targetBranchId =
      newCheckpointScope === 'all' ? 'all' : activeBranch?.id || 'all';
    if (
      patrolCheckpoints.some(
        (cp) =>
          cp.name.toLowerCase() === cleanName.toLowerCase() &&
          (cp.branchId === targetBranchId || cp.branchId === 'all')
      )
    ) {
      return;
    }
    const next: PatrolCheckpointConfig[] = [
      ...patrolCheckpoints,
      {
        id: createRecordId('cp'),
        name: cleanName,
        branchId: targetBranchId,
        qrCode: `PATROL:${targetBranchId === 'all' ? 'ALL' : activeBranch?.code || 'BR'}:${cleanName.slice(0, 20).toUpperCase().replace(/\s+/g, '_')}`,
      },
    ];
    setSavingCheckpoints(true);
    try {
      await onSavePatrolCheckpoints(next);
      setCheckpointName(cleanName);
      setNewCheckpointName('');
    } finally {
      setSavingCheckpoints(false);
    }
  };

  const handleRemovePatrolCheckpoint = async (cpId: string) => {
    if (!onSavePatrolCheckpoints) return;
    const next = patrolCheckpoints.filter((cp) => cp.id !== cpId);
    setSavingCheckpoints(true);
    try {
      await onSavePatrolCheckpoints(next);
    } finally {
      setSavingCheckpoints(false);
    }
  };

  const handleSavePatrolAlarmSchedule = async (schedule: PatrolAlarmSchedule) => {
    if (!onSavePatrolCheckpoints || !activeBranch) return;
    const schedulePatch = {
      alarmEnabled: schedule.enabled,
      patrolStartTime: schedule.startTime,
      patrolEndTime: schedule.endTime,
      alarmIntervalHours: schedule.intervalHours,
    };

    const hasBranchSpecific = patrolCheckpoints.some(
      (cp) => cp.branchId === activeBranch.id
    );

    let next: PatrolCheckpointConfig[];
    if (patrolCheckpoints.length === 0) {
      next = [
        {
          id: createRecordId('cp'),
          name: 'Main Perimeter Gate',
          branchId: activeBranch.id,
          qrCode: `PATROL:${activeBranch.code}:MAIN_PERIMETER_GATE`,
          ...schedulePatch,
        },
      ];
    } else if (hasBranchSpecific) {
      next = patrolCheckpoints.map((cp) =>
        cp.branchId === activeBranch.id ? { ...cp, ...schedulePatch } : cp
      );
    } else {
      next = patrolCheckpoints.map((cp) =>
        cp.branchId === 'all' ? { ...cp, ...schedulePatch } : cp
      );
    }

    await onSavePatrolCheckpoints(next);
  };

  useEffect(() => {
    if (initialSubTab) {
      setSubTab(initialSubTab);
    }
  }, [initialSubTab]);

  useEffect(() => {
    if (!branchId && branches[0]?.id) setBranchId(branches[0].id);
  }, [branches, branchId]);

  const recentConcernContacts = useMemo(() => {
    const map = new Map<string, string>();
    for (const gp of gatePasses) {
      if (gp.hostName && gp.concernPersonPhone && !map.has(gp.hostName)) {
        map.set(gp.hostName, gp.concernPersonPhone);
      }
    }
    return Array.from(map.entries()).map(([name, phone]) => ({ name, phone }));
  }, [gatePasses]);

  const formatWaPhone = (raw: string) => {
    const digits = raw.replace(/[^0-9]/g, '');
    if (!digits) return '';
    return digits.length === 10 ? `91${digits}` : digits;
  };

  const buildGateApprovalUrl = (passId: string) =>
    `${window.location.origin}/?gatePassId=${encodeURIComponent(passId)}`;

  const buildConcernPersonWaUrl = (params: {
    passId: string;
    qrCode: string;
    passType: GatePass['passType'];
    visitorName: string;
    visitorPhone?: string;
    company?: string;
    purpose: string;
    vehicleNo?: string;
    branchName: string;
    concernPersonName: string;
    concernPersonPhone: string;
  }) => {
    const waDigits = formatWaPhone(params.concernPersonPhone);
    if (!waDigits) return '';
    const approvalUrl = buildGateApprovalUrl(params.passId);
    const lines = [
      `*${companyName} — Gate Pass Approval Request*`,
      `Pass Code: ${params.qrCode}`,
      `Entry Type: ${params.passType.toUpperCase()}`,
      `Site / Branch: ${params.branchName}`,
      `Concern Person: ${params.concernPersonName}`,
      `Visitor / Vendor Name: ${params.visitorName}${params.company ? ` (${params.company})` : ''}`,
      params.visitorPhone ? `Visitor Mobile: ${params.visitorPhone}` : '',
      params.vehicleNo ? `Vehicle No.: ${params.vehicleNo}` : '',
      `Purpose: ${params.purpose}`,
      '',
      `Please APPROVE or DECLINE entry here:`,
      approvalUrl,
    ]
      .filter(Boolean)
      .join('\n');
    return `https://wa.me/${waDigits}?text=${encodeURIComponent(lines)}`;
  };

  useEffect(() => {
    let active = true;
    async function genQrs() {
      const next: Record<string, string> = {};
      for (const gp of gatePasses.slice(0, 12)) {
        next[gp.id] = await generateQrDataUrl(gp.qrCode);
      }
      if (active) setPassQrMap(next);
    }
    if (gatePasses.length > 0) genQrs();
    return () => {
      active = false;
    };
  }, [gatePasses]);

  const handleTrackGps = async () => {
    const pos = await getCurrentGpsPosition();
    setLiveGps({ lat: pos.lat, lng: pos.lng });
  };

  const handleSubmitPatrol = async (qrVerified: boolean) => {
    if (!activeBranch) return;
    const pos = liveGps || (await getCurrentGpsPosition());
    setLiveGps({ lat: pos.lat, lng: pos.lng });
    const dist = haversineMeters(
      activeBranch.lat,
      activeBranch.lng,
      pos.lat,
      pos.lng
    );
    const inside = dist <= activeBranch.radiusMeters;
    await onLogPatrol({
      guardUid: currentUser.uid,
      guardName: currentUser.name,
      branchId: activeBranch.id,
      checkpointName: checkpointName.trim() || 'Perimeter Checkpoint',
      qrVerified,
      lat: pos.lat,
      lng: pos.lng,
      withinGeofence: inside,
      notes: patrolNotes.trim(),
      status: inside && qrVerified ? 'verified' : 'flagged',
      patrolTime: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
      }),
    });
    setPatrolNotes('');
  };

  const triggerWhatsAppLink = (url: string) => {
    if (!url || typeof document === 'undefined') return;
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleGateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !activeBranch ||
      !visitorName.trim() ||
      !purpose.trim() ||
      !concernPersonPhone.trim()
    ) {
      return;
    }

    const passId = createRecordId('gp');
    const qrCode = `GP-${activeBranch.code}-${Date.now().toString().slice(-5)}`;
    const resolvedConcernName = hostName.trim() || 'Concern Person';
    const cleanConcernPhone = concernPersonPhone.trim();
    const waUrl = buildConcernPersonWaUrl({
      passId,
      qrCode,
      passType,
      visitorName: visitorName.trim(),
      visitorPhone: visitorPhone.trim(),
      company: company.trim(),
      purpose: purpose.trim(),
      vehicleNo: vehicleNo.trim(),
      branchName: activeBranch.name,
      concernPersonName: resolvedConcernName,
      concernPersonPhone: cleanConcernPhone,
    });

    const createdId = await onCreateGatePass(
      {
        branchId: activeBranch.id,
        passType,
        visitorName: visitorName.trim(),
        phone: visitorPhone.trim(),
        company: company.trim(),
        purpose: purpose.trim(),
        vehicleNo: vehicleNo.trim(),
        hostName: resolvedConcernName,
        concernPersonPhone: cleanConcernPhone,
        whatsappSent: Boolean(waUrl),
        whatsappSentAt: new Date().toISOString(),
        qrCode,
        status: 'pending',
        approvedByName: '',
      },
      passId
    );

    if (createdId && waUrl) {
      setLastWhatsappDispatch({
        passId: createdId,
        qrCode,
        visitorName: visitorName.trim(),
        passType,
        concernPersonName: resolvedConcernName,
        concernPersonPhone: cleanConcernPhone,
        waUrl,
        approvalUrl: buildGateApprovalUrl(createdId),
      });
      triggerWhatsAppLink(waUrl);
    }

    setVisitorName('');
    setVisitorPhone('');
    setCompany('');
    setPurpose('');
    setVehicleNo('');
    setHostName('');
    setConcernPersonPhone('');
  };

  const handleInventorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranch || !itemName.trim()) return;
    await onAddInventory({
      branchId: activeBranch.id,
      itemName: itemName.trim(),
      category,
      serialCode: serialCode.trim(),
      quantity: Math.max(0, Number(quantity) || 1),
      assignedToName: assignedToName.trim() || 'Branch Store',
      condition: 'operational',
    });
    setItemName('');
    setSerialCode('');
    setAssignedToName('');
  };

  const branchPatrols = patrols.filter(
    (p) => !activeBranch || p.branchId === activeBranch.id
  );
  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  const unreadDeclinedAlerts = gatePasses.filter(
    (g) => g.status === 'declined' && g.guardAlertUnread !== false
  );
  const focusedPass = focusedGatePassId
    ? gatePasses.find((g) => g.id === focusedGatePassId) || null
    : null;

  const gateCounts = useMemo(() => {
    let approved = 0;
    let checkedIn = 0;
    let pending = 0;
    let closed = 0;
    for (const g of gatePasses) {
      if (g.status === 'approved') approved++;
      else if (g.status === 'checked_in') checkedIn++;
      else if (g.status === 'pending') pending++;
      else closed++;
    }
    return { approved, checkedIn, pending, closed };
  }, [gatePasses]);

  const filteredGatePasses = useMemo(() => {
    const q = gateSearch.trim().toLowerCase();
    return gatePasses.filter((gp) => {
      if (gateTypeFilter !== 'all' && gp.passType !== gateTypeFilter) return false;
      if (gateFilter === 'approved' && gp.status !== 'approved') return false;
      if (gateFilter === 'checked_in' && gp.status !== 'checked_in') return false;
      if (gateFilter === 'pending' && gp.status !== 'pending') return false;
      if (
        gateFilter === 'closed' &&
        gp.status !== 'checked_out' &&
        gp.status !== 'declined'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        gp.visitorName.toLowerCase().includes(q) ||
        (gp.company || '').toLowerCase().includes(q) ||
        (gp.vehicleNo || '').toLowerCase().includes(q) ||
        (gp.qrCode || '').toLowerCase().includes(q) ||
        (gp.hostName || '').toLowerCase().includes(q) ||
        gp.passType.toLowerCase().includes(q)
      );
    });
  }, [gatePasses, gateFilter, gateTypeFilter, gateSearch]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">
            Night Patrolling, Gate Pass & Inventory
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            GPS-verified security checkpoints, concern-person WhatsApp gate pass approval, and equipment tracking.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          {(
            [
              { id: 'patrol', label: 'Night Patrolling' },
              {
                id: 'gate',
                label:
                  unreadDeclinedAlerts.length > 0
                    ? `Gate Passes (${unreadDeclinedAlerts.length} Alert)`
                    : 'Gate Passes',
              },
              { id: 'inventory', label: 'Premises Inventory' },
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

      {/* Shared Branch Selector */}
      {branches.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
            Selected Branch:
          </label>
          <select
            value={activeBranch?.id || ''}
            onChange={(e) => setBranchId(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-900 dark:text-white"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.code})
              </option>
            ))}
          </select>
        </div>
      )}

      {/* TAB 1: NIGHT PATROLLING & LIVE GPS */}
      {subTab === 'patrol' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-5">
            {activeBranch && (
              <GeofenceMap
                branch={activeBranch}
                currentGps={liveGps}
                patrols={branchPatrols}
              />
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Log Night Patrol Checkpoint
                </h3>
                <button
                  type="button"
                  onClick={handleTrackGps}
                  className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
                >
                  <Crosshair className="w-3.5 h-3.5" />
                  Refresh GPS
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Checkpoint Name
                </label>
                <select
                  value={checkpointName}
                  onChange={(e) => setCheckpointName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                >
                  {availableCheckpoints.length > 0 ? (
                    availableCheckpoints.map((cp) => (
                      <option key={cp.id} value={cp.name}>
                        {cp.name} {cp.branchId === 'all' ? '(All Branches)' : ''}
                      </option>
                    ))
                  ) : (
                    <option value="Main Perimeter Gate">Main Perimeter Gate</option>
                  )}
                </select>
              </div>

              {checkpointQrUrl && (
                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={checkpointQrUrl}
                      alt={`QR for ${checkpointName}`}
                      className="w-12 h-12 rounded bg-white p-0.5 border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {checkpointName}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Site Checkpoint QR Sticker
                      </div>
                    </div>
                  </div>
                  <a
                    href={checkpointQrUrl}
                    download={`patrol-qr-${checkpointName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    QR PNG
                  </a>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Observation Notes
                </label>
                <textarea
                  rows={2}
                  value={patrolNotes}
                  onChange={(e) => setPatrolNotes(e.target.value)}
                  placeholder="All perimeter lights active, seals intact..."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={!activeBranch}
                  onClick={() => setShowQrModal(true)}
                  className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                >
                  <QrCode className="w-4 h-4" />
                  Scan Checkpoint QR
                </button>
                <button
                  type="button"
                  disabled={!activeBranch}
                  onClick={() => handleSubmitPatrol(false)}
                  className="min-h-[42px] inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                >
                  <ShieldCheck className="w-4 h-4" />
                  GPS-Only Log
                </button>
              </div>
            </div>

            {activeBranch && (
              <NightPatrolAlarmCard
                branchId={activeBranch.id}
                branchName={activeBranch.name}
                assignedCheckpoints={availableCheckpoints}
                branchPatrols={branchPatrols}
                canSaveBranchSchedule={canManageCheckpoints}
                onSaveBranchSchedule={
                  onSavePatrolCheckpoints ? handleSavePatrolAlarmSchedule : undefined
                }
                onScanCheckpoint={(cpName) => {
                  setCheckpointName(cpName);
                  setShowQrModal(true);
                }}
              />
            )}

            {canManageCheckpoints && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Manage Night Patrol Checkpoints ({availableCheckpoints.length})
                  </h4>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={newCheckpointName}
                    onChange={(e) => setNewCheckpointName(e.target.value)}
                    placeholder="Add checkpoint (e.g. Fuel Tank Yard)"
                    className="flex-1 min-w-[160px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                  <select
                    value={newCheckpointScope}
                    onChange={(e) =>
                      setNewCheckpointScope(e.target.value as 'branch' | 'all')
                    }
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="branch">
                      {activeBranch ? activeBranch.code : 'This Branch'}
                    </option>
                    <option value="all">All Branches</option>
                  </select>
                  <button
                    type="button"
                    disabled={savingCheckpoints || !newCheckpointName.trim()}
                    onClick={handleAddPatrolCheckpoint}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </div>

                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {availableCheckpoints.map((cp) => (
                    <div
                      key={cp.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-slate-800 dark:text-slate-100">
                          {cp.name}
                        </span>
                        <span className="ml-2 text-[10px] text-slate-500">
                          {cp.branchId === 'all'
                            ? 'Global'
                            : branchMap.get(cp.branchId) || cp.branchId}
                        </span>
                      </div>
                      <button
                        type="button"
                        disabled={savingCheckpoints}
                        onClick={() => handleRemovePatrolCheckpoint(cp.id)}
                        aria-label={`Remove ${cp.name}`}
                        className="text-red-500 hover:text-red-700 p-1 shrink-0 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  {availableCheckpoints.length === 0 && (
                    <p className="text-[11px] text-slate-500 py-2">
                      No checkpoints configured. Add one above.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Night Patrol Verification Log ({branchPatrols.length})
              </h3>
              {canDownloadReports && branchPatrols.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      exportCsv(
                        `securise-patrol-${activeBranch?.code || 'all'}.csv`,
                        [
                          'Guard',
                          'Branch',
                          'Checkpoint',
                          'Time',
                          'QR Verified',
                          'Within Geofence',
                          'Notes',
                          'Status',
                        ],
                        branchPatrols.map((p) => [
                          p.guardName,
                          branchMap.get(p.branchId) || p.branchId,
                          p.checkpointName,
                          p.patrolTime,
                          p.qrVerified ? 'Yes' : 'No',
                          p.withinGeofence ? 'Inside' : 'Outside',
                          p.notes || '',
                          p.status,
                        ])
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Download className="w-3.5 h-3.5" />
                    CSV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportPatrolLogsPdf(
                        branchPatrols,
                        branches,
                        activeBranch ? activeBranch.name : 'All Branches',
                        companyName,
                        companyEmail,
                        companyPhone
                      )
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Patrol PDF
                  </button>
                </div>
              )}
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4 font-medium">Guard</th>
                    <th className="py-2 pr-4 font-medium">Checkpoint</th>
                    <th className="py-2 pr-4 font-medium">Time</th>
                    <th className="py-2 pr-4 font-medium">GPS & QR</th>
                    <th className="py-2 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {branchPatrols.map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 pr-4 font-medium text-slate-900 dark:text-white">
                        {p.guardName}
                      </td>
                      <td className="py-3 pr-4 text-slate-700 dark:text-slate-300">
                        <div>{p.checkpointName}</div>
                        {p.notes && (
                          <div className="text-[11px] text-slate-400 truncate max-w-[200px]">
                            {p.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 pr-4 tabular-nums text-slate-600 dark:text-slate-300">
                        {p.patrolTime}
                      </td>
                      <td className="py-3 pr-4 tabular-nums text-slate-600 dark:text-slate-300">
                        {p.withinGeofence ? 'In Zone' : 'Out Zone'} ·{' '}
                        {p.qrVerified ? 'QR OK' : 'No QR'}
                      </td>
                      <td className="py-3 text-right font-medium capitalize">
                        <span
                          className={
                            p.status === 'verified'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }
                        >
                          {p.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {branchPatrols.length === 0 && (
                <p className="py-10 text-center text-xs text-slate-500">
                  No patrol checkpoints logged for this branch yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: GATE PASS MANAGEMENT */}
      {subTab === 'gate' && (
        <div className="space-y-5">
          {/* Guard Notification Banner for Declined / Cancelled Gate Passes */}
          {unreadDeclinedAlerts.length > 0 && (
            <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/60 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-red-700 dark:text-red-300 text-xs font-bold uppercase tracking-wider">
                <BellRing className="w-4 h-4 shrink-0" />
                <span>
                  Guard Alert: {unreadDeclinedAlerts.length} Gate Entry Request
                  {unreadDeclinedAlerts.length > 1 ? 's' : ''} Cancelled by Concern Person
                </span>
              </div>
              <div className="space-y-2">
                {unreadDeclinedAlerts.map((gp) => (
                  <div
                    key={gp.id}
                    className="rounded-lg bg-white dark:bg-slate-900 border border-red-200 dark:border-red-900 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="text-xs space-y-0.5">
                      <div className="font-semibold text-red-700 dark:text-red-400 flex items-center gap-1.5">
                        <Ban className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          ENTRY CANCELLED · {gp.passType.toUpperCase()} —{' '}
                          {gp.visitorName}
                          {gp.company ? ` (${gp.company})` : ''}
                        </span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">
                        Pass {gp.qrCode} · Concern Person:{' '}
                        <strong>
                          {gp.hostName || 'Concern Person'}{' '}
                          {gp.concernPersonPhone
                            ? `(${gp.concernPersonPhone})`
                            : ''}
                        </strong>{' '}
                        · Reason: {gp.declineReason || 'Declined by concern person'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onAcknowledgeDeclineAlert(gp.id)}
                      className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700 whitespace-nowrap shrink-0"
                    >
                      Acknowledge Alert
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Focused Gate Pass Info Card with Check-In / Check-Out & Approval Actions */}
          {focusedPass && (
            <div className="rounded-xl border-2 border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-300">
                  Gate Pass Reference · {focusedPass.qrCode}
                </div>
                {onClearFocusedGatePass && (
                  <button
                    type="button"
                    onClick={onClearFocusedGatePass}
                    className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
                  >
                    Dismiss
                  </button>
                )}
              </div>
              <div className="grid sm:grid-cols-2 gap-2 text-xs text-slate-800 dark:text-slate-200">
                <div>
                  <strong>Entry Type:</strong>{' '}
                  <span className="uppercase">{focusedPass.passType}</span>
                </div>
                <div>
                  <strong>Visitor / Vendor / Courier:</strong>{' '}
                  {focusedPass.visitorName}
                  {focusedPass.company ? ` (${focusedPass.company})` : ''}
                </div>
                <div>
                  <strong>Purpose:</strong> {focusedPass.purpose}
                </div>
                <div>
                  <strong>Concern Person:</strong>{' '}
                  {focusedPass.hostName || '-'} (
                  {focusedPass.concernPersonPhone || 'N/A'})
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Status:{' '}
                  <span className="uppercase">
                    {focusedPass.status === 'pending'
                      ? 'Pending Approval'
                      : focusedPass.status === 'declined'
                      ? 'ENTRY CANCELLED (DECLINED)'
                      : focusedPass.status.replace('_', ' ')}
                  </span>
                  {focusedPass.checkInTime && (
                    <span className="ml-2 font-normal text-slate-500">
                      · In: {formatPassTime(focusedPass.checkInTime)}
                    </span>
                  )}
                  {focusedPass.checkOutTime && (
                    <span className="ml-2 font-normal text-slate-500">
                      · Out: {formatPassTime(focusedPass.checkOutTime)}
                    </span>
                  )}
                </p>

                <div className="flex flex-wrap items-center gap-2">
                  {focusedPass.status === 'pending' && canVerifyGatePass && (
                    <>
                      <button
                        type="button"
                        disabled={updatingPassId === focusedPass.id}
                        onClick={() => handleGateAction(focusedPass.id, 'approved')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Approve Entry
                      </button>
                      <button
                        type="button"
                        disabled={updatingPassId === focusedPass.id}
                        onClick={() =>
                          handleGateAction(
                            focusedPass.id,
                            'declined',
                            'Declined at Gate Desk'
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 dark:border-red-800 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Decline
                      </button>
                    </>
                  )}
                  {focusedPass.status === 'approved' && canCheckInOutGate && (
                    <button
                      type="button"
                      disabled={updatingPassId === focusedPass.id}
                      onClick={() => handleGateAction(focusedPass.id, 'checked_in')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      {updatingPassId === focusedPass.id ? 'Checking In...' : 'Check In'}
                    </button>
                  )}
                  {focusedPass.status === 'checked_in' && canCheckInOutGate && (
                    <button
                      type="button"
                      disabled={updatingPassId === focusedPass.id}
                      onClick={() => handleGateAction(focusedPass.id, 'checked_out')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      {updatingPassId === focusedPass.id ? 'Checking Out...' : 'Check Out'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Last WhatsApp Dispatch Confirmation Banner */}
          {lastWhatsappDispatch && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-emerald-900 dark:text-emerald-200 space-y-0.5">
                <div className="font-semibold">
                  WhatsApp Approval Request Prepared for Concern Person
                </div>
                <div>
                  {lastWhatsappDispatch.passType.toUpperCase()} Pass{' '}
                  <strong>{lastWhatsappDispatch.qrCode}</strong> ({lastWhatsappDispatch.visitorName}) →{' '}
                  <strong>
                    {lastWhatsappDispatch.concernPersonName} (
                    {lastWhatsappDispatch.concernPersonPhone})
                  </strong>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={lastWhatsappDispatch.waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send via WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(lastWhatsappDispatch.approvalUrl);
                    setCopiedPassId(lastWhatsappDispatch.passId);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700 px-3 py-1.5 text-xs font-medium text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copiedPassId === lastWhatsappDispatch.passId
                    ? 'Link Copied'
                    : 'Copy Approval Link'}
                </button>
              </div>
            </div>
          )}

          <div className="grid lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleGateSubmit}
              className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
            >
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  New Visitor / Vendor / Delivery Entry
                </h3>
              </div>

              <div className="flex gap-1.5">
                {(['visitor', 'vendor', 'delivery'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setPassType(t)}
                    className={`flex-1 rounded-lg py-2 text-xs font-medium capitalize ${
                      passType === t
                        ? 'bg-slate-900 dark:bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <input
                type="text"
                required
                value={visitorName}
                onChange={(e) => setVisitorName(e.target.value)}
                placeholder="Visitor / Vendor / Courier Full Name *"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={visitorPhone}
                  onChange={(e) => setVisitorPhone(e.target.value)}
                  placeholder="Visitor Mobile No."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
                />
                <input
                  type="text"
                  value={vehicleNo}
                  onChange={(e) => setVehicleNo(e.target.value)}
                  placeholder="Vehicle No."
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white uppercase"
                />
              </div>
              <input
                type="text"
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Organization / Vendor / Courier Co."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />
              <input
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                placeholder="Purpose of Visit / Material Details *"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              />

              {/* Concern Person Verification & WhatsApp Number */}
              <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-3 space-y-2.5">
                <div className="text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                  Concern Person Verification (WhatsApp Approval)
                </div>
                <input
                  type="text"
                  list="concern-persons-list"
                  value={hostName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setHostName(val);
                    const match = recentConcernContacts.find(
                      (c) => c.name.toLowerCase() === val.toLowerCase()
                    );
                    if (match && !concernPersonPhone) {
                      setConcernPersonPhone(match.phone);
                    }
                  }}
                  placeholder="Concern Person / Host Name"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
                <datalist id="concern-persons-list">
                  {recentConcernContacts.map((c) => (
                    <option key={c.name} value={c.name} />
                  ))}
                </datalist>
                <div>
                  <input
                    type="tel"
                    required
                    value={concernPersonPhone}
                    onChange={(e) => setConcernPersonPhone(e.target.value)}
                    placeholder="Concern Person WhatsApp Mobile No. *"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white tabular-nums"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Approval link will be sent directly via WhatsApp after creation.
                  </p>
                </div>
              </div>

              <button
                type="submit"
                disabled={!activeBranch}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                Create Pass & Send WhatsApp Approval
              </button>
            </form>

            <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Gate Entry Records &amp; Check-In / Check-Out ({filteredGatePasses.length})
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative flex-1 sm:w-52">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={gateSearch}
                      onChange={(e) => setGateSearch(e.target.value)}
                      placeholder="Search visitor, vendor, QR..."
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  {canDownloadReports && filteredGatePasses.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          exportCsv(
                            `securise-gate-pass-entry-exit-${Date.now()}.csv`,
                            [
                              'Pass Code',
                              'Type',
                              'Branch',
                              'Visitor / Vendor',
                              'Company',
                              'Visitor Mobile',
                              'Vehicle No.',
                              'Purpose',
                              'Concern Person',
                              'Concern Mobile',
                              'WhatsApp Sent',
                              'Approved By',
                              'Check-In Time',
                              'Check-In By',
                              'Check-Out Time',
                              'Check-Out By',
                              'Status',
                              'Decline Reason',
                            ],
                            filteredGatePasses.map((gp) => [
                              gp.qrCode,
                              gp.passType,
                              branchMap.get(gp.branchId) || gp.branchId,
                              gp.visitorName,
                              gp.company || '',
                              gp.phone || '',
                              gp.vehicleNo || '',
                              gp.purpose,
                              gp.hostName || '',
                              gp.concernPersonPhone || '',
                              gp.whatsappSent ? 'Yes' : 'No',
                              gp.approvedByName || '',
                              gp.checkInTime || '',
                              gp.checkInByName || '',
                              gp.checkOutTime || '',
                              gp.checkOutByName || '',
                              gp.status,
                              gp.declineReason || '',
                            ])
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        CSV
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          exportGatePassReportPdf(
                            filteredGatePasses,
                            branches,
                            `Type: ${gateTypeFilter.toUpperCase()} · Filter: ${gateFilter.toUpperCase()} · ${filteredGatePasses.length} Passes`,
                            companyName,
                            companyEmail,
                            companyPhone
                          )
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Entry/Exit PDF
                      </button>
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      { id: 'all', label: `All (${gatePasses.length})` },
                      { id: 'approved', label: `Ready to Check In (${gateCounts.approved})` },
                      { id: 'checked_in', label: `Inside / Checked In (${gateCounts.checkedIn})` },
                      { id: 'pending', label: `Pending Approval (${gateCounts.pending})` },
                      { id: 'closed', label: `Checked Out / Closed (${gateCounts.closed})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setGateFilter(f.id)}
                      className={`rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors ${
                        gateFilter === f.id
                          ? 'bg-slate-900 dark:bg-blue-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <select
                  value={gateTypeFilter}
                  onChange={(e) =>
                    setGateTypeFilter(
                      e.target.value as 'all' | 'visitor' | 'vendor' | 'delivery'
                    )
                  }
                  aria-label="Filter by pass type"
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-[11px] font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="all">All Types</option>
                  <option value="visitor">Visitors Only</option>
                  <option value="vendor">Vendors Only</option>
                  <option value="delivery">Delivery Only</option>
                </select>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredGatePasses.map((gp) => {
                  const branchName = branchMap.get(gp.branchId) || gp.branchId;
                  const waUrl = gp.concernPersonPhone
                    ? buildConcernPersonWaUrl({
                        passId: gp.id,
                        qrCode: gp.qrCode,
                        passType: gp.passType,
                        visitorName: gp.visitorName,
                        visitorPhone: gp.phone,
                        company: gp.company,
                        purpose: gp.purpose,
                        vehicleNo: gp.vehicleNo,
                        branchName,
                        concernPersonName: gp.hostName || 'Concern Person',
                        concernPersonPhone: gp.concernPersonPhone,
                      })
                    : '';

                  return (
                    <div
                      key={gp.id}
                      className={`py-4 space-y-2.5 ${
                        gp.status === 'declined'
                          ? 'bg-red-50/40 dark:bg-red-950/15 -mx-3 px-3 rounded-lg'
                          : ''
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5">
                          {passQrMap[gp.id] && (
                            <img
                              src={passQrMap[gp.id]}
                              alt={gp.qrCode}
                              className={`w-14 h-14 rounded-lg border border-slate-200 bg-white p-0.5 shrink-0 ${
                                gp.status === 'declined' ? 'opacity-45 grayscale' : ''
                              }`}
                            />
                          )}
                          <div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              <span className="uppercase font-semibold">
                                {gp.passType}
                              </span>{' '}
                              · {branchName} ·{' '}
                              <span className="font-mono">{gp.qrCode}</span>
                            </div>
                            <h4
                              className={`text-sm font-semibold mt-0.5 ${
                                gp.status === 'declined'
                                  ? 'line-through text-red-700 dark:text-red-400'
                                  : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {gp.visitorName}{' '}
                              {gp.company ? `(${gp.company})` : ''}
                            </h4>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              {gp.purpose}{' '}
                              {gp.vehicleNo ? `· Vehicle: ${gp.vehicleNo}` : ''}
                            </p>
                            {(gp.hostName || gp.concernPersonPhone) && (
                              <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                <span className="inline-flex items-center gap-1">
                                  <Phone className="w-3 h-3" />
                                  Concern Person:{' '}
                                  <strong className="text-slate-700 dark:text-slate-200">
                                    {gp.hostName || 'Assigned Host'}
                                    {gp.concernPersonPhone
                                      ? ` (${gp.concernPersonPhone})`
                                      : ''}
                                  </strong>
                                </span>
                                {gp.whatsappSent && (
                                  <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                    · WhatsApp Sent
                                  </span>
                                )}
                              </div>
                            )}
                            {(gp.approvedByName || gp.checkInTime || gp.checkOutTime) && gp.status !== 'declined' && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                                {gp.approvedByName && (
                                  <span>Approved by {gp.approvedByName}</span>
                                )}
                                {gp.checkInTime && (
                                  <span className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 font-medium">
                                    <Clock className="w-3 h-3" />
                                    In: {formatPassTime(gp.checkInTime)}
                                    {gp.checkInByName ? ` (${gp.checkInByName})` : ''}
                                  </span>
                                )}
                                {gp.checkOutTime && (
                                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-medium">
                                    <Clock className="w-3 h-3" />
                                    Out: {formatPassTime(gp.checkOutTime)}
                                    {gp.checkOutByName ? ` (${gp.checkOutByName})` : ''}
                                  </span>
                                )}
                              </div>
                            )}
                            {gp.status === 'declined' && (
                              <div className="mt-1 text-xs font-semibold text-red-600 dark:text-red-400">
                                ENTRY CANCELLED —{' '}
                                {gp.declineReason || 'Declined by concern person'}
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <span
                            className={`text-xs font-semibold capitalize mr-1 ${
                              gp.status === 'declined'
                                ? 'text-red-600 dark:text-red-400'
                                : gp.status === 'pending'
                                ? 'text-amber-600 dark:text-amber-400'
                                : gp.status === 'checked_in'
                                ? 'text-blue-600 dark:text-blue-400'
                                : 'text-emerald-700 dark:text-emerald-400'
                            }`}
                          >
                            {gp.status === 'declined'
                              ? 'Entry Cancelled'
                              : gp.status.replace('_', ' ')}
                          </span>

                          {gp.status === 'pending' && waUrl && (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 dark:border-emerald-800 px-2.5 py-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                            >
                              <Send className="w-3 h-3" />
                              WhatsApp
                            </a>
                          )}

                          {gp.status === 'pending' &&
                            (canVerifyGatePass ? (
                              <>
                                <button
                                  type="button"
                                  disabled={updatingPassId === gp.id}
                                  onClick={() => handleGateAction(gp.id, 'approved')}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Approve
                                </button>
                                <button
                                  type="button"
                                  disabled={updatingPassId === gp.id}
                                  onClick={() =>
                                    handleGateAction(
                                      gp.id,
                                      'declined',
                                      'Declined at Gate Desk'
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 dark:border-red-800 px-2.5 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-50"
                                >
                                  Decline
                                </button>
                              </>
                            ) : (
                              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                                Verify in Command Dashboard
                              </span>
                            ))}

                          {gp.status === 'approved' &&
                            (canCheckInOutGate ? (
                              <button
                                type="button"
                                disabled={updatingPassId === gp.id}
                                onClick={() => handleGateAction(gp.id, 'checked_in')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                              >
                                <LogIn className="w-3.5 h-3.5" />
                                {updatingPassId === gp.id
                                  ? 'Checking In...'
                                  : 'Check In'}
                              </button>
                            ) : (
                              <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                Ready for Guard Check-In
                              </span>
                            ))}

                          {gp.status === 'checked_in' &&
                            (canCheckInOutGate ? (
                              <button
                                type="button"
                                disabled={updatingPassId === gp.id}
                                onClick={() => handleGateAction(gp.id, 'checked_out')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                              >
                                <LogOut className="w-3.5 h-3.5" />
                                {updatingPassId === gp.id
                                  ? 'Checking Out...'
                                  : 'Check Out'}
                              </button>
                            ) : (
                              <span className="text-[11px] font-medium text-slate-500">
                                Inside Premises
                              </span>
                            ))}

                          {gp.status === 'declined' &&
                            gp.guardAlertUnread !== false && (
                              <button
                                type="button"
                                onClick={() => onAcknowledgeDeclineAlert(gp.id)}
                                className="rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700"
                              >
                                Acknowledge
                              </button>
                            )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {filteredGatePasses.length === 0 && (
                  <p className="py-10 text-center text-xs text-slate-500">
                    {gatePasses.length === 0
                      ? 'No gate entry passes issued yet.'
                      : 'No gate passes match this filter.'}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: PREMISES INVENTORY */}
      {subTab === 'inventory' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleInventorySubmit}
            className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3.5"
          >
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Add Premises Asset / Gear
              </h3>
            </div>
            <input
              type="text"
              required
              value={itemName}
              onChange={(e) => setItemName(e.target.value)}
              placeholder="VHF Walkie-Talkie Set"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <div className="grid grid-cols-2 gap-2.5">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
              >
                <option value="Communication">Communication</option>
                <option value="Access Keys">Access Keys</option>
                <option value="Safety Gear">Safety Gear</option>
                <option value="Surveillance">Surveillance</option>
                <option value="Uniforms">Uniforms</option>
              </select>
              <input
                type="number"
                min={0}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                placeholder="Qty"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm tabular-nums text-slate-900 dark:text-white"
              />
            </div>
            <input
              type="text"
              value={serialCode}
              onChange={(e) => setSerialCode(e.target.value)}
              placeholder="Asset Tag / Serial No."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <input
              type="text"
              value={assignedToName}
              onChange={(e) => setAssignedToName(e.target.value)}
              placeholder="Issued To (Post / Guard)"
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-white"
            />
            <button
              type="submit"
              disabled={!activeBranch}
              className="w-full rounded-lg bg-slate-900 dark:bg-blue-600 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-700"
            >
              Add to Inventory
            </button>
          </form>

          <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
              Premises Equipment & Security Inventory ({inventory.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-4 font-medium">Asset Name</th>
                    <th className="py-2 pr-4 font-medium">Branch</th>
                    <th className="py-2 pr-4 font-medium">Issued To</th>
                    <th className="py-2 pr-4 font-medium">Qty</th>
                    <th className="py-2 font-medium text-right">Adjust</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {inventory.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-slate-900 dark:text-white">
                          {item.itemName}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {item.category} {item.serialCode ? `· ${item.serialCode}` : ''}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                        {branchMap.get(item.branchId) || item.branchId}
                      </td>
                      <td className="py-3 pr-4 text-slate-600 dark:text-slate-300">
                        {item.assignedToName || 'Store'}
                      </td>
                      <td className="py-3 pr-4 font-semibold tabular-nums text-slate-900 dark:text-white">
                        {item.quantity}
                      </td>
                      <td className="py-3 text-right space-x-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateInventoryQty(
                              item.id,
                              Math.max(0, item.quantity - 1)
                            )
                          }
                          className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs"
                        >
                          -1
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateInventoryQty(item.id, item.quantity + 1)
                          }
                          className="rounded border border-slate-300 dark:border-slate-700 px-2 py-1 text-xs"
                        >
                          +1
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {inventory.length === 0 && (
                <p className="py-10 text-center text-xs text-slate-500">
                  No premises inventory recorded yet.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {showQrModal && (
        <CameraCaptureModal
          mode="qr"
          title="Scan Patrol Checkpoint QR"
          expectedQrHint={`PATROL:${activeBranch?.code || 'HQ'}:${checkpointName}`}
          onClose={() => setShowQrModal(false)}
          onCapture={async () => {
            setShowQrModal(false);
            await handleSubmitPatrol(true);
          }}
        />
      )}
    </div>
  );
};
