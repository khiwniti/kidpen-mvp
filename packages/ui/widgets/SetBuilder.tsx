/**
 * SetBuilder Widget
 *
 * Interactive widget for selecting elements to build a set.
 * Ported from prototype with schema validation.
 */

'use client';

import React, { useState } from 'react';
import { Target, Sparkles } from 'lucide-react';
import { registerWidget, SetBuilderProps } from './registry';

function SetBuilderComponent({
  options,
  locked = false,
  onComplete,
}: SetBuilderProps) {
  const [selected, setSelected] = useState<number[]>([]);
  const [submitted, setSubmitted] = useState(false);

  const toggle = (num: number) => {
    if (submitted || locked) return;
    setSelected((prev) =>
      prev.includes(num) ? prev.filter((n) => n !== num) : [...prev, num].sort()
    );
  };

  const handleSubmit = () => {
    setSubmitted(true);
    onComplete?.(selected);
  };

  const displaySet = selected.length > 0 ? `{ ${selected.join(', ')} }` : '{ }';

  return (
    <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl shadow-sm">
      <div className="flex items-center gap-2 mb-3">
        <Target size={16} className="text-amber-500" />
        <span className="text-sm font-bold text-slate-800">
          เครื่องมือสร้างเซต (Set Builder)
        </span>
      </div>

      <p className="text-xs text-slate-600 mb-3">
        คลิกเลือกตัวเลขเพื่อนำเข้าไปใส่ในเซต:{' '}
        <strong className="font-mono text-sm text-slate-800 ml-1">
          {displaySet}
        </strong>
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        {options.map((num) => {
          const isSelected = selected.includes(num);
          const isDisabled = submitted || locked;

          return (
            <button
              key={num}
              onClick={() => toggle(num)}
              disabled={isDisabled}
              className={`
                w-10 h-10 rounded-lg flex items-center justify-center
                font-mono font-bold text-lg transition-all
                ${
                  isSelected
                    ? 'bg-amber-500 text-white shadow-inner scale-95'
                    : 'bg-white text-slate-800 border border-slate-200 hover:border-amber-400 hover:text-amber-600 shadow-sm'
                }
                ${
                  isDisabled
                    ? 'opacity-50 cursor-not-allowed hover:border-slate-200 hover:text-slate-800'
                    : ''
                }
              `}
              aria-pressed={isSelected}
              aria-disabled={isDisabled}
            >
              {num}
            </button>
          );
        })}
      </div>

      {!submitted && !locked ? (
        <button
          onClick={handleSubmit}
          disabled={selected.length === 0}
          className="px-4 py-2 bg-amber-500 text-white rounded-lg text-sm font-bold shadow-sm hover:bg-amber-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          ยืนยันคำตอบ
        </button>
      ) : (
        <div className="flex items-center gap-1 text-xs font-bold text-green-600">
          <Sparkles size={14} />
          <span>ส่งคำตอบแล้ว!</span>
        </div>
      )}
    </div>
  );
}

// Register with schema versions (oldest first for backward compat)
registerWidget('SetBuilder', SetBuilderComponent as React.ComponentType<Record<string, unknown>>, ['1.0', '1.1']);

export { SetBuilderComponent };
export default SetBuilderComponent;