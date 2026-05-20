/**
 * MultipleChoiceVisual Widget
 *
 * Interactive multiple choice widget with visual feedback.
 */

'use client';

import React, { useState } from 'react';
import { CheckCircle2, XCircle, HelpCircle } from 'lucide-react';
import { registerWidget, MultipleChoiceVisualProps } from './registry';

function MultipleChoiceVisualComponent({
  question,
  choices,
  showExplanation = false,
  correctIndex,
  onSelect,
}: MultipleChoiceVisualProps) {
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);

  const handleSelect = (index: number) => {
    if (isAnswered) return;
    setSelectedIndex(index);
    setIsAnswered(true);
    onSelect?.(index);
  };

  const getChoiceStyle = (index: number) => {
    const isSelected = selectedIndex === index;

    if (!isAnswered) {
      return isSelected
        ? 'border-amber-400 bg-amber-50 text-amber-800'
        : 'border-slate-200 bg-white text-slate-700 hover:border-amber-300 hover:bg-amber-50';
    }

    // After answering
    const isCorrect = correctIndex !== undefined && index === correctIndex;
    const isWrong = isSelected && !isCorrect;

    if (isCorrect) {
      return 'border-green-400 bg-green-50 text-green-800';
    }
    if (isWrong) {
      return 'border-red-300 bg-red-50 text-red-700';
    }
    return 'border-slate-200 bg-slate-50 text-slate-400';
  };

  const getIcon = (index: number) => {
    if (!isAnswered) return null;

    const isCorrect = correctIndex !== undefined && index === correctIndex;
    const isWrong = isSelected && !isCorrect;

    if (isCorrect) {
      return <CheckCircle2 size={18} className="text-green-500 shrink-0" />;
    }
    if (isWrong) {
      return <XCircle size={18} className="text-red-400 shrink-0" />;
    }
    return null;
  };

  const letters = ['ก', 'ข', 'ค', 'ง', 'จ', 'ฉ', 'ช', 'ซ'];

  return (
    <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
      <p className="text-sm font-medium text-slate-800 mb-4">{question}</p>

      <div className="space-y-2">
        {choices.map((choice, index) => {
          const isSelected = selectedIndex === index;

          return (
            <button
              key={index}
              onClick={() => handleSelect(index)}
              disabled={isAnswered}
              className={`
                w-full flex items-center gap-3 p-3 rounded-xl border text-left
                transition-all font-medium text-sm
                ${getChoiceStyle(index)}
                ${isAnswered ? 'cursor-default' : 'cursor-pointer'}
              `}
            >
              <span
                className={`
                  w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                  ${
                    isSelected && !isAnswered
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }
                  ${
                    isAnswered && correctIndex === index
                      ? 'bg-green-500 text-white'
                      : ''
                  }
                  ${isAnswered && isSelected && correctIndex !== index ? 'bg-red-400 text-white' : ''}
                `}
              >
                {letters[index] ?? index + 1}
              </span>

              <span className="flex-1">{choice}</span>

              {getIcon(index)}
            </button>
          );
        })}
      </div>

      {isAnswered && !showExplanation && (
        <div className="mt-3 text-xs text-slate-500 flex items-center gap-1">
          <HelpCircle size={12} />
          <span>คลิกเพื่อดูเฉลย</span>
        </div>
      )}
    </div>
  );
}

registerWidget(
  'MultipleChoiceVisual',
  MultipleChoiceVisualComponent as React.ComponentType<Record<string, unknown>>,
  ['1.0']
);

export { MultipleChoiceVisualComponent };
export default MultipleChoiceVisualComponent;