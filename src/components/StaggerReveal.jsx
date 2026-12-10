import React from 'react';
import { useRentables } from '../context/RentablesContext';

/**
 * StaggerReveal groups content regions that cascade in when the Post-Login Splash clears.
 * During normal page browsing without an active intro sequence, children stay visible immediately.
 */
export function StaggerReveal({ children, className = '' }) {
  return <div className={className}>{children}</div>;
}

/**
 * StaggerItem animates an element cleanly in the post-login cascade:
 *  - slot="header": Navbar slides down (0ms delay)
 *  - slot="hero": Hero / Search / Welcome rises (+80ms delay)
 *  - slot="grid": Content cards / sections cascade (+160ms + index * 60ms)
 */
export function StaggerItem({
  slot = 'grid',
  index = 0,
  children,
  className = '',
  style = {}
}) {
  const { revealEpoch, splashActive, revealReady } = useRentables();

  const shouldAnimate = revealEpoch > 0 && revealReady;
  const shouldHideBeforeReveal = splashActive && !revealReady;

  let slotClass = '';
  let delayMs = 0;

  if (shouldAnimate) {
    if (slot === 'header') {
      slotClass = 'rbl-stagger-header';
      delayMs = 0;
    } else if (slot === 'hero') {
      slotClass = 'rbl-stagger-hero';
      delayMs = 80;
    } else {
      slotClass = 'rbl-stagger-grid';
      delayMs = 160 + Math.min(index, 12) * 60;
    }
  }

  return (
    <div
      key={shouldAnimate ? `${slot}-${revealEpoch}` : `${slot}-idle`}
      className={`${slotClass} ${shouldHideBeforeReveal ? 'opacity-0' : ''} ${className}`}
      style={{
        ...style,
        animationDelay: shouldAnimate ? `${delayMs}ms` : undefined
      }}
    >
      {children}
    </div>
  );
}
