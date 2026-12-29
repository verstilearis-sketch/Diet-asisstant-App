'use client';

import { useEffect, useRef, useState } from 'react';
import { normalizeBarcode, validateManualBarcode } from '@/lib/barcode';
import { currentInAppGuidance } from '@/lib/browser-env';

// ── Barcode scanner ───────────────────────────────────────────
// Detection-first design: the old config (html5-qrcode defaults,
// small square-ish scan box, 10fps, no format restriction) opened
// the camera but never decoded 1D EAN/UPC codes in real light.
//
// Now: native BarcodeDetector first where the browser has it
// (Chrome on Android — hardware-accelerated, decodes EAN/UPC
// reliably), html5-qrcode fallback restricted to 1D pack formats
// with a wide scan region, higher fps and a high-resolution rear
// camera. Manual digit entry is always available underneath.

interface Props {
  onScan: (barcode: string) => void;
  onClose: () => void;
}

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128'] as const;

interface DetectedBarcode { rawValue?: string }
interface BarcodeDetectorLike {
  detect: (source: CanvasImageSource) => Promise<DetectedBarcode[]>;
}
interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

type Phase = 'idle' | 'starting' | 'scanning' | 'detected' | 'error';

function cameraError(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  const message = e instanceof Error ? e.message : '';
  if (name === 'NotAllowedError' || name === 'SecurityError' || /permission|denied/i.test(message)) {
    return 'Camera is blocked for this site. Tap the tune/lock icon in the address bar → Site settings → Camera → Allow, then tap Start camera again. Or type the digits below.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') {
    return 'No usable camera found on this device. Type the digits under the barcode below instead.';
  }
  if (name === 'NotReadableError' || name === 'AbortError') {
    return 'The camera is busy — another app or tab may be using it. Close that, then tap Start camera again. Or type the digits below.';
  }
  return 'Could not start the camera. Tap Start camera to retry, or type the digits below.';
}

