'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { num } from '@/lib/format';
import { DUR, EASE } from '@/lib/motion';
import { useAuth } from '@/lib/auth-context';
import { NAV_GROUPS } from './nav-config';
import type { DashboardSummary } from '@/lib/types';

/**
 * The rail stays dark in both themes — it is the instrument bezel around the
 * work surface. Groups follow the working day (catalogue → stock → buying →
 * selling → insight) rather than mirroring the data model.
 *
 * There is exactly one hi-vis pointer, and it travels. Where the previous build
 * faded a separate marker in and out beside each item, a single 2px bar now
 * slides down the bezel to the section you opened. It is the one piece of motion
 * in the app that carries meaning rather than polish: the pointer's journey shows
 * you where you moved from, which is the question you ask when you land somewhere
 * unexpected. Framer Motion's shared-layout projection does the travelling, so
 * the bar keeps its identity across two different list items.
 */
export function AppRail({
  counts,
  mobileOpen,
  onClose,
}: {
  counts?: DashboardSummary['counts'];
  mobileOpen: boolean;
  onClose: () => void;
}) {
  const pathname = usePathname();
  const { can } = useAuth();

  const isActive = (href: string) => {
    if (href === '/') return pathname === '/';
    // Keep the parent highlighted on nested routes, but let /inventory/transfers
    // own its own entry rather than lighting up /inventory too.
    if (href === '/inventory') return pathname === '/inventory';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            className="fixed inset-0 z-40 bg-rail/60 backdrop-blur-[2px] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: DUR.panel, ease: EASE }}
            onClick={onClose}
            aria-hidden
          />
        )}
      </AnimatePresence>

      <aside
        className={cn(
          // The drawer slides on CSS transform, not on an inline animated one:
          // at lg it has to sit open permanently, and a media query can override
          // a class where it cannot override an inline style.
          'rail-bezel fixed inset-y-0 left-0 z-50 flex w-60 flex-col bg-rail text-rail-foreground',
          'transition-transform duration-200 ease-instrument lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        )}
        aria-label="Main navigation"
      >
        <div className="flex items-center justify-between px-4 pb-3 pt-4">
          <Link href="/" className="group block" onClick={onClose}>
            <span className="block text-sm font-semibold tracking-tight">Stockline</span>
            {/* Hazard tape appears exactly once, as the wordmark's underline. */}
            <span className="hazard-rule mt-1 block h-[3px] w-14 rounded-full opacity-90 transition-[width] duration-200 ease-instrument group-hover:w-20" />
            <span className="mt-1.5 block text-2xs uppercase tracking-eyebrow text-rail-muted">
              Inventory &amp; orders
            </span>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-sm p-1 text-rail-muted transition-colors hover:bg-white/10 hover:text-rail-foreground lg:hidden"
            aria-label="Close navigation"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* layoutScroll tells the projection engine this box scrolls, so the
            pointer lands correctly when the nav is scrolled down. */}
        <motion.nav layoutScroll className="no-scrollbar flex-1 overflow-y-auto px-2 pb-4">
          <LayoutGroup id="rail">
            {NAV_GROUPS.map((group) => {
              const visible = group.items.filter((item) => can(item.permission));
              if (!visible.length) return null;

              return (
                <div key={group.label} className="mb-3">
                  <p className="px-2 pb-1 pt-2 text-2xs font-semibold uppercase tracking-eyebrow text-rail-muted/70">
                    {group.label}
                  </p>
                  <ul className="space-y-0.5">
                    {visible.map((item) => {
                      const active = isActive(item.href);
                      const badge = item.badgeKey ? counts?.[item.badgeKey] : undefined;
                      const Icon = item.icon;

                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            onClick={onClose}
                            aria-current={active ? 'page' : undefined}
                            className={cn(
                              'group relative flex items-center gap-2.5 rounded-md px-2 py-1.5 text-sm transition-colors duration-150',
                              active
                                ? 'bg-white/10 font-medium text-rail-foreground'
                                : 'text-rail-muted hover:bg-white/5 hover:text-rail-foreground'
                            )}
                          >
                            {active && (
                              <motion.span
                                layoutId="rail-pointer"
                                // Centred with a negative margin rather than a
                                // translate: layout projection owns the transform
                                // and the two would fight over it mid-travel.
                                className="absolute left-0 top-1/2 -mt-2 h-4 w-[2px] rounded-full bg-accent"
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                transition={{
                                  // Slightly longer than a route swap: the pointer
                                  // should be readable as travel, not a jump cut.
                                  layout: { duration: 0.32, ease: EASE },
                                  opacity: { duration: DUR.hover },
                                }}
                                aria-hidden
                              />
                            )}
                            <Icon className="size-4 shrink-0" aria-hidden />
                            <span className="truncate">{item.label}</span>
                            {badge !== undefined && badge > 0 && (
                              <motion.span
                                // Remounting on the figure makes an incoming alert
                                // register in peripheral vision.
                                key={badge}
                                initial={{ opacity: 0, y: -2 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ duration: DUR.hover, ease: EASE }}
                                className={cn(
                                  'ml-auto rounded-sm px-1 py-px text-2xs font-semibold tabular-nums',
                                  item.badgeKey === 'lowStockItems' || item.badgeKey === 'overdueInvoices'
                                    ? 'bg-accent text-accent-foreground'
                                    : 'bg-white/12 text-rail-foreground'
                                )}
                              >
                                {num(badge)}
                              </motion.span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
          </LayoutGroup>
        </motion.nav>
      </aside>
    </>
  );
}
