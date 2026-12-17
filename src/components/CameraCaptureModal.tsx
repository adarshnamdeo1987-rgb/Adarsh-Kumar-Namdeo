import React, { useEffect, useRef, useState } from 'react';
import { Camera, QrCode, Upload, X, CheckCircle2 } from 'lucide-react';
import {
  captureVideoFrameToDataUrl,
  compressImageFileToDataUrl,
} from '../utils/helpers';

interface CameraCaptureModalProps {
  mode: 'selfie' | 'qr' | 'photo';
  title: string;
  expectedQrHint?: string;
  onCapture: (result: { imageUrl?: string; qrValue?: string }) => void;
  onClose: () => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  mode,
  title,
  expectedQrHint,
  onCapture,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string>('');
  const [cameraReady, setCameraReady] = useState(false);
  const [manualQr, setManualQr] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    async function startCam() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('Camera API unavailable in this browser context. Use image upload or manual verification below.');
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
          setCameraError('Camera access blocked or not connected. Upload a live photo or verify QR code manually below.');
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

  useEffect(() => {
    if (mode !== 'qr' || !cameraReady) return;
    type BarcodeDetectorCtor = new (opts?: { formats?: string[] }) => {
      detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>;
    };
    const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor })
      .BarcodeDetector;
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

  const handleSnap = () => {
    if (!videoRef.current) return;
    const dataUrl = captureVideoFrameToDataUrl(videoRef.current, 320, 0.7);
    if (dataUrl) {
      setPreviewUrl(dataUrl);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 320, 0.7);
      setPreviewUrl(dataUrl);
    } catch {
      setCameraError('Could not process selected image.');
    }
  };

  const handleConfirm = () => {
    if (mode === 'qr') {
      const code = manualQr.trim() || expectedQrHint || 'VERIFIED_QR';
      onCapture({ qrValue: code, imageUrl: previewUrl || undefined });
    } else {
      onCapture({ imageUrl: previewUrl });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            {mode === 'qr' ? (
              <QrCode className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            ) : (
              <Camera className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            )}
            <h3 className="text-base font-semibold text-slate-900 dark:text-white">
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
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
                  <div className="w-40 h-52 rounded-full border-2 border-dashed border-blue-400/80" />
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
        </div>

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

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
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
                onClick={() => setPreviewUrl('')}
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

          <button
            type="button"
            disabled={mode !== 'qr' && !previewUrl}
            onClick={handleConfirm}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <CheckCircle2 className="w-4 h-4" />
            {mode === 'qr' ? 'Verify QR' : 'Confirm & Submit'}
          </button>
        </div>
      </div>
    </div>
  );
};
