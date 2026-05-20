/**
 * NumberLine Widget
 *
 * Interactive number line for visualizing inequalities, sequences, etc.
 */

'use client';

import React, { useState } from 'react';
import { registerWidget, NumberLineProps } from './registry';

function NumberLineComponent({
  min,
  max,
  step = 1,
  markedPoints = [],
  onPointPlace,
  locked = false,
}: NumberLineProps) {
  const [placedPoint, setPlacedPoint] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  // Generate tick marks
  const ticks: number[] = [];
  for (let v = min; v <= max; v += step) {
    ticks.push(v);
  }

  const handleCanvasClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (locked || placedPoint !== null) return;

    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = x / rect.width;
    const range = max - min;
    const value = Math.round(min + percentage * range);

    if (value >= min && value <= max) {
      setPlacedPoint(value);
      onPointPlace?.(value);
    }
  };

  const getPositionForValue = (value: number): number => {
    return ((value - min) / (max - min)) * 100;
  };

  return (
    <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
      <p className="text-xs text-slate-500 mb-4 text-center">
        แตะหรือคลิกบนเส้นเพื่อวางจุด
      </p>

      <div
        className={`
          relative h-20 bg-gradient-to-b from-slate-50 to-white
          border-t-2 border-b-2 border-slate-300
          ${!locked && placedPoint === null ? 'cursor-crosshair' : ''}
        `}
        onClick={handleCanvasClick}
        role="slider"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={placedPoint ?? undefined}
        tabIndex={0}
      >
        {/* Tick marks */}
        {ticks.map((tick) => (
          <div
            key={tick}
            className="absolute top-0 flex flex-col items-center"
            style={{ left: `${getPositionForValue(tick)}%` }}
          >
            <div className="w-0.5 h-3 bg-slate-400" />
            <span className="text-[10px] text-slate-500 mt-1 font-mono">
              {tick}
            </span>
          </div>
        ))}

        {/* Marked points (from props) */}
        {markedPoints.map((point) => (
          <div
            key={point.value}
            className="absolute top-1/2 -translate-y-1/2 w-3 h-3 bg-blue-500 rounded-full shadow-sm"
            style={{ left: `${getPositionForValue(point.value)}%` }}
            title={point.label}
          />
        ))}

        {/* User-placed point */}
        {placedPoint !== null && (
          <div
            className="absolute top-1/2 -translate-y-1/2 w-4 h-4 bg-amber-500 rounded-full shadow-md border-2 border-white animate-pulse"
            style={{ left: `${getPositionForValue(placedPoint)}%` }}
          >
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-bold text-amber-600 whitespace-nowrap">
              {placedPoint}
            </span>
          </div>
        )}

        {/* Arrow at end */}
        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-0 h-0 border-t-8 border-transparent border-b-8 border-r-0 border-slate-300" />
      </div>

      {placedPoint !== null && !locked && (
        <button
          className="mt-3 text-xs text-slate-500 hover:text-amber-600 transition-colors"
          onClick={() => setPlacedPoint(null)}
        >
          ลบจุด
        </button>
      )}
    </div>
  );
}

registerWidget(
  'NumberLine',
  NumberLineComponent as React.ComponentType<Record<string, unknown>>,
  ['1.0']
);

export { NumberLineComponent };
export default NumberLineComponent;