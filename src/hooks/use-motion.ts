'use client';

import * as React from 'react';
import gsap from 'gsap';
import { DUR, GSAP_EASE, STAGGER, STAGGER_CAP, prefersReducedMotion } from '@/lib/motion';

/**
 * GSAP writes to the DOM, so setup has to happen before the browser paints —
 * otherwise an element flashes at full opacity before it is hidden to be
 * revealed. useLayoutEffect does that, but only exists on the client.
 */
export const useIsoLayoutEffect = typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect;

/** If the observer has not fired by now, reveal anyway. Content never gets stranded. */
const REVEAL_FAILSAFE_MS = 600;

export interface RevealOptions {
  /** Position in a staggered wave. Capped so long lists don't crawl in. */
  index?: number;
  /** Travel distance in px. Elements rise into place; they never scale up. */
  y?: number;
  /** Opt out without changing the call site's structure. */
  disabled?: boolean;
}

/**
 * Reveals an element the first time it becomes visible, then gets out of the way.
 *
 * Visibility is detected with IntersectionObserver rather than ScrollTrigger
 * because cards also live inside dialogs and other scroll containers, and an
 * observer resolves the right scroller on its own. GSAP still runs the tween.
 *
 * Returns a callback ref typed to HTMLElement so the same hook can attach to a
 * div, an anchor or a section without casting at the call site.
 */
export function useReveal({ index = 0, y = 10, disabled = false }: RevealOptions = {}): React.RefCallback<HTMLElement> {
  const ref = React.useRef<HTMLElement | null>(null);

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el || disabled || prefersReducedMotion()) return;

    gsap.set(el, { opacity: 0, y });

    let tween: gsap.core.Tween | undefined;
    let fired = false;

    const run = () => {
      if (fired) return;
      fired = true;
      tween = gsap.to(el, {
        opacity: 1,
        y: 0,
        duration: DUR.reveal,
        ease: GSAP_EASE,
        delay: Math.min(index, STAGGER_CAP) * STAGGER,
        clearProps: 'opacity,transform',
      });
    };

    const failsafe = window.setTimeout(run, REVEAL_FAILSAFE_MS);

    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver === 'function') {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            observer?.disconnect();
            run();
          }
        },
        { rootMargin: '0px 0px -4% 0px' }
      );
      observer.observe(el);
    } else {
      run();
    }

    return () => {
      window.clearTimeout(failsafe);
      observer?.disconnect();
      tween?.kill();
      gsap.set(el, { clearProps: 'opacity,transform' });
    };
  }, [index, y, disabled]);

  // Refs are attached before layout effects run, so the effect above always sees
  // the node. Stable identity keeps React from detaching it on every render.
  return React.useCallback((node: HTMLElement | null) => {
    ref.current = node;
  }, []);
}

/**
 * Sweeps a gauge fill to its level.
 *
 * The bar's width is set outright and the travel is done with scaleX, because a
 * dense inventory table can hold fifty of these and fifty width animations mean
 * fifty layout passes a frame. The start scale is derived from the level that was
 * already showing, so a live update sweeps from the old reading to the new one
 * instead of dropping to empty and refilling.
 */
export function useSweep(percent: number) {
  const ref = React.useRef<HTMLDivElement | null>(null);
  const previous = React.useRef<number | null>(null);

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const from = previous.current ?? 0;
    previous.current = percent;
    el.style.width = `${percent}%`;

    if (prefersReducedMotion() || from === percent || percent <= 0) return;

    const tween = gsap.fromTo(
      el,
      { scaleX: from / percent },
      { scaleX: 1, duration: DUR.sweep, ease: GSAP_EASE, clearProps: 'transform' }
    );

    return () => {
      tween.kill();
      gsap.set(el, { clearProps: 'transform' });
    };
  }, [percent]);

  return ref;
}

/**
 * Rolls a figure to its value like a mechanical totaliser.
 *
 * On first paint it counts up from zero. On every change after that it rolls
 * from the figure that was already on screen, so a live update reads as the
 * number moving rather than the number being replaced.
 */
export function useCountUp(
  value: number,
  format: (n: number) => string,
  { duration = DUR.count, delay = 0 }: { duration?: number; delay?: number } = {}
) {
  const ref = React.useRef<HTMLSpanElement | null>(null);
  const previous = React.useRef<number | null>(null);

  // Held in a ref so an inline formatter doesn't restart the roll every render.
  const formatRef = React.useRef(format);
  formatRef.current = format;

  useIsoLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const from = previous.current ?? 0;
    previous.current = value;

    if (prefersReducedMotion() || from === value || !Number.isFinite(value)) {
      el.textContent = formatRef.current(value);
      return;
    }

    const counter = { n: from };
    el.textContent = formatRef.current(from);

    const tween = gsap.to(counter, {
      n: value,
      duration,
      delay,
      ease: GSAP_EASE,
      onUpdate: () => {
        el.textContent = formatRef.current(counter.n);
      },
      onComplete: () => {
        el.textContent = formatRef.current(value);
      },
    });

    return () => {
      tween.kill();
      el.textContent = formatRef.current(value);
    };
  }, [value, duration, delay]);

  return ref;
}

/**
 * Assigns one node to several refs — needed when a forwardRef component also
 * animates itself. The returned callback is stable, so React does not detach and
 * reattach the node on every render.
 */
export function useComposedRefs<T>(...refs: Array<React.Ref<T> | undefined>) {
  const latest = React.useRef(refs);
  latest.current = refs;

  return React.useCallback((node: T | null) => {
    for (const ref of latest.current) {
      if (!ref) continue;
      if (typeof ref === 'function') ref(node);
      else (ref as React.MutableRefObject<T | null>).current = node;
    }
  }, []);
}
