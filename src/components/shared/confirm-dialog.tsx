'use client';

import { useEffect, useState } from 'react';
import { ApiError } from '@/lib/api';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/input';
import { Field } from '@/components/ui/label';

/**
 * Confirmation for actions that are hard to undo. When `requireReason` is set the
 * reason is mandatory — cancellations and rejections are recorded on the document
 * and in the audit trail, so "no reason given" is never an acceptable outcome.
 */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive = false,
  requireReason = false,
  reasonLabel = 'Reason',
  reasonPlaceholder,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  destructive?: boolean;
  requireReason?: boolean;
  reasonLabel?: string;
  reasonPlaceholder?: string;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setReason('');
      setError(null);
    }
  }, [open]);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      await onConfirm(reason.trim());
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'That action did not go through');
    } finally {
      setBusy(false);
    }
  };

  const blocked = requireReason && reason.trim().length < 3;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>

        <DialogBody className="space-y-3">
          {error && (
            <p
              role="alert"
              className="rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-xs text-state-out"
            >
              {error}
            </p>
          )}

          {requireReason && (
            <Field label={reasonLabel} required>
              <Textarea
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                placeholder={reasonPlaceholder ?? 'Recorded on the record and in the audit trail'}
                autoFocus
                minLength={3}
              />
            </Field>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Keep as is
          </Button>
          <Button variant={destructive ? 'destructive' : 'default'} loading={busy} disabled={blocked} onClick={confirm}>
            {confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
