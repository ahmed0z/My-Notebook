import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Type,
  Heading1,
  Heading2,
  Heading3,
  CheckSquare,
  Table,
  ListTodo,
  Image as ImageIcon,
  ChevronRight,
  Copy,
  FileText,
  ChevronUp,
  ChevronDown,
  Trash2,
} from 'lucide-react';
import { NestedBlockType } from '@notebook/shared';

export interface BlockActionsMenuProps {
  onTurnInto: (targetType: NestedBlockType, targetLevel?: 'paragraph' | 'h1' | 'h2' | 'h3') => void;
  onDuplicate: () => void;
  onCopyContent: () => void;
  onDelete: () => void;
  onClose: () => void;
  allowToggle?: boolean;
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  disableMoveUp?: boolean;
  disableMoveDown?: boolean;
  testId?: string;
  anchorEl?: HTMLElement | null;
}

function calculateMenuPosition(
  anchorEl: HTMLElement,
  menuWidth = 192,
  menuHeight = 320
): { top: number; left: number } {
  const rect = anchorEl.getBoundingClientRect();
  const padding = 8;

  let left = rect.right + 4;
  if (left + menuWidth > window.innerWidth - padding) {
    left = rect.left - menuWidth - 4;
  }
  left = Math.max(padding, Math.min(left, window.innerWidth - menuWidth - padding));

  let top = rect.top;
  if (top + menuHeight > window.innerHeight - padding) {
    top = window.innerHeight - menuHeight - padding;
  }
  top = Math.max(padding, top);

  return { top, left };
}

/**
 * Shared Notion-style block options menu (Turn Into + Actions + Delete).
 */
export const BlockActionsMenu: React.FC<BlockActionsMenuProps> = ({
  onTurnInto,
  onDuplicate,
  onCopyContent,
  onDelete,
  onClose,
  allowToggle = false,
  onMoveUp,
  onMoveDown,
  disableMoveUp = false,
  disableMoveDown = false,
  testId = 'block-options-menu',
  anchorEl,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>(() =>
    anchorEl ? calculateMenuPosition(anchorEl) : { top: 8, left: 8 }
  );
  const [isPositioned, setIsPositioned] = useState<boolean>(!anchorEl);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [onClose]);

  useLayoutEffect(() => {
    if (!anchorEl) {
      setIsPositioned(true);
      return;
    }

    const updatePosition = () => {
      const menuEl = menuRef.current;
      const menuWidth = menuEl?.offsetWidth || 192;
      const menuHeight = menuEl?.offsetHeight || 320;
      const { top, left } = calculateMenuPosition(anchorEl, menuWidth, menuHeight);
      setCoords((prev) => (prev.top === top && prev.left === left ? prev : { top, left }));
      setIsPositioned(true);
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [anchorEl]);

  const itemClass =
    'w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 text-left transition';

  const menuContent = (
    <>
      <div
        className="fixed inset-0 z-40"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      />
      <div
        ref={menuRef}
        data-testid={testId}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
        style={{
          top: anchorEl ? coords.top : 8,
          left: anchorEl ? coords.left : 8,
          visibility: anchorEl && !isPositioned ? 'hidden' : 'visible',
        }}
        className="fixed z-50 w-48 max-h-[calc(100vh-16px)] overflow-y-auto bg-white dark:bg-stone-900 rounded-xl shadow-2xl border border-stone-200/90 dark:border-stone-800 p-1.5 text-xs space-y-1 animate-menu-enter"
      >
        <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
          Turn Into
        </div>
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onTurnInto('text', 'paragraph');
              onClose();
            }}
            className={itemClass}
          >
            <Type className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>Text</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onTurnInto('text', 'h1');
              onClose();
            }}
            className={itemClass}
          >
            <Heading1 className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>Heading 1</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onTurnInto('text', 'h2');
              onClose();
            }}
            className={itemClass}
          >
            <Heading2 className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>Heading 2</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onTurnInto('text', 'h3');
              onClose();
            }}
            className={itemClass}
          >
            <Heading3 className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>Heading 3</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onTurnInto('checklist');
              onClose();
            }}
            className={itemClass}
          >
            <CheckSquare className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>To-Do list</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onTurnInto('table');
              onClose();
            }}
            className={itemClass}
          >
            <Table className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>Table</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onTurnInto('task_table');
              onClose();
            }}
            className={itemClass}
          >
            <ListTodo className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>Task Table</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onTurnInto('image');
              onClose();
            }}
            className={itemClass}
          >
            <ImageIcon className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>Image</span>
          </button>
          {allowToggle && (
            <button
              type="button"
              onClick={() => {
                onTurnInto('toggle');
                onClose();
              }}
              className={itemClass}
            >
              <ChevronRight className="w-3.5 h-3.5 text-stone-500 shrink-0" />
              <span>Toggle</span>
            </button>
          )}
        </div>

        <div className="h-px bg-stone-100 dark:bg-stone-800 my-1" />

        <div className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-stone-400 dark:text-stone-500">
          Actions
        </div>
        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onDuplicate();
              onClose();
            }}
            className={itemClass}
          >
            <Copy className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>Duplicate</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onCopyContent();
              onClose();
            }}
            className={itemClass}
          >
            <FileText className="w-3.5 h-3.5 text-stone-500 shrink-0" />
            <span>Copy content</span>
          </button>
          {onMoveUp && (
            <button
              type="button"
              disabled={disableMoveUp}
              onClick={() => {
                onMoveUp();
                onClose();
              }}
              className={`${itemClass} disabled:opacity-30`}
            >
              <ChevronUp className="w-3.5 h-3.5 text-stone-500 shrink-0" />
              <span>Move up</span>
            </button>
          )}
          {onMoveDown && (
            <button
              type="button"
              disabled={disableMoveDown}
              onClick={() => {
                onMoveDown();
                onClose();
              }}
              className={`${itemClass} disabled:opacity-30`}
            >
              <ChevronDown className="w-3.5 h-3.5 text-stone-500 shrink-0" />
              <span>Move down</span>
            </button>
          )}
        </div>

        <div className="h-px bg-stone-100 dark:bg-stone-800 my-1" />

        <button
          type="button"
          onClick={() => {
            onDelete();
            onClose();
          }}
          className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-left font-medium transition"
        >
          <Trash2 className="w-3.5 h-3.5 shrink-0" />
          <span>Delete block</span>
        </button>
      </div>
    </>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(menuContent, document.body);
  }
  return menuContent;
};
