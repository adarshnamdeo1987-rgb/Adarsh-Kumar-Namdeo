export interface FaceAnalysisResult {
  engine: 'face_detector_api' | 'canvas_vision';
  faceDetected: boolean;
  faceCount: number;
  brightness: number; // 0..255 average luminance
  sharpness: number; // gradient energy score
  skinRatio: number; // 0..1 inside center portrait oval
  livenessScore: number; // 0..1 inter-frame motion delta peak
  livenessVerified: boolean;
  matchScore: number | null; // 0..100 against employee avatar when available
  status:
    | 'verified'
    | 'align'
    | 'too_dark'
    | 'blurry'
    | 'multiple_faces'
    | 'no_face';
  message: string;
  confidence: number; // 0..100
}

export interface WebAuthnCheckResult {
  ok: boolean;
  mode:
    | 'verified'
    | 'registered'
    | 'unsupported'
    | 'blocked'
    | 'not_enrolled'
    | 'cancelled'
    | 'error';
  credentialId?: string;
  message: string;
}

export interface SelfieVerificationMeta {
  faceVerified: boolean;
  faceEngine: 'face_detector_api' | 'canvas_vision';
  faceCount: number;
  livenessVerified: boolean;
  livenessScore: number;
  matchScore: number | null;
  webAuthnVerified: boolean;
  webAuthnCredentialId?: string;
  manualFallback?: boolean;
  summary: string;
  verifiedAt: string;
}

interface NativeFaceDetector {
  detect: (
    source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement
  ) => Promise<Array<{ boundingBox?: DOMRectReadOnly }>>;
}

type NativeFaceDetectorCtor = new (opts?: {
  fastMode?: boolean;
  maxDetectedFaces?: number;
}) => NativeFaceDetector;

function getNativeFaceDetectorCtor(): NativeFaceDetectorCtor | null {
  if (typeof window === 'undefined') return null;
  const ctor = (window as unknown as { FaceDetector?: NativeFaceDetectorCtor })
    .FaceDetector;
  return typeof ctor === 'function' ? ctor : null;
}

export function isNativeFaceDetectorSupported(): boolean {
  return Boolean(getNativeFaceDetectorCtor());
}

let cachedDetector: NativeFaceDetector | null | undefined;
function getFaceDetectorInstance(): NativeFaceDetector | null {
  if (cachedDetector !== undefined) return cachedDetector;
  const Ctor = getNativeFaceDetectorCtor();
  if (!Ctor) {
    cachedDetector = null;
    return null;
  }
  try {
    cachedDetector = new Ctor({ fastMode: true, maxDetectedFaces: 3 });
    return cachedDetector;
  } catch {
    cachedDetector = null;
    return null;
  }
}

function credStorageKey(uid: string): string {
  return `securise_webauthn_cred_${uid}`;
}

function bufferToBase64Url(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUint8Array(base64Url: string): Uint8Array<ArrayBuffer> {
  const padded = base64Url
    .replace(/-/g, '+')
    .replace(/_/g, '/')
    .padEnd(Math.ceil(base64Url.length / 4) * 4, '=');
  const binary = atob(padded);
  const buf = new ArrayBuffer(binary.length);
  const out = new Uint8Array(buf);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function isWebAuthnSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.PublicKeyCredential !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    typeof navigator.credentials?.create === 'function' &&
    typeof navigator.credentials?.get === 'function'
  );
}

export async function isPlatformAuthenticatorAvailable(): Promise<boolean> {
  if (!isWebAuthnSupported()) return false;
  try {
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

export function getStoredWebAuthnCredentialId(uid: string): string | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    return window.localStorage.getItem(credStorageKey(uid));
  } catch {
    return null;
  }
}

export function clearStoredWebAuthnCredential(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try {
    window.localStorage.removeItem(credStorageKey(uid));
  } catch {
    // Ignore storage failures
  }
}

function mapWebAuthnError(err: unknown): WebAuthnCheckResult {
  const e = err as { name?: string; message?: string };
  const name = e?.name || '';
  const msg = String(e?.message || '');
  if (
    name === 'SecurityError' ||
    msg.toLowerCase().includes('permissions policy') ||
    msg.toLowerCase().includes('publickey-credentials') ||
    msg.toLowerCase().includes('not allowed in this document')
  ) {
    return {
      ok: false,
      mode: 'blocked',
      message:
        'WebAuthn is restricted inside this embedded preview iframe. Open the app directly in Chrome/Safari or installed APK to use Fingerprint / Face Unlock.',
    };
  }
  if (name === 'NotAllowedError') {
    return {
      ok: false,
      mode: 'cancelled',
      message: 'Biometric prompt was cancelled or timed out. Please try again.',
    };
  }
  if (name === 'NotSupportedError') {
    return {
      ok: false,
      mode: 'unsupported',
      message: 'This device does not support platform biometric passkeys.',
    };
  }
  return {
    ok: false,
    mode: 'error',
    message: msg || 'Biometric verification failed on this device.',
  };
}

