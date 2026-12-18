import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import {
  AttendanceRecord,
  Branch,
  CrmLead,
  GatePass,
  OnboardingCandidate,
  PatrolLog,
  PayrollSlip,
  SiteVisit,
  StaffDirectoryEntry,
  UserAccount,
} from '../types/hrms';

export const OFFICIAL_APP_SHARE_URL =
  'https://ais-pre-7xztc7sqwymtag2vv42nfz-105939289336.asia-northeast1.run.app';

export const COMPANY_DEFAULT = {
  name: 'SECURISE SERVICES',
  email: 'operations.security@securise.in',
  phone: '9763700090',
  defaultLogo: '/assets/aistudio/logo_697556f7.png',
};

let activeCompanyLogoUrl = COMPANY_DEFAULT.defaultLogo;

export function setActiveCompanyLogoUrl(url?: string): void {
  const cleaned = (url || '').trim();
  activeCompanyLogoUrl = cleaned || COMPANY_DEFAULT.defaultLogo;
}

export function getActiveCompanyLogoUrl(explicitUrl?: string): string {
  const cleaned = (explicitUrl || '').trim();
  return cleaned || activeCompanyLogoUrl || COMPANY_DEFAULT.defaultLogo;
}

export interface PdfLogoAsset {
  dataUrl: string;
  width: number;
  height: number;
}

const pdfLogoAssetCache = new Map<string, PdfLogoAsset>();

function loadImageAsPngAsset(url: string): Promise<PdfLogoAsset | null> {
  if (!url || typeof document === 'undefined') return Promise.resolve(null);
  const cached = pdfLogoAssetCache.get(url);
  if (cached) return Promise.resolve(cached);

  return new Promise<PdfLogoAsset | null>((resolve) => {
    let settled = false;
    const finish = (asset: PdfLogoAsset | null) => {
      if (settled) return;
      settled = true;
      if (asset) {
        pdfLogoAssetCache.set(url, asset);
      }
      resolve(asset);
    };

    const timer = window.setTimeout(() => finish(null), 2500);
    const img = new Image();
    if (!url.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const w = img.naturalWidth || img.width || 212;
        const h = img.naturalHeight || img.height || 184;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          finish(
            url.startsWith('data:image/')
              ? { dataUrl: url, width: w, height: h }
              : null
          );
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        finish({
          dataUrl: canvas.toDataURL('image/png'),
          width: w,
          height: h,
        });
      } catch {
        finish(
          url.startsWith('data:image/')
            ? {
                dataUrl: url,
                width: img.naturalWidth || 212,
                height: img.naturalHeight || 184,
              }
            : null
        );
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    img.src = url;
  });
}

export async function resolveCompanyLogoAsset(
  explicitUrl?: string
): Promise<PdfLogoAsset | null> {
  const targetUrl = getActiveCompanyLogoUrl(explicitUrl);
  const primary = await loadImageAsPngAsset(targetUrl);
  if (primary) return primary;
  if (targetUrl !== COMPANY_DEFAULT.defaultLogo) {
    return loadImageAsPngAsset(COMPANY_DEFAULT.defaultLogo);
  }
  return null;
}

export function resolveAppBaseUrl(customBaseUrl?: string): string {
  const cleanCustom = (customBaseUrl || '').trim().replace(/\/+$/, '');
  if (cleanCustom && /^https?:\/\//i.test(cleanCustom)) {
    return cleanCustom;
  }
  if (
    typeof window !== 'undefined' &&
    window.location?.origin &&
    !window.location.origin.includes('localhost') &&
    !window.location.origin.includes('ais-dev-')
  ) {
    return window.location.origin.replace(/\/+$/, '');
  }
  return OFFICIAL_APP_SHARE_URL;
}

export function getAppInstallUrl(customBaseUrl?: string): string {
  return `${resolveAppBaseUrl(customBaseUrl)}/?install=1`;
}

export function getAdminLoginUrl(customBaseUrl?: string): string {
  return `${resolveAppBaseUrl(customBaseUrl)}/?admin=1`;
}

export function getApkDownloadLandingUrl(customBaseUrl?: string): string {
  return `${resolveAppBaseUrl(customBaseUrl)}/?apk=1`;
}

export interface LocalApkManifest {
  available: boolean;
  appName: string;
  packageId: string;
  fileName: string;
  downloadPath: string;
  buildType: string;
  versionName: string;
  versionCode: number;
  sizeBytes: number;
  sha256: string;
  builtAt: string;
}

export function formatApkFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export async function fetchLocalApkManifest(): Promise<LocalApkManifest | null> {
  if (typeof window === 'undefined' || typeof fetch !== 'function') return null;
  try {
    const res = await fetch(`/downloads/apk-manifest.json?t=${Date.now()}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const data = (await res.json()) as Partial<LocalApkManifest>;
    if (!data || !data.available || !data.downloadPath) return null;
    if (!/^\/downloads\/[A-Za-z0-9._-]+\.apk$/i.test(data.downloadPath)) {
      return null;
    }
    return {
      available: true,
      appName: data.appName || 'SECURISE Security Guard Management',
      packageId: data.packageId || 'com.securise.guardmanagement',
      fileName: data.fileName || 'SecurityGuardManagement.apk',
      downloadPath: data.downloadPath,
      buildType: data.buildType || 'debug',
      versionName: data.versionName || '1.0.0',
      versionCode: Number(data.versionCode) || 1,
      sizeBytes: Number(data.sizeBytes) || 0,
      sha256: data.sha256 || '',
      builtAt: data.builtAt || '',
    };
  } catch {
    return null;
  }
}

export function normalizeDirectApkUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return '';
  if (/^\/downloads\/[A-Za-z0-9._-]+\.apk$/i.test(trimmed)) {
    return trimmed;
  }
  if (!/^https?:\/\//i.test(trimmed)) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.hostname.includes('drive.google.com')) {
      const fileMatch = parsed.pathname.match(/\/file\/d\/([^/]+)/);
      const id = fileMatch?.[1] || parsed.searchParams.get('id');
      if (id) {
        return `https://drive.google.com/uc?export=download&id=${encodeURIComponent(id)}`;
      }
    }
    if (parsed.hostname.includes('dropbox.com')) {
      parsed.searchParams.set('dl', '1');
      return parsed.toString();
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

export function resolveDirectApkLink(
  apkDownloadUrl?: string,
  customBaseUrl?: string
): {
  directFileUrl: string;
  landingUrl: string;
  effectiveUrl: string;
  isDirectBinaryUrl: boolean;
} {
  const directFileUrl = normalizeDirectApkUrl(apkDownloadUrl);
  const landingUrl = getApkDownloadLandingUrl(customBaseUrl);
  return {
    directFileUrl,
    landingUrl,
    effectiveUrl: directFileUrl || landingUrl,
    isDirectBinaryUrl: Boolean(directFileUrl),
  };
}

export function formatPhoneForWhatsApp(phone?: string): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `91${digits}` : digits;
}

export function formatPhoneForSms(phone?: string): string {
  const trimmed = (phone || '').trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (trimmed.startsWith('+')) return `+${digits}`;
  return digits.length === 10 ? `+91${digits}` : digits;
}

export function buildOnboardingCredentialsText(params: {
  companyName: string;
  employeeName: string;
  branchName?: string;
  joiningId: string;
  tempPass: string;
  apkUrl: string;
  portalUrl?: string;
}): string {
  const portalLine =
    params.portalUrl && params.portalUrl !== params.apkUrl
      ? `\nWeb Portal: ${params.portalUrl}`
      : '';
  const branchLine = params.branchName ? `\nBranch: ${params.branchName}` : '';
  return `Welcome to ${params.companyName}, ${params.employeeName}!\nYour onboarding is approved & active.${branchLine}\n\nAndroid APK / App Link: ${params.apkUrl}${portalLine}\nLogin ID: ${params.joiningId}\nPassword: ${params.tempPass}\n\nOpen the link above to install the app and sign in.`;
}

export function buildEmployeeWhatsAppDispatchUrl(params: {
  phone: string;
  companyName: string;
  employeeName: string;
  branchName?: string;
  joiningId: string;
  tempPass: string;
  apkUrl: string;
  portalUrl?: string;
}): string {
  const waNumber = formatPhoneForWhatsApp(params.phone);
  const msg = buildOnboardingCredentialsText(params);
  return `https://wa.me/${waNumber}?text=${encodeURIComponent(msg)}`;
}

export function buildEmployeeSmsDispatchUrl(params: {
  phone: string;
  companyName: string;
  employeeName: string;
  branchName?: string;
  joiningId: string;
  tempPass: string;
  apkUrl: string;
  portalUrl?: string;
}): string {
  const smsNumber = formatPhoneForSms(params.phone);
  const msg = buildOnboardingCredentialsText(params);
  return `sms:${smsNumber}?body=${encodeURIComponent(msg)}`;
}

export async function hashSecretSha256(plain: string): Promise<string> {
  const input = new TextEncoder().encode(plain);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hashBuffer = await crypto.subtle.digest('SHA-256', input);
    const bytes = Array.from(new Uint8Array(hashBuffer));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  let fallback = 0;
  for (let i = 0; i < plain.length; i++) {
    fallback = (fallback * 31 + plain.charCodeAt(i)) >>> 0;
  }
  return fallback.toString(16).padStart(8, '0');
}

export function sanitizeId(raw: string): string {
  return raw
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120) || 'id_' + Date.now();
}

export function createRecordId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function haversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function calculateShiftHoursFromTimes(
  startTime: string,
  endTime: string
): number {
  const parseMin = (t: string) => {
    const [h, m] = (t || '').split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    return h * 60 + m;
  };
  const s = parseMin(startTime);
  const e = parseMin(endTime);
  if (s === null || e === null) return 8;
  let diff = e - s;
  if (diff <= 0) diff += 24 * 60;
  const hrs = Math.round((diff / 60) * 100) / 100;
  return Math.min(24, Math.max(1, hrs));
}

export function calculateWorkedDutyStats(params: {
  checkInTime?: string;
  checkOutTime?: string;
  checkInIso?: string;
  checkOutIso?: string;
  assignedDutyHours?: number;
}): {
  workedMinutes: number;
  workedHours: number;
  assignedDutyHours: number;
  status: 'present' | 'half_day' | 'absent';
} {
  const assigned = Math.min(
    24,
    Math.max(1, Number(params.assignedDutyHours) || 8)
  );
  let workedMinutes = 0;

  if (params.checkInIso && params.checkOutIso) {
    const inMs = new Date(params.checkInIso).getTime();
    const outMs = new Date(params.checkOutIso).getTime();
    if (Number.isFinite(inMs) && Number.isFinite(outMs) && outMs >= inMs) {
      workedMinutes = Math.round((outMs - inMs) / 60000);
    }
  }

  if (workedMinutes === 0 && params.checkInTime && params.checkOutTime) {
    const [ih, im] = params.checkInTime.split(':').map(Number);
    const [oh, om] = params.checkOutTime.split(':').map(Number);
    if (
      Number.isFinite(ih) &&
      Number.isFinite(im) &&
      Number.isFinite(oh) &&
      Number.isFinite(om)
    ) {
      let diff = oh * 60 + om - (ih * 60 + im);
      if (diff < 0) diff += 24 * 60;
      workedMinutes = Math.max(0, diff);
    }
  }

  workedMinutes = Math.min(1440, Math.max(0, workedMinutes));
  const workedHours = Number((workedMinutes / 60).toFixed(2));
  const targetMinutes = Math.round(assigned * 60);
  const halfMinutes = Math.round(assigned * 30);

  let status: 'present' | 'half_day' | 'absent' = 'absent';
  if (workedMinutes >= targetMinutes) {
    status = 'present';
  } else if (workedMinutes >= halfMinutes) {
    status = 'half_day';
  }

  return {
    workedMinutes,
    workedHours,
    assignedDutyHours: assigned,
    status,
  };
}

export function formatDurationHMS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`;
}

export function formatMinutesAsHm(totalMinutes?: number): string {
  const safe = Math.max(0, Math.round(totalMinutes || 0));
  const h = Math.floor(safe / 60);
  const m = safe % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export async function getCurrentGpsPosition(): Promise<{
  lat: number;
  lng: number;
  accuracy: number;
  simulated?: boolean;
}> {
  if (typeof navigator === 'undefined' || !navigator.geolocation) {
    return { lat: 19.076, lng: 72.8777, accuracy: 25, simulated: true };
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
          accuracy: Math.round(pos.coords.accuracy || 15),
        });
      },
      () => {
        // Fallback coordinates in sandboxed iframe when browser GPS prompt is denied
        resolve({ lat: 19.076, lng: 72.8777, accuracy: 30, simulated: true });
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 15000 }
    );
  });
}

export async function compressImageFileToDataUrl(
  file: File,
  maxDim = 320,
  quality = 0.68
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export function captureVideoFrameToDataUrl(
  video: HTMLVideoElement,
  maxDim = 320,
  quality = 0.68
): string {
  const vw = video.videoWidth || 640;
  const vh = video.videoHeight || 480;
  const scale = Math.min(1, maxDim / Math.max(vw, vh));
  const w = Math.max(1, Math.round(vw * scale));
  const h = Math.max(1, Math.round(vh * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(video, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

export async function generateQrDataUrl(text: string): Promise<string> {
  try {
    return await QRCode.toDataURL(text, {
      width: 240,
      margin: 2,
      color: { dark: '#0F172A', light: '#FFFFFF' },
    });
  } catch {
    return '';
  }
}

export function generateJoiningCredentials(): {
  joiningId: string;
  tempPass: string;
} {
  const num = Math.floor(1000 + Math.random() * 9000);
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let pass = 'SEC#';
  for (let i = 0; i < 6; i++) {
    pass += chars[Math.floor(Math.random() * chars.length)];
  }
  return {
    joiningId: `SEC-${new Date().getFullYear().toString().slice(-2)}-${num}`,
    tempPass: pass,
  };
}

export function triggerBrowserPush(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/pwa-192x192.png',
      });
    } catch {
      // Ignore Notification constructor errors in restricted contexts
    }
  }
}

export function exportCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean)[][]
): void {
  const escape = (val: string | number | boolean) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [
    headers.map(escape).join(','),
    ...rows.map((r) => r.map(escape).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function addPdfHeader(
  pdf: jsPDF,
  title: string,
  subtitle: string,
  companyName: string,
  email: string,
  phone: string,
  logoAsset?: PdfLogoAsset | null
) {
  const pageWidth = pdf.internal.pageSize.getWidth();
  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, pageWidth, 28, 'F');

  let textStartX = 14;
  if (logoAsset?.dataUrl) {
    try {
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(10, 4, 22, 20, 2, 2, 'F');
      const maxW = 19;
      const maxH = 17;
      const ratio = (logoAsset.width || 1) / (logoAsset.height || 1);
      let drawW = maxW;
      let drawH = drawW / ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * ratio;
      }
      const drawX = 10 + (22 - drawW) / 2;
      const drawY = 4 + (20 - drawH) / 2;
      pdf.addImage(logoAsset.dataUrl, 'PNG', drawX, drawY, drawW, drawH);
      textStartX = 36;
    } catch {
      textStartX = 14;
    }
  }

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text(companyName || COMPANY_DEFAULT.name, textStartX, 12);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(
    `${email || COMPANY_DEFAULT.email}  |  +91 ${phone || COMPANY_DEFAULT.phone}`,
    textStartX,
    19
  );
  pdf.setFontSize(10.5);
  pdf.setFont('helvetica', 'bold');
  pdf.text(title, pageWidth - 14, 12, {
    align: 'right',
  });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.text(subtitle, pageWidth - 14, 19, {
    align: 'right',
  });
  pdf.setTextColor(15, 23, 42);
}

function formatReportTimestamp(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    day: '2-digit',
    month: 'short',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatGateDuration(checkInIso?: string, checkOutIso?: string): string {
  if (!checkInIso || !checkOutIso) return '-';
  const inMs = new Date(checkInIso).getTime();
  const outMs = new Date(checkOutIso).getTime();
  if (!Number.isFinite(inMs) || !Number.isFinite(outMs) || outMs < inMs) {
    return '-';
  }
  const mins = Math.round((outMs - inMs) / 60000);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h ${String(m).padStart(2, '0')}m`;
}

export interface PaidHoliday {
  monthDay: string;
  name: string;
  dateStr: string;
}

export const RECURRING_PAID_HOLIDAYS: Array<{ monthDay: string; name: string }> = [
  { monthDay: '01-26', name: 'Republic Day' },
  { monthDay: '05-01', name: 'Labor Day' },
  { monthDay: '08-15', name: 'Independence Day' },
  { monthDay: '10-02', name: 'Gandhi Jayanti' },
];

export function getPaidHolidayForDate(dateStr?: string): PaidHoliday | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}/.test(dateStr)) return null;
  const cleanDate = dateStr.slice(0, 10);
  const md = cleanDate.slice(5, 10);
  const match = RECURRING_PAID_HOLIDAYS.find((h) => h.monthDay === md);
  if (!match) return null;
  return {
    monthDay: match.monthDay,
    name: match.name,
    dateStr: cleanDate,
  };
}

export function getPaidHolidaysForYear(year: number): PaidHoliday[] {
  const safeYear = Number.isFinite(year) ? Math.floor(year) : new Date().getFullYear();
  return RECURRING_PAID_HOLIDAYS.map((h) => ({
    monthDay: h.monthDay,
    name: h.name,
    dateStr: `${safeYear}-${h.monthDay}`,
  }));
}

export function getDatesInRange(fromDate: string, toDate: string): string[] {
  if (!fromDate || !toDate) return [];
  const start = new Date(`${fromDate.slice(0, 10)}T00:00:00Z`);
  const end = new Date(`${toDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
    return [];
  }
  const dates: string[] = [];
  const cursor = new Date(start.getTime());
  let guard = 0;
  while (cursor <= end && guard < 366) {
    dates.push(cursor.toISOString().slice(0, 10));
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return dates;
}

export type AttendanceStatusCode = 'P' | 'A' | 'L' | 'H' | 'PH' | '-';

export interface ResolvedDayAttendance {
  code: AttendanceStatusCode;
  label: string;
  record: AttendanceRecord | null;
  holiday: PaidHoliday | null;
  assignedDutyHours: number;
  workedHours: number | null;
  isFuture: boolean;
}

export function resolveAttendanceCodeForDay(params: {
  dateStr: string;
  record?: AttendanceRecord | null;
  assignedDutyHours?: number;
  todayStr?: string;
}): ResolvedDayAttendance {
  const cleanDate = params.dateStr.slice(0, 10);
  const today = params.todayStr || new Date().toISOString().slice(0, 10);
  const isFuture = cleanDate > today;
  const holiday = getPaidHolidayForDate(cleanDate);
  const rec = params.record || null;
  const assigned = Math.min(
    24,
    Math.max(1, Number(rec?.assignedDutyHours || params.assignedDutyHours) || 8)
  );
  const workedHours =
    rec && typeof rec.workedHours === 'number'
      ? rec.workedHours
      : rec && typeof rec.workedMinutes === 'number'
      ? Number((rec.workedMinutes / 60).toFixed(2))
      : null;

  // Paid holidays always register as PH for every year's calendar
  if (holiday) {
    const workedNote =
      rec && rec.checkInTime && rec.status !== 'absent'
        ? ` · Worked ${workedHours !== null ? `${workedHours.toFixed(1)}h` : 'On Duty'}`
        : '';
    return {
      code: 'PH',
      label: `Paid Holiday — ${holiday.name}${workedNote}`,
      record: rec,
      holiday,
      assignedDutyHours: assigned,
      workedHours,
      isFuture,
    };
  }

  if (rec) {
    if (rec.status === 'absent') {
      return {
        code: 'A',
        label: 'Absent',
        record: rec,
        holiday: null,
        assignedDutyHours: assigned,
        workedHours: 0,
        isFuture,
      };
    }
    if (rec.status === 'late') {
      return {
        code: 'L',
        label: 'Late Coming',
        record: rec,
        holiday: null,
        assignedDutyHours: assigned,
        workedHours,
        isFuture,
      };
    }
    if (rec.status === 'half_day') {
      return {
        code: 'H',
        label: `Half Day (${assigned}h shift)`,
        record: rec,
        holiday: null,
        assignedDutyHours: assigned,
        workedHours,
        isFuture,
      };
    }
    if (rec.checkOutTime && typeof rec.workedMinutes === 'number') {
      const targetMins = Math.round(assigned * 60);
      const halfMins = Math.round(assigned * 30);
      if (rec.workedMinutes >= targetMins) {
        return {
          code: 'P',
          label: 'Present',
          record: rec,
          holiday: null,
          assignedDutyHours: assigned,
          workedHours,
          isFuture,
        };
      }
      if (rec.workedMinutes >= halfMins) {
        return {
          code: 'H',
          label: `Half Day (${rec.workedHours ?? (rec.workedMinutes / 60).toFixed(1)}h / ${assigned}h)`,
          record: rec,
          holiday: null,
          assignedDutyHours: assigned,
          workedHours,
          isFuture,
        };
      }
      return {
        code: 'A',
        label: `Short Hours / Absent (${rec.workedHours ?? (rec.workedMinutes / 60).toFixed(1)}h / ${assigned}h)`,
        record: rec,
        holiday: null,
        assignedDutyHours: assigned,
        workedHours,
        isFuture,
      };
    }
    return {
      code: 'P',
      label: rec.status === 'in_duty' ? 'Present (On Duty)' : 'Present',
      record: rec,
      holiday: null,
      assignedDutyHours: assigned,
      workedHours,
      isFuture,
    };
  }

  if (isFuture) {
    return {
      code: '-',
      label: 'Upcoming',
      record: null,
      holiday: null,
      assignedDutyHours: assigned,
      workedHours: null,
      isFuture: true,
    };
  }

  return {
    code: 'A',
    label: 'Absent',
    record: null,
    holiday: null,
    assignedDutyHours: assigned,
    workedHours: 0,
    isFuture: false,
  };
}

export interface BranchEmployeeSummary {
  uid: string;
  empCode: string;
  name: string;
  designation: string;
  department: string;
  assignedDutyHours: number;
}

export function getBranchAssignedEmployees(params: {
  branchId: string;
  staff?: StaffDirectoryEntry[];
  usersList?: UserAccount[];
  attendance?: AttendanceRecord[];
  fromDate?: string;
  toDate?: string;
}): BranchEmployeeSummary[] {
  const { branchId, staff = [], usersList = [], attendance = [], fromDate, toDate } = params;
  if (!branchId || branchId === 'all') return [];

  const map = new Map<string, BranchEmployeeSummary>();

  for (const s of staff) {
    if (s.role === 'client') continue;
    if (s.status === 'inactive') continue;
    if (s.primaryBranchId === branchId) {
      map.set(s.uid, {
        uid: s.uid,
        empCode: s.empCode || '-',
        name: s.name || 'Employee',
        designation: s.designation || s.role.replace('_', ' '),
        department: s.department || '-',
        assignedDutyHours: s.assignedDutyHours || 8,
      });
    }
  }

  for (const u of usersList) {
    if (u.role === 'client') continue;
    if (u.status === 'inactive') continue;
    const assigned =
      u.primaryBranchId === branchId ||
      (Array.isArray(u.branchIds) && u.branchIds.includes(branchId));
    if (assigned) {
      const existing = map.get(u.uid);
      map.set(u.uid, {
        uid: u.uid,
        empCode: u.empCode || existing?.empCode || '-',
        name: u.name || existing?.name || 'Employee',
        designation: u.designation || existing?.designation || u.role.replace('_', ' '),
        department: u.department || existing?.department || '-',
        assignedDutyHours: u.assignedDutyHours || existing?.assignedDutyHours || 8,
      });
    }
  }

  for (const rec of attendance) {
    if (rec.branchId !== branchId) continue;
    if (fromDate && rec.dateStr < fromDate) continue;
    if (toDate && rec.dateStr > toDate) continue;
    if (!map.has(rec.uid)) {
      map.set(rec.uid, {
        uid: rec.uid,
        empCode: rec.empCode || '-',
        name: rec.empName || 'Employee',
        designation: '-',
        department: '-',
        assignedDutyHours: rec.assignedDutyHours || 8,
      });
    }
  }

  return Array.from(map.values()).sort((a, b) =>
    `${a.empCode} ${a.name}`.localeCompare(`${b.empCode} ${b.name}`)
  );
}

function getAttendanceCodePdfColors(code: AttendanceStatusCode): {
  fill: [number, number, number];
  text: [number, number, number];
} {
  switch (code) {
    case 'P':
      return { fill: [220, 252, 231], text: [22, 101, 52] };
    case 'A':
      return { fill: [254, 226, 226], text: [153, 27, 27] };
    case 'L':
      return { fill: [254, 243, 199], text: [146, 64, 14] };
    case 'H':
      return { fill: [255, 237, 213], text: [154, 52, 18] };
    case 'PH':
      return { fill: [224, 231, 255], text: [55, 48, 163] };
    default:
      return { fill: [248, 250, 252], text: [148, 163, 184] };
  }
}

export async function exportBranchAttendanceRegisterPdf(options: {
  branch: Branch;
  fromDate: string;
  toDate: string;
  employees: BranchEmployeeSummary[];
  records: AttendanceRecord[];
  companyName?: string;
  email?: string;
  phone?: string;
  logoUrl?: string;
}): Promise<void> {
  const {
    branch,
    fromDate,
    toDate,
    employees,
    records,
    companyName = COMPANY_DEFAULT.name,
    email = COMPANY_DEFAULT.email,
    phone = COMPANY_DEFAULT.phone,
    logoUrl,
  } = options;

  const dates = getDatesInRange(fromDate, toDate);
  if (dates.length === 0) return;

  const todayStr = new Date().toISOString().slice(0, 10);
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF({ orientation: 'landscape' });

  // Build fastest lookup: `${uid}|${dateStr}` -> best record for that day
  const recordLookup = new Map<string, AttendanceRecord>();
  for (const r of records) {
    if (r.branchId !== branch.id) continue;
    const key = `${r.uid}|${r.dateStr}`;
    const prev = recordLookup.get(key);
    if (!prev) {
      recordLookup.set(key, r);
      continue;
    }
    const prevScore = prev.status === 'absent' ? 0 : prev.checkOutTime ? 2 : 1;
    const currScore = r.status === 'absent' ? 0 : r.checkOutTime ? 2 : 1;
    if (currScore >= prevScore) {
      recordLookup.set(key, r);
    }
  }

  const holidayLegend =
    'Codes:  P = Present   |   A = Absent   |   L = Late Coming   |   H = Half Day (per assigned duty hrs)   |   PH = Paid Holiday (26 Jan, 1 May, 15 Aug, 2 Oct)';

  if (dates.length === 1) {
    const dateStr = dates[0];
    const holiday = getPaidHolidayForDate(dateStr);
    addPdfHeader(
      pdf,
      'BRANCH DAILY ATTENDANCE REGISTER',
      `${branch.name} (${branch.code})  |  Date: ${dateStr}${holiday ? `  |  PH: ${holiday.name}` : ''}`,
      companyName,
      email,
      phone,
      logoAsset
    );

    const resolvedRows = employees.map((emp) => {
      const rec = recordLookup.get(`${emp.uid}|${dateStr}`) || null;
      return {
        emp,
        res: resolveAttendanceCodeForDay({
          dateStr,
          record: rec,
          assignedDutyHours: emp.assignedDutyHours,
          todayStr,
        }),
      };
    });

    const pCount = resolvedRows.filter((x) => x.res.code === 'P').length;
    const lCount = resolvedRows.filter((x) => x.res.code === 'L').length;
    const hCount = resolvedRows.filter((x) => x.res.code === 'H').length;
    const aCount = resolvedRows.filter((x) => x.res.code === 'A').length;
    const phCount = resolvedRows.filter((x) => x.res.code === 'PH').length;

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.2);
    pdf.setTextColor(30, 41, 59);
    pdf.text(
      `Assigned Staff: ${employees.length}   |   P: ${pCount}   |   L: ${lCount}   |   H: ${hCount}   |   A: ${aCount}   |   PH: ${phCount}${holiday ? `   |   Holiday: ${holiday.name}` : ''}`,
      14,
      34
    );
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.2);
    pdf.setTextColor(71, 85, 105);
    pdf.text(holidayLegend, 14, 39);

    autoTable(pdf, {
      startY: 42,
      head: [
        [
          '#',
          'Emp ID',
          'Employee Name',
          'Designation',
          'Duty Hrs',
          'Punch In',
          'Punch Out',
          'Worked Hrs',
          'Code',
          'Status / Remarks',
        ],
      ],
      body: resolvedRows.map(({ emp, res }, idx) => [
        idx + 1,
        emp.empCode,
        emp.name,
        emp.designation,
        `${res.assignedDutyHours}h`,
        res.record?.checkInTime || '-',
        res.record?.checkOutTime || (res.record?.checkInTime && res.record.status !== 'absent' ? 'On Duty' : '-'),
        res.record && typeof res.record.workedMinutes === 'number'
          ? formatMinutesAsHm(res.record.workedMinutes)
          : res.workedHours !== null
          ? `${res.workedHours.toFixed(1)}h`
          : '-',
        res.code,
        res.label,
      ]),
      styles: { fontSize: 7.8, cellPadding: 2.3, valign: 'middle' },
      headStyles: { fillColor: [15, 23, 42] },
      columnStyles: {
        8: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      },
      didParseCell: (data) => {
        if (data.section === 'body' && data.column.index === 8) {
          const code = String(data.cell.raw || '-') as AttendanceStatusCode;
          const colors = getAttendanceCodePdfColors(code);
          data.cell.styles.fillColor = colors.fill;
          data.cell.styles.textColor = colors.text;
        }
      },
    });

    pdf.save(`attendance-${branch.code}-${dateStr}.pdf`);
    return;
  }

  // Multi-day Muster Roll Matrix (chunked at max 31 days per landscape page)
  const chunkSize = 31;
  for (let startIdx = 0; startIdx < dates.length; startIdx += chunkSize) {
    if (startIdx > 0) pdf.addPage('landscape');
    const chunkDates = dates.slice(startIdx, startIdx + chunkSize);
    const chunkFrom = chunkDates[0];
    const chunkTo = chunkDates[chunkDates.length - 1];
    const chunkHolidays = chunkDates
      .map((d) => getPaidHolidayForDate(d))
      .filter((h): h is PaidHoliday => h !== null);

    addPdfHeader(
      pdf,
      'BRANCH ATTENDANCE MUSTER ROLL',
      `${branch.name} (${branch.code})  |  ${chunkFrom} to ${chunkTo}  |  All Assigned Staff: ${employees.length}`,
      companyName,
      email,
      phone,
      logoAsset
    );

    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.4);
    pdf.setTextColor(51, 65, 85);
    pdf.text(holidayLegend, 14, 34);

    const headRow = [
      'Emp ID',
      'Employee Name',
      'Hrs',
      ...chunkDates.map((d) => d.slice(8, 10)),
      'P',
      'L',
      'H',
      'A',
      'PH',
      'Pay',
    ];

    const bodyRows = employees.map((emp) => {
      let p = 0;
      let l = 0;
      let h = 0;
      let a = 0;
      let ph = 0;

      const dayCells = chunkDates.map((d) => {
        const rec = recordLookup.get(`${emp.uid}|${d}`) || null;
        const res = resolveAttendanceCodeForDay({
          dateStr: d,
          record: rec,
          assignedDutyHours: emp.assignedDutyHours,
          todayStr,
        });
        if (res.code === 'P') p += 1;
        else if (res.code === 'L') l += 1;
        else if (res.code === 'H') h += 1;
        else if (res.code === 'A') a += 1;
        else if (res.code === 'PH') ph += 1;
        return res.code;
      });

      const payableDays = p + l + ph + h * 0.5;
      return [
        emp.empCode,
        emp.name,
        `${emp.assignedDutyHours}`,
        ...dayCells,
        String(p),
        String(l),
        String(h),
        String(a),
        String(ph),
        payableDays % 1 === 0 ? String(payableDays) : payableDays.toFixed(1),
      ];
    });

    const firstDayColIdx = 3;
    const lastDayColIdx = 3 + chunkDates.length - 1;

    autoTable(pdf, {
      startY: 38,
      head: [headRow],
      body: bodyRows,
      styles: {
        fontSize: chunkDates.length > 20 ? 5.8 : 7,
        cellPadding: chunkDates.length > 20 ? 1.1 : 1.8,
        halign: 'center',
        valign: 'middle',
        lineWidth: 0.1,
        lineColor: [203, 213, 225],
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: chunkDates.length > 20 ? 5.6 : 6.8,
      },
      columnStyles: {
        0: { halign: 'left', cellWidth: chunkDates.length > 20 ? 16 : 20 },
        1: { halign: 'left', cellWidth: chunkDates.length > 20 ? 28 : 40 },
        2: { halign: 'center', cellWidth: 8 },
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index >= firstDayColIdx && data.column.index <= lastDayColIdx) {
          const dStr = chunkDates[data.column.index - firstDayColIdx];
          if (getPaidHolidayForDate(dStr)) {
            data.cell.styles.fillColor = [67, 56, 202];
          }
        }
        if (data.section === 'body' && data.column.index >= firstDayColIdx && data.column.index <= lastDayColIdx) {
          const code = String(data.cell.raw || '-') as AttendanceStatusCode;
          const colors = getAttendanceCodePdfColors(code);
          data.cell.styles.fillColor = colors.fill;
          data.cell.styles.textColor = colors.text;
          data.cell.styles.fontStyle = 'bold';
        }
      },
    });

    const finalY =
      (pdf as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
        ?.finalY || 170;
    if (chunkHolidays.length > 0 && finalY < 185) {
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(7.5);
      pdf.setTextColor(55, 48, 163);
      pdf.text(
        `Paid Holidays (PH) in period: ${chunkHolidays.map((h) => `${h.dateStr} (${h.name})`).join('  ·  ')}`,
        14,
        finalY + 7
      );
    }
  }

  pdf.save(`attendance-muster-${branch.code}-${fromDate}-to-${toDate}.pdf`);
}

export async function exportAttendancePdf(
  records: AttendanceRecord[],
  branches: Branch[],
  dateRangeLabel: string,
  branchLabel: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone,
  punchFilterLabel = 'All Punch Logs',
  logoUrl?: string
): Promise<void> {
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF({ orientation: 'landscape' });
  addPdfHeader(
    pdf,
    'ATTENDANCE PUNCH IN / PUNCH OUT REPORT',
    `${branchLabel} · ${dateRangeLabel} · ${punchFilterLabel}`,
    companyName,
    email,
    phone,
    logoAsset
  );

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));
  const punchedInCount = records.filter((r) => Boolean(r.checkInTime)).length;
  const punchedOutCount = records.filter((r) => Boolean(r.checkOutTime)).length;
  const activeDutyCount = records.filter(
    (r) => Boolean(r.checkInTime) && !r.checkOutTime && r.status !== 'absent'
  ).length;
  const presentCount = records.filter(
    (r) => r.status === 'present' || r.status === 'late'
  ).length;
  const halfDayCount = records.filter((r) => r.status === 'half_day').length;
  const absentCount = records.filter((r) => r.status === 'absent').length;
  const totalWorkedMins = records.reduce(
    (acc, r) => acc + (typeof r.workedMinutes === 'number' ? r.workedMinutes : 0),
    0
  );

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(30, 41, 59);
  pdf.text(
    `Summary: Total ${records.length}  |  Punch In: ${punchedInCount}  |  Punch Out: ${punchedOutCount}  |  On Duty: ${activeDutyCount}  |  Present: ${presentCount}  |  Half Day: ${halfDayCount}  |  Absent: ${absentCount}  |  Worked: ${formatMinutesAsHm(totalWorkedMins)}`,
    14,
    34
  );

  autoTable(pdf, {
    startY: 38,
    head: [
      [
        'Date',
        'Emp ID',
        'Employee Name',
        'Branch',
        'Punch In (Time & GPS)',
        'Punch Out (Time & GPS)',
        'Worked / Target',
        'Method',
        'Status',
      ],
    ],
    body: records.map((r) => {
      const assignedHrs = r.assignedDutyHours || 8;
      const hrsText =
        typeof r.workedMinutes === 'number'
          ? `${formatMinutesAsHm(r.workedMinutes)} / ${assignedHrs}h`
          : r.checkOutTime
          ? `- / ${assignedHrs}h`
          : r.status === 'absent'
          ? `0h / ${assignedHrs}h`
          : `Active / ${assignedHrs}h`;
      const inGeo = r.checkInTime
        ? `${r.checkInTime} (${r.withinGeofence ? 'In' : 'Out'}:${r.distanceMeters ?? 0}m)`
        : '-';
      const outGeo = r.checkOutTime
        ? typeof r.checkOutDistanceMeters === 'number'
          ? `${r.checkOutTime} (${r.checkOutWithinGeofence ? 'In' : 'Out'}:${r.checkOutDistanceMeters}m)`
          : r.checkOutTime
        : r.status === 'absent'
        ? '-'
        : 'On Duty (Open)';
      return [
        r.dateStr,
        r.empCode,
        r.empName,
        branchMap.get(r.branchId) || r.branchId,
        inGeo,
        outGeo,
        hrsText,
        r.method.toUpperCase(),
        r.status.replace('_', ' ').toUpperCase(),
      ];
    }),
    styles: { fontSize: 7.8, cellPadding: 2.2 },
    headStyles: { fillColor: [29, 78, 216] },
  });

  pdf.save(`securise-attendance-report-${Date.now()}.pdf`);
}

export async function exportPayslipPdf(
  slip: PayrollSlip,
  branchName: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone,
  logoUrl?: string
): Promise<void> {
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF();
  addPdfHeader(
    pdf,
    'OFFICIAL SALARY SLIP',
    `Pay Period: ${slip.monthStr}`,
    companyName,
    email,
    phone,
    logoAsset
  );

  autoTable(pdf, {
    startY: 36,
    head: [['Employee Details', 'Value']],
    body: [
      ['Employee Name', slip.empName],
      ['Employee ID', slip.empCode],
      ['Assigned Branch', branchName],
      ['Attendance Days', String(slip.presentDays ?? 26)],
      ['Disbursement Status', slip.status.toUpperCase()],
    ],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59] },
  });

  const compItems = slip.complianceItems || [];
  const compEarnings = compItems.filter((c) => c.category === 'earning');
  const compDeductions = compItems.filter((c) => c.category === 'deduction');

  const earningRows: [string, string][] = [
    ['Basic Salary', slip.basicPay.toFixed(2)],
    ['HRA & Field Allowances', (slip.allowances || 0).toFixed(2)],
    ['Overtime / Night Shift', (slip.overtimePay || 0).toFixed(2)],
    ...compEarnings.map(
      (c) => [c.name, (c.amount || 0).toFixed(2)] as [string, string]
    ),
  ];

  const deductionRows: [string, string][] =
    compItems.length > 0
      ? [
          ...compDeductions.map(
            (c) => [c.name, (c.amount || 0).toFixed(2)] as [string, string]
          ),
          ['Loan EMI Recovery', (slip.loanEmiDeduction || 0).toFixed(2)],
        ]
      : [
          ['Provident Fund (PF)', (slip.pfDeduction || 0).toFixed(2)],
          ['Income Tax (TDS)', (slip.taxTds || 0).toFixed(2)],
          ['Loan EMI Recovery', (slip.loanEmiDeduction || 0).toFixed(2)],
        ];

  const compEarnTotal =
    typeof slip.totalComplianceEarnings === 'number'
      ? slip.totalComplianceEarnings
      : compEarnings.reduce((acc, c) => acc + (c.amount || 0), 0);
  const compDedTotal =
    typeof slip.totalComplianceDeductions === 'number'
      ? slip.totalComplianceDeductions
      : compDeductions.reduce((acc, c) => acc + (c.amount || 0), 0);

  const gross =
    slip.basicPay +
    (slip.allowances || 0) +
    (slip.overtimePay || 0) +
    compEarnTotal;
  const deductions =
    compItems.length > 0
      ? compDedTotal + (slip.loanEmiDeduction || 0)
      : (slip.pfDeduction || 0) +
        (slip.taxTds || 0) +
        (slip.loanEmiDeduction || 0);

  const maxRows = Math.max(earningRows.length, deductionRows.length);
  const bodyRows: string[][] = [];
  for (let i = 0; i < maxRows; i++) {
    bodyRows.push([
      earningRows[i]?.[0] || '',
      earningRows[i]?.[1] || '',
      deductionRows[i]?.[0] || '',
      deductionRows[i]?.[1] || '',
    ]);
  }
  bodyRows.push([
    'Gross Earnings',
    gross.toFixed(2),
    'Total Deductions',
    deductions.toFixed(2),
  ]);

  autoTable(pdf, {
    startY: (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8,
    head: [['Earnings', 'Amount (INR)', 'Deductions', 'Amount (INR)']],
    body: bodyRows,
    theme: 'striped',
    headStyles: { fillColor: [29, 78, 216] },
  });

  const y =
    (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
      .finalY + 14;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(12);
  pdf.text(`NET PAYABLE: INR ${slip.netPay.toLocaleString('en-IN')}`, 14, y);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.text(
    'This is a system-generated salary statement from SECURISE SERVICES HRMS.',
    14,
    y + 10
  );

  pdf.save(`payslip-${slip.empCode}-${slip.monthStr}.pdf`);
}

export async function exportSiteVisitPdf(
  visit: SiteVisit,
  branchName: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone,
  logoUrl?: string
): Promise<void> {
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF();
  addPdfHeader(
    pdf,
    'FIELD SITE VISIT REPORT',
    `Visit Date: ${visit.visitDate}`,
    companyName,
    email,
    phone,
    logoAsset
  );

  autoTable(pdf, {
    startY: 36,
    head: [['Field Visit Parameter', 'Recorded Details']],
    body: [
      ['Client / Account', visit.clientName],
      ['Client Email', visit.clientEmail || 'Not provided'],
      ['Branch / Region', branchName],
      ['Field Agent', visit.agentName],
      [
        'Geo-Tag Coordinates',
        visit.lat && visit.lng ? `${visit.lat}, ${visit.lng}` : 'GPS Recorded',
      ],
      ['Discussion Points', visit.discussionPoints],
      ['Action Items', visit.actionItems || 'None logged'],
      ['Management Dispatch', visit.reportSent ? 'Dispatched' : 'Pending'],
    ],
    theme: 'grid',
    headStyles: { fillColor: [29, 78, 216] },
  });

  if (visit.checklistItems && visit.checklistItems.length > 0) {
    autoTable(pdf, {
      startY:
        (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 8,
      head: [['Site Visit Checklist Parameter', 'Status']],
      body: visit.checklistItems.map((c) => [
        c.label,
        c.checked ? 'CHECKED / VERIFIED' : 'NOT CHECKED',
      ]),
      theme: 'striped',
      styles: { fontSize: 8.5, cellPadding: 2.2 },
      headStyles: { fillColor: [30, 41, 59] },
    });
  }

  if (visit.photoUrl && visit.photoUrl.startsWith('data:image')) {
    try {
      let y =
        (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
          .finalY + 10;
      if (y > 220) {
        pdf.addPage();
        y = 20;
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(10);
      pdf.text('Site Photo Proof:', 14, y);
      pdf.addImage(visit.photoUrl, 'JPEG', 14, y + 4, 65, 48);
    } catch {
      // Ignore malformed image data in PDF
    }
  }

  pdf.save(`site-visit-${visit.clientName.replace(/\s+/g, '-')}.pdf`);
}

export async function exportAllSiteVisitsPdf(
  visits: SiteVisit[],
  branches: Branch[],
  filterLabel: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone,
  logoUrl?: string
): Promise<void> {
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF({ orientation: 'landscape' });
  addPdfHeader(
    pdf,
    'FIELD SITE VISIT REPORTS REGISTER',
    filterLabel || `Total Visits: ${visits.length}`,
    companyName,
    email,
    phone,
    logoAsset
  );

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));
  const dispatchedCount = visits.filter((v) => v.reportSent).length;
  const uniqueClients = new Set(visits.map((v) => v.clientName)).size;
  const uniqueAgents = new Set(visits.map((v) => v.agentName)).size;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(30, 41, 59);
  pdf.text(
    `Summary: Total Visits ${visits.length}  |  Dispatched: ${dispatchedCount}  |  Clients Covered: ${uniqueClients}  |  Field Agents: ${uniqueAgents}`,
    14,
    34
  );

  autoTable(pdf, {
    startY: 38,
    head: [
      [
        'Visit Date',
        'Branch / Site',
        'Client & Email',
        'Field Agent',
        'Geo-Tag (GPS)',
        'Checklist',
        'Discussion Points',
        'Action Items',
        'Report Status',
      ],
    ],
    body: visits.map((v) => {
      const totalChecks = v.checklistItems?.length || 0;
      const doneChecks = (v.checklistItems || []).filter((c) => c.checked).length;
      return [
        v.visitDate,
        branchMap.get(v.branchId) || v.branchId,
        `${v.clientName}${v.clientEmail ? `\n${v.clientEmail}` : ''}`,
        v.agentName,
        v.lat && v.lng ? `${v.lat.toFixed(4)}, ${v.lng.toFixed(4)}` : 'GPS Logged',
        totalChecks > 0 ? `${doneChecks}/${totalChecks} Checked` : 'N/A',
        v.discussionPoints || '-',
        v.actionItems || '-',
        v.reportSent ? 'DISPATCHED' : 'LOGGED',
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 2.1, overflow: 'linebreak' },
    headStyles: { fillColor: [29, 78, 216] },
  });

  pdf.save(`securise-site-visits-report-${Date.now()}.pdf`);
}

export async function exportGatePassReportPdf(
  passes: GatePass[],
  branches: Branch[],
  filterLabel: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone,
  logoUrl?: string
): Promise<void> {
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF({ orientation: 'landscape' });
  addPdfHeader(
    pdf,
    'GATE PASS ENTRY & EXIT REPORT',
    filterLabel || `Total Gate Entries: ${passes.length}`,
    companyName,
    email,
    phone,
    logoAsset
  );

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));
  const pendingCount = passes.filter((p) => p.status === 'pending').length;
  const approvedCount = passes.filter((p) => p.status === 'approved').length;
  const checkedInCount = passes.filter((p) => p.status === 'checked_in').length;
  const checkedOutCount = passes.filter((p) => p.status === 'checked_out').length;
  const declinedCount = passes.filter((p) => p.status === 'declined').length;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(30, 41, 59);
  pdf.text(
    `Summary: Total ${passes.length}  |  Pending: ${pendingCount}  |  Approved: ${approvedCount}  |  Checked In: ${checkedInCount}  |  Checked Out: ${checkedOutCount}  |  Declined: ${declinedCount}`,
    14,
    34
  );

  autoTable(pdf, {
    startY: 38,
    head: [
      [
        'Pass Code & Type',
        'Branch',
        'Visitor / Vendor / Courier',
        'Vehicle & Purpose',
        'Concern Person & WhatsApp',
        'Approved / Decision',
        'Entry (Check-In)',
        'Exit (Check-Out)',
        'Stay',
        'Status',
      ],
    ],
    body: passes.map((gp) => {
      const visitorDetails = [
        gp.visitorName,
        gp.company ? `Co: ${gp.company}` : '',
        gp.phone ? `Mob: ${gp.phone}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      const vehiclePurpose = [
        gp.purpose,
        gp.vehicleNo ? `Vehicle: ${gp.vehicleNo}` : '',
      ]
        .filter(Boolean)
        .join('\n');
      const concernDetails = [
        gp.hostName || 'Assigned Host',
        gp.concernPersonPhone || '',
        gp.whatsappSent ? 'WhatsApp: Sent' : 'WhatsApp: No',
      ]
        .filter(Boolean)
        .join('\n');
      const decisionDetails =
        gp.status === 'declined'
          ? `Declined${gp.declineReason ? `: ${gp.declineReason}` : ''}`
          : gp.approvedByName || (gp.status === 'pending' ? 'Awaiting' : 'Approved');
      const checkInDetails = gp.checkInTime
        ? `${formatReportTimestamp(gp.checkInTime)}${gp.checkInByName ? `\nBy: ${gp.checkInByName}` : ''}`
        : '-';
      const checkOutDetails = gp.checkOutTime
        ? `${formatReportTimestamp(gp.checkOutTime)}${gp.checkOutByName ? `\nBy: ${gp.checkOutByName}` : ''}`
        : gp.status === 'checked_in'
        ? 'Inside Premises'
        : '-';

      return [
        `${gp.qrCode}\n${gp.passType.toUpperCase()}`,
        branchMap.get(gp.branchId) || gp.branchId,
        visitorDetails,
        vehiclePurpose,
        concernDetails,
        decisionDetails,
        checkInDetails,
        checkOutDetails,
        formatGateDuration(gp.checkInTime, gp.checkOutTime),
        gp.status === 'declined'
          ? 'CANCELLED'
          : gp.status.replace('_', ' ').toUpperCase(),
      ];
    }),
    styles: { fontSize: 7.2, cellPadding: 2, overflow: 'linebreak' },
    headStyles: { fillColor: [15, 23, 42] },
  });

  pdf.save(`securise-gate-pass-entry-exit-${Date.now()}.pdf`);
}

export async function exportCrmLeadsPdf(
  leads: CrmLead[],
  branches: Branch[],
  filterLabel: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone,
  logoUrl?: string
): Promise<void> {
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF({ orientation: 'landscape' });
  addPdfHeader(
    pdf,
    'CRM PIPELINE & CLIENT LEADS REPORT',
    filterLabel || `Total Leads: ${leads.length}`,
    companyName,
    email,
    phone,
    logoAsset
  );

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));
  const totalPipelineValue = leads.reduce(
    (acc, l) => acc + (Number(l.estimatedValue) || 0),
    0
  );
  const wonLeads = leads.filter((l) => l.stage === 'won');
  const wonValue = wonLeads.reduce(
    (acc, l) => acc + (Number(l.estimatedValue) || 0),
    0
  );
  const openCount = leads.filter(
    (l) => l.stage !== 'won' && l.stage !== 'lost'
  ).length;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(30, 41, 59);
  pdf.text(
    `Summary: Total Leads ${leads.length}  |  Open Pipeline: ${openCount}  |  Won Deals: ${wonLeads.length}  |  Pipeline Value: INR ${totalPipelineValue.toLocaleString('en-IN')}  |  Won Value: INR ${wonValue.toLocaleString('en-IN')}`,
    14,
    34
  );

  autoTable(pdf, {
    startY: 38,
    head: [
      [
        'Organization',
        'Decision Maker',
        'Branch',
        'Contact (Phone / Email)',
        'Stage',
        'Assigned Owner',
        'Est. Value (INR)',
        'Requirements / Notes',
      ],
    ],
    body: leads.map((ld) => [
      ld.company,
      ld.clientName,
      branchMap.get(ld.branchId) || ld.branchId,
      [ld.phone, ld.email].filter(Boolean).join('\n') || 'Not provided',
      ld.stage.replace('_', ' ').toUpperCase(),
      ld.assignedToName || '-',
      (ld.estimatedValue || 0).toLocaleString('en-IN'),
      ld.notes || '-',
    ]),
    styles: { fontSize: 7.8, cellPadding: 2.2, overflow: 'linebreak' },
    headStyles: { fillColor: [29, 78, 216] },
  });

  pdf.save(`securise-crm-pipeline-report-${Date.now()}.pdf`);
}

export async function exportPatrolLogsPdf(
  patrols: PatrolLog[],
  branches: Branch[],
  filterLabel: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone,
  logoUrl?: string
): Promise<void> {
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF({ orientation: 'landscape' });
  addPdfHeader(
    pdf,
    'NIGHT PATROL CHECKPOINT REPORT',
    filterLabel || `Total Patrol Logs: ${patrols.length}`,
    companyName,
    email,
    phone,
    logoAsset
  );

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));
  const verifiedCount = patrols.filter((p) => p.status === 'verified').length;
  const flaggedCount = patrols.filter((p) => p.status === 'flagged').length;

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(30, 41, 59);
  pdf.text(
    `Summary: Total Patrols ${patrols.length}  |  Verified: ${verifiedCount}  |  Flagged: ${flaggedCount}`,
    14,
    34
  );

  autoTable(pdf, {
    startY: 38,
    head: [
      [
        'Guard Name',
        'Branch',
        'Checkpoint',
        'Patrol Time',
        'QR Verified',
        'Geofence & GPS',
        'Observation Notes',
        'Status',
      ],
    ],
    body: patrols.map((p) => [
      p.guardName,
      branchMap.get(p.branchId) || p.branchId,
      p.checkpointName,
      p.patrolTime,
      p.qrVerified ? 'QR VERIFIED' : 'GPS ONLY',
      `${p.withinGeofence ? 'Inside Zone' : 'Outside Zone'}${p.lat && p.lng ? ` (${p.lat.toFixed(4)}, ${p.lng.toFixed(4)})` : ''}`,
      p.notes || '-',
      p.status.toUpperCase(),
    ]),
    styles: { fontSize: 7.8, cellPadding: 2.2, overflow: 'linebreak' },
    headStyles: { fillColor: [30, 41, 59] },
  });

  pdf.save(`securise-night-patrol-report-${Date.now()}.pdf`);
}

export async function exportJoiningFormPdf(
  candidate: OnboardingCandidate,
  branchName: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone,
  logoUrl?: string
): Promise<void> {
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF();
  addPdfHeader(
    pdf,
    'EMPLOYEE JOINING FORM',
    `Status: ${candidate.status.replace('_', ' ').toUpperCase()}`,
    companyName,
    email,
    phone,
    logoAsset
  );

  if (candidate.employeePhotoUrl && candidate.employeePhotoUrl.startsWith('data:image')) {
    try {
      pdf.addImage(candidate.employeePhotoUrl, 'JPEG', 164, 32, 30, 34);
    } catch {
      // Ignore malformed image data
    }
  }

  const childrenList = (candidate.childrenNames || [])
    .map((c) => c.trim())
    .filter(Boolean);

  autoTable(pdf, {
    startY: 36,
    margin: { right: candidate.employeePhotoUrl ? 50 : 14 },
    head: [['1–6. Personal, Identity & Statutory Details', 'Applicant Information']],
    body: [
      ['1. Employee Name', candidate.fullName],
      ['2. Date of Birth', candidate.dob || 'Not provided'],
      ['3. Mobile Number', candidate.phone],
      ['Official Email', candidate.email],
      ['Joining / Employee ID', candidate.generatedJoiningId || 'Pending Approval'],
      ['Assigned Branch / Post', `${branchName} (${candidate.designation} · ${candidate.department})`],
      ['Joining Date', candidate.joiningDate || 'TBD'],
      ['4. Aadhaar Number', candidate.aadharNumber || candidate.idDocNumber || 'Not provided'],
      ['5. PAN Card Number', candidate.panNumber || 'Not provided'],
      ['6. PF Number / ESIC Number', `PF: ${candidate.pfNumber || 'N/A'}  |  ESIC: ${candidate.esicNumber || 'N/A'}`],
      [
        '10. Police Verification',
        candidate.policeVerificationAvailable ? 'Available / Verified' : 'Not Available',
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  const relRows = (candidate.relatives || [])
    .filter((r) => r.name || r.phone || r.address)
    .map((r, idx) => [
      `Relative ${idx + 1}`,
      r.name || '-',
      r.phone || '-',
      r.address || '-',
    ]);

  autoTable(pdf, {
    startY: (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
    head: [['7–8. Previous Employment, Family & Nominee', 'Details']],
    body: [
      [
        '7. Previous Company & Mobile',
        `${candidate.previousCompanyName || 'Fresher / N/A'} (${candidate.previousCompanyPhone || 'N/A'})`,
      ],
      ['8a. Father Name', candidate.fatherName || '-'],
      ['8b. Mother Name', candidate.motherName || '-'],
      ['8c. Wife / Spouse Name', candidate.wifeName || '-'],
      [
        '8d. Children (1–5)',
        childrenList.length > 0 ? childrenList.join(', ') : 'None listed',
      ],
      ['8e. Family Address', candidate.familyAddress || '-'],
      ['8f. Emergency Contact No.', candidate.emergencyContact || '-'],
      [
        '8g. Nominee & Share %',
        candidate.nomineeName
          ? `${candidate.nomineeName} (${candidate.nomineePercentage ?? 100}%)`
          : '-',
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 41, 59] },
  });

  if (relRows.length > 0) {
    autoTable(pdf, {
      startY: (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
      head: [['9. Reference', 'Relative Name', 'Mobile No.', 'Address']],
      body: relRows,
      theme: 'grid',
      styles: { fontSize: 8.5, cellPadding: 2.2 },
      headStyles: { fillColor: [29, 78, 216] },
    });
  }

  autoTable(pdf, {
    startY: (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6,
    head: [['11–12. Bank Details & Documents', 'Information']],
    body: [
      ['12a. Bank Account Number', candidate.bankAccountNumber || '-'],
      ['12b. IFSC Code', candidate.ifscCode || '-'],
      ['12c. Bank Name', candidate.bankName || '-'],
      ['12d. Bank Branch Name', candidate.bankBranchName || '-'],
      [
        '11. Documents Uploaded',
        (candidate.documents || []).map((d) => d.label).join(', ') || 'None uploaded',
      ],
      [
        'Pre-Onboarding Checklist',
        (candidate.checklistCompleted || []).join(', ') || 'Submitted',
      ],
      [
        'Stage 1: Management Pre-Onboarding',
        candidate.preOnboardingByName
          ? `Verified by ${candidate.preOnboardingByName} (${(candidate.preOnboardingByRole || 'management').replace('_', ' ').toUpperCase()})`
          : 'Management Team Verified',
      ],
      [
        'Stage 2: Final Approval & Mobile App',
        candidate.status === 'approved'
          ? `APPROVED by ${candidate.finalApprovedByName || 'Authorized Approver'} (${(candidate.finalApprovedByRole || 'admin').toUpperCase()}) · Mobile App Authorized`
          : candidate.status === 'declined'
          ? `DECLINED by ${candidate.finalApprovedByName || 'HR / Super Admin'}`
          : 'Pending Final Approval from HR or Super Admin',
      ],
    ],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.2 },
    headStyles: { fillColor: [15, 23, 42] },
  });

  let sigY =
    (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  if (sigY > 245) {
    pdf.addPage();
    sigY = 20;
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.text('13. Employee Signature (Joining Formality)', 14, sigY);
  pdf.text(
    `Field Officer Verification (${candidate.fieldOfficerName || 'Authorized Officer'})`,
    112,
    sigY
  );

  if (candidate.employeeSignatureUrl && candidate.employeeSignatureUrl.startsWith('data:image')) {
    try {
      pdf.addImage(candidate.employeeSignatureUrl, 'JPEG', 14, sigY + 3, 72, 22);
    } catch {
      // Ignore malformed signature image
    }
  } else {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.text('Pending signature', 14, sigY + 14);
  }

  if (
    candidate.fieldOfficerSignatureUrl &&
    candidate.fieldOfficerSignatureUrl.startsWith('data:image')
  ) {
    try {
      pdf.addImage(candidate.fieldOfficerSignatureUrl, 'JPEG', 112, sigY + 3, 72, 22);
    } catch {
      // Ignore malformed signature image
    }
  } else {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.text('Pending field officer verification', 112, sigY + 14);
  }

  const imageDocs = (candidate.documents || []).filter((d) =>
    d.dataUrl.startsWith('data:image')
  );
  if (imageDocs.length > 0) {
    pdf.addPage();
    addPdfHeader(
      pdf,
      'EMPLOYEE KYC DOCUMENT ANNEXURE',
      `${candidate.fullName} · ${imageDocs.length} Attached Image(s)`,
      companyName,
      email,
      phone,
      logoAsset
    );
    let curY = 36;
    imageDocs.forEach((docItem, idx) => {
      if (curY > 225) {
        pdf.addPage();
        curY = 20;
      }
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(9.5);
      pdf.text(
        `${idx + 1}. ${docItem.label}${docItem.fileName ? ` (${docItem.fileName})` : ''}`,
        14,
        curY
      );
      try {
        pdf.addImage(docItem.dataUrl, 'JPEG', 14, curY + 3, 85, 55);
      } catch {
        // Ignore unsupported image format
      }
      curY += 66;
    });
  }

  pdf.save(`employee-complete-dossier-${candidate.fullName.replace(/\s+/g, '-')}.pdf`);
}

export async function exportIdCardPdf(
  staff: UserAccount | { name: string; empCode: string; designation: string; department: string; primaryBranchId: string; role: string },
  branchName: string,
  companyName = COMPANY_DEFAULT.name,
  logoUrl?: string
): Promise<void> {
  const logoAsset = await resolveCompanyLogoAsset(logoUrl);
  const pdf = new jsPDF({ unit: 'mm', format: [86, 54], orientation: 'landscape' });
  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, 86, 14, 'F');

  let headerTextX = 5;
  if (logoAsset?.dataUrl) {
    try {
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(3.5, 2, 10.5, 10, 1.2, 1.2, 'F');
      const maxW = 9;
      const maxH = 8.5;
      const ratio = (logoAsset.width || 1) / (logoAsset.height || 1);
      let drawW = maxW;
      let drawH = drawW / ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * ratio;
      }
      pdf.addImage(
        logoAsset.dataUrl,
        'PNG',
        3.5 + (10.5 - drawW) / 2,
        2 + (10 - drawH) / 2,
        drawW,
        drawH
      );
      headerTextX = 16.5;
    } catch {
      headerTextX = 5;
    }
  }

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text(companyName, headerTextX, 6.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.8);
  pdf.text('AUTHORIZED PERSONNEL ID CARD', headerTextX, 11);

  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text(staff.name, 5, 22);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.text(`ID: ${staff.empCode}`, 5, 28);
  pdf.text(`${staff.designation} · ${staff.department}`, 5, 33);
  pdf.text(`Branch: ${branchName}`, 5, 38);
  pdf.text(`Role: ${staff.role.replace('_', ' ').toUpperCase()}`, 5, 43);
  pdf.setFontSize(5.5);
  pdf.text(`Emergency: +91 ${COMPANY_DEFAULT.phone}`, 5, 49);

  const qrData = await generateQrDataUrl(
    JSON.stringify({ empCode: staff.empCode, name: staff.name, branch: branchName })
  );
  if (qrData) {
    pdf.addImage(qrData, 'PNG', 60, 18, 22, 22);
  }
  pdf.save(`id-card-${staff.empCode}.pdf`);
}

export async function exportNewEmployeeAppQrPdf(options: {
  installUrl: string;
  logoUrl?: string;
  companyName?: string;
  companyEmail?: string;
  companyPhone?: string;
  employeeName?: string;
  joiningId?: string;
  tempPass?: string;
  branchName?: string;
}): Promise<void> {
  const companyName = options.companyName || COMPANY_DEFAULT.name;
  const email = options.companyEmail || COMPANY_DEFAULT.email;
  const phone = options.companyPhone || COMPANY_DEFAULT.phone;

  const logoAsset = await resolveCompanyLogoAsset(options.logoUrl);
  const pdf = new jsPDF();
  addPdfHeader(
    pdf,
    'OFFICIAL MOBILE APP QR DOWNLOAD',
    options.employeeName
      ? `Issued to ${options.employeeName}`
      : 'All New Employees & Field Staff',
    companyName,
    email,
    phone,
    logoAsset
  );

  // Optional logo emblem preview
  if (logoAsset?.dataUrl) {
    try {
      const maxW = 34;
      const maxH = 30;
      const ratio = (logoAsset.width || 1) / (logoAsset.height || 1);
      let drawW = maxW;
      let drawH = drawW / ratio;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = drawH * ratio;
      }
      pdf.addImage(
        logoAsset.dataUrl,
        'PNG',
        14 + (maxW - drawW) / 2,
        34 + (maxH - drawH) / 2,
        drawW,
        drawH
      );
    } catch {
      // Ignore logo load failures in PDF
    }
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.setTextColor(15, 23, 42);
  pdf.text(`${companyName} — Mobile Workforce App`, 54, 44);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9.5);
  pdf.setTextColor(71, 85, 105);
  pdf.text(
    'Scan this official QR code from your smartphone camera to open and install the mobile app.',
    54,
    51,
    { maxWidth: 140 }
  );

  const qrData = await generateQrDataUrl(options.installUrl);
  if (qrData) {
    pdf.setDrawColor(203, 213, 225);
    pdf.roundedRect(62, 72, 86, 86, 4, 4);
    pdf.addImage(qrData, 'PNG', 67, 77, 76, 76);
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(29, 78, 216);
  pdf.text('Direct App Install Link:', 105, 168, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(options.installUrl, 105, 174, { align: 'center', maxWidth: 180 });

  let nextY = 186;
  if (options.employeeName || options.joiningId) {
    autoTable(pdf, {
      startY: nextY,
      head: [['Authorized New Employee Mobile App Credentials', 'Details']],
      body: [
        ['Employee Name', options.employeeName || '-'],
        ['Joining / Login ID', options.joiningId || 'Pending Approval'],
        ['Temporary Password', options.tempPass || 'Issued via WhatsApp/Email'],
        ['Assigned Site / Branch', options.branchName || 'Assigned Branch'],
      ],
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 2.5 },
      headStyles: { fillColor: [15, 23, 42] },
    });
    nextY =
      (pdf as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable
        .finalY + 8;
  }

  autoTable(pdf, {
    startY: nextY,
    head: [['Platform', 'Quick Installation Steps for New Employees']],
    body: [
      [
        'Android (Chrome)',
        '1. Scan QR code with Camera/Scanner -> 2. Tap "Install Mobile App" banner or Chrome Menu (3 dots) -> 3. Select "Install app" / "Add to Home Screen".',
      ],
      [
        'iPhone / iPad (Safari)',
        '1. Scan QR code -> Open link in Safari -> 2. Tap the Share button -> 3. Select "Add to Home Screen" for full offline field access.',
      ],
      [
        'Security Notice',
        'Mobile app access activates automatically once Stage 1 Management Pre-Onboarding and Stage 2 HR / Super Admin Final Approval are completed.',
      ],
    ],
    theme: 'striped',
    styles: { fontSize: 8.5, cellPadding: 3 },
    headStyles: { fillColor: [29, 78, 216] },
  });

  const safeName = options.joiningId
    ? `app-qr-${options.joiningId}`
    : 'securise-employee-app-qr';
  pdf.save(`${safeName}.pdf`);
}
