import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlarmClock,
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Play,
  QrCode,
  Save,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  PatrolAlarmInterval,
  PatrolAlarmSchedule,
  PatrolCheckpointConfig,
  PatrolLog,
} from '../types/hrms';
import {
  computePatrolRoundState,
  DEFAULT_PATROL_ALARM_SCHEDULE,
  deriveScheduleFromCheckpoints,
  formatCountdown,
  formatTime12h,
  getPatrolTimestampMs,
  getScheduledSlotLabels,
  loadDismissedRounds,
  loadLocalPatrolAlarmSchedule,
  markRoundDismissed,
  playPatrolAlarmChime,
  saveLocalPatrolAlarmSchedule,
  triggerBrowserPatrolNotification,
} from '../utils/patrolAlarm';

interface NightPatrolAlarmCardProps {
  branchId: string;
  branchName: string;
  assignedCheckpoints: PatrolCheckpointConfig[];
  branchPatrols: PatrolLog[];
  canSaveBranchSchedule: boolean;
  onSaveBranchSchedule?: (schedule: PatrolAlarmSchedule) => Promise<void>;
  onScanCheckpoint: (checkpointName: string) => void;
}

export const NightPatrolAlarmCard: React.FC<NightPatrolAlarmCardProps> = ({
  branchId,
  branchName,
  assignedCheckpoints,
  branchPatrols,
  canSaveBranchSchedule,
  onSaveBranchSchedule,
  onScanCheckpoint,
}) => {
  const effectiveCheckpoints = useMemo(
    () =>
      assignedCheckpoints.length > 0
        ? assignedCheckpoints.map((cp) => cp.name)
        : ['Main Perimeter Gate'],
    [assignedCheckpoints]
  );

  const remoteSchedule = useMemo(
    () => deriveScheduleFromCheckpoints(assignedCheckpoints, branchId),
    [assignedCheckpoints, branchId]
  );
  const remoteScheduleKey = useMemo(
    () => JSON.stringify(remoteSchedule),
    [remoteSchedule]
  );

  const [schedule, setSchedule] = useState<PatrolAlarmSchedule>(() => {
    const local = loadLocalPatrolAlarmSchedule(branchId);
    return {
      ...DEFAULT_PATROL_ALARM_SCHEDULE,
      ...(remoteSchedule || {}),
      ...(local || {}),
    };
  });

  // Sync schedule when switching branches or receiving updated Firestore checkpoint schedule
  useEffect(() => {
    const remote = remoteScheduleKey ? (JSON.parse(remoteScheduleKey) as Partial<PatrolAlarmSchedule> | null) : null;
    const local = loadLocalPatrolAlarmSchedule(branchId);
    setSchedule({
      ...DEFAULT_PATROL_ALARM_SCHEDULE,
      ...(local || {}),
      ...(remote || {}),
      soundEnabled: local?.soundEnabled ?? true,
      notifyEnabled: local?.notifyEnabled ?? true,
    });
  }, [branchId, remoteScheduleKey]);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [snoozeUntilMs, setSnoozeUntilMs] = useState<number>(0);
  const [ringingRound, setRingingRound] = useState<{
    key: string;
    label: string;
    isTest?: boolean;
  } | null>(null);
  const [notificationPermission, setNotificationPermission] = useState<string>(
    () =>
      typeof window !== 'undefined' && 'Notification' in window
        ? Notification.permission
        : 'unsupported'
  );

  const audioCtxRef = useRef<AudioContext | null>(null);
  const lastFiredRoundRef = useRef<string>('');
  const dismissedMapRef = useRef<Record<string, boolean>>(loadDismissedRounds());

  // 1-second ticker for live countdown and alarm detection
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const slotLabels = useMemo(() => getScheduledSlotLabels(schedule), [schedule]);
  const roundState = useMemo(
    () => computePatrolRoundState(branchId, schedule, nowMs),
    [branchId, schedule, nowMs]
  );

  // Determine which assigned checkposts have been scanned in the active round window
  const scannedCheckpointSet = useMemo(() => {
    const set = new Set<string>();
    const active = roundState.currentRound;
    if (!active) return set;
    for (const log of branchPatrols) {
      const ts = getPatrolTimestampMs(log);
      if (ts !== null && ts >= active.startMs - 5 * 60_000 && ts <= active.endMs) {
        set.add(log.checkpointName.trim().toLowerCase());
      }
    }
    return set;
  }, [branchPatrols, roundState.currentRound]);

  const pendingCheckpoints = useMemo(
    () =>
      effectiveCheckpoints.filter(
        (name) => !scannedCheckpointSet.has(name.trim().toLowerCase())
      ),
    [effectiveCheckpoints, scannedCheckpointSet]
  );

  const allScannedThisRound =
    Boolean(roundState.currentRound) && pendingCheckpoints.length === 0;

  // Auto-stop ringing once every assigned checkpost is scanned for the active round
  useEffect(() => {
    if (ringingRound && !ringingRound.isTest && allScannedThisRound) {
      markRoundDismissed(ringingRound.key);
      dismissedMapRef.current[ringingRound.key] = true;
      setRingingRound(null);
    }
  }, [ringingRound, allScannedThisRound]);

  // Fire alarm automatically when an active scheduled round starts (or snooze ends)
  useEffect(() => {
    if (!schedule.enabled) return;
    const active = roundState.currentRound;
    if (!active) return;
    if (pendingCheckpoints.length === 0) return;
    if (dismissedMapRef.current[active.key]) return;
    if (snoozeUntilMs > nowMs) return;

    const withinTriggerWindow = nowMs >= active.startMs && nowMs <= active.endMs;
    if (!withinTriggerWindow) return;

    if (lastFiredRoundRef.current !== active.key && !ringingRound) {
      lastFiredRoundRef.current = active.key;
      setRingingRound({ key: active.key, label: active.label });
      if (schedule.soundEnabled) {
        playPatrolAlarmChime(audioCtxRef);
      }
      if (schedule.notifyEnabled) {
        triggerBrowserPatrolNotification(
          `Night Patrol Alarm — ${formatTime12h(active.label)}`,
          `Scan all ${pendingCheckpoints.length} assigned checkpost(s) at ${branchName}.`
        );
      }
    }
  }, [
    schedule.enabled,
    schedule.soundEnabled,
    schedule.notifyEnabled,
    roundState.currentRound,
    pendingCheckpoints.length,
    snoozeUntilMs,
    nowMs,
    ringingRound,
    branchName,
  ]);

  // Repeat alarm chime every 15 seconds while the alarm banner is actively ringing
  useEffect(() => {
    if (!ringingRound || !schedule.soundEnabled) return;
    const id = window.setInterval(() => {
      playPatrolAlarmChime(audioCtxRef);
    }, 15_000);
    return () => window.clearInterval(id);
  }, [ringingRound, schedule.soundEnabled]);

  const updateSchedule = (patch: Partial<PatrolAlarmSchedule>) => {
    setSchedule((prev) => {
      const next = { ...prev, ...patch };
      saveLocalPatrolAlarmSchedule(branchId, next);
      return next;
    });
    setSavedMsg('');
  };

  const handleSaveToBranch = async () => {
    if (!onSaveBranchSchedule) return;
    setSaving(true);
    setSavedMsg('');
    try {
      saveLocalPatrolAlarmSchedule(branchId, schedule);
      await onSaveBranchSchedule(schedule);
      setSavedMsg('Alarm schedule saved & synced to branch guards.');
    } finally {
      setSaving(false);
    }
  };

  const handleEnableBrowserAlerts = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await Notification.requestPermission();
      setNotificationPermission(perm);
      if (perm === 'granted') {
        updateSchedule({ notifyEnabled: true });
      }
    } catch {
      // Ignore permission prompt errors
    }
  };

  const handleTestAlarm = () => {
    const label = roundState.currentRound?.label || schedule.startTime;
    setRingingRound({
      key: `test_${Date.now()}`,
      label,
      isTest: true,
    });
    if (schedule.soundEnabled) {
      playPatrolAlarmChime(audioCtxRef);
    }
    if (schedule.notifyEnabled) {
      triggerBrowserPatrolNotification(
        `Test Night Patrol Alarm — ${branchName}`,
        `Scan all ${effectiveCheckpoints.length} assigned checkpost(s).`
      );
    }
  };

  const handleSnooze = () => {
    if (!ringingRound) return;
    if (!ringingRound.isTest) {
      lastFiredRoundRef.current = '';
      setSnoozeUntilMs(Date.now() + 5 * 60_000);
    }
    setRingingRound(null);
  };

  const handleDismiss = () => {
    if (!ringingRound) return;
    if (!ringingRound.isTest) {
      markRoundDismissed(ringingRound.key);
      dismissedMapRef.current[ringingRound.key] = true;
    }
    setSnoozeUntilMs(0);
    setRingingRound(null);
  };

  const scannedCount = effectiveCheckpoints.length - pendingCheckpoints.length;
  const progressPct = Math.round(
    (scannedCount / Math.max(1, effectiveCheckpoints.length)) * 100
  );

  return (
    <>
      {/* Active Ringing Alarm Overlay Banner */}
      {ringingRound && (
        <div className="fixed inset-x-4 top-4 z-50 mx-auto max-w-xl rounded-2xl border-2 border-amber-500 ring-2 ring-amber-400/50 bg-slate-950 text-white shadow-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0 animate-bounce">
                <AlarmClock className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold">
                  {ringingRound.isTest
                    ? 'Test Night Patrol Alarm'
                    : `Night Patrol Round Due — ${formatTime12h(ringingRound.label)}`}
                </h4>
                <p className="text-xs text-amber-200">
                  {branchName} · Scan all {effectiveCheckpoints.length} assigned checkpost(s)
                  {schedule.intervalHours > 0
                    ? ` (repeats every ${schedule.intervalHours} hr${schedule.intervalHours > 1 ? 's' : ''})`
                    : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDismiss}
              aria-label="Dismiss alarm"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
            {effectiveCheckpoints.map((name) => {
              const isDone =
                !ringingRound.isTest &&
                scannedCheckpointSet.has(name.trim().toLowerCase());
              return (
                <div
                  key={name}
                  className="flex items-center justify-between gap-2 rounded-lg bg-slate-900 border border-slate-800 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {isDone ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <span className="truncate font-medium">{name}</span>
                  </div>
                  {isDone ? (
                    <span className="text-[11px] font-semibold text-emerald-400">
                      Scanned
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (!ringingRound.isTest) {
                          lastFiredRoundRef.current = ringingRound.key;
                        }
                        onScanCheckpoint(name);
                        setRingingRound(null);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 shrink-0"
                    >
                      <QrCode className="w-3 h-3" />
                      Scan QR
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="button"
              onClick={handleSnooze}
              className="flex-1 min-h-[38px] rounded-lg border border-amber-400/50 bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/30"
            >
              Snooze 5 min
            </button>
            <button
              type="button"
              onClick={handleDismiss}
              className="flex-1 min-h-[38px] rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              {ringingRound.isTest ? 'Stop Test Alarm' : 'Acknowledge / Dismiss'}
            </button>
          </div>
        </div>
      )}

      {/* Scheduler Configuration Card */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                schedule.enabled
                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                  : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
              }`}
            >
              <AlarmClock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Night Patrolling Alarm Schedule
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Auto-alert at start time and every 1 or 2 hrs to scan all assigned checkposts.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => updateSchedule({ enabled: !schedule.enabled })}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              schedule.enabled
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {schedule.enabled ? (
              <>
                <Bell className="w-3.5 h-3.5" />
                Alarm On
              </>
            ) : (
              <>
                <BellOff className="w-3.5 h-3.5" />
                Alarm Off
              </>
            )}
          </button>
        </div>

        {/* Start & End Time */}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Patrol Start Time
            </label>
            <input
              type="time"
              value={schedule.startTime}
              onChange={(e) => updateSchedule({ startTime: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
              Patrol End Time
            </label>
            <input
              type="time"
              value={schedule.endTime}
              onChange={(e) => updateSchedule({ endTime: e.target.value })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white"
            />
          </div>
        </div>

        {/* Repeat Interval Selector */}
        <div>
          <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Repeat Alarm Interval
          </label>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { value: 0, label: 'Start Only' },
                { value: 1, label: 'Every 1 Hr' },
                { value: 2, label: 'Every 2 Hrs' },
              ] as Array<{ value: PatrolAlarmInterval; label: string }>
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => updateSchedule({ intervalHours: opt.value })}
                className={`rounded-lg px-2.5 py-2 text-xs font-semibold border transition-colors ${
                  schedule.intervalHours === opt.value
                    ? 'border-blue-600 bg-blue-600 text-white'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Countdown & Scheduled Slots */}
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              {schedule.enabled
                ? snoozeUntilMs > nowMs
                  ? `Snoozed — rings again in ${formatCountdown(snoozeUntilMs, nowMs)}`
                  : `Next Alarm: ${formatTime12h(roundState.nextAlarmLabel)} (in ${formatCountdown(roundState.nextAlarmMs, nowMs)})`
                : `Preview: ${slotLabels.length} scheduled alarm${slotLabels.length > 1 ? 's' : ''}`}
            </span>
            <span className="text-[11px] text-slate-500">
              {effectiveCheckpoints.length} checkpost{effectiveCheckpoints.length > 1 ? 's' : ''}
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {slotLabels.map((lbl) => {
              const isActive = roundState.currentRound?.label === lbl;
              return (
                <span
                  key={lbl}
                  className={`rounded-md px-2 py-0.5 text-[11px] font-medium border ${
                    isActive && schedule.enabled
                      ? 'border-amber-500 bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {formatTime12h(lbl)}
                </span>
              );
            })}
          </div>
        </div>

        {/* Active Round Checkpost Scan Checklist */}
        {roundState.currentRound && (
          <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-blue-900 dark:text-blue-200">
                Current Round ({formatTime12h(roundState.currentRound.label)}) Checklist
              </span>
              <span className="font-bold text-blue-700 dark:text-blue-300">
                {scannedCount}/{effectiveCheckpoints.length} Scanned
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-blue-100 dark:bg-blue-900/60 overflow-hidden">
              <div
                className={`h-full transition-all ${
                  allScannedThisRound ? 'bg-emerald-500' : 'bg-blue-600'
                }`}
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
              {effectiveCheckpoints.map((name) => {
                const isDone = scannedCheckpointSet.has(name.trim().toLowerCase());
                return (
                  <div
                    key={name}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="flex items-center gap-1.5 truncate text-slate-800 dark:text-slate-200">
                      {isDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      )}
                      {name}
                    </span>
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => onScanCheckpoint(name)}
                        className="text-blue-600 dark:text-blue-400 font-semibold hover:underline shrink-0"
                      >
                        Scan
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Controls Footer */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => updateSchedule({ soundEnabled: !schedule.soundEnabled })}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {schedule.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            {schedule.soundEnabled ? 'Sound On' : 'Muted'}
          </button>

          {notificationPermission === 'default' && (
            <button
              type="button"
              onClick={handleEnableBrowserAlerts}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Bell className="w-3.5 h-3.5 text-blue-600" />
              Enable Alerts
            </button>
          )}

          <button
            type="button"
            onClick={handleTestAlarm}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950/70"
          >
            <Play className="w-3.5 h-3.5" />
            Test Alarm
          </button>

          {canSaveBranchSchedule && onSaveBranchSchedule && (
            <button
              type="button"
              disabled={saving}
              onClick={handleSaveToBranch}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save to Branch'}
            </button>
          )}
        </div>

        {savedMsg && (
          <p className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            {savedMsg}
          </p>
        )}
      </div>
    </>
  );
};
