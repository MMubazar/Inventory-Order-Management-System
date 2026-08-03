'use client';

import * as React from 'react';
import * as LabelPrimitive from '@radix-ui/react-label';
import { cn } from '@/lib/utils';

const Label = React.forwardRef<
  React.ElementRef<typeof LabelPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof LabelPrimitive.Root> & { required?: boolean; hint?: string }
>(({ className, required, hint, children, ...props }, ref) => (
  <div className="flex items-baseline justify-between gap-3">
    <LabelPrimitive.Root
      ref={ref}
      className={cn('text-xs font-medium leading-none text-foreground', className)}
      {...props}
    >
      {children}
      {required && (
        <span className="ml-0.5 text-destructive" aria-hidden>
          *
        </span>
      )}
    </LabelPrimitive.Root>
    {hint && <span className="text-2xs text-muted-foreground">{hint}</span>}
  </div>
));
Label.displayName = 'Label';

/** Field wrapper that keeps label/control/error spacing consistent everywhere. */
function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  description,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  required?: boolean;
  description?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <Label htmlFor={htmlFor} required={required} hint={hint}>
        {label}
      </Label>
      {children}
      {description && !error && <p className="text-2xs text-muted-foreground">{description}</p>}
      {error && (
        <p className="text-2xs font-medium text-destructive" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export { Label, Field };
