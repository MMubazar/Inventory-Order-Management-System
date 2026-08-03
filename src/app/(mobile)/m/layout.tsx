'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import {
  ArrowLeftRight,
  CloudOff,
  ClipboardCheck,
  Download,
  Home,
  Loader2,
  PackageCheck,
  ScanLine,
  ShoppingBasket,
  WifiOff,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useOfflineQueue, useInstallPrompt } from '@/hooks/use-offline-queue';
import { cn, initials } from '@/lib/utils';
import { DUR, EASE } from '@/lib/motion';
import { Button } from '@/components/ui/button';
import { PageTransition } from '@/components/motion/page-transition';

/**
 * Phone-first shell for warehouse work.
 *
 * Separate from the desktop dashboard on purpose: a picker holding a scanner in
 * one hand needs large targets, one task per screen and a thumb-reachable tab bar
 * — not a dense data grid squeezed onto 390px.
 */
const TABS = [
  { href: '/m', label: 'Home', icon: Home, permission: 'inventory:read' },
  { href: '/m/scan', label: 'Scan', icon: ScanLine, permission: 'inventory:read' },
  { href: '/m/pick', label: 'Pick', icon: ShoppingBasket, permission: 'sales_order:fulfil' },
  { href: '/m/receive', label: 'Receive', icon: PackageCheck, permission: 'purchase_order:receive' },
  { href: '/m/count', label: 'Count', icon: ClipboardCheck, permission: 'inventory:count' },
  { href: '/m/transfer', label: 'Move', icon: ArrowLeftRight, permission: 'inventory:transfer' },
];

export default function MobileLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, can } = useAuth();
  const { online, pending, flush } = useOfflineQueue();
  const { canInstall, promptInstall } = useInstallPrompt();

  useEffect(() => {
    if (!loading && !user) router.replace('/login?next=/m');
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-rail text-rail-foreground">
        <Loader2 className="size-5 animate-spin" aria-hidden />
      </div>
    );
  }

  const tabs = TABS.filter((tab) => can(tab.permission));

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      {/* Status bar: connection and queue state must never be a surprise. */}
      <header className="sticky top-0 z-30 bg-rail text-rail-foreground">
        <div className="flex items-center justify-between px-4 py-2.5">
          <Link href="/m" className="min-w-0">
            <span className="block text-sm font-semibold leading-tight tracking-tight">Stockline</span>
            <span className="block truncate text-2xs text-rail-muted">{user.name}</span>
          </Link>

          <div className="flex items-center gap-2">
            {/* Connection and queue state arrive and leave visibly. A picker who
                walks into a dead spot should see the change, not discover it. */}
            <AnimatePresence initial={false}>
              {pending > 0 && (
                <motion.button
                  type="button"
                  onClick={flush}
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: DUR.hover, ease: EASE }}
                  className="flex items-center gap-1 rounded-sm bg-accent px-1.5 py-1 text-2xs font-semibold text-accent-foreground"
                >
                  <CloudOff className="size-3" aria-hidden />
                  {pending} queued
                </motion.button>
              )}

              {!online && (
                <motion.span
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: DUR.hover, ease: EASE }}
                  className="flex items-center gap-1 rounded-sm bg-state-out px-1.5 py-1 text-2xs font-semibold text-white"
                >
                  <WifiOff className="size-3" aria-hidden />
                  Offline
                </motion.span>
              )}
            </AnimatePresence>

            <span className="flex size-8 items-center justify-center rounded-full bg-white/12 text-2xs font-semibold">
              {initials(user.name)}
            </span>
          </div>
        </div>

        {canInstall && (
          <div className="flex items-center justify-between gap-3 border-t border-white/10 bg-white/5 px-4 py-2">
            <p className="text-2xs text-rail-muted">Add to your home screen to work offline.</p>
            <Button size="sm" variant="accent" className="h-7 shrink-0 text-2xs" onClick={promptInstall}>
              <Download aria-hidden />
              Install
            </Button>
          </div>
        )}
      </header>

      {/* pb accounts for the fixed tab bar plus the iOS home indicator. */}
      <main className="flex-1 px-4 pb-28 pt-4">
        <PageTransition>{children}</PageTransition>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 backdrop-blur"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        aria-label="Warehouse tasks"
      >
        {/* The same travelling pointer as the desktop rail. One device, one
            meaning, whichever machine you are standing at. */}
        <LayoutGroup id="handheld">
          <ul className="flex items-stretch">
            {tabs.map((tab) => {
              const active = tab.href === '/m' ? pathname === '/m' : pathname.startsWith(tab.href);
              const Icon = tab.icon;

              return (
                <li key={tab.href} className="flex-1">
                  <Link
                    href={tab.href}
                    aria-current={active ? 'page' : undefined}
                    className={cn(
                      // 56px min target: usable with gloves on.
                      'relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-2 text-2xs font-medium transition-colors',
                      active ? 'text-primary' : 'text-muted-foreground'
                    )}
                  >
                    <Icon className="size-5" aria-hidden />
                    {tab.label}
                    {/* Holds the pointer's height so nothing shifts as it travels. */}
                    <span className="mt-0.5 h-0.5 w-6" aria-hidden />
                    {active && (
                      <motion.span
                        layoutId="handheld-pointer"
                        className="absolute bottom-2 h-0.5 w-6 rounded-full bg-primary"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{
                          layout: { duration: 0.28, ease: EASE },
                          opacity: { duration: DUR.hover },
                        }}
                        aria-hidden
                      />
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </LayoutGroup>
      </nav>
    </div>
  );
}
