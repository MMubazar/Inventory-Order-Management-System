'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/** Formats worth trying — retail barcodes plus QR for our own labels. */
const FORMATS = ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'itf'];

interface DetectedBarcode {
  rawValue: string;
  format: string;
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
}

export type ScannerSupport = 'checking' | 'camera' | 'manual-only';

export interface ScannerState {
  support: ScannerSupport;
  scanning: boolean;
  error: string | null;
  /** Attach to a <video> element. */
  videoRef: React.RefObject<HTMLVideoElement>;
  start: () => Promise<void>;
  stop: () => void;
}

/**
 * Camera barcode scanning via the native `BarcodeDetector`.
 *
 * Support is genuinely uneven — it is available in Chrome/Edge on Android and
 * desktop, absent in Safari and Firefox. Rather than ship a large WASM decoder to
 * paper over that, the hook reports `manual-only` and every screen keeps a
 * type-or-scan field that a hardware scanner drives perfectly well. Warehouses
 * that care about camera scanning use Android handhelds; those that use iPads have
 * a Bluetooth scanner, and both paths work.
 */
export function useBarcodeScanner(onDetect: (value: string, format: string) => void): ScannerState {
  const [support, setSupport] = useState<ScannerSupport>('checking');
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);
  const frameRef = useRef<number | null>(null);
  const lastValueRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });
  const onDetectRef = useRef(onDetect);
  onDetectRef.current = onDetect;

  useEffect(() => {
    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    const hasCamera = Boolean(navigator.mediaDevices?.getUserMedia);
    setSupport(ctor && hasCamera ? 'camera' : 'manual-only');
  }, []);

  const stop = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setScanning(false);
  }, []);

  const start = useCallback(async () => {
    setError(null);

    const ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!ctor || !navigator.mediaDevices?.getUserMedia) {
      setSupport('manual-only');
      setError('This browser cannot use the camera to scan. Type the code or use a hardware scanner.');
      return;
    }

    try {
      // Only request formats the device actually decodes, or construction throws.
      const supported = (await ctor.getSupportedFormats?.()) ?? FORMATS;
      const formats = FORMATS.filter((format) => supported.includes(format));
      detectorRef.current = new ctor({ formats: formats.length ? formats : undefined });

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      video.srcObject = stream;
      await video.play();
      setScanning(true);

      const tick = async () => {
        if (!detectorRef.current || !videoRef.current || videoRef.current.readyState < 2) {
          frameRef.current = requestAnimationFrame(() => void tick());
          return;
        }

        try {
          const results = await detectorRef.current.detect(videoRef.current);
          const hit = results[0];

          if (hit?.rawValue) {
            const now = Date.now();
            // A barcode stays in frame for many frames; debounce so one physical
            // scan is one event, but allow a deliberate re-scan after 1.5s.
            const isRepeat = hit.rawValue === lastValueRef.current.value && now - lastValueRef.current.at < 1500;

            if (!isRepeat) {
              lastValueRef.current = { value: hit.rawValue, at: now };
              navigator.vibrate?.(40);
              onDetectRef.current(hit.rawValue, hit.format);
            }
          }
        } catch {
          // Individual frame failures are normal (motion blur, no barcode).
        }

        frameRef.current = requestAnimationFrame(() => void tick());
      };

      frameRef.current = requestAnimationFrame(() => void tick());
    } catch (err) {
      const name = (err as Error).name;
      setError(
        name === 'NotAllowedError'
          ? 'Camera access was blocked. Allow it in your browser settings, or type the code instead.'
          : name === 'NotFoundError'
            ? 'No camera found on this device. Type the code or use a hardware scanner.'
            : `Could not start the camera: ${(err as Error).message}`
      );
      stop();
    }
  }, [stop]);

  // Release the camera when the component unmounts or the tab is hidden — an
  // open camera drains a handheld battery fast.
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') stop();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      stop();
    };
  }, [stop]);

  return { support, scanning, error, videoRef, start, stop };
}
