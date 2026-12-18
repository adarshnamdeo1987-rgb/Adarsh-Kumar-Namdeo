import {
  PatrolAlarmInterval,
  PatrolAlarmSchedule,
  PatrolCheckpointConfig,
  PatrolLog,
} from '../types/hrms';

export const DEFAULT_PATROL_ALARM_SCHEDULE: PatrolAlarmSchedule = {
  enabled: false,
  startTime: '22:00',
  endTime: '06:00',
  intervalHours: 1,
  soundEnabled: true,
  notifyEnabled: true,
};

const STORAGE_PREFIX = 'securise_patrol_alarm_schedule_';
const DISMISSED_KEY = 'securise_patrol_alarm_dismissed';

export function parseTimeToMinutes(hhmm: string): number {
  const match = String(hhmm || '').match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return 22 * 60;
  const h = Math.min(23, Math.max(0, Number(match[1])));
  const m = Math.min(59, Math.max(0, Number(match[2])));
  return h * 60 + m;
}

export function formatMinutesToHHMM(totalMinutes: number): string {
  const norm = ((Math.floor(totalMinutes) % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTime12h(hhmm: string): string {
  const mins = parseTimeToMinutes(hhmm);
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export function sanitizeAlarmInterval(value: unknown): PatrolAlarmInterval {
  const n = Number(value);
  if (n === 0 || n === 1 || n === 2) return n;
  return 1;
}

export function loadLocalPatrolAlarmSchedule(
  branchId: string
): PatrolAlarmSchedule | null {
  if (typeof window === 'undefined' || !branchId) return null;
  try {
    const raw = window.localStorage.getItem(`${STORAGE_PREFIX}${branchId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PatrolAlarmSchedule>;
    return {
      enabled: Boolean(parsed.enabled),
      startTime: /^\d{2}:\d{2}$/.test(String(parsed.startTime || ''))
        ? String(parsed.startTime)
        : DEFAULT_PATROL_ALARM_SCHEDULE.startTime,
      endTime: /^\d{2}:\d{2}$/.test(String(parsed.endTime || ''))
        ? String(parsed.endTime)
        : DEFAULT_PATROL_ALARM_SCHEDULE.endTime,
      intervalHours: sanitizeAlarmInterval(parsed.intervalHours),
      soundEnabled: parsed.soundEnabled !== false,
      notifyEnabled: parsed.notifyEnabled !== false,
    };
  } catch {
    return null;
  }
}

export function saveLocalPatrolAlarmSchedule(
  branchId: string,
  schedule: PatrolAlarmSchedule
): void {
  if (typeof window === 'undefined' || !branchId) return;
  try {
    window.localStorage.setItem(
      `${STORAGE_PREFIX}${branchId}`,
      JSON.stringify(schedule)
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function deriveScheduleFromCheckpoints(
  checkpoints: PatrolCheckpointConfig[],
  branchId?: string
): Partial<PatrolAlarmSchedule> | null {
  const hasSchedule = (cp: PatrolCheckpointConfig) =>
    Boolean(cp.patrolStartTime) || typeof cp.alarmEnabled === 'boolean';
  const withSchedule =
    (branchId
      ? checkpoints.find((cp) => cp.branchId === branchId && hasSchedule(cp))
      : undefined) || checkpoints.find(hasSchedule);
  if (!withSchedule) return null;
  return {
    enabled: Boolean(withSchedule.alarmEnabled),
    startTime: withSchedule.patrolStartTime || DEFAULT_PATROL_ALARM_SCHEDULE.startTime,
    endTime: withSchedule.patrolEndTime || DEFAULT_PATROL_ALARM_SCHEDULE.endTime,
    intervalHours: sanitizeAlarmInterval(withSchedule.alarmIntervalHours),
  };
}

export function loadDismissedRounds(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(DISMISSED_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

export function markRoundDismissed(roundKey: string): void {
  if (typeof window === 'undefined' || !roundKey) return;
  try {
    const existing = loadDismissedRounds();
    const keys = Object.keys(existing).slice(-80);
    const next: Record<string, boolean> = {};
    for (const k of keys) next[k] = existing[k];
    next[roundKey] = true;
    window.localStorage.setItem(DISMISSED_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
}

export interface PatrolRoundSlot {
  key: string;       // e.g. "branch_1_2026-12-18_22:00"
  label: string;     // HH:MM
  index: number;
  startMs: number;
  endMs: number;
}

/**
 * Generates all scheduled patrol round timestamps (in HH:MM) for a night shift window.
 * Supports overnight windows (e.g. 22:00 -> 06:00).
 */
export function getScheduledSlotLabels(schedule: PatrolAlarmSchedule): string[] {
  const startMins = parseTimeToMinutes(schedule.startTime);
  const rawEndMins = parseTimeToMinutes(schedule.endTime);
  const durationMins =
    rawEndMins > startMins ? rawEndMins - startMins : 1440 - startMins + rawEndMins;

  if (schedule.intervalHours === 0) {
    return [formatMinutesToHHMM(startMins)];
  }

  const stepMins = schedule.intervalHours * 60;
  const labels: string[] = [];
  for (let offset = 0; offset <= durationMins && labels.length < 25; offset += stepMins) {
    labels.push(formatMinutesToHHMM(startMins + offset));
  }
  return labels;
}

/**
 * Returns the currently active night patrol round slot (if `now` is within the scheduled
 * shift window) and the next upcoming alarm timestamp.
 */
export function computePatrolRoundState(
  branchId: string,
  schedule: PatrolAlarmSchedule,
  nowMs: number
): {
  currentRound: PatrolRoundSlot | null;
  nextAlarmMs: number;
  nextAlarmLabel: string;
} {
  const startMins = parseTimeToMinutes(schedule.startTime);
  const rawEndMins = parseTimeToMinutes(schedule.endTime);
  const durationMins =
    rawEndMins > startMins ? rawEndMins - startMins : 1440 - startMins + rawEndMins;
  const durationMs = durationMins * 60_000;
  const stepMs =
    schedule.intervalHours === 0 ? durationMs : schedule.intervalHours * 60 * 60_000;

  // Build candidate shift anchors for yesterday, today, and tomorrow
  const now = new Date(nowMs);
  const midnightToday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    0,
    0,
    0,
    0
  ).getTime();

  const anchors = [-1, 0, 1].map(
    (dayOffset) => midnightToday + dayOffset * 86_400_000 + startMins * 60_000
  );

  // Check if now falls inside any shift window [anchor, anchor + duration + 15m grace]
  for (const anchorMs of anchors) {
    const shiftEndMs = anchorMs + durationMs;
    if (nowMs >= anchorMs && nowMs <= shiftEndMs + 15 * 60_000) {
      const slotCount =
        schedule.intervalHours === 0
          ? 1
          : Math.floor(durationMs / stepMs) + 1;

      let activeIdx = 0;
      for (let i = 0; i < slotCount; i++) {
        const t = anchorMs + i * stepMs;
        if (t <= nowMs) activeIdx = i;
      }
      const roundStart = anchorMs + activeIdx * stepMs;
      const roundEnd =
        schedule.intervalHours === 0
          ? shiftEndMs
          : Math.min(roundStart + stepMs, shiftEndMs + 15 * 60_000);
      const d = new Date(roundStart);
      const dayKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

      let nextAlarmMs: number;
      if (schedule.intervalHours === 0 || activeIdx + 1 >= slotCount) {
        // Next shift's start time (24h after current anchor)
        nextAlarmMs = anchorMs + 86_400_000;
      } else {
        nextAlarmMs = anchorMs + (activeIdx + 1) * stepMs;
      }
      const nextDate = new Date(nextAlarmMs);
      const nextAlarmLabel = `${String(nextDate.getHours()).padStart(2, '0')}:${String(nextDate.getMinutes()).padStart(2, '0')}`;

      return {
        currentRound: {
          key: `${branchId}_${dayKey}_${label}`,
          label,
          index: activeIdx,
          startMs: roundStart,
          endMs: roundEnd,
        },
        nextAlarmMs,
        nextAlarmLabel,
      };
    }
  }

  // Otherwise pick the earliest upcoming anchor
  const upcoming = anchors.find((a) => a > nowMs) || anchors[2];
  const nd = new Date(upcoming);
  const nextAlarmLabel = `${String(nd.getHours()).padStart(2, '0')}:${String(nd.getMinutes()).padStart(2, '0')}`;
  return {
    currentRound: null,
    nextAlarmMs: upcoming,
    nextAlarmLabel,
  };
}

export function formatCountdown(targetMs: number, nowMs: number): string {
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
  return `${String(m).padStart(2, '0')}m ${String(s).padStart(2, '0')}s`;
}

export function getPatrolTimestampMs(log: PatrolLog): number | null {
  const created = log.createdAt as
    | { toDate?: () => Date; seconds?: number }
    | string
    | number
    | undefined;
  if (created) {
    if (typeof created === 'object' && typeof created.toDate === 'function') {
      const ms = created.toDate().getTime();
      if (!Number.isNaN(ms)) return ms;
    }
    if (typeof created === 'object' && typeof created.seconds === 'number') {
      return created.seconds * 1000;
    }
    if (typeof created === 'number') return created;
    if (typeof created === 'string') {
      const ms = new Date(created).getTime();
      if (!Number.isNaN(ms)) return ms;
    }
  }
  return null;
}

/**
 * Plays a distinct multi-tone security patrol alarm chime using Web Audio API
 * (no external audio assets required) and triggers device vibration if supported.
 */
export function playPatrolAlarmChime(ctxRef?: { current: AudioContext | null }): void {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([350, 150, 350, 150, 500]);
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = ctxRef?.current || new AudioCtx();
    if (ctxRef) ctxRef.current = ctx;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const tones = [880, 1174.66, 880, 1174.66];
    tones.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.22);
      gain.gain.setValueAtTime(0.0001, now + i * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.24, now + i * 0.22 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.22 + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.22);
      osc.stop(now + i * 0.22 + 0.21);
    });
  } catch {
    // Ignore autoplay restrictions before user gesture
  }
}

export function triggerBrowserPatrolNotification(
  title: string,
  body: string
): void {
  try {
    if (
      typeof window === 'undefined' ||
      !('Notification' in window) ||
      Notification.permission !== 'granted'
    ) {
      return;
    }
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: 'securise-night-patrol-alarm',
      requireInteraction: true,
    });
  } catch {
    // Ignore unsupported Notification API in restricted iframes
  }
}
