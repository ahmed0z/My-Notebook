import React, { useEffect, useRef, useState } from 'react';
import {
  Baseline,
  Bold,
  Check,
  ChevronDown,
  Highlighter,
  Italic,
  Redo2,
  RemoveFormatting,
  Underline,
  Undo2,
} from 'lucide-react';
import {
  BG_COLOR_OPTIONS,
  BgColorToken,
  InlineStyle,
  TEXT_COLOR_OPTIONS,
  TextSizeToken,
  resolveBgColorHex,
  resolveTextColorHex,
} from '@notebook/shared';
import { useTheme } from '../../context/ThemeContext';
import { FormattingActiveState } from './formatting/formattingContext';

export interface FormattingBarProps {
  isOpen: boolean;
  activeState: FormattingActiveState;
  onApplyStyle: (patch: Partial<InlineStyle>) => void;
  onApplyBgColor: (bg: BgColorToken) => void;
  onClearFormatting: () => void;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  className?: string;
}

const SIZE_OPTIONS: ReadonlyArray<{
  token: TextSizeToken;
  shortLabel: string;
  ariaLabel: string;
}> = [
  { token: 'sm', shortLabel: 'S', ariaLabel: 'Small text' },
  { token: 'md', shortLabel: 'M', ariaLabel: 'Normal text' },
  { token: 'lg', shortLabel: 'L', ariaLabel: 'Large text' },
];

type OpenColorMenu = 'textColor' | 'bgColor' | null;

const preventFocusSteal = (e: React.MouseEvent) => {
  e.preventDefault();
};

