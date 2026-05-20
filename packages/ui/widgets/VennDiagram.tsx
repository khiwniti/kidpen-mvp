/**
 * VennDiagram Widget
 *
 * Interactive Venn diagram for set theory visualization.
 */

'use client';

import React, { useState } from 'react';
import { Circle, HelpCircle } from 'lucide-react';
import { registerWidget, VennDiagramProps } from './registry';

function VennDiagramComponent({
  circleCount = 2,
  labels = circleCount === 2 ? ['A', 'B'] : ['A', 'B', 'C'],
  elements,
  interactive = true,
  onElementPlace,
}: VennDiagramProps) {
  const [placedElements, setPlacedElements] = useState<Set<string>>(new Set());
  const [hoverRegion, setHoverRegion] = useState<string | null>(null);

  const handleElementClick = (elementId: string) => {
    if (!interactive) return;
    if (placedElements.has(elementId)) {
      setPlacedElements((prev) => {
        const next = new Set(prev);
        next.delete(elementId);
        return next;
      });
    } else {
      const element = elements.find((e) => e.id === elementId);
      if (element) {
        setPlacedElements((prev) => new Set(prev).add(elementId));
        onElementPlace?.(elementId, element.region);
      }
    }
  };

  // For 2 circles: positions
  const circleAStyle =
    circleCount === 2
      ? 'left-[15%] top-[20%] w-[45%] h-[70%]'
      : 'left-[25%] top-[15%] w-[35%] h-[55%]';

  const circleBStyle =
    circleCount === 2
      ? 'left-[40%] top-[20%] w-[45%] h-[70%]'
      : 'left-[60%] top-[15%] w-[35%] h-[55%]';

  const circleCStyle =
    circleCount === 3 ? 'left-[42.5%] top-[45%] w-[35%] h-[55%]' : '';

  const getElementStyle = (element: VennDiagramProps['elements'][0]) => {
    const baseStyle =
      'flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs font-medium cursor-pointer transition-all ';

    if (circleCount === 2) {
      const regionStyles: Record<string, string> = {
        left: 'bg-blue-100 text-blue-800 border border-blue-300',
        right: 'bg-pink-100 text-pink-800 border border-pink-300',
        both: 'bg-purple-100 text-purple-800 border border-purple-300',
        neither: 'bg-slate-100 text-slate-600 border border-slate-300',
      };
      return baseStyle + (regionStyles[element.region] ?? regionStyles.neither);
    } else {
      const regionStyles: Record<string, string> = {
        a: 'bg-blue-100 text-blue-800 border border-blue-300',
        b: 'bg-pink-100 text-pink-800 border border-pink-300',
        c: 'bg-green-100 text-green-800 border border-green-300',
        ab: 'bg-purple-100 text-purple-800 border border-purple-300',
        ac: 'bg-cyan-100 text-cyan-800 border border-cyan-300',
        bc: 'bg-orange-100 text-orange-800 border border-orange-300',
        abc: 'bg-amber-100 text-amber-800 border border-amber-300',
        none: 'bg-slate-100 text-slate-600 border border-slate-300',
      };
      return baseStyle + (regionStyles[element.region] ?? regionStyles.none);
    }
  };

  return (
    <div className="p-4 bg-white border border-slate-200 rounded-xl shadow-sm">
      <div className="flex items-center gap-6">
        {/* Diagram */}
        <div className="relative w-48 h-40 shrink-0">
          {/* Circle A */}
          <div
            className={`absolute ${circleAStyle} rounded-full border-2 border-blue-400 bg-blue-200/30`}
          >
            <span className="absolute top-2 left-4 text-xs font-bold text-blue-600">
              {labels[0]}
            </span>
          </div>

          {/* Circle B */}
          <div
            className={`absolute ${circleBStyle} rounded-full border-2 border-pink-400 bg-pink-200/30`}
          >
            <span className="absolute top-2 right-4 text-xs font-bold text-pink-600">
              {labels[1]}
            </span>
          </div>

          {/* Circle C (if 3 circles) */}
          {circleCount === 3 && (
            <div
              className={`absolute ${circleCStyle} rounded-full border-2 border-green-400 bg-green-200/30`}
            >
              <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-xs font-bold text-green-600">
                {labels[2]}
              </span>
            </div>
          )}
        </div>

        {/* Element list */}
        <div className="flex-1">
          <p className="text-xs text-slate-500 mb-2">เลือกสมาชิก:</p>
          <div className="flex flex-wrap gap-2">
            {elements.map((element) => (
              <button
                key={element.id}
                onClick={() => handleElementClick(element.id)}
                disabled={!interactive}
                className={`
                  ${getElementStyle(element)}
                  ${placedElements.has(element.id) ? 'ring-2 ring-amber-400' : ''}
                  ${interactive ? 'hover:opacity-80' : 'cursor-default'}
                `}
              >
                <Circle
                  size={10}
                  fill={
                    placedElements.has(element.id)
                      ? 'currentColor'
                      : 'none'
                  }
                />
                <span>{element.label}</span>
              </button>
            ))}
          </div>

          {!interactive && (
            <p className="text-xs text-slate-400 mt-2 flex items-center gap-1">
              <HelpCircle size={12} />
              <span>ไม่สามารถแก้ไขได้</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

registerWidget(
  'VennDiagram',
  VennDiagramComponent as React.ComponentType<Record<string, unknown>>,
  ['1.0']
);

export { VennDiagramComponent };
export default VennDiagramComponent;