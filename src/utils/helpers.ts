import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import {
  AttendanceRecord,
  Branch,
  OnboardingCandidate,
  PayrollSlip,
  SiteVisit,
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

export function normalizeDirectApkUrl(rawUrl?: string): string {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed || !/^https?:\/\//i.test(trimmed)) return '';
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
  phone: string
) {
  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, pdf.internal.pageSize.getWidth(), 28, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text(companyName || COMPANY_DEFAULT.name, 14, 12);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text(
    `${email || COMPANY_DEFAULT.email}  |  +91 ${phone || COMPANY_DEFAULT.phone}`,
    14,
    19
  );
  pdf.setFontSize(11);
  pdf.setFont('helvetica', 'bold');
  pdf.text(title, pdf.internal.pageSize.getWidth() - 14, 12, {
    align: 'right',
  });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.5);
  pdf.text(subtitle, pdf.internal.pageSize.getWidth() - 14, 19, {
    align: 'right',
  });
  pdf.setTextColor(15, 23, 42);
}

export function exportAttendancePdf(
  records: AttendanceRecord[],
  branches: Branch[],
  dateRangeLabel: string,
  branchLabel: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone
): void {
  const pdf = new jsPDF({ orientation: 'landscape' });
  addPdfHeader(
    pdf,
    'ATTENDANCE REGISTER REPORT',
    `${branchLabel} · ${dateRangeLabel}`,
    companyName,
    email,
    phone
  );

  const branchMap = new Map(branches.map((b) => [b.id, b.name]));

  autoTable(pdf, {
    startY: 34,
    head: [
      [
        'Date',
        'Emp ID',
        'Employee Name',
        'Branch',
        'Punch In / Out',
        'Worked / Assigned',
        'Method',
        'Geofence (In / Out)',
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
          : `Active / ${assignedHrs}h`;
      const inGeo = r.withinGeofence
        ? `In:${r.distanceMeters ?? 0}m`
        : `In-Out:${r.distanceMeters ?? 0}m`;
      const outGeo =
        typeof r.checkOutDistanceMeters === 'number'
          ? r.checkOutWithinGeofence
            ? ` / Out:${r.checkOutDistanceMeters}m`
            : ` / Out-Out:${r.checkOutDistanceMeters}m`
          : '';
      return [
        r.dateStr,
        r.empCode,
        r.empName,
        branchMap.get(r.branchId) || r.branchId,
        `${r.checkInTime || '-'} -> ${r.checkOutTime || 'On Duty'}`,
        hrsText,
        r.method.toUpperCase(),
        `${inGeo}${outGeo}`,
        r.status.replace('_', ' ').toUpperCase(),
      ];
    }),
    styles: { fontSize: 8, cellPadding: 2.3 },
    headStyles: { fillColor: [29, 78, 216] },
  });

  pdf.save(`securise-attendance-${Date.now()}.pdf`);
}

export function exportPayslipPdf(
  slip: PayrollSlip,
  branchName: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone
): void {
  const pdf = new jsPDF();
  addPdfHeader(
    pdf,
    'OFFICIAL SALARY SLIP',
    `Pay Period: ${slip.monthStr}`,
    companyName,
    email,
    phone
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

export function exportSiteVisitPdf(
  visit: SiteVisit,
  branchName: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone
): void {
  const pdf = new jsPDF();
  addPdfHeader(
    pdf,
    'FIELD SITE VISIT REPORT',
    `Visit Date: ${visit.visitDate}`,
    companyName,
    email,
    phone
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

export function exportJoiningFormPdf(
  candidate: OnboardingCandidate,
  branchName: string,
  companyName = COMPANY_DEFAULT.name,
  email = COMPANY_DEFAULT.email,
  phone = COMPANY_DEFAULT.phone
): void {
  const pdf = new jsPDF();
  addPdfHeader(
    pdf,
    'EMPLOYEE JOINING FORM',
    `Status: ${candidate.status.replace('_', ' ').toUpperCase()}`,
    companyName,
    email,
    phone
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
      phone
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
  companyName = COMPANY_DEFAULT.name
): Promise<void> {
  const pdf = new jsPDF({ unit: 'mm', format: [86, 54], orientation: 'landscape' });
  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, 86, 14, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.text(companyName, 5, 6.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(6);
  pdf.text('AUTHORIZED PERSONNEL ID CARD', 5, 11);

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

  const pdf = new jsPDF();
  addPdfHeader(
    pdf,
    'OFFICIAL MOBILE APP QR DOWNLOAD',
    options.employeeName
      ? `Issued to ${options.employeeName}`
      : 'All New Employees & Field Staff',
    companyName,
    email,
    phone
  );

  // Optional logo emblem preview
  const resolvedLogo = options.logoUrl || COMPANY_DEFAULT.defaultLogo;
  if (resolvedLogo) {
    try {
      const imgData = await new Promise<string>((resolve) => {
        if (resolvedLogo.startsWith('data:image')) {
          resolve(resolvedLogo);
          return;
        }
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = img.width || 212;
            canvas.height = img.height || 184;
            const ctx = canvas.getContext('2d');
            if (!ctx) {
              resolve('');
              return;
            }
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png'));
          } catch {
            resolve('');
          }
        };
        img.onerror = () => resolve('');
        img.src = resolvedLogo;
      });
      if (imgData) {
        pdf.addImage(imgData, 'PNG', 14, 34, 34, 30);
      }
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
