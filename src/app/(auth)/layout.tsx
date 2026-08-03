'use client';

import { Suspense, useRef } from 'react';
import gsap from 'gsap';
import { num } from '@/lib/format';
import { GSAP_EASE, prefersReducedMotion } from '@/lib/motion';
import { useIsoLayoutEffect } from '@/hooks/use-motion';
import { AuthTabs } from './_components/auth-tabs';
import { RESERVED_PCT, SubtractionMeter } from './_components/subtraction-meter';

/**
 * The one orchestrated moment in the product.
 *
 * The headline claims that on hand and available are different numbers, and the
 * timeline then performs the subtraction. The wordmark sets, the three claim
 * lines wipe up from their own baselines, the track draws to the full quantity
 * on the shelf, and then the reserved span wipes in from the right — pushing the
 * sellable fill back as the figure counts down from 1,284 to 972. By the time
 * the sequence ends the reader has watched the arithmetic the product exists to
 * do, rather than being told about it.
 *
 * A page-load animation is only justified where waiting is already expected.
 * Signing in is the one such place, and it happens once a shift.
 */
function useHeroTimeline(scope: React.RefObject<HTMLElement>) {
  useIsoLayoutEffect(() => {
    if (!scope.current || prefersReducedMotion()) return;

    const context = gsap.context(() => {
      const timeline = gsap.timeline({ defaults: { ease: GSAP_EASE, duration: 0.65 } });

      timeline
        .from('[data-hero="mark"]', { opacity: 0, y: 8, duration: 0.45 })
        // Each line sits in its own overflow-hidden block, so it wipes up from
        // its baseline rather than sliding across the panel.
        .from('[data-hero="line"]', { yPercent: 115, stagger: 0.07 }, '-=0.2')
        .from('[data-hero="lede"]', { opacity: 0, y: 10 }, '-=0.3')

        // Establish what is on the shelf. The caption arrives with the figure it
        // labels, so no reading is ever on screen showing a zero it does not mean.
        .addLabel('establish')
        .from('[data-meter="head"]', { opacity: 0, y: 8, duration: 0.4 }, 'establish')
        .from('[data-meter="track"]', { scaleX: 0, duration: 0.5 }, 'establish')
        // The fill arrives at full: everything on the shelf, before any of it is
        // promised to anyone.
        .fromTo(
          '[data-meter="available"]',
          { width: '100%', scaleX: 0 },
          { scaleX: 1, duration: 0.5 },
          'establish+=0.15'
        )
        .from(
          '[data-meter="reading"]',
          { opacity: 0, y: 8, stagger: 0.07, duration: 0.4 },
          'establish+=0.45'
        )

        // Then the reserved span claims its share and the fill gives way to it.
        .addLabel('subtract', 'establish+=1')
        .from('[data-meter="reserved"]', { scaleX: 0, duration: 0.7 }, 'subtract')
        .to('[data-meter="available"]', { width: `${100 - RESERVED_PCT}%`, duration: 0.7 }, 'subtract');

      /**
       * Figures roll alongside the segment they belong to: the total establishes
       * itself with the track, and both readings move on the subtraction, so the
       * reserved figure never arrives before the span it counts.
       *
       * `data-count-from` lets the available reading count *down* from what is
       * on hand; `data-count-at` picks which beat it rolls on.
       */
      gsap.utils.toArray<HTMLElement>('[data-count]').forEach((el) => {
        const target = Number(el.dataset.count);
        const start = el.dataset.countFrom ? Number(el.dataset.countFrom) : 0;
        const rolling = { n: start };
        el.textContent = num(start);

        timeline.to(
          rolling,
          {
            n: target,
            duration: 0.8,
            ease: GSAP_EASE,
            onUpdate: () => {
              // Units are whole things on a shelf. Rounding is what makes it read
              // as a totaliser rolling rather than a number being interpolated.
              el.textContent = num(Math.round(rolling.n));
            },
            onComplete: () => {
              el.textContent = num(target);
            },
          },
          el.dataset.countAt === 'establish' ? 'establish' : 'subtract'
        );
      });
    }, scope);

    return () => context.revert();
  }, [scope]);
}

