import React, { useMemo } from 'react';
import { generateQrMatrix } from '../lib/qrGenerator';

export default function QrCodeSvg({ value, size = 188, fgColor = '#134252', bgColor = '#FFFFFF' }) {
  const matrix = useMemo(() => generateQrMatrix(value || 'upi://pay'), [value]);
  const count = matrix.length;
  const quiet = 2;
  const total = count + quiet * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${total} ${total}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="Scan & Pay UPI QR Code"
      className="rounded-xl border border-slate-200 bg-white shadow-xs"
    >
      <rect x="0" y="0" width={total} height={total} fill={bgColor} />
      {matrix.map((row, r) =>
        row.map((on, c) =>
          on ? (
            <rect
              key={`${r}-${c}`}
              x={c + quiet}
              y={r + quiet}
              width="1"
              height="1"
              fill={fgColor}
            />
          ) : null
        )
      )}
    </svg>
  );
}