export async function registerWebAuthnCredential(params: {
  uid: string;
  name: string;
  email: string;
  companyName?: string;
}): Promise<WebAuthnCheckResult> {
  if (!isWebAuthnSupported()) {
    return {
      ok: false,
      mode: 'unsupported',
      message: 'WebAuthn is not supported in this browser.',
    };
  }
  try {
    const challengeBuf = new ArrayBuffer(32);
    const challenge = new Uint8Array(challengeBuf);
    crypto.getRandomValues(challenge);

    const userBytes = new TextEncoder().encode(params.uid);
    const userIdBuf = new ArrayBuffer(userBytes.byteLength);
    const userId = new Uint8Array(userIdBuf);
    userId.set(userBytes);

    const cred = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: params.companyName || 'SECURISE SERVICES',
          id: window.location.hostname,
        },
        user: {
          id: userId,
          name: params.email || params.uid,
          displayName: params.name || 'Employee',
        },
        pubKeyCredParams: [
          { type: 'public-key', alg: -7 }, // ES256
          { type: 'public-key', alg: -257 }, // RS256
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          residentKey: 'preferred',
        },
        timeout: 45000,
        attestation: 'none',
      },
    })) as PublicKeyCredential | null;

    if (!cred || !cred.rawId) {
      return {
        ok: false,
        mode: 'cancelled',
        message: 'Biometric enrollment did not return a credential.',
      };
    }

    const credentialId = bufferToBase64Url(cred.rawId);
    try {
      window.localStorage.setItem(credStorageKey(params.uid), credentialId);
    } catch {
      // Non-fatal if storage quota is blocked
    }
    return {
      ok: true,
      mode: 'registered',
      credentialId,
      message: 'Device biometric passkey registered and verified.',
    };
  } catch (err) {
    return mapWebAuthnError(err);
  }
}

export async function verifyWebAuthnCredential(params: {
  uid: string;
}): Promise<WebAuthnCheckResult> {
  if (!isWebAuthnSupported()) {
    return {
      ok: false,
      mode: 'unsupported',
      message: 'WebAuthn is not supported in this browser.',
    };
  }
  const storedId = getStoredWebAuthnCredentialId(params.uid);
  if (!storedId) {
    return {
      ok: false,
      mode: 'not_enrolled',
      message: 'No biometric passkey is registered on this device yet.',
    };
  }
  try {
    const challengeBuf = new ArrayBuffer(32);
    const challenge = new Uint8Array(challengeBuf);
    crypto.getRandomValues(challenge);

    const assertion = (await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname,
        allowCredentials: [
          {
            type: 'public-key',
            id: base64UrlToUint8Array(storedId),
          },
        ],
        userVerification: 'required',
        timeout: 45000,
      },
    })) as PublicKeyCredential | null;

    if (!assertion) {
      return {
        ok: false,
        mode: 'cancelled',
        message: 'Biometric verification was cancelled.',
      };
    }

    return {
      ok: true,
      mode: 'verified',
      credentialId: storedId,
      message: 'Device biometric (WebAuthn) verified successfully.',
    };
  } catch (err) {
    return mapWebAuthnError(err);
  }
}

function isLikelySkinPixel(r: number, g: number, b: number): boolean {
  // Broad skin-tone range across diverse lighting & skin tones using YCbCr bounds
  const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
  const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
  const y = 0.299 * r + 0.587 * g + 0.114 * b;
  return y > 40 && cb >= 75 && cb <= 132 && cr >= 128 && cr <= 178;
}

function computeCanvasStats(source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement): {
  brightness: number;
  sharpness: number;
  skinRatio: number;
  grayscale: Uint8Array;
  histogram: number[];
} | null {
  const w = 96;
  const h = 72;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;

  try {
    ctx.drawImage(source, 0, 0, w, h);
  } catch {
    return null;
  }

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const grayscale = new Uint8Array(w * h);
  const histogram = new Array<number>(16).fill(0);

  let lumSum = 0;
  let ovalTotal = 0;
  let ovalSkin = 0;
  const cx = w / 2;
  const cy = h / 2;
  const rx = w * 0.24;
  const ry = h * 0.34;

  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const idx = (y * w + x) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
      grayscale[y * w + x] = lum;
      lumSum += lum;

      const dx = (x - cx) / rx;
      const dy = (y - cy) / ry;
      if (dx * dx + dy * dy <= 1) {
        ovalTotal += 1;
        histogram[Math.min(15, Math.floor(lum / 16))] += 1;
        if (isLikelySkinPixel(r, g, b)) {
          ovalSkin += 1;
        }
      }
    }
  }

  // Laplacian-style gradient sharpness inside center portrait area
  let gradSum = 0;
  let gradCount = 0;
  for (let y = 16; y < h - 16; y += 1) {
    for (let x = 24; x < w - 24; x += 1) {
      const p = grayscale[y * w + x];
      const gx = Math.abs(p - grayscale[y * w + (x + 1)]);
      const gy = Math.abs(p - grayscale[(y + 1) * w + x]);
      gradSum += gx + gy;
      gradCount += 1;
    }
  }

  const brightness = Math.round(lumSum / (w * h));
  const sharpness = gradCount > 0 ? Number((gradSum / gradCount).toFixed(1)) : 0;
  const skinRatio = ovalTotal > 0 ? Number((ovalSkin / ovalTotal).toFixed(2)) : 0;
  const histNorm = histogram.map((v) => (ovalTotal > 0 ? v / ovalTotal : 0));

  return { brightness, sharpness, skinRatio, grayscale, histogram: histNorm };
}

export function computeMotionDelta(
  prev: Uint8Array | null,
  next: Uint8Array | null
): number {
  if (!prev || !next || prev.length !== next.length) return 0;
  let diffSum = 0;
  for (let i = 0; i < prev.length; i += 1) {
    diffSum += Math.abs(prev[i] - next[i]);
  }
  // Average pixel difference normalized to 0..1 (subtle natural movement hits ~0.04..0.15)
  const avgDiff = diffSum / prev.length / 255;
  return Math.min(1, Number((avgDiff * 8).toFixed(2)));
}

function buildFaceResult(params: {
  engine: 'face_detector_api' | 'canvas_vision';
  faceDetected: boolean;
  faceCount: number;
  brightness: number;
  sharpness: number;
  skinRatio: number;
  livenessScore: number;
  matchScore: number | null;
}): FaceAnalysisResult {
  const {
    engine,
    faceDetected,
    faceCount,
    brightness,
    sharpness,
    skinRatio,
    livenessScore,
    matchScore,
  } = params;
  const livenessVerified = livenessScore >= 0.12;

  if (faceCount > 1) {
    return {
      engine,
      faceDetected: false,
      faceCount,
      brightness,
      sharpness,
      skinRatio,
      livenessScore,
      livenessVerified,
      matchScore,
      status: 'multiple_faces',
      message: `${faceCount} faces detected. Only the employee punching in should be in frame.`,
      confidence: 20,
    };
  }

  if (brightness < 38) {
    return {
      engine,
      faceDetected: false,
      faceCount,
      brightness,
      sharpness,
      skinRatio,
      livenessScore,
      livenessVerified,
      matchScore,
      status: 'too_dark',
      message: 'Frame is too dark. Move to brighter lighting for selfie verification.',
      confidence: 15,
    };
  }

  if (sharpness < 4.2) {
    return {
      engine,
      faceDetected: false,
      faceCount,
      brightness,
      sharpness,
      skinRatio,
      livenessScore,
      livenessVerified,
      matchScore,
      status: 'blurry',
      message: 'Image appears blurry or obstructed. Hold steady and face the camera.',
      confidence: 25,
    };
  }

  if (!faceDetected) {
    return {
      engine,
      faceDetected: false,
      faceCount,
      brightness,
      sharpness,
      skinRatio,
      livenessScore,
      livenessVerified,
      matchScore,
      status: engine === 'face_detector_api' ? 'no_face' : 'align',
      message:
        engine === 'face_detector_api'
          ? 'No face detected. Position your face clearly inside the oval guide.'
          : 'Align your face inside the oval guide under even lighting.',
      confidence: Math.round(Math.min(48, skinRatio * 100 + brightness * 0.1)),
    };
  }

  const baseConfidence =
    engine === 'face_detector_api'
      ? Math.min(99, Math.round(80 + Math.min(10, sharpness) + (livenessVerified ? 8 : 0)))
      : Math.min(92, Math.round(64 + Math.min(14, skinRatio * 30) + Math.min(8, sharpness * 0.4) + (livenessVerified ? 6 : 0)));

  return {
    engine,
    faceDetected: true,
    faceCount: Math.max(1, faceCount),
    brightness,
    sharpness,
    skinRatio,
    livenessScore,
    livenessVerified,
    matchScore,
    status: 'verified',
    message:
      engine === 'face_detector_api'
        ? `Face verified via Face API${livenessVerified ? ' · Liveness confirmed' : ''}`
        : `Portrait & framing verified${livenessVerified ? ' · Liveness confirmed' : ''}`,
    confidence: baseConfidence,
  };
}

export async function analyzeVideoFaceFrame(
  video: HTMLVideoElement,
  prevGrayscale: Uint8Array | null,
  prevLivenessPeak: number
): Promise<{ result: FaceAnalysisResult; grayscale: Uint8Array | null }> {
  const stats = computeCanvasStats(video);
  if (!stats) {
    return {
      grayscale: prevGrayscale,
      result: {
        engine: 'canvas_vision',
        faceDetected: false,
        faceCount: 0,
        brightness: 0,
        sharpness: 0,
        skinRatio: 0,
        livenessScore: prevLivenessPeak,
        livenessVerified: prevLivenessPeak >= 0.12,
        matchScore: null,
        status: 'align',
        message: 'Scanning camera feed...',
        confidence: 0,
      },
    };
  }

  const instantDelta = computeMotionDelta(prevGrayscale, stats.grayscale);
  const livenessScore = Math.max(prevLivenessPeak, instantDelta);

  const detector = getFaceDetectorInstance();
  if (detector) {
    try {
      const faces = await detector.detect(video);
      return {
        grayscale: stats.grayscale,
        result: buildFaceResult({
          engine: 'face_detector_api',
          faceDetected: faces.length === 1,
          faceCount: faces.length,
          brightness: stats.brightness,
          sharpness: stats.sharpness,
          skinRatio: stats.skinRatio,
          livenessScore,
          matchScore: null,
        }),
      };
    } catch {
      // Fall through cleanly to Canvas vision analysis
    }
  }

  const heuristicFace = stats.skinRatio >= 0.18 && stats.brightness >= 38 && stats.sharpness >= 4.2;
  return {
    grayscale: stats.grayscale,
    result: buildFaceResult({
      engine: 'canvas_vision',
      faceDetected: heuristicFace,
      faceCount: heuristicFace ? 1 : 0,
      brightness: stats.brightness,
      sharpness: stats.sharpness,
      skinRatio: stats.skinRatio,
      livenessScore,
      matchScore: null,
    }),
  };
}

function loadImageElement(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) {
      resolve(null);
      return;
    }
    const img = new Image();
    if (!src.startsWith('data:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}

export async function analyzeImageDataUrlFace(
  capturedDataUrl: string,
  referencePhotoUrl?: string,
  livenessPeak = 0
): Promise<FaceAnalysisResult> {
  const img = await loadImageElement(capturedDataUrl);
  if (!img) {
    return {
      engine: 'canvas_vision',
      faceDetected: false,
      faceCount: 0,
      brightness: 0,
      sharpness: 0,
      skinRatio: 0,
      livenessScore: livenessPeak,
      livenessVerified: livenessPeak >= 0.12,
      matchScore: null,
      status: 'no_face',
      message: 'Could not read captured image for verification.',
      confidence: 0,
    };
  }

  const stats = computeCanvasStats(img);
  if (!stats) {
    return {
      engine: 'canvas_vision',
      faceDetected: false,
      faceCount: 0,
      brightness: 0,
      sharpness: 0,
      skinRatio: 0,
      livenessScore: livenessPeak,
      livenessVerified: livenessPeak >= 0.12,
      matchScore: null,
      status: 'no_face',
      message: 'Unable to analyze portrait frame.',
      confidence: 0,
    };
  }

  let matchScore: number | null = null;
  if (referencePhotoUrl) {
    const refImg = await loadImageElement(referencePhotoUrl);
    if (refImg) {
      const refStats = computeCanvasStats(refImg);
      if (refStats) {
        const sim = cosineSimilarity(stats.histogram, refStats.histogram);
        matchScore = Math.round(Math.max(0, Math.min(100, sim * 100)));
      }
    }
  }

  const detector = getFaceDetectorInstance();
  if (detector) {
    try {
      const faces = await detector.detect(img);
      return buildFaceResult({
        engine: 'face_detector_api',
        faceDetected: faces.length === 1,
        faceCount: faces.length,
        brightness: stats.brightness,
        sharpness: stats.sharpness,
        skinRatio: stats.skinRatio,
        livenessScore: livenessPeak,
        matchScore,
      });
    } catch {
      // Fall through cleanly to Canvas vision analysis
    }
  }

  const heuristicFace = stats.skinRatio >= 0.16 && stats.brightness >= 38 && stats.sharpness >= 4.0;
  return buildFaceResult({
    engine: 'canvas_vision',
    faceDetected: heuristicFace,
    faceCount: heuristicFace ? 1 : 0,
    brightness: stats.brightness,
    sharpness: stats.sharpness,
    skinRatio: stats.skinRatio,
    livenessScore: livenessPeak,
    matchScore,
  });
}