const CAPABILITIES = ['Multi-warehouse', 'Batch & expiry', 'RBAC'];

/**
 * The sign-in plate.
 *
 * Both halves live inside one bolted object rather than splitting the viewport
 * down the middle: the hazard tape runs along its top edge and the spec strip
 * along its bottom, both crossing the division, so the seam reads as a join. The
 * plate is centred on an unlit wall, which keeps the composition together on a
 * wide monitor instead of stranding the two halves at opposite edges.
 *
 * /login and /signup share it, so switching between them swaps only the form
 * column and the hero's opening sequence is never replayed.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const heroRef = useRef<HTMLElement>(null);
  useHeroTimeline(heroRef);

  return (
    <div className="auth-backdrop grid min-h-dvh place-items-center px-4 py-6 sm:px-6 sm:py-10">
      <div className="auth-plate flex w-full max-w-[66rem] flex-col bg-card">
        {/* The plate's top edge. The brand mark's underline, spanning the whole
            object — and the only place hi-vis amber appears on this screen. */}
        <span className="hazard-rule h-1 w-full shrink-0" aria-hidden />

        <div className="grid flex-1 lg:grid-cols-[1.04fr_1fr]">
          {/* Left: the thesis. Stock truth is the product, so the hero is the
              meter's own vocabulary — on hand, reserved, available — and then the
              meter itself. */}
          <section
            ref={heroRef}
            className="racking-grid auth-seam relative hidden flex-col bg-rail bg-gradient-to-b from-rail-top to-rail p-10 text-rail-foreground lg:flex"
          >
            <p data-hero="mark" className="text-lg font-semibold tracking-tight">
              Stockline
            </p>

            <div className="my-auto max-w-md py-10">
              <h1 className="text-[2.5rem] font-semibold leading-[1.06] tracking-[-0.03em]">
                {/* Three claim lines, three masked blocks. The break is the
                    argument: the subject, the negation, then the word that
                    matters — set in the same tone the meter uses for it. */}
                <span className="block overflow-hidden pb-[0.06em]">
                  <span data-hero="line" className="block">
                    On hand is not
                  </span>
                </span>
                <span className="block overflow-hidden pb-[0.06em]">
                  <span data-hero="line" className="block">
                    the same as
                  </span>
                </span>
                <span className="block overflow-hidden pb-[0.06em]">
                  <span data-hero="line" className="block text-rail-ok">
                    available.
                  </span>
                </span>
              </h1>

              <p data-hero="lede" className="mt-5 max-w-sm text-sm leading-relaxed text-rail-muted">
                Stockline separates what is physically on the shelf from what is already promised,
                across every warehouse. Orders reserve stock inside a transaction, so two customers
                can never buy the same last unit.
              </p>

              <SubtractionMeter />
            </div>
          </section>

          {/* Right: the work surface. */}
          <section className="flex flex-col justify-center px-6 py-8 sm:px-10 sm:py-10">
            {/* On a handset the plate has no hero half, so the mark comes here. */}
            <p className="mb-6 text-lg font-semibold tracking-tight lg:hidden">Stockline</p>

            <Suspense fallback={<div className="h-[1.875rem] border-b border-border" />}>
              <AuthTabs />
            </Suspense>

            <div className="mt-6">{children}</div>
          </section>
        </div>

        {/* The plate's bottom edge: one strip across both halves, carrying what
            is true of the whole product and the one question sign-in raises. */}
        <footer className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 border-t border-white/10 bg-rail px-6 py-3 sm:px-10">
          <p className="text-2xs uppercase tracking-eyebrow text-rail-muted">
            {CAPABILITIES.join(' · ')}
          </p>
          <p className="text-2xs text-rail-muted">
            Lost your password? An administrator can reset it.
          </p>
        </footer>
      </div>
    </div>
  );
}
