import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Fingerprint,
  QrCode,
  ScanFace,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  captureVideoFrameToDataUrl,
  compressImageFileToDataUrl,
} from '../utils/helpers';
import {
  FaceAnalysisResult,
  SelfieVerificationMeta,
  analyzeImageDataUrlFace,
  analyzeVideoFaceFrame,
  getStoredWebAuthnCredentialId,
  isWebAuthnSupported,
  registerWebAuthnCredential,
  verifyWebAuthnCredential,
} from '../utils/biometricVerification';

interface CameraCaptureModalProps {
  mode: 'selfie' | 'qr' | 'photo';
  title: string;
  expectedQrHint?: string;
  currentUserUid?: string;
  currentUserName?: string;
  currentUserEmail?: string;
  companyName?: string;
  referencePhotoUrl?: string;
  enableBiometricVerification?: boolean;
  onCapture: (result: {
    imageUrl?: string;
    qrValue?: string;
    verification?: SelfieVerificationMeta;
  }) => void;
  onClose: () => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  mode,
  title,
  expectedQrHint,
  currentUserUid,
  currentUserName,
  currentUserEmail,
  companyName,
  referencePhotoUrl,
  enableBiometricVerification,
  onCapture,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const prevGrayscaleRef = useRef<Uint8Array | null>(null);
  const livenessPeakRef = useRef<number>(0);

  const [cameraError, setCameraError] = useState<string>('');
  const [cameraReady, setCameraReady] = useState(false);
  const [manualQr, setManualQr] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string>('');

  const verificationActive = Boolean(
    enableBiometricVerification ?? mode === 'selfie'
  );
  const [faceResult, setFaceResult] = useState<FaceAnalysisResult | null>(null);
  const [analyzingCapture, setAnalyzingCapture] = useState(false);
  const [webAuthnState, setWebAuthnState] = useState<{
    verified: boolean;
    credentialId?: string;
    busy: boolean;
    note: string;
  }>({ verified: false, busy: false, note: '' });

  const hasWebAuthn = isWebAuthnSupported();
  const hasEnrolledPasskey = Boolean(
    currentUserUid && getStoredWebAuthnCredentialId(currentUserUid)
  );

