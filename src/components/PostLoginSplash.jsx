import React, { useState, useEffect, useCallback, useRef } from 'react';
import RentablesLogoAnimated from './RentablesLogoAnimated';

export const SPLASH_SHOW_KEY = 'rentables_show_login_intro';
export const SPLASH_PLAYED_KEY = 'rentables_intro_played';

function checkReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Full-screen Post-Login Brand Splash Overlay:
 *  - Phase 1 (0 - 300ms): Soft radial luminous flash
 *  - Phase 2 (250 - 1050ms): 3-arrow clockwise loop & lock sheen
 *  - Phase 3 (1050 - 1750ms): Wordmark & tagline lockup reveal
 *  - Phase 4 (1750 - 2350ms): Exit dissolve + triggers page stagger reveal 150ms prior
 *
 * Unmounts completely on completion and unlocks body scroll.
 */
export default function PostLoginSplash({
  active,
  onRevealStart,
  onComplete,
  useRasterFallback = false
}) {
  const [exiting, setExiting] = useState(false);
  const [canSkip, setCanSkip] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(checkReducedMotion);

  const revealTriggeredRef = useRef(false);
  const completedRef = useRef(false);

  const triggerRevealOnce = useCallback(() => {
    if (!revealTriggeredRef.current) {
      revealTriggeredRef.current = true;
      onRevealStart?.();
    }
  }, [onRevealStart]);

  const finishImmediately = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    triggerRevealOnce();
    document.body.style.overflow = '';
    onComplete?.();
  }, [onComplete, triggerRevealOnce]);

  const handleSkip = useCallback(() => {
    if (!canSkip || exiting || completedRef.current) return;
    setExiting(true);
    triggerRevealOnce();
    setTimeout(finishImmediately, reducedMotion ? 220 : 320);
  }, [canSkip, exiting, triggerRevealOnce, finishImmediately, reducedMotion]);

  useEffect(() => {
    if (!active) return undefined;

    revealTriggeredRef.current = false;
    completedRef.current = false;
    setExiting(false);

    const isReduced = checkReducedMotion();
    setReducedMotion(isReduced);

    // Consume one-time session flag cleanly on start
    try {
      sessionStorage.removeItem(SPLASH_SHOW_KEY);
      sessionStorage.setItem(SPLASH_PLAYED_KEY, 'true');
    } catch {
      // Ignore storage access restrictions
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const timers = [];

    if (isReduced) {
      setCanSkip(true);
      timers.push(setTimeout(triggerRevealOnce, 350));
      timers.push(setTimeout(() => setExiting(true), 420));
      timers.push(setTimeout(finishImmediately, 780));
    } else {
      // Enable click/Esc skip after 500ms
      timers.push(setTimeout(() => setCanSkip(true), 500));
      // Hold completed lockup (~300ms after 1750ms) then start page reveal 150ms before exit finishes
      timers.push(setTimeout(() => setExiting(true), 1900));
      timers.push(setTimeout(triggerRevealOnce, 2100));
      timers.push(setTimeout(finishImmediately, 2350));
    }

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        triggerRevealOnce();
        finishImmediately();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      timers.forEach((t) => clearTimeout(t));
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [active, triggerRevealOnce, finishImmediately]);

  if (!active) return null;

  const overlayClass = reducedMotion
    ? exiting
      ? 'rbl-reduced-exit'
      : 'rbl-reduced-enter'
    : exiting
    ? 'rbl-overlay-exiting pointer-events-none'
    : '';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Welcome to Rentables"
      onClick={handleSkip}
      className={`fixed inset-0 z-[9999] bg-white flex flex-col items-center justify-center overflow-hidden ${overlayClass}`}
      style={{ backgroundColor: 'var(--surface-bg, #FFFFFF)' }}
    >
      {/* Phase 1 Luminous Flash Aura (0 - 300ms) */}
      {!reducedMotion && (
        <div
          aria-hidden="true"
          className="rbl-flash-aura absolute w-[520px] h-[520px] sm:w-[760px] sm:h-[760px] rounded-full pointer-events-none"
        />
      )}

      {/* Animated Brand Lockup */}
      <div className="relative z-10 flex flex-col items-center">
        <RentablesLogoAnimated
          animated={!reducedMotion}
          useRasterFallback={useRasterFallback}
        />
      </div>

      {/* Subtle Skip Hint after 500ms */}
      <div
        className={`absolute bottom-8 text-[11px] font-semibold tracking-wider uppercase text-[#134252]/45 transition-opacity duration-300 ${
          canSkip && !exiting ? 'opacity-100' : 'opacity-0'
        }`}
      >
        Click anywhere or press Esc to skip
      </div>
    </div>
  );
}
