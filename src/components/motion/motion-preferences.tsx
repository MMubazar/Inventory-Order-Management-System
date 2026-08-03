'use client';

import { MotionConfig } from 'framer-motion';
import { EASE } from '@/lib/motion';

/**
 * One place to honour the operating system's reduced-motion setting for every
 * Framer Motion animation in the app. Transforms and opacity are dropped, state
 * changes still land instantly — nothing becomes unreachable.
 *
 * GSAP checks the same preference itself, in src/hooks/use-motion.ts, and CSS
 * transitions are handled by the media query in globals.css.
 */
export function MotionPreferences({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user" transition={{ ease: EASE }}>
      {children}
    </MotionConfig>
  );
}
