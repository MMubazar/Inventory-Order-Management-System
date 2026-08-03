'use client';

import { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, ScanLine } from 'lucide-react';
import { useBarcodeScanner } from '@/hooks/use-barcode-scanner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

/**
 * The single scan input used by every mobile screen.
 *
 * Three input paths, all equal citizens:
 *   1. a hardware scanner, which types the code and presses Enter
 *   2. the phone camera, where the browser supports `BarcodeDetector`
 *   3. thumbs
 *
 * The field re-focuses after each submit so a picker can work a whole shelf
 * without touching the screen.
 */
export function ScanField({
  onScan,
  placeholder = 'Scan or type a barcode',
  label,
  autoFocus = true,
  disabled = false,
  className,
}: {
  onScan: (code: string) => void | Promise<void>;
  placeholder?: string;
  label?: string;
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const [value, setValue] = useState('');
  const [cameraOpen, setCameraOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const scanner = useBarcodeScanner((code) => {
    setValue('');
    setCameraOpen(false);
    scanner.stop();
    void onScan(code);
  });

  useEffect(() => {
    if (autoFocus && !cameraOpen) inputRef.current?.focus();
  }, [autoFocus, cameraOpen]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const code = value.trim();
    if (!code) return;
    setValue('');
    await onScan(code);
    // Back to the field, ready for the next one.
    inputRef.current?.focus();
  };

  const toggleCamera = async () => {
    if (cameraOpen) {
      scanner.stop();
      setCameraOpen(false);
      inputRef.current?.focus();
      return;
    }
    setCameraOpen(true);
    await scanner.start();
  };

  return (
    <div className={cn('space-y-2', className)}>
      {label && <p className="eyebrow">{label}</p>}

      <form onSubmit={submit} className="flex gap-2">
        <Input
          ref={inputRef}
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder={placeholder}
          disabled={disabled}
          // A numeric keypad speeds up typed barcodes but must not block SKUs.
          inputMode="text"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          mono
          className="h-12 flex-1 text-base"
          aria-label={label ?? 'Barcode'}
        />

        {scanner.support === 'camera' && (
          <Button
            type="button"
            variant={cameraOpen ? 'destructive' : 'secondary'}
            size="lg"
            className="h-12 w-12 shrink-0 p-0"
            onClick={() => void toggleCamera()}
            aria-label={cameraOpen ? 'Close the camera' : 'Scan with the camera'}
            disabled={disabled}
          >
            {cameraOpen ? <CameraOff aria-hidden /> : <Camera aria-hidden />}
          </Button>
        )}

        <Button type="submit" size="lg" className="h-12 shrink-0" disabled={disabled || !value.trim()}>
          <ScanLine aria-hidden />
          Go
        </Button>
      </form>

      {cameraOpen && (
        <div className="relative overflow-hidden rounded-lg border border-border bg-rail">
          <video
            ref={scanner.videoRef}
            className="aspect-[4/3] w-full object-cover"
            playsInline
            muted
            aria-label="Camera viewfinder"
          />

          {/* Reticle: shows where to hold the label. */}
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="relative h-28 w-4/5 rounded-md border-2 border-accent/80">
              <span className="absolute inset-x-0 top-1/2 h-px animate-pulse bg-accent" />
            </div>
          </div>

          <p className="absolute inset-x-0 bottom-0 bg-rail/85 px-3 py-1.5 text-center text-2xs text-rail-foreground">
            {scanner.scanning ? 'Hold the barcode inside the frame' : 'Starting the camera…'}
          </p>
        </div>
      )}

      {scanner.error && (
        <p className="rounded-md border border-state-low/30 bg-state-low-soft px-3 py-2 text-xs text-state-low" role="alert">
          {scanner.error}
        </p>
      )}

      {scanner.support === 'manual-only' && !scanner.error && (
        <p className="text-2xs text-muted-foreground">
          Camera scanning is not available in this browser. A hardware scanner or typing both work.
        </p>
      )}
    </div>
  );
}
