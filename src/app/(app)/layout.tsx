'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { useApi } from '@/hooks/use-api';
import { AppRail } from '@/components/layout/app-rail';
import { CommandBar } from '@/components/layout/command-bar';
import { PageTransition } from '@/components/motion/page-transition';
import type { DashboardSummary } from '@/lib/types';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  // Rail badges come from the same cached summary the dashboard uses.
  const summary = useApi<DashboardSummary>(user ? '/analytics/dashboard?days=30' : null);

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  if (loading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Checking your session…
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background">
      <AppRail counts={summary.data?.counts} mobileOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="lg:pl-60">
        <CommandBar onMenuClick={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[100rem] px-4 py-6 sm:px-6">
          <PageTransition>{children}</PageTransition>
        </main>
      </div>
    </div>
  );
}
