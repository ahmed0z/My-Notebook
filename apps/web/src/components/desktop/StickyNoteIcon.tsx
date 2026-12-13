import React from 'react';

export interface StickyNoteIconProps {
  color?: string | null;
  title: string;
  className?: string;
}

/**
 * Crisp SVG paper-with-folded-corner icon tinted with the note's color.
 */
export const StickyNoteIcon: React.FC<StickyNoteIconProps> = ({
  color,
  title,
  className = 'w-6 h-6',
}) => {
  const fillColor = color && color !== 'default' ? color : '#fef9c3';

  return (
    <svg
      data-testid="sticky-note-icon"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <title>{title}</title>
      {/* Main paper body with top-right corner clipped */}
      <path
        data-testid="sticky-note-body"
        d="M5 3C3.89543 3 3 3.89543 3 5V19C3 20.1046 3.89543 21 5 21H19C20.1046 21 21 20.1046 21 19V8.5L15.5 3H5Z"
        fill={fillColor}
        stroke="rgba(0,0,0,0.22)"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      {/* Folded corner flap */}
      <path
        d="M15.5 3V7.5C15.5 8.05228 15.9477 8.5 16.5 8.5H21L15.5 3Z"
        fill="rgba(0,0,0,0.12)"
        stroke="rgba(0,0,0,0.2)"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Subtle ruled lines */}
      <path
        d="M7 11.5H15M7 15H13"
        stroke="rgba(0,0,0,0.28)"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
};
