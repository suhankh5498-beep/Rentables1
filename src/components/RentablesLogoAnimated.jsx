import React from 'react';

/**
 * Scalable inline SVG of the 3-arrow Rentables circulation triangle.
 * Matches the brand palette:
 *  - Teal (#28B49E) top arrow pointing down-right
 *  - Coral (#E2664B) right/bottom-right arrow pointing left
 *  - Amber (#F4A255) bottom-left arrow pointing up-right
 *  - Navy (#134252) inner curve accent on the amber elbow
 */
export function RentablesTriangleMark({
  className = 'w-40 h-40',
  animated = true,
  isMini = false
}) {
  return (
    <svg
      viewBox="0 0 240 225"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <g className={animated && !isMini ? 'rbl-loop-wrapper' : ''}>
        {/* 1. TEAL TOP RIBBON & ARROWHEAD (pointing down-right) */}
        <g id="arrow-teal">
          {/* Outer + inner hollow ribbon forming a U-loop around top corner */}
          <path
            d="M 73 74 L 98 30 Q 120 -6 142 30 L 161 63 L 141 75 L 126 49 Q 120 39 114 49 L 87 96 Q 79 90 73 74 Z"
            stroke="var(--brand-teal, #28B49E)"
            strokeWidth={isMini ? 10 : 7.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={100}
            className={animated && !isMini ? 'rbl-stroke-teal' : ''}
          />
          {/* Solid rounded Teal arrowhead */}
          <path
            d="M 134 79 L 171 58 Q 177 55 176 62 L 169 98 Q 167 104 161 101 L 132 86 Q 128 83 134 79 Z"
            fill="var(--brand-teal, #28B49E)"
            stroke="var(--brand-teal, #28B49E)"
            strokeWidth={isMini ? 4 : 3}
            strokeLinejoin="round"
            className={animated && !isMini ? 'rbl-head-teal' : ''}
          />
        </g>

        {/* 2. CORAL BOTTOM-RIGHT RIBBON & ARROWHEAD (pointing left) */}
        <g id="arrow-coral">
          <path
            d="M 171 91 L 200 141 Q 220 176 179 176 L 140 176 L 140 153 L 170 153 Q 182 153 176 142 L 152 101 Q 161 95 171 91 Z"
            stroke="var(--brand-coral, #E2664B)"
            strokeWidth={isMini ? 10 : 7.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={100}
            className={animated && !isMini ? 'rbl-stroke-coral' : ''}
          />
          {/* Solid rounded Coral arrowhead */}
          <path
            d="M 139 144 L 139 186 Q 139 193 133 189 L 104 169 Q 99 165 104 161 L 133 140 Q 139 136 139 144 Z"
            fill="var(--brand-coral, #E2664B)"
            stroke="var(--brand-coral, #E2664B)"
            strokeWidth={isMini ? 4 : 3}
            strokeLinejoin="round"
            className={animated && !isMini ? 'rbl-head-coral' : ''}
          />
        </g>

        {/* 3. AMBER BOTTOM-LEFT RIBBON, NAVY INNER ACCENT & ARROWHEAD (pointing up-right) */}
        <g id="arrow-amber">
          <path
            d="M 110 176 L 61 176 Q 20 176 41 141 L 60 108 L 80 120 L 64 147 Q 58 156 69 156 L 118 156 Q 114 166 110 176 Z"
            stroke="var(--brand-amber, #F4A255)"
            strokeWidth={isMini ? 10 : 7.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            pathLength={100}
            className={animated && !isMini ? 'rbl-stroke-amber' : ''}
          />
          {/* Navy inner curve accent inside bottom-left bend */}
          <path
            d="M 52 140 Q 43 160 66 166"
            stroke="var(--brand-navy, #134252)"
            strokeWidth={isMini ? 9 : 7}
            strokeLinecap="round"
            pathLength={100}
            className={animated && !isMini ? 'rbl-stroke-navy-accent' : ''}
          />
          {/* Solid rounded Amber arrowhead */}
          <path
            d="M 50 105 L 87 126 Q 93 129 92 122 L 84 86 Q 82 80 76 83 L 48 98 Q 44 101 50 105 Z"
            fill="var(--brand-amber, #F4A255)"
            stroke="var(--brand-amber, #F4A255)"
            strokeWidth={isMini ? 4 : 3}
            strokeLinejoin="round"
            className={animated && !isMini ? 'rbl-head-amber' : ''}
          />
        </g>
      </g>
    </svg>
  );
}

/**
 * Full Rentables Brand Lockup:
 *  - Hero Triangular Circulation SVG (shifts upward cleanly as lockup settles)
 *  - Bold wordmark "Rent[△]bles" in #134252
 *  - Tagline "ACCESS OVER OWNERSHIP" centered underneath
 *  - Optional `useRasterFallback` prop to preserve the static PNG asset if preferred.
 */
export default function RentablesLogoAnimated({
  animated = true,
  useRasterFallback = false
}) {
  if (useRasterFallback) {
    return (
      <div className="flex flex-col items-center justify-center px-6">
        <img
          src="/assets/rentables-logo.png"
          alt="Rentables — Access Over Ownership"
          className="w-48 sm:w-56 h-auto object-contain select-none"
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center select-none px-4">
      {/* Phase 2 -> 3 Hero Icon */}
      <div className={animated ? 'rbl-icon-stage mb-2 sm:mb-3' : 'mb-2 sm:mb-3'}>
        <RentablesTriangleMark
          animated={animated}
          className="w-32 h-32 sm:w-44 sm:h-44 md:w-48 md:h-48"
        />
      </div>

      {/* Phase 3 Wordmark: Rent[△]bles */}
      <div
        className="flex items-center justify-center font-heading font-extrabold tracking-tight leading-none text-[#134252]"
        style={{ fontSize: 'clamp(2.25rem, 6vw, 3.75rem)' }}
      >
        <span className="overflow-hidden inline-flex items-center">
          <span className={animated ? 'rbl-word-left inline-block' : 'inline-block'}>
            Rent
          </span>
        </span>

        <span
          className={`inline-flex items-center justify-center mx-[0.04em] translate-y-[0.04em] ${
            animated ? 'rbl-mini-a' : ''
          }`}
        >
          <RentablesTriangleMark
            animated={false}
            isMini={true}
            className="w-[0.78em] h-[0.78em]"
          />
        </span>

        <span className="overflow-hidden inline-flex items-center">
          <span className={animated ? 'rbl-word-right inline-block' : 'inline-block'}>
            bles
          </span>
        </span>
      </div>

      {/* Phase 3 Tagline */}
      <p
        className={`mt-2 sm:mt-2.5 font-heading font-bold uppercase text-[#134252] text-center ${
          animated ? 'rbl-tagline' : ''
        }`}
        style={{
          fontSize: 'clamp(0.65rem, 1.5vw, 0.875rem)',
          letterSpacing: '0.18em'
        }}
      >
        ACCESS OVER OWNERSHIP
      </p>
    </div>
  );
}
