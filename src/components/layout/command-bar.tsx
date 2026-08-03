'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { LogOut, Menu, Moon, Settings, Smartphone, Sun, User } from 'lucide-react';
import { useAuth, ROLE_LABELS } from '@/lib/auth-context';
import { cn, initials } from '@/lib/utils';
import { DUR, EASE } from '@/lib/motion';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { GlobalSearch } from './global-search';
import { NotificationBell } from './notification-bell';
import { ScanDialog } from './scan-dialog';

export function CommandBar({ onMenuClick }: { onMenuClick: () => void }) {
  const { user, signOut } = useAuth();
  const [scanOpen, setScanOpen] = useState(false);
  const [dark, setDark] = useState(false);
  const [lifted, setLifted] = useState(false);

  // The bar earns its shadow only when there is content underneath it. At rest it
  // is flush with the work surface, which keeps dense screens calm.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setLifted(window.scrollY > 8);
      });
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // Theme lives on <html> and persists per browser; warehouse terminals are
  // often in low light while offices are not.
  useEffect(() => {
    const stored = window.localStorage.getItem('ims.theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const useDark = stored ? stored === 'dark' : prefersDark;
    setDark(useDark);
    document.documentElement.classList.toggle('dark', useDark);
  }, []);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle('dark', next);
    window.localStorage.setItem('ims.theme', next ? 'dark' : 'light');
  };

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur',
          'transition-shadow duration-200 ease-instrument',
          lifted ? 'shadow-bar' : 'shadow-none'
        )}
      >
        <Button variant="ghost" size="icon" className="lg:hidden" onClick={onMenuClick} aria-label="Open navigation">
          <Menu aria-hidden />
        </Button>

        <GlobalSearch onScanClick={() => setScanOpen(true)} />

        <div className="ml-auto flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {/* Throws over like a rocker switch. Deliberately a Y-axis move: every
                transition in this app travels on one axis, and a lone spinning
                icon would read as decoration rather than as the same system. */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={dark ? 'sun' : 'moon'}
                className="flex"
                initial={{ opacity: 0, y: 7 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -7 }}
                transition={{ duration: DUR.swap, ease: EASE }}
              >
                {dark ? <Sun aria-hidden /> : <Moon aria-hidden />}
              </motion.span>
            </AnimatePresence>
          </Button>

          <NotificationBell />

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="ml-1 flex items-center gap-2 rounded-md px-1.5 py-1 transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Account menu"
              >
                <span className="flex size-7 items-center justify-center rounded-full bg-primary text-2xs font-semibold text-primary-foreground">
                  {user ? initials(user.name) : '—'}
                </span>
                <span className="hidden text-left sm:block">
                  <span className="block max-w-[9rem] truncate text-xs font-medium leading-tight">
                    {user?.name ?? 'Signed out'}
                  </span>
                  <span className="block text-2xs leading-tight text-muted-foreground">
                    {user ? ROLE_LABELS[user.role] : ''}
                  </span>
                </span>
              </button>
            </DropdownMenuTrigger>

            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>{user?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/settings/profile">
                  <User aria-hidden />
                  Your profile
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/settings">
                  <Settings aria-hidden />
                  Settings
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem asChild>
                <Link href="/m">
                  <Smartphone aria-hidden />
                  Warehouse app
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={() => void signOut()}>
                <LogOut aria-hidden />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      <ScanDialog open={scanOpen} onOpenChange={setScanOpen} />
    </>
  );
}
