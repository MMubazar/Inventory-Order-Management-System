'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { useComposedRefs, useReveal } from '@/hooks/use-motion';

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  /** Position in the arrival wave when several cards share a row. */
  index?: number;
  /** Turn the arrival off for a card that sits inside an already-animating surface. */
  reveal?: boolean;
  /** For a card that is itself a link or a control. */
  interactive?: boolean;
}

/**
 * Every card in the app arrives the same way: it rises 10px into place the first
 * time it is scrolled into view, once, then never moves again. Uniformity is the
 * point — the motion says "this panel is now live", so it has to mean that
 * everywhere or it means nothing.
 */
const Card = React.forwardRef<HTMLDivElement, CardProps>(
  ({ className, index = 0, reveal = true, interactive = false, ...props }, forwardedRef) => {
    const revealRef = useReveal({ index, disabled: !reveal });
    const ref = useComposedRefs<HTMLDivElement>(forwardedRef, revealRef);

    return (
      <div ref={ref} className={cn('panel', interactive && 'panel-interactive', className)} {...props} />
    );
  }
);
Card.displayName = 'Card';

const CardHeader = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div ref={ref} className={cn('flex items-start justify-between gap-4 px-5 pt-4', className)} {...props} />
  )
);
CardHeader.displayName = 'CardHeader';

/** The eyebrow is the structural label on every card — see globals.css. */
const CardEyebrow = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => <p ref={ref} className={cn('eyebrow', className)} {...props} />
);
CardEyebrow.displayName = 'CardEyebrow';

const CardTitle = React.forwardRef<HTMLHeadingElement, React.HTMLAttributes<HTMLHeadingElement>>(
  ({ className, ...props }, ref) => (
    <h3 ref={ref} className={cn('text-lg font-semibold leading-tight tracking-tight', className)} {...props} />
  )
);
CardTitle.displayName = 'CardTitle';

const CardDescription = React.forwardRef<HTMLParagraphElement, React.HTMLAttributes<HTMLParagraphElement>>(
  ({ className, ...props }, ref) => (
    <p ref={ref} className={cn('text-sm text-muted-foreground', className)} {...props} />
  )
);
CardDescription.displayName = 'CardDescription';

const CardContent = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => <div ref={ref} className={cn('px-5 py-4', className)} {...props} />
);
CardContent.displayName = 'CardContent';

const CardFooter = React.forwardRef<HTMLDivElement, React.HTMLAttributes<HTMLDivElement>>(
  ({ className, ...props }, ref) => (
    <div
      ref={ref}
      className={cn('flex items-center gap-2 border-t border-border px-5 py-3', className)}
      {...props}
    />
  )
);
CardFooter.displayName = 'CardFooter';

export { Card, CardHeader, CardEyebrow, CardTitle, CardDescription, CardContent, CardFooter };
