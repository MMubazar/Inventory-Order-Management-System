'use client';

import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { api } from '@/lib/api';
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
import { Skeleton } from '@/components/ui/misc';

/**
 * Shelf-label preview. The image is fetched with the auth header attached and
 * held as an object URL, because the endpoint is protected — a plain <img src>
 * would 401.
 */
export function LabelDialog({
  open,
  onOpenChange,
  kind,
  productId,
  sku,
  barcode,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: 'barcode' | 'qrcode';
  productId: string;
  sku: string;
  barcode: string;
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let objectUrl: string | null = null;
    setUrl(null);
    setError(null);

    api
      .blobUrl(`/products/${productId}/${kind}${kind === 'qrcode' ? '?size=320' : '?format=code128'}`)
      .then((next) => {
        objectUrl = next;
        setUrl(next);
      })
      .catch(() => setError('Could not render the label. Check that the API is reachable.'));

    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, kind, productId]);

  const print = () => {
    if (!url) return;
    const frame = window.open('', '_blank', 'width=420,height=320');
    if (!frame) return;
    frame.document.write(
      `<title>${sku}</title><body style="margin:0;display:grid;place-items:center;height:100vh;font-family:monospace">
       <div style="text-align:center"><img src="${url}" style="max-width:340px"/><p style="margin:8px 0 0;font-size:12px">${sku}</p></div>
       </body>`
    );
    frame.document.close();
    frame.focus();
    frame.print();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent size="sm">
        <DialogHeader>
          <DialogTitle>{kind === 'barcode' ? 'Barcode label' : 'QR label'}</DialogTitle>
          <DialogDescription>
            {kind === 'barcode' ? (
              <>
                Code 128 encoding <span className="ident">{barcode}</span>
              </>
            ) : (
              'Encodes the SKU and product id so a scan opens this product directly.'
            )}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <div className="flex min-h-[12rem] items-center justify-center rounded-md border border-border bg-white p-4">
            {error ? (
              <p className="text-center text-sm text-state-out">{error}</p>
            ) : url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={`${kind} for ${sku}`} className="max-h-48 w-auto max-w-full" />
            ) : (
              <Skeleton className="h-32 w-56" />
            )}
          </div>
          <p className="mt-2 text-center ident text-muted-foreground">{sku}</p>
        </DialogBody>

        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button
            variant="secondary"
            disabled={!url}
            onClick={() =>
              void api.download(
                `/products/${productId}/${kind}${kind === 'qrcode' ? '?size=640' : '?format=code128'}`,
                `${sku}-${kind}.png`
              )
            }
          >
            <Download aria-hidden />
            Download
          </Button>
          <Button onClick={print} disabled={!url}>
            <Printer aria-hidden />
            Print
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
