/**
 * Motion tokens.
 *
 * The house curve is expo-out: things arrive fast and settle without overshoot,
 * the way a gauge needle does. Nothing in this interface bounces — an instrument
 * that oscillates is an instrument you stop trusting.
 *
 * Durations are short because operators run these screens hundreds of times a
 * day. Only two moments are allowed to take their time: signing in, and the
 * dashboard's first paint.
 */

/** Framer Motion cubic-bezier array. */
export const EASE = [0.22, 1, 0.36, 1] as const;

/** Same curve for CSS transitions and keyframes. */
export const EASE_CSS = 'cubic-bezier(0.22, 1, 0.36, 1)';

/** Same curve as a GSAP ease string. */
export const GSAP_EASE = 'expo.out';

/** Seconds — GSAP and Framer Motion both take seconds. */
export const DUR = {
  /** Press feedback. Must feel like a switch, not a transition. */
  tap: 0.08,
  /** Hover and colour changes. */
  hover: 0.14,
  /** Route change, presence swaps. */
  swap: 0.18,
  /** Dialogs and the mobile drawer. */
  panel: 0.22,
  /** An element arriving on screen. */
  reveal: 0.34,
  /** A meter filling to its level. */
  sweep: 0.55,
  /** A totaliser rolling to its figure. */
  count: 0.9,
} as const;

/** Gap between items in a staggered wave. */
export const STAGGER = 0.045;

/** Beyond this the wave reads as a queue rather than a group. */
export const STAGGER_CAP = 8;

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
