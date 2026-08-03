import { num } from '@/lib/format';

export const ON_HAND = 1284;
export const RESERVED = 312;
export const AVAILABLE = ON_HAND - RESERVED;

/** The reserved span as a share of the track. The shell's timeline needs it too. */
export const RESERVED_PCT = (RESERVED / ON_HAND) * 100;

/**
 * The hero's proof.
 *
 * The headline claims that on hand and available are different numbers. This is
 * the subtraction that makes the claim true, drawn as one bar rather than three
 * tiles: the whole track is what is on the shelf, the hatched span on the right
 * is already promised, and what is left is what can actually be sold today.
 *
 * It borrows the stock meter's colour language exactly — sellable stock in the
 * ok tone, reserved hatched in the hold tone — so the first meter an operator
 * sees teaches them how to read every meter after it.
 *
 * The shell's timeline drives this through the `data-meter` attributes. The
 * markup renders at its finished state, so it is already correct before that
 * timeline runs, under reduced motion, and with JavaScript disabled.
 */
export function SubtractionMeter() {
  return (
    <figure className="mt-9 max-w-[26rem]">
      <div data-meter="head" className="flex items-baseline justify-between">
        <figcaption className="text-2xs uppercase tracking-eyebrow text-rail-muted">
          On hand, this warehouse
        </figcaption>
        <span
          data-count={ON_HAND}
          data-count-at="establish"
          className="font-mono text-sm tabular-nums text-rail-foreground"
        >
          {num(ON_HAND)}
        </span>
      </div>

      <div
        data-meter="track"
        className="relative mt-2 h-2.5 w-full origin-left overflow-hidden rounded-full bg-white/[0.07]"
        role="meter"
        aria-valuenow={AVAILABLE}
        aria-valuemin={0}
        aria-valuemax={ON_HAND}
        aria-label={`${num(AVAILABLE)} of ${num(ON_HAND)} units available to sell; ${num(
          RESERVED
        )} reserved on open orders`}
      >
        {/* Reserved sits at the far end, so what remains reads left-to-right as
            the answer rather than as a leftover. */}
        <div
          data-meter="reserved"
          className="reserved-hatch absolute inset-y-0 right-0 origin-right"
          style={{ width: `${RESERVED_PCT}%` }}
          aria-hidden
        />
        <div
          data-meter="available"
          className="absolute inset-y-0 left-0 origin-left rounded-l-full bg-rail-ok"
          style={{ width: `${100 - RESERVED_PCT}%` }}
          aria-hidden
        />
      </div>

      <div className="mt-3 flex items-start justify-between gap-6">
        {/* Available counts down from what is on hand, because that is the
            subtraction the headline is about. */}
        <Reading
          label="Available to sell"
          value={AVAILABLE}
          from={ON_HAND}
          swatch="bg-rail-ok"
          className="text-rail-ok"
        />
        <Reading
          label="Reserved"
          value={RESERVED}
          swatch="reserved-hatch"
          className="text-rail-foreground"
          align="right"
        />
      </div>
    </figure>
  );
}

function Reading({
  label,
  value,
  from,
  swatch,
  className,
  align = 'left',
}: {
  label: string;
  value: number;
  from?: number;
  swatch: string;
  className: string;
  align?: 'left' | 'right';
}) {
  return (
    <div data-meter="reading" className={align === 'right' ? 'text-right' : undefined}>
      <span
        className={`flex items-center gap-1.5 text-2xs uppercase tracking-eyebrow text-rail-muted ${
          align === 'right' ? 'flex-row-reverse' : ''
        }`}
      >
        <span className={`size-2 shrink-0 rounded-sm ${swatch}`} aria-hidden />
        {label}
      </span>
      <span
        data-count={value}
        data-count-from={from}
        className={`mt-1 block font-mono text-2xl tabular-nums ${className}`}
      >
        {num(value)}
      </span>
    </div>
  );
}
