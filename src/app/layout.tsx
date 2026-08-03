import type { Metadata, Viewport } from 'next';
import { Archivo, IBM_Plex_Mono } from 'next/font/google';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/lib/auth-context';
import { MotionPreferences } from '@/components/motion/motion-preferences';
import { TooltipProvider } from '@/components/ui/misc';
import './globals.css';

/**
 * Archivo carries the signage/industrial lineage this domain lives in and holds
 * up at 12px in dense tables; IBM Plex Mono sets every identifier and quantity,
 * because on a warehouse floor the code *is* the object.
 */
const archivo = Archivo({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-archivo',
  weight: ['400', '500', '600', '700'],
});

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-plex-mono',
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: { default: 'Stockline — Inventory & orders', template: '%s · Stockline' },
  description:
    'Enterprise inventory and order management: multi-warehouse stock, purchasing, fulfilment, invoicing and returns.',
  robots: { index: false, follow: false },
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, statusBarStyle: 'black-translucent', title: 'Stockline' },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // The handheld UI is fixed-layout with large targets; zooming it breaks the
  // thumb-reach assumptions, but users can still zoom text via OS settings.
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f9fb' },
    { media: '(prefers-color-scheme: dark)', color: '#0f1620' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${archivo.variable} ${plexMono.variable} font-sans`}>
        <MotionPreferences>
          <AuthProvider>
            <TooltipProvider delayDuration={250}>
              {children}
              <Toaster
                position="bottom-right"
                closeButton
                toastOptions={{
                  classNames: {
                    toast:
                      'border border-border bg-card text-card-foreground shadow-pop text-sm rounded-lg font-sans',
                    description: 'text-muted-foreground',
                    actionButton: 'bg-primary text-primary-foreground',
                  },
                }}
              />
            </TooltipProvider>
          </AuthProvider>
        </MotionPreferences>
      </body>
    </html>
  );
}
