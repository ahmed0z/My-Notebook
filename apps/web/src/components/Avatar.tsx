import React, { useId } from 'react';

export interface GeometricAvatarPreset {
  id: string;
  value: string;
  label: string;
}

export const GEOMETRIC_AVATAR_PRESETS: GeometricAvatarPreset[] = [
  { id: 'orb', value: 'shape:orb', label: 'Orb' },
  { id: 'prism', value: 'shape:prism', label: 'Prism' },
  { id: 'wave', value: 'shape:wave', label: 'Wave' },
  { id: 'hex', value: 'shape:hex', label: 'Hex' },
  { id: 'arch', value: 'shape:arch', label: 'Arch' },
  { id: 'grid', value: 'shape:grid', label: 'Grid' },
  { id: 'ring', value: 'shape:ring', label: 'Ring' },
  { id: 'kite', value: 'shape:kite', label: 'Kite' },
  { id: 'aurora', value: 'shape:aurora', label: 'Aurora' },
  { id: 'cube', value: 'shape:cube', label: 'Cube' },
  { id: 'bloom', value: 'shape:bloom', label: 'Bloom' },
  { id: 'crest', value: 'shape:crest', label: 'Crest' },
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
  const accentId = `${uid}-${shapeId}-accent`;

  switch (shapeId) {
    case 'orb':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#6366F1" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
            <radialGradient id={accentId} cx="35%" cy="30%" r="60%">
              <stop offset="0%" stopColor="#E0F2FE" stopOpacity="0.95" />
              <stop offset="100%" stopColor="#38BDF8" stopOpacity="0.1" />
            </radialGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <circle cx="20" cy="20" r="11" fill={`url(#${accentId})`} />
          <circle cx="25" cy="24" r="5" fill="#FFFFFF" fillOpacity="0.28" />
        </>
      );
    case 'prism':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F59E0B" />
              <stop offset="100%" stopColor="#EF4444" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <polygon points="20,6 34,31 6,31" fill="#FEF3C7" fillOpacity="0.9" />
          <polygon points="20,6 34,31 20,31" fill="#FDE68A" fillOpacity="0.55" />
        </>
      );
    case 'wave':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0F766E" />
              <stop offset="100%" stopColor="#2DD4BF" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <path d="M0 24C8 17 14 29 22 22C29 16 34 25 40 20V40H0V24Z" fill="#CCFBF1" fillOpacity="0.7" />
          <path d="M0 30C9 24 16 34 25 28C32 24 36 30 40 27V40H0V30Z" fill="#FFFFFF" fillOpacity="0.45" />
        </>
      );
    case 'hex':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <polygon points="20,7 31,13.5 31,26.5 20,33 9,26.5 9,13.5" fill="#EDE9FE" fillOpacity="0.9" />
          <polygon points="20,13 26,16.5 26,23.5 20,27 14,23.5 14,16.5" fill="#6366F1" fillOpacity="0.8" />
        </>
      );
    case 'arch':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#D97706" />
              <stop offset="100%" stopColor="#92400E" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <path d="M10 35V20C10 14.477 14.477 10 20 10C25.523 10 30 14.477 30 20V35H24V20C24 17.791 22.209 16 20 16C17.791 16 16 17.791 16 20V35H10Z" fill="#FEF3C7" />
          <circle cx="20" cy="24" r="3" fill="#FDE68A" />
        </>
      );
    case 'grid':
      return (
        <>
          <rect width="40" height="40" fill="#1E293B" />
          <rect x="6" y="6" width="12" height="12" rx="3" fill="#38BDF8" />
          <rect x="22" y="6" width="12" height="12" rx="3" fill="#818CF8" />
          <rect x="6" y="22" width="12" height="12" rx="3" fill="#34D399" />
          <rect x="22" y="22" width="12" height="12" rx="3" fill="#FBBF24" />
        </>
      );
    case 'ring':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#EC4899" />
              <stop offset="100%" stopColor="#F43F5E" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <circle cx="20" cy="20" r="11" stroke="#FCE7F3" strokeWidth="4.5" fill="none" />
          <circle cx="20" cy="20" r="4" fill="#FFFFFF" />
        </>
      );
    case 'kite':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#10B981" />
              <stop offset="100%" stopColor="#0284C7" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <polygon points="20,6 33,20 20,34 7,20" fill="#ECFDF5" fillOpacity="0.92" />
          <polygon points="20,6 33,20 20,20" fill="#A7F3D0" />
        </>
      );
    case 'aurora':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="40" x2="40" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#312E81" />
              <stop offset="50%" stopColor="#7C3AED" />
              <stop offset="100%" stopColor="#10B981" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <path d="M-2 26C8 14 18 28 28 14C33 8 38 11 42 14V40H-2V26Z" fill="#6EE7B7" fillOpacity="0.45" />
          <circle cx="29" cy="11" r="3" fill="#FDE68A" />
        </>
      );
    case 'cube':
      return (
        <>
          <rect width="40" height="40" fill="#292524" />
          <polygon points="20,7 32,14 20,21 8,14" fill="#FBBF24" />
          <polygon points="8,14 20,21 20,34 8,27" fill="#D97706" />
          <polygon points="32,14 20,21 20,34 32,27" fill="#F59E0B" />
        </>
      );
    case 'bloom':
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#FB7185" />
              <stop offset="100%" stopColor="#C084FC" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <circle cx="20" cy="13" r="6" fill="#FFF1F2" fillOpacity="0.85" />
          <circle cx="27" cy="20" r="6" fill="#FFF1F2" fillOpacity="0.75" />
          <circle cx="20" cy="27" r="6" fill="#FFF1F2" fillOpacity="0.85" />
          <circle cx="13" cy="20" r="6" fill="#FFF1F2" fillOpacity="0.75" />
          <circle cx="20" cy="20" r="4" fill="#FDE047" />
        </>
      );
    case 'crest':
    default:
      return (
        <>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#0EA5E9" />
              <stop offset="100%" stopColor="#1D4ED8" />
            </linearGradient>
          </defs>
          <rect width="40" height="40" fill={`url(#${gradId})`} />
          <path d="M9 11H31V21C31 27.5 25.5 32 20 34C14.5 32 9 27.5 9 21V11Z" fill="#EFF6FF" fillOpacity="0.9" />
          <path d="M20 14L25 22H15L20 14Z" fill="#2563EB" />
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
        className={`inline-flex items-center justify-center rounded-full overflow-hidden shrink-0 ring-2 ring-[#ECE8FF] dark:ring-stone-700 ${sizeClass} ${className}`.trim()}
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
        className={`rounded-full object-cover ring-2 ring-[#ECE8FF] dark:ring-stone-700 shadow-sm shrink-0 ${sizeClass} ${className}`.trim()}
      />
    );
  }

  const initial = (username?.trim().charAt(0) || 'U').toUpperCase();
  return (
    <span
      className={`inline-flex items-center justify-center rounded-full bg-[#ECE8FF] dark:bg-stone-700 text-[#1B1740] dark:text-stone-300 ring-2 ring-[#ECE8FF] dark:ring-stone-700 font-bold uppercase shrink-0 ${sizeClass} ${className}`.trim()}
    >
      {initial}
    </span>
  );
};
