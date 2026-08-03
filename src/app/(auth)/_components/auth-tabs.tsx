'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { cn } from '@/lib/utils';

const TABS = [
  { href: '/login', label: 'Sign in' },
  { href: '/signup', label: 'Create account' },
] as const;

/**
 * Switches between the two forms without disturbing the plate around them.
 *
 * Both routes share this layout, so moving between them swaps only the form
 * column — the hero keeps its state and its opening sequence does not replay.
 * The active tab carries the same 2px marker the app rail and data rows use.
 */
export function AuthTabs() {
  const pathname = usePathname();
  const params = useSearchParams();

  // Carry the post-sign-in destination across the switch, so someone who was
  // sent here from a deep link still lands there after creating an account.
  const next = params.get('next');
  const query = next ? `?next=${encodeURIComponent(next)}` : '';

  return (
    <nav aria-label="Account" className="flex border-b border-border">
      {TABS.map((tab) => {
        const active = pathname === tab.href;
        return (
          <Link
            key={tab.href}
            href={`${tab.href}${query}`}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'relative -mb-px px-1 pb-2.5 text-xs font-medium transition-colors',
              'after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:origin-left after:transition-transform after:duration-150 after:ease-instrument after:content-[""]',
              active
                ? 'text-foreground after:scale-x-100 after:bg-primary'
                : 'text-muted-foreground hover:text-foreground after:scale-x-0 after:bg-border',
              'mr-6 last:mr-0'
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