export default function BarcodeScanner({ onScan, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const html5Ref = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const timerRef = useRef<number | null>(null);
  const doneRef = useRef(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [error, setError] = useState<string | null>(null);
  const [detected, setDetected] = useState('');
  const [manual, setManual] = useState('');
  const [manualError, setManualError] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [mode, setMode] = useState<'native' | 'html5' | null>(null);

  const stopAll = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    const s = html5Ref.current;
    html5Ref.current = null;
    if (s) s.stop().catch(() => {}).finally(() => { try { s.clear(); } catch { /* noop */ } });
  };

  useEffect(() => stopAll, []);

  const finish = (raw: string) => {
    const code = normalizeBarcode(raw);
    if (!code || doneRef.current) return;
    doneRef.current = true;
    setDetected(code);
    setPhase('detected');
    try { navigator.vibrate?.(80); } catch { /* unsupported */ }
    stopAll();
    window.setTimeout(() => onScan(code), 450);
  };

  const startNative = async (Ctor: BarcodeDetectorCtor): Promise<boolean> => {
    let formats: string[] = [...FORMATS];
    try {
      const supported = await Ctor.getSupportedFormats?.();
      if (supported?.length) {
        formats = FORMATS.filter((f) => supported.includes(f));
        if (!formats.length) return false;
      }
    } catch { /* use requested formats */ }
    const detector = new Ctor({ formats });
    // getUserMedia is called from the tap handler chain (startCamera)
    // so Chrome shows the permission pop-up in the user gesture.
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
      audio: false,
    });
    streamRef.current = stream;
    const track = stream.getVideoTracks()[0];
    const caps = track?.getCapabilities?.() as { torch?: boolean } | undefined;
    setTorchAvailable(Boolean(caps?.torch));
    const video = videoRef.current;
    if (!video) { stopAll(); return false; }
    video.srcObject = stream;
    await video.play().catch(() => {});
    setMode('native');
    setPhase('scanning');
    let busy = false;
    timerRef.current = window.setInterval(() => {
      if (busy || doneRef.current || video.readyState < 2) return;
      busy = true;
      detector.detect(video)
        .then((codes) => {
          const hit = codes.find((c) => c.rawValue);
          if (hit?.rawValue) finish(hit.rawValue);
        })
        .catch(() => { /* frame not decodable — keep scanning */ })
        .finally(() => { busy = false; });
    }, 120);
    return true;
  };

  const startHtml5 = async () => {
    const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode');
    const scanner = new Html5Qrcode('zaiq-barcode-reader', {
      verbose: false,
      // 1D pack formats only: decoding QR/Aztec/PDF417 on every frame
      // is what made EAN/UPC detection starve in the old config.
      formatsToSupport: [
        Html5QrcodeSupportedFormats.EAN_13,
        Html5QrcodeSupportedFormats.EAN_8,
        Html5QrcodeSupportedFormats.UPC_A,
        Html5QrcodeSupportedFormats.UPC_E,
        Html5QrcodeSupportedFormats.CODE_128,
      ],
      useBarCodeDetectorIfSupported: true,
    });
    html5Ref.current = scanner;
    try {
      await startHtml5With(scanner, true);
    } catch (e) {
      // Safari rejects some constraint sets; retry plain rear camera.
      const name = e instanceof DOMException ? e.name : '';
      const msg = e instanceof Error ? e.message : '';
      if (name !== 'OverconstrainedError' && !/overconstrained|constraint/i.test(msg)) throw e;
      await startHtml5With(scanner, false);
    }
    setMode('html5');
    setPhase('scanning');
  };

  const startHtml5With = async (
    scanner: { start: (...args: never[]) => Promise<null> },
    rich: boolean,
  ) => {
    await (scanner.start as (...args: unknown[]) => Promise<null>)(
      { facingMode: 'environment' },
      {
        fps: 20,
        // Wide, short region: 1D barcodes are wide and short. The old
        // 260x160 box cropped the quiet zones decoders need.
        qrbox: (viewWidth: number, viewHeight: number) => ({
          width: Math.min(Math.floor(viewWidth * 0.92), 420),
          height: Math.min(Math.floor(viewHeight * 0.45), 180),
        }),
        aspectRatio: rich ? 1.777778 : undefined,
        disableFlip: true,
        videoConstraints: rich
          ? { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
          : { facingMode: 'environment' },
      },
      (decodedText: string) => finish(decodedText),
      () => { /* frame with no barcode — ignore */ },
    );
  };

  // Directly in the tap: permission pop-up stays in the gesture.
  const startCamera = () => {
    setError(null);
    doneRef.current = false;
    if (!window.isSecureContext) {
      setPhase('error');
      setError('Camera needs a secure (https) page. Type the digits under the barcode below instead.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhase('error');
      setError('This browser cannot open the camera. Type the digits under the barcode below instead.');
      return;
    }
    setPhase('starting');
    const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    const attempt = Ctor ? startNative(Ctor) : Promise.resolve(false);
    attempt
      .then(async (nativeOk) => {
        if (!nativeOk && !doneRef.current) await startHtml5();
      })
      .catch((e: unknown) => {
        stopAll();
        setPhase('error');
        setError(cameraError(e));
      });
  };

  const toggleTorch = () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    const next = !torchOn;
    track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
      .then(() => setTorchOn(next))
      .catch(() => setTorchAvailable(false));
  };

  const submitManual = () => {
    const result = validateManualBarcode(manual);
    if (!result.ok) {
      setManualError(result.error);
      return;
    }
    setManualError(null);
    finish(result.code);
  };

  return (
    <div
      className="capture-sheet-backdrop"
      role="dialog" aria-modal="true" aria-label="Scan a barcode"
      onClick={() => { stopAll(); onClose(); }}
    >
      <div className="capture-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="capture-sheet-head">
          <h2>Scan a barcode</h2>
          <button type="button" className="btn-secondary" onClick={() => { stopAll(); onClose(); }}>Close</button>
        </div>
        <p className="capture-privacy">
          Fill the wide box with the barcode, hold steady in good light, and keep the
          whole code — including the blank edges — inside the line.
        </p>

        {currentInAppGuidance('camera') && phase !== 'scanning' && phase !== 'detected' && (
          <p className="form-error" role="note">{currentInAppGuidance('camera')}</p>
        )}
        <div className="viewfinder barcode-viewfinder">
          <video ref={videoRef} playsInline muted aria-label="Barcode camera viewfinder" style={mode === 'html5' ? { display: 'none' } : undefined} />
          <div id="zaiq-barcode-reader" className="barcode-html5-mount" />
          {(phase === 'scanning' || phase === 'starting') && (
            <div className="barcode-guide" aria-hidden="true"><span className="barcode-guide-line" /></div>
          )}
          {phase === 'idle' && <p>Rear camera opens here on your phone.</p>}
          {phase === 'detected' && (
            <p className="barcode-detected" role="status">Got it — {detected}. Looking it up…</p>
          )}
        </div>

        {error && <p className="form-error" role="alert">{error}</p>}

        <div className="capture-actions">
          {phase !== 'scanning' && phase !== 'detected' ? (
            <button type="button" className="btn-primary capture-big" disabled={phase === 'starting'} onClick={startCamera}>
              {phase === 'starting' ? 'Opening camera…' : 'Start camera'}
            </button>
          ) : (
            <p className="barcode-scanning-note" role="status">
              {phase === 'detected' ? 'Barcode read.' : 'Scanning… move slowly closer until it beeps.'}
            </p>
          )}
          {torchAvailable && phase === 'scanning' && (
            <button type="button" className="btn-secondary capture-big" onClick={toggleTorch} aria-pressed={torchOn}>
              Torch {torchOn ? 'off' : 'on'}
            </button>
          )}
        </div>

        <div className="barcode-manual">
          <label htmlFor="zaiq-manual-barcode">
            Camera struggling? Type the digits under the barcode
          </label>
          <div className="barcode-manual-row">
            <input
              id="zaiq-manual-barcode"
              inputMode="numeric"
              autoComplete="off"
              placeholder="e.g. 8901234567890"
              value={manual}
              onChange={(e) => { setManual(e.target.value); setManualError(null); }}
              onKeyDown={(e) => { if (e.key === 'Enter') submitManual(); }}
            />
            <button type="button" className="btn-secondary capture-big" onClick={submitManual}>
              Look up
            </button>
          </div>
          {manualError && <p className="form-error" role="alert">{manualError}</p>}
        </div>
      </div>
    </div>
  );
}
