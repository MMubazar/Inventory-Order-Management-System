import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-sm border px-1.5 py-0.5 text-2xs font-semibold uppercase tracking-eyebrow transition-colors',
  {
    variants: {
      tone: {
        neutral: 'border-border bg-muted text-muted-foreground',
        ok: 'border-state-ok/25 bg-state-ok-soft text-state-ok',
        low: 'border-state-low/25 bg-state-low-soft text-state-low',
        out: 'border-state-out/25 bg-state-out-soft text-state-out',
        hold: 'border-state-hold/25 bg-state-hold-soft text-state-hold',
        transit: 'border-state-transit/25 bg-state-transit-soft text-state-transit',
        primary: 'border-primary/25 bg-primary/10 text-primary',
      },
    },
    defaultVariants: { tone: 'neutral' },
  }
);

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  dot?: boolean;
}

function Badge({ className, tone, dot, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {children}
    </span>
  );
}

export { Badge, badgeVariants };
