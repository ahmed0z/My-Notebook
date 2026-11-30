import React from 'react';

export interface DropIndicatorLineProps {
  testId?: string;
  className?: string;
  position?: 'inline' | 'top' | 'bottom';
}

/**
 * Notion-style horizontal drop indicator line with a left end-cap dot.
 */
export const DropIndicatorLine: React.FC<DropIndicatorLineProps> = ({
  testId = 'drag-indicator-line',
  className = '',
  position = 'inline',
}) => {
  const positionClass =
    position === 'top'
      ? 'absolute inset-x-0 -top-1.5 z-20'
      : position === 'bottom'
        ? 'absolute inset-x-0 -bottom-1.5 z-20'
        : 'relative';

  return (
    <div
      data-testid={testId}
      className={`${positionClass} h-0 pointer-events-none ${className}`}
    >
      <div className="absolute inset-x-0 -top-[1px] h-0.5 bg-blue-500 rounded-full shadow-[0_0_6px_rgba(59,130,246,0.45)]">
        <span className="w-2 h-2 rounded-full bg-blue-500 absolute -left-1 -top-[3px]" />
      </div>
    </div>
  );
};
