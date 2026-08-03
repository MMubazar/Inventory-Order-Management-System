import { Badge } from '@/components/ui/badge';
import { humanise } from '@/lib/format';
import type { PaymentStatus, PoStatus, ReturnStatus, SoStatus } from '@/lib/types';

type Tone = 'neutral' | 'ok' | 'low' | 'out' | 'hold' | 'transit' | 'primary';

const SO_TONES: Record<SoStatus, Tone> = {
  draft: 'neutral',
  pending: 'low',
  confirmed: 'hold',
  packed: 'hold',
  shipped: 'transit',
  delivered: 'ok',
  cancelled: 'out',
};

const PO_TONES: Record<PoStatus, Tone> = {
  draft: 'neutral',
  submitted: 'low',
  approved: 'hold',
  partially_received: 'transit',
  received: 'ok',
  cancelled: 'out',
};

const PAYMENT_TONES: Record<PaymentStatus, Tone> = {
  unpaid: 'out',
  partially_paid: 'low',
  paid: 'ok',
  refunded: 'neutral',
};

const RETURN_TONES: Record<ReturnStatus, Tone> = {
  requested: 'low',
  approved: 'hold',
  received: 'transit',
  completed: 'ok',
  rejected: 'out',
};

const INVOICE_TONES: Record<string, Tone> = {
  draft: 'neutral',
  issued: 'hold',
  partially_paid: 'low',
  paid: 'ok',
  overdue: 'out',
  void: 'neutral',
};

const TRANSFER_TONES: Record<string, Tone> = {
  draft: 'neutral',
  in_transit: 'transit',
  completed: 'ok',
  cancelled: 'out',
};

const STOCK_TONES: Record<string, Tone> = { ok: 'ok', low: 'low', out: 'out' };

const MAP: Record<string, Record<string, Tone>> = {
  salesOrder: SO_TONES,
  purchaseOrder: PO_TONES,
  payment: PAYMENT_TONES,
  return: RETURN_TONES,
  invoice: INVOICE_TONES,
  transfer: TRANSFER_TONES,
  stock: STOCK_TONES,
};

const STOCK_LABELS: Record<string, string> = { ok: 'In stock', low: 'Low', out: 'Out of stock' };

export function StatusBadge({
  kind,
  status,
  className,
}: {
  kind: keyof typeof MAP;
  status: string;
  className?: string;
}) {
  const tone = MAP[kind]?.[status] ?? 'neutral';
  const label = kind === 'stock' ? (STOCK_LABELS[status] ?? humanise(status)) : humanise(status);
  return (
    <Badge tone={tone} dot className={className}>
      {label}
    </Badge>
  );
}
