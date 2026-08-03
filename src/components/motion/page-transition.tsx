'use client';

import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { DUR, EASE } from '@/lib/motion';

/**
 * Screens swap decisively: a short lift and fade, no exit animation.
 *
 * Holding the old screen on-screen to animate it out would add latency to every
 * navigation in a tool people move through all day, and it is a lie — the data
 * for that screen is already gone. Arriving is worth animating; leaving is not.
 */
export function PageTransition({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();

  return (
    <motion.div
      key={pathname}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: DUR.swap, ease: EASE }}
    >
      {children}
    </motion.div>
  );
}
