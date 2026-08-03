'use client';

import { cn } from '@/lib/utils';
import { useCountUp } from '@/hooks/use-motion';

/**
 * A figure that rolls to its value.
 *
 * Used for the numbers a shift is judged on — revenue, units, balances owed.
 * The roll is not decoration: when a live update arrives, watching the figure
 * travel tells you it moved and roughly how far, which a swapped string cannot.
 *
 * Everything else in the app stays static. A counter on every number would make
 * the screen restless and the movement meaningless.
 */
export function Counter({
  value,
  format,
  duration,
  delay,
  className,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  delay?: number;
  className?: string;
}) {
  const ref = useCountUp(value, format, { duration, delay });

  // The formatted value is rendered too, so the figure is correct before
  // hydration and correct if the roll is skipped for reduced motion.
  return (
    <span ref={ref} className={cn('tnum', className)}>
      {format(value)}
    </span>
  );
}
