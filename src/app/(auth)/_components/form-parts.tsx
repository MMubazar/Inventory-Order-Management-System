'use client';

import * as React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertTriangle, Check, Eye, EyeOff } from 'lucide-react';
import gsap from 'gsap';
import { DUR, EASE, GSAP_EASE, prefersReducedMotion } from '@/lib/motion';
import { useIsoLayoutEffect } from '@/hooks/use-motion';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';

/**
 * The form column arrives on its own short timeline. On a handset it is the whole
 * screen, so it cannot wait on the hero's sequence to finish.
 */
export function useFormTimeline(scope: React.RefObject<HTMLElement>) {
  useIsoLayoutEffect(() => {
    if (!scope.current || prefersReducedMotion()) return;

    const context = gsap.context(() => {
      gsap.from('[data-form-step]', {
        opacity: 0,
        y: 10,
        duration: 0.5,
        ease: GSAP_EASE,
        stagger: 0.055,
        delay: 0.1,
      });
    }, scope);

    return () => context.revert();
  }, [scope]);
}

/**
 * Whatever the server said went wrong. It takes its own space rather than
 * shoving the fields down instantly, so the eye follows it in.
 */
export function FormAlert({ message }: { message: string | null }) {
  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.div
          role="alert"
          initial={{ opacity: 0, y: -6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: DUR.swap, ease: EASE }}
          className="flex items-start gap-2 rounded-md border border-state-out/30 bg-state-out-soft px-3 py-2 text-xs text-state-out"
        >
          <AlertTriangle className="mt-px size-3.5 shrink-0" aria-hidden />
          <span>{message}</span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * A password input with a reveal toggle.
 *
 * Revealing is what makes a single password field safe on the sign-up form: a
 * typo is visible instead of being caught by a confirmation box the person has
 * to fill in twice. The toggle sits inside the field and never covers the text.
 */
export const PasswordInput = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => {
  const [revealed, setRevealed] = React.useState(false);
  const Icon = revealed ? EyeOff : Eye;

  return (
    <div className="relative">
      <Input
        ref={ref}
        type={revealed ? 'text' : 'password'}
        className={cn('pr-10', className)}
        {...props}
      />
      <button
        type="button"
        onClick={() => setRevealed((v) => !v)}
        // The label states what pressing it does, not what state it is in.
        aria-label={revealed ? 'Hide password' : 'Show password'}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center rounded-r-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <Icon className="size-4" aria-hidden />
      </button>
    </div>
  );
});
PasswordInput.displayName = 'PasswordInput';

export interface PasswordRule {
  label: string;
  met: boolean;
}

/** What the API will accept, checked as it is typed rather than after a failed submit. */
export function passwordRules(value: string): PasswordRule[] {
  return [
    { label: '8 characters or more', met: value.length >= 8 },
    { label: 'Upper and lower case', met: /[a-z]/.test(value) && /[A-Z]/.test(value) },
    { label: 'A digit', met: /\d/.test(value) },
  ];
}

export function PasswordRules({ rules, dimmed }: { rules: PasswordRule[]; dimmed: boolean }) {
  return (
    <ul className="mt-2 grid gap-1" aria-live="polite">
      {rules.map((rule) => (
        <li
          key={rule.label}
          className={cn(
            'flex items-center gap-1.5 text-2xs transition-colors duration-150',
            rule.met ? 'text-state-ok' : dimmed ? 'text-muted-foreground/70' : 'text-muted-foreground'
          )}
        >
          <span
            className={cn(
              'grid size-3 shrink-0 place-items-center rounded-full border transition-colors duration-150',
              rule.met ? 'border-state-ok bg-state-ok text-white' : 'border-border'
            )}
            aria-hidden
          >
            {rule.met && <Check className="size-2" strokeWidth={3.5} />}
          </span>
          {rule.label}
        </li>
      ))}
    </ul>
  );
}
