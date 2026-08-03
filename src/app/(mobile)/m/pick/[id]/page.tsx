'use client';

import { useRouter, useParams } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Check, ChevronLeft, CircleAlert, MapPin, Minus, Plus } from 'lucide-react';
import { api, ApiError } from '@/lib/api';
import { useApi } from '@/hooks/use-api';
import { num } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/misc';
import { ScanField } from '@/components/shared/scan-field';
import { ErrorState } from '@/components/shared/states';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface PickLine {
  product: { _id: string; sku?: string } | string;
  sku: string;
  name: string;
  orderNumber: string;
  binCode?: string;
  binSequence: number;
  quantityRequired: number;
  quantityPicked: number;
  shortReason?: string;
  pickedAt?: string;
}

interface PickListDetail {
  _id: string;
  pickNumber: string;
  status: string;
  lines: PickLine[];
  unitsRequired: number;
  unitsPicked: number;
  progressPercent: number;
  warehouse?: { name: string };
}

/**
 * The picking walk itself: one line at a time, in bin order.
 *
 * Scanning the item on the shelf confirms the picker is at the right SKU before
 * a quantity is accepted — mis-picks are the single biggest source of short
 * shipments, and a scan check costs nothing.
 */
export default function MobilePickRunPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const pick = useApi<PickListDetail>(`/pick-lists/${id}`);

  const [index, setIndex] = useState(0);
  const [quantity, setQuantity] = useState('');
  const [verified, setVerified] = useState(false);
  const [shortOpen, setShortOpen] = useState(false);
  const [shortReason, setShortReason] = useState('');
  const [busy, setBusy] = useState(false);

  const lines = pick.data?.lines ?? [];

  // Resume where the picker left off rather than at the top.
  const firstOutstanding = useMemo(() => {
    const found = lines.findIndex((line) => !line.pickedAt);
    return found === -1 ? Math.max(0, lines.length - 1) : found;
  }, [lines]);

  useEffect(() => {
    setIndex(firstOutstanding);
  }, [firstOutstanding]);

  const line = lines[index];

  useEffect(() => {
    if (!line) return;
    setQuantity(String(line.quantityPicked || line.quantityRequired));
    setVerified(Boolean(line.pickedAt));
  }, [index, line?.sku, line?.pickedAt, line?.quantityPicked, line?.quantityRequired, line]);

  if (pick.error) return <ErrorState error={pick.error} onRetry={pick.refetch} />;

  if (pick.loading || !pick.data) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-8 w-40" />
        <Skeleton className="h-48" />
      </div>
    );
  }

  const data = pick.data;
  const remaining = lines.filter((item) => !item.pickedAt).length;
  const picked = Number(quantity) || 0;
  const isShort = line ? picked < line.quantityRequired : false;

  const verifyScan = (code: string) => {
    if (!line) return;
    const normalised = code.trim().toUpperCase();
    // Accept the SKU, the barcode, or a QR payload containing either.
    const matches = normalised === line.sku.toUpperCase() || normalised.includes(line.sku.toUpperCase());

    if (matches) {
      setVerified(true);
      toast.success(`${line.sku} confirmed`);
    } else {
      toast.error('That is not the item on this line', {
        description: `Expected ${line.sku}. Check you are at ${line.binCode ?? 'the right bin'}.`,
      });
    }
  };

  const savePick = async (reason?: string) => {
    if (!line) return;
    setBusy(true);
    try {
      await api.post(`/pick-lists/${id}/pick`, {
        picks: [
          {
            lineIndex: index,
            quantityPicked: picked,
            ...(reason ? { shortReason: reason } : {}),
          },
        ],
      });

      setShortOpen(false);
      setShortReason('');
      pick.refetch();

      if (index < lines.length - 1) {
        setIndex(index + 1);
        setVerified(false);
      } else {
        toast.success('Last line done — finish the pick below');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not save that pick');
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setBusy(true);
    try {
      const result = await api.post<PickListDetail>(`/pick-lists/${id}/complete`, {});
      const meta = (result.meta ?? {}) as { packedOrders?: string[]; shortOrders?: unknown[] };

      if (meta.packedOrders?.length) {
        toast.success(`${meta.packedOrders.length} order(s) packed and ready to ship`);
      }
      if (meta.shortOrders?.length) {
        toast.warning(`${meta.shortOrders.length} order(s) were short and stay open`);
      }
      router.push('/m/pick');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not finish this pick');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => router.push('/m/pick')} aria-label="Back to pick lists">
          <ChevronLeft aria-hidden />
        </Button>
        <div className="min-w-0 flex-1">
          <p className="ident font-semibold">{data.pickNumber}</p>
          <p className="text-2xs text-muted-foreground">
            {remaining} of {lines.length} lines left · {data.warehouse?.name}
          </p>
        </div>
        <Badge tone={data.status === 'picking' ? 'transit' : 'hold'}>{data.status}</Badge>
      </header>

      <div className="flex items-center gap-2">
        <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
          <span
            className={cn('block h-full rounded-full', data.progressPercent >= 100 ? 'bg-state-ok' : 'bg-primary')}
            style={{ width: `${data.progressPercent}%` }}
          />
        </span>
        <span className="shrink-0 font-mono text-2xs tabular-nums text-muted-foreground">
          {num(data.unitsPicked)}/{num(data.unitsRequired)}
        </span>
      </div>

      {line ? (
        <Card className="overflow-hidden">
          {/* Bin first and biggest: it is the only thing that matters until you arrive. */}
          <div className="flex items-center gap-3 border-b border-border bg-muted/60 px-4 py-3">
            <MapPin className="size-5 shrink-0 text-primary" aria-hidden />
            <div className="min-w-0 flex-1">
              <p className="eyebrow">Go to</p>
              <p className="font-mono text-2xl font-semibold leading-tight">{line.binCode ?? 'No bin set'}</p>
            </div>
            <span className="shrink-0 text-right">
              <span className="eyebrow block">Line</span>
              <span className="font-mono text-sm tabular-nums">
                {index + 1}/{lines.length}
              </span>
            </span>
          </div>

          <div className="space-y-3 p-4">
            <div>
              <p className="text-base font-medium leading-tight">{line.name}</p>
              <p className="ident mt-0.5 text-muted-foreground">
                {line.sku} · order {line.orderNumber}
              </p>
            </div>

            <div className="rounded-md border border-border bg-muted/40 p-3 text-center">
              <p className="eyebrow">Pick</p>
              <p className="font-mono text-4xl font-semibold tabular-nums">{num(line.quantityRequired)}</p>
            </div>

            {!verified ? (
              <div className="space-y-2">
                <p className="text-xs font-medium">Scan the item to confirm you have the right one</p>
                <ScanField onScan={verifyScan} placeholder={`Scan ${line.sku}`} autoFocus />
                <Button variant="ghost" size="sm" className="w-full text-2xs" onClick={() => setVerified(true)}>
                  Skip the check (no barcode on this item)
                </Button>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="h-14 w-14 shrink-0 p-0"
                    onClick={() => setQuantity(String(Math.max(0, picked - 1)))}
                    aria-label="One fewer"
                  >
                    <Minus aria-hidden />
                  </Button>
                  <Input
                    type="number"
                    min={0}
                    max={line.quantityRequired}
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    className="h-14 flex-1 text-center text-2xl"
                    aria-label="Quantity picked"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="lg"
                    className="h-14 w-14 shrink-0 p-0"
                    onClick={() => setQuantity(String(Math.min(line.quantityRequired, picked + 1)))}
                    aria-label="One more"
                  >
                    <Plus aria-hidden />
                  </Button>
                </div>

                {isShort ? (
                  <Button
                    variant="accent"
                    className="h-14 w-full text-base"
                    onClick={() => setShortOpen(true)}
                    loading={busy}
                  >
                    <CircleAlert aria-hidden />
                    Short pick — say why
                  </Button>
                ) : (
                  <Button className="h-14 w-full text-base" loading={busy} onClick={() => void savePick()}>
                    <Check aria-hidden />
                    Picked {num(picked)} — next line
                  </Button>
                )}
              </>
            )}
          </div>
        </Card>
      ) : (
        <Card className="p-6 text-center">
          <p className="text-sm text-muted-foreground">This pick list has no lines.</p>
        </Card>
      )}

      {/* Line strip: lets the picker jump around if the route needs adjusting. */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {lines.map((item, position) => (
          <button
            key={`${item.sku}-${position}`}
            type="button"
            onClick={() => setIndex(position)}
            aria-label={`Go to line ${position + 1}, ${item.sku}`}
            aria-current={position === index ? 'true' : undefined}
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-md border font-mono text-2xs',
              position === index && 'border-primary bg-primary text-primary-foreground',
              position !== index && item.pickedAt && item.quantityPicked >= item.quantityRequired && 'border-state-ok/30 bg-state-ok-soft text-state-ok',
              position !== index && item.pickedAt && item.quantityPicked < item.quantityRequired && 'border-state-out/30 bg-state-out-soft text-state-out',
              position !== index && !item.pickedAt && 'border-border bg-card text-muted-foreground'
            )}
          >
            {position + 1}
          </button>
        ))}
      </div>

      {remaining === 0 && data.status !== 'picked' && (
        <Button className="h-14 w-full text-base" loading={busy} onClick={finish}>
          <Check aria-hidden />
          Finish pick
        </Button>
      )}

      <Dialog open={shortOpen} onOpenChange={setShortOpen}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Why is it short?</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Picking {num(picked)} of {num(line?.quantityRequired ?? 0)}. This flags a stock-accuracy problem for
              someone to investigate.
            </p>
            <div className="grid gap-2">
              {['Shelf empty', 'Fewer on the shelf than expected', 'Damaged stock', 'Cannot find it'].map((preset) => (
                <Button
                  key={preset}
                  variant={shortReason === preset ? 'default' : 'secondary'}
                  className="h-12 justify-start"
                  onClick={() => setShortReason(preset)}
                >
                  {preset}
                </Button>
              ))}
            </div>
            <Textarea
              value={shortReason}
              onChange={(event) => setShortReason(event.target.value)}
              placeholder="Or type your own"
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setShortOpen(false)}>
              Back
            </Button>
            <Button loading={busy} disabled={shortReason.trim().length < 3} onClick={() => void savePick(shortReason.trim())}>
              Save short pick
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
