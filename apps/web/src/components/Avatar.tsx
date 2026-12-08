import React, { useId } from 'react';

export interface GeometricAvatarPreset {
  id: string;
  value: string;
  label: string;
}

export const GEOMETRIC_AVATAR_PRESETS: GeometricAvatarPreset[] = [
  { id: 'person', value: 'shape:person', label: 'Person' },
  { id: 'cat', value: 'shape:cat', label: 'Cat' },
  { id: 'fox', value: 'shape:fox', label: 'Fox' },
  { id: 'apple', value: 'shape:apple', label: 'Apple' },
  { id: 'lemon', value: 'shape:lemon', label: 'Lemon' },
];

const SHAPE_IDS = new Set(GEOMETRIC_AVATAR_PRESETS.map((preset) => preset.id));

export type AvatarSize = 'sm' | 'md' | 'lg';

export interface AvatarProps {
  avatarUrl?: string | null;
  username?: string | null;
  size?: AvatarSize;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: 'w-5 h-5 text-xs',
  md: 'w-8 h-8 text-sm',
  lg: 'w-14 h-14 text-xl',
};

function isImageUrl(value: string): boolean {
  return (
    value.startsWith('http') ||
    value.startsWith('/') ||
    value.startsWith('data:')
  );
}

function getShapeId(value: string): string | null {
  if (!value.startsWith('shape:')) return null;
  const id = value.slice('shape:'.length);
  return SHAPE_IDS.has(id) ? id : null;
}

function renderShapeContent(shapeId: string, uid: string): React.ReactNode {
  const gradId = `${uid}-${shapeId}-grad`;

  switch (shapeId) {
    case 'person':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#6366F1" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <circle cx="20" cy="14.5" r="6" fill="#EFF6FF" />
          <path d="M9 36C9 28.82 13.925 23.5 20 23.5C26.075 23.5 31 28.82 31 36" fill="#DBEAFE" />
        </>
      );
    case 'cat':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#F472B6" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <polygon points="10,19 12,9 18,14" fill="#FFF1F2" />
          <polygon points="30,19 28,9 22,14" fill="#FFF1F2" />
          <ellipse cx="20" cy="22.5" rx="10.5" ry="9" fill="#FFF1F2" />
          <circle cx="16.2" cy="21" r="1.4" fill="#1F2937" />
          <circle cx="23.8" cy="21" r="1.4" fill="#1F2937" />
          <polygon points="20,24.8 18.4,23 21.6,23" fill="#FB7185" />
          <path d="M17.5 26.2C18.4 27.2 19.6 27.2 20 26.2C20.4 27.2 21.6 27.2 22.5 26.2" stroke="#1F2937" strokeWidth="1.2" strokeLinecap="round" fill="none" />
        </>
      );
    case 'fox':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#1E293B" />
              <stop offset="100%" stopColor="#0F766E" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <polygon points="10,20 11,9 18,15" fill="#F97316" />
          <polygon points="30,20 29,9 22,15" fill="#F97316" />
          <path d="M10 20L20 32L30 20L25 14H15L10 20Z" fill="#FB923C" />
          <path d="M10 20L20 32L17 22L10 20Z" fill="#FFF7ED" />
          <path d="M30 20L20 32L23 22L30 20Z" fill="#FFF7ED" />
          <circle cx="16.5" cy="20.5" r="1.3" fill="#1C1917" />
          <circle cx="23.5" cy="20.5" r="1.3" fill="#1C1917" />
          <circle cx="20" cy="30" r="1.8" fill="#1C1917" />
        </>
      );
    case 'apple':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#0D9488" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <path d="M20 12.5C20 9.5 22 7.5 24.5 7" stroke="#FEF3C7" strokeWidth="1.8" strokeLinecap="round" fill="none" />
          <path d="M20.5 11C22.5 8 26.5 8 27.5 10.5C25 12 22 12 20.5 11Z" fill="#A7F3D0" />
          <path d="M20 14.5C17.2 12.5 11.5 13.5 11.5 20.5C11.5 27.5 16 32.5 19.2 32.5C19.8 32.5 20 32.1 20 32.1C20 32.1 20.2 32.5 20.8 32.5C24 32.5 28.5 27.5 28.5 20.5C28.5 13.5 22.8 12.5 20 14.5Z" fill="#EF4444" />
          <path d="M15 17.5C14.2 19 14.2 21.5 14.8 23" stroke="#FCA5A5" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </>
      );
    case 'lemon':
    default:
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#4F46E5" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <path d="M24 12C26.5 8.5 30 9 30.5 11.5C28.5 13 25.5 13 24 12Z" fill="#6EE7B7" />
          <path d="M11 26C9.5 23.5 11.5 17 16.5 13.5C21.5 10 27.5 10.5 29.5 13.5C31.5 16.5 28.5 23 23.5 26.5C18.5 30 12.5 28.5 11 26Z" fill="#FDE047" />
          <path d="M15.5 17.5C17 16 19 15 21 14.8" stroke="#FEF9C3" strokeWidth="1.6" strokeLinecap="round" fill="none" />
        </>
      );
  }
}

/**
 * Renders a user avatar from a geometric shape preset (`shape:<id>`),
 * an image URL/path, or a fallback uppercase initial.
 */
export const Avatar: React.FC<AvatarProps> = ({
  avatarUrl,
  username,
  size = 'md',
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const trimmedAvatar = avatarUrl?.trim() || '';
  const shapeId = trimmedAvatar ? getShapeId(trimmedAvatar) : null;
  const sizeClass = SIZE_CLASSES[size];

  if (shapeId) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 ${sizeClass} ${className}`.trim()}
      >
        <svg
          data-testid={`avatar-shape-${shapeId}`}
          viewBox="0 0 40 40"
          className="w-full h-full block"
          role="img"
          aria-label={username ? `${username} avatar` : `${shapeId} avatar`}
        >
          {renderShapeContent(shapeId, uid)}
        </svg>
      </span>
    );
  }

  if (trimmedAvatar && isImageUrl(trimmedAvatar)) {
    return (
      <img
        src={trimmedAvatar}
        alt={username || 'Avatar'}
        className={`rounded-full object-cover border border-stone-300 dark:border-stone-600 shadow-sm shrink-0 ${sizeClass} ${className}`.trim()}
      />
    );
  }

  const initial = (username?.trim().charAt(0) || 'U').toUpperCase();
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-stone-200 dark:bg-stone-700 text-stone-700 dark:text-stone-300 font-bold uppercase shrink-0 ${sizeClass} ${className}`.trim()}
    >
      {initial}
    </span>
  );
};