  useEffect(() => {
    let active = true;
    async function startCam() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Camera API unavailable in this browser context. Use image upload or manual verification below.'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: mode === 'selfie' ? 'user' : 'environment',
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
          setCameraReady(true);
        }
      } catch {
        if (active) {
          setCameraError(
            'Camera access blocked or not connected. Upload a live photo or verify QR code manually below.'
          );
        }
      }
    }
    startCam();
    return () => {
      active = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, [mode]);

  // Live QR auto-scan
  useEffect(() => {
    if (mode !== 'qr' || !cameraReady) return;
    type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => {
      detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
    };
    const Detector = (
      window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }
    ).BarcodeDetector;
    if (!Detector) return;

    let cancelled = false;
    let detector: InstanceType<BarcodeDetectorCtor> | null = null;
    try {
      detector = new Detector({ formats: ['qr_code'] });
    } catch {
      return;
    }

    const timer = window.setInterval(async () => {
      if (cancelled || !videoRef.current || !detector) return;
      if (videoRef.current.readyState < 2) return;
      try {
        const codes = await detector.detect(videoRef.current);
        const raw = codes[0]?.rawValue?.trim();
        if (raw && !cancelled) {
          cancelled = true;
          window.clearInterval(timer);
          setManualQr(raw);
          onCapture({ qrValue: raw });
        }
      } catch {
        // Ignore transient frame decode failures
      }
    }, 550);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [mode, cameraReady, onCapture]);

  // Live Face API + Motion Liveness loop for selfie punch-in
  useEffect(() => {
    if (!verificationActive || !cameraReady || previewUrl) return;
    let cancelled = false;
    let running = false;

    const timer = window.setInterval(async () => {
      if (cancelled || running || !videoRef.current) return;
      if (videoRef.current.readyState < 2) return;
      running = true;
      try {
        const { result, grayscale } = await analyzeVideoFaceFrame(
          videoRef.current,
          prevGrayscaleRef.current,
          livenessPeakRef.current
        );
        if (!cancelled) {
          prevGrayscaleRef.current = grayscale;
          livenessPeakRef.current = result.livenessScore;
          setFaceResult(result);
        }
      } finally {
        running = false;
      }
    }, 650);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [verificationActive, cameraReady, previewUrl]);

  const handleSnap = async () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrameToDataUrl(videoRef.current, 320, 0.72);
    if (!dataUrl) return;
    setPreviewUrl(dataUrl);
    if (verificationActive) {
      setAnalyzingCapture(true);
      try {
        const res = await analyzeImageDataUrlFace(
          dataUrl,
          referencePhotoUrl,
          livenessPeakRef.current
        );
        setFaceResult(res);
      } finally {
        setAnalyzingCapture(false);
      }
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 320, 0.72);
      setPreviewUrl(dataUrl);
      livenessPeakRef.current = 0;
      if (verificationActive) {
        setAnalyzingCapture(true);
        try {
          const res = await analyzeImageDataUrlFace(
            dataUrl,
            referencePhotoUrl,
            0
          );
          setFaceResult(res);
        } finally {
          setAnalyzingCapture(false);
        }
      }
    } catch {
      setCameraError('Could not process selected image.');
    }
  };

  const handleWebAuthnCheck = async () => {
    if (!currentUserUid) return;
    setWebAuthnState((prev) => ({ ...prev, busy: true, note: '' }));
    try {
      const enrolled = getStoredWebAuthnCredentialId(currentUserUid);
      const res = enrolled
        ? await verifyWebAuthnCredential({ uid: currentUserUid })
        : await registerWebAuthnCredential({
            uid: currentUserUid,
            name: currentUserName || 'Employee',
            email: currentUserEmail || '',
            companyName,
          });

      setWebAuthnState({
        verified: res.ok,
        credentialId: res.credentialId,
        busy: false,
        note: res.message,
      });
    } catch {
      setWebAuthnState({
        verified: false,
        busy: false,
        note: 'WebAuthn prompt could not be launched on this browser.',
      });
    }
  };

  const buildVerificationMeta = (
    manualFallback: boolean
  ): SelfieVerificationMeta | undefined => {
    if (!verificationActive) return undefined;
    const faceOk = Boolean(faceResult?.faceDetected);
    const engineLabel =
      faceResult?.engine === 'face_detector_api' ? 'Face API' : 'Vision Check';
    const parts: string[] = [];
    if (faceOk) parts.push(`${engineLabel} (${faceResult?.confidence ?? 0}%)`);
    if (faceResult?.livenessVerified) parts.push('Liveness OK');
    if (typeof faceResult?.matchScore === 'number') {
      parts.push(`Profile Match ${faceResult.matchScore}%`);
    }
    if (webAuthnState.verified) parts.push('WebAuthn Verified');
    if (manualFallback && !faceOk && !webAuthnState.verified) {
      parts.push('Manual Review Flag');
    }
    return {
      faceVerified: faceOk,
      faceEngine: faceResult?.engine || 'canvas_vision',
      faceCount: faceResult?.faceCount ?? 0,
      livenessVerified: Boolean(faceResult?.livenessVerified),
      livenessScore: faceResult?.livenessScore ?? 0,
      matchScore: faceResult?.matchScore ?? null,
      webAuthnVerified: webAuthnState.verified,
      webAuthnCredentialId: webAuthnState.credentialId,
      manualFallback,
      summary: parts.length > 0 ? parts.join(' · ') : 'Selfie Captured',
      verifiedAt: new Date().toISOString(),
    };
  };

  const isVerificationPassed =
    !verificationActive ||
    Boolean(faceResult?.faceDetected) ||
    webAuthnState.verified;

  const handleConfirm = (manualFallback = false) => {
    if (mode === 'qr') {
      const code = manualQr.trim() || expectedQrHint || 'VERIFIED_QR';
      onCapture({ qrValue: code, imageUrl: previewUrl || undefined });
    } else {
      onCapture({
        imageUrl: previewUrl,
        verification: buildVerificationMeta(manualFallback),
      });
    }
  };

  const ovalClass =
    faceResult?.status === 'verified'
      ? 'border-emerald-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.32)]'
      : faceResult?.status === 'multiple_faces'
      ? 'border-red-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]'
      : faceResult?.status === 'too_dark' || faceResult?.status === 'blurry'
      ? 'border-amber-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]'
      : 'border-blue-400/85 border-dashed';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {mode === 'qr' ? (
              <QrCode className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            ) : verificationActive ? (
              <ScanFace className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            ) : (
              <Camera className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
            )}
            <h3 className="text-base font-semibold text-slate-900 dark:text-white truncate">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-950 aspect-[4/3] flex items-center justify-center">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Captured verification"
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <>
              <video
                ref={videoRef}
                playsInline
                muted
                className="w-full h-full object-cover"
              />
              {mode === 'selfie' && cameraReady && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div
                    className={`w-40 h-52 rounded-full border-2 transition-colors duration-200 ${ovalClass}`}
                  />
                </div>
              )}
              {mode === 'qr' && cameraReady && (
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="w-44 h-44 rounded-xl border-2 border-blue-400/90" />
                </div>
              )}
              {!cameraReady && !cameraError && (
                <p className="absolute text-xs text-slate-300">
                  Initializing camera feed...
                </p>
              )}
            </>
          )}

          {verificationActive && (cameraReady || previewUrl) && (
            <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-2 pointer-events-none">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold backdrop-blur-md ${
                  analyzingCapture
                    ? 'bg-slate-900/80 text-blue-300'
                    : faceResult?.status === 'verified'
                    ? 'bg-emerald-950/85 text-emerald-300 border border-emerald-500/40'
                    : faceResult?.status === 'multiple_faces'
                    ? 'bg-red-950/85 text-red-300 border border-red-500/40'
                    : 'bg-slate-900/80 text-amber-200 border border-amber-400/30'
                }`}
              >
                <ScanFace className="w-3 h-3" />
                {analyzingCapture
                  ? 'Analyzing...'
                  : faceResult?.engine === 'face_detector_api'
                  ? 'Face API'
                  : 'Vision Check'}
              </span>
              {webAuthnState.verified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-950/85 text-emerald-300 border border-emerald-500/40 px-2.5 py-1 text-[10px] font-bold backdrop-blur-md">
                  <ShieldCheck className="w-3 h-3" />
                  WebAuthn OK
                </span>
              )}
            </div>
          )}
        </div>

        {/* Verification Status Panel */}
        {verificationActive && (
          <div className="mt-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3 space-y-2">
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 border ${
                  faceResult?.faceDetected
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800'
                }`}
              >
                <ScanFace className="w-3 h-3" />
                {faceResult?.faceDetected
                  ? `Face Verified (${faceResult.confidence}%)`
                  : faceResult?.status === 'multiple_faces'
                  ? `${faceResult.faceCount} Faces Detected`
                  : faceResult?.status === 'too_dark'
                  ? 'Low Lighting'
                  : faceResult?.status === 'blurry'
                  ? 'Blurry Frame'
                  : 'Awaiting Face'}
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 border ${
                  faceResult?.livenessVerified
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                    : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                }`}
              >
                Liveness:{' '}
                {faceResult?.livenessVerified ? 'Confirmed' : 'Move slightly'}
              </span>

              {typeof faceResult?.matchScore === 'number' && (
                <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 border bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800 tabular-nums">
                  Profile Match: {faceResult.matchScore}%
                </span>
              )}
            </div>

            {faceResult?.message && (
              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                {faceResult.message}
              </p>
            )}

            {currentUserUid && hasWebAuthn && (
              <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 dark:border-slate-800">
                <span className="text-[11px] text-slate-600 dark:text-slate-400 inline-flex items-center gap-1">
                  <Fingerprint className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  {webAuthnState.verified
                    ? 'Device biometric confirmed'
                    : hasEnrolledPasskey
                    ? 'Optional: Verify with Fingerprint / Face ID'
                    : 'Optional: Register Device Passkey'}
                </span>
                {!webAuthnState.verified && (
                  <button
                    type="button"
                    disabled={webAuthnState.busy}
                    onClick={handleWebAuthnCheck}
                    className="rounded-lg bg-slate-900 dark:bg-blue-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90 disabled:opacity-50"
                  >
                    {webAuthnState.busy
                      ? 'Prompting...'
                      : hasEnrolledPasskey
                      ? 'Verify WebAuthn'
                      : 'Setup Passkey'}
                  </button>
                )}
              </div>
            )}

            {webAuthnState.note && (
              <p
                className={`text-[11px] font-medium ${
                  webAuthnState.verified
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-amber-700 dark:text-amber-300'
                }`}
              >
                {webAuthnState.note}
              </p>
            )}
          </div>
        )}

        {cameraError && (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2">
            {cameraError}
          </p>
        )}

        {mode === 'qr' && (
          <div className="mt-4">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
              Branch / Checkpoint QR Token
            </label>
            <input
              type="text"
              value={manualQr}
              onChange={(e) => setManualQr(e.target.value)}
              placeholder={expectedQrHint || 'Enter or scan QR token'}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            {expectedQrHint && (
              <button
                type="button"
                onClick={() => setManualQr(expectedQrHint)}
                className="mt-1.5 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Use active branch QR ({expectedQrHint})
              </button>
            )}
          </div>
        )}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2">
            {cameraReady && !previewUrl && (
              <button
                type="button"
                onClick={handleSnap}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-slate-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
              >
                <Camera className="w-4 h-4" />
                Capture Frame
              </button>
            )}
            {previewUrl && (
              <button
                type="button"
                onClick={() => {
                  setPreviewUrl('');
                  setFaceResult(null);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Retake
              </button>
            )}
            <label className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
              <Upload className="w-4 h-4" />
              Upload Photo
              <input
                type="file"
                accept="image/*"
                capture={mode === 'selfie' ? 'user' : 'environment'}
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {previewUrl &&
              verificationActive &&
              !analyzingCapture &&
              !isVerificationPassed && (
                <button
                  type="button"
                  onClick={() => handleConfirm(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 px-3 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 whitespace-nowrap"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Manual Review
                </button>
              )}
            <button
              type="button"
              disabled={
                (mode !== 'qr' && !previewUrl) ||
                analyzingCapture ||
                (mode !== 'qr' && verificationActive && !isVerificationPassed)
              }
              onClick={() => handleConfirm(false)}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              <CheckCircle2 className="w-4 h-4" />
              {mode === 'qr' ? 'Verify QR' : 'Confirm & Submit'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