/** Collapsible Word-style inline formatting ribbon for note editors. */
export const FormattingBar: React.FC<FormattingBarProps> = ({
  isOpen,
  activeState,
  onApplyStyle,
  onApplyBgColor,
  onClearFormatting,
  canUndo = false,
  canRedo = false,
  onUndo,
  onRedo,
  className = '',
}) => {
  const { isDark } = useTheme();
  const [openMenu, setOpenMenu] = useState<OpenColorMenu>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) {
      setOpenMenu(null);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!openMenu) return;

    const handleDocMouseDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpenMenu(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpenMenu(null);
      }
    };

    document.addEventListener('mousedown', handleDocMouseDown);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleDocMouseDown);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [openMenu]);

  if (!isOpen) {
    return null;
  }

  const { style, mixed } = activeState;

  const isBoldActive = Boolean(style.bold && !mixed.bold);
  const isItalicActive = Boolean(style.italic && !mixed.italic);
  const isUnderlineActive = Boolean(style.underline && !mixed.underline);

  const activeSize: TextSizeToken | undefined = mixed.size ? undefined : (style.size ?? 'md');
  const activeTextColor = mixed.color ? undefined : (style.color ?? 'default');
  const useCellBg = Boolean(activeState.isCellSelected || activeState.isTableSelection);
  const activeBg = useCellBg
    ? activeState.cellBgMixed
      ? undefined
      : (activeState.cellBg ?? 'none')
    : mixed.bg
      ? undefined
      : (style.bg ?? 'none');

  const activeTextHex = resolveTextColorHex(activeTextColor, isDark);
  const activeBgHex = resolveBgColorHex(activeBg, isDark);

  const toggleClass = (pressed: boolean, isMixed?: boolean) =>
    `inline-flex items-center justify-center h-7 min-w-[28px] px-1.5 rounded-lg text-xs font-medium transition ${
      pressed
        ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 shadow-sm'
        : isMixed
          ? 'bg-stone-200/80 text-stone-800 dark:bg-stone-700/70 dark:text-stone-100'
          : 'text-stone-600 dark:text-stone-300 hover:bg-black/5 dark:hover:bg-white/10'
    }`;

  const historyBtnClass =
    'inline-flex items-center justify-center h-7 min-w-[28px] px-1.5 rounded-lg text-xs font-medium transition text-stone-600 dark:text-stone-300 hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent dark:disabled:hover:bg-transparent';

  return (
    <div
      ref={containerRef}
      data-testid="formatting-bar"
      role="toolbar"
      aria-label="Text formatting"
      onMouseDown={preventFocusSteal}
      className={`relative flex flex-wrap items-center gap-1 px-4 sm:px-6 py-1.5 border-b border-stone-200/70 dark:border-stone-800/80 bg-stone-50/80 dark:bg-stone-900/70 text-xs select-none ${className}`}
    >
      {/* Note-level Undo / Redo */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          data-testid="formatting-undo-btn"
          aria-label="Undo"
          title="Undo (Ctrl+Z)"
          disabled={!canUndo}
          onMouseDown={preventFocusSteal}
          onClick={() => onUndo?.()}
          className={historyBtnClass}
        >
          <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          data-testid="formatting-redo-btn"
          aria-label="Redo"
          title="Redo (Ctrl+Y)"
          disabled={!canRedo}
          onMouseDown={preventFocusSteal}
          onClick={() => onRedo?.()}
          className={historyBtnClass}
        >
          <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="h-4 w-px bg-stone-200 dark:bg-stone-700 mx-1" aria-hidden="true" />

      {/* Inline style toggles */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          aria-label="Bold"
          aria-pressed={mixed.bold ? 'mixed' : Boolean(style.bold)}
          title="Bold"
          onMouseDown={preventFocusSteal}
          onClick={() => onApplyStyle({ bold: !isBoldActive })}
          className={toggleClass(isBoldActive, mixed.bold)}
        >
          <Bold className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Italic"
          aria-pressed={mixed.italic ? 'mixed' : Boolean(style.italic)}
          title="Italic"
          onMouseDown={preventFocusSteal}
          onClick={() => onApplyStyle({ italic: !isItalicActive })}
          className={toggleClass(isItalicActive, mixed.italic)}
        >
          <Italic className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <button
          type="button"
          aria-label="Underline"
          aria-pressed={mixed.underline ? 'mixed' : Boolean(style.underline)}
          title="Underline"
          onMouseDown={preventFocusSteal}
          onClick={() => onApplyStyle({ underline: !isUnderlineActive })}
          className={toggleClass(isUnderlineActive, mixed.underline)}
        >
          <Underline className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>

      <div className="h-4 w-px bg-stone-200 dark:bg-stone-700 mx-1" aria-hidden="true" />

      {/* Text size buttons */}
      <div className="flex items-center gap-0.5" role="group" aria-label="Text size">
        {SIZE_OPTIONS.map((opt) => {
          const isPressed = activeSize === opt.token;
          return (
            <button
              key={opt.token}
              type="button"
              aria-label={opt.ariaLabel}
              aria-pressed={isPressed}
              title={opt.ariaLabel}
              onMouseDown={preventFocusSteal}
              onClick={() => onApplyStyle({ size: opt.token })}
              className={toggleClass(isPressed)}
            >
              <span
                className={
                  opt.token === 'sm'
                    ? 'text-[10px]'
                    : opt.token === 'lg'
                      ? 'text-[13px] font-semibold'
                      : 'text-xs'
                }
              >
                {opt.shortLabel}
              </span>
            </button>
          );
        })}
      </div>

      <div className="h-4 w-px bg-stone-200 dark:bg-stone-700 mx-1" aria-hidden="true" />

      {/* Text color picker */}
      <div className="relative">
        <button
          type="button"
          aria-label="Text color"
          aria-expanded={openMenu === 'textColor'}
          aria-haspopup="true"
          title="Text color"
          onMouseDown={preventFocusSteal}
          onClick={() => setOpenMenu((prev) => (prev === 'textColor' ? null : 'textColor'))}
          className="inline-flex items-center gap-1 h-7 px-2 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-black/5 dark:hover:bg-white/10 transition"
        >
          <span className="flex flex-col items-center justify-center">
            <Baseline className="w-3.5 h-3.5" aria-hidden="true" />
            <span
              className="w-3.5 h-0.5 rounded-full mt-px"
              style={{
                backgroundColor: activeTextHex ?? (isDark ? '#D6D3D1' : '#44403C'),
              }}
            />
          </span>
          <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
        </button>

        {openMenu === 'textColor' && (
          <div
            role="group"
            aria-label="Text color options"
            onMouseDown={preventFocusSteal}
            className="absolute left-0 top-full mt-1.5 z-50 flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 shadow-lg"
          >
            {TEXT_COLOR_OPTIONS.map((option) => {
              const swatchHex = resolveTextColorHex(option.token, isDark);
              const isSelected = activeTextColor === option.token;
              return (
                <button
                  key={option.token}
                  type="button"
                  aria-label={`Text color: ${option.label}`}
                  aria-pressed={isSelected}
                  title={option.label}
                  onMouseDown={preventFocusSteal}
                  onClick={() => {
                    onApplyStyle({ color: option.token });
                    setOpenMenu(null);
                  }}
                  className={`w-6 h-6 rounded-full flex items-center justify-center border transition ${
                    isSelected
                      ? 'ring-2 ring-stone-900 dark:ring-stone-100 ring-offset-1 ring-offset-white dark:ring-offset-stone-900 border-transparent'
                      : 'border-stone-300 dark:border-stone-600 hover:border-stone-500 dark:hover:border-stone-400'
                  }`}
                >
                  <span
                    className="text-xs font-bold leading-none"
                    style={{
                      color: swatchHex ?? (isDark ? '#E7E5E4' : '#1C1917'),
                    }}
                  >
                    A
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Background / highlight color picker */}
      <div className="relative">
        <button
          type="button"
          aria-label="Background color"
          aria-expanded={openMenu === 'bgColor'}
          aria-haspopup="true"
          title="Background color"
          onMouseDown={preventFocusSteal}
          onClick={() => setOpenMenu((prev) => (prev === 'bgColor' ? null : 'bgColor'))}
          className="inline-flex items-center gap-1 h-7 px-2 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-black/5 dark:hover:bg-white/10 transition"
        >
          <span className="flex flex-col items-center justify-center">
            <Highlighter className="w-3.5 h-3.5" aria-hidden="true" />
            <span
              className="w-3.5 h-0.5 rounded-full mt-px border border-stone-300/60 dark:border-stone-600/60"
              style={{
                backgroundColor: activeBgHex ?? 'transparent',
              }}
            />
          </span>
          <ChevronDown className="w-3 h-3 opacity-70" aria-hidden="true" />
        </button>

        {openMenu === 'bgColor' && (
          <div
            role="group"
            aria-label="Background color options"
            onMouseDown={preventFocusSteal}
            className="absolute left-0 top-full mt-1.5 z-50 flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700 shadow-lg"
          >
            {BG_COLOR_OPTIONS.map((option) => {
              const swatchHex = resolveBgColorHex(option.token, isDark);
              const isSelected = activeBg === option.token;
              return (
                <button
                  key={option.token}
                  type="button"
                  aria-label={`Background color: ${option.label}`}
                  aria-pressed={isSelected}
                  title={option.label}
                  onMouseDown={preventFocusSteal}
                  onClick={() => {
                    onApplyBgColor(option.token);
                    setOpenMenu(null);
                  }}
                  className={`w-6 h-6 rounded-full flex items-center justify-center border transition ${
                    isSelected
                      ? 'ring-2 ring-stone-900 dark:ring-stone-100 ring-offset-1 ring-offset-white dark:ring-offset-stone-900 border-transparent'
                      : 'border-stone-300 dark:border-stone-600 hover:border-stone-500 dark:hover:border-stone-400'
                  }`}
                  style={{
                    backgroundColor: swatchHex ?? (isDark ? '#1C1917' : '#FFFFFF'),
                  }}
                >
                  {isSelected ? (
                    <Check
                      className={`w-3 h-3 stroke-[2.5] ${
                        isDark ? 'text-stone-100' : 'text-stone-800'
                      }`}
                      aria-hidden="true"
                    />
                  ) : option.token === 'none' ? (
                    <span
                      className="w-4 h-px bg-stone-400 dark:bg-stone-500 rotate-45"
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="h-4 w-px bg-stone-200 dark:bg-stone-700 mx-1" aria-hidden="true" />

      {/* Clear formatting */}
      <button
        type="button"
        aria-label="Clear formatting"
        title="Clear formatting"
        onMouseDown={preventFocusSteal}
        onClick={onClearFormatting}
        className="inline-flex items-center justify-center h-7 w-7 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-black/5 dark:hover:bg-white/10 transition"
      >
        <RemoveFormatting className="w-3.5 h-3.5" aria-hidden="true" />
      </button>
    </div>
  );
};
