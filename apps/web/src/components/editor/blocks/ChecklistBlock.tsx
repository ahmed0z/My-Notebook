import React, { useState, useRef, useEffect, useId, useCallback } from 'react';
import {
  ChecklistBlockContent,
  ChecklistItem,
  HistoryCommitMode,
  StyleRun,
} from '@notebook/shared';
import { Plus, X, Check } from 'lucide-react';
import { useTheme } from '../../../context/ThemeContext';
import {
  readPlainEditableText,
  setEditableSelectionOffsets,
  useFormatting,
} from '../formatting/formattingContext';
import { useRichEditable } from '../formatting/useRichEditable';

interface ChecklistBlockProps {
  content: ChecklistBlockContent;
  onChange: (updated: ChecklistBlockContent, historyMode?: HistoryCommitMode) => void;
  autoFocusFirstItem?: boolean;
}

interface ChecklistItemRowProps {
  item: ChecklistItem;
  index: number;
  targetId: string;
  isDark: boolean;
  onToggle: (id: string) => void;
  onUpdateTextAndRuns: (
    id: string,
    text: string,
    runs: StyleRun[] | undefined,
    historyMode?: HistoryCommitMode,
  ) => void;
  onRemove: (id: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>, index: number, item: ChecklistItem) => void;
  registerItemElement: (id: string, el: HTMLDivElement | null) => void;
}

const ChecklistItemRow: React.FC<ChecklistItemRowProps> = ({
  item,
  index,
  targetId,
  isDark,
  onToggle,
  onUpdateTextAndRuns,
  onRemove,
  onKeyDown,
  registerItemElement,
}) => {
  const { editableRef, editableProps } = useRichEditable({
    targetId,
    text: item.text,
    runs: item.runs,
    placeholder: 'To-do item...',
    isDark,
    baseFontPx: 14,
    singleLine: true,
    onTextAndRunsChange: (nextText, nextRuns, historyMode) => {
      onUpdateTextAndRuns(item.id, nextText, nextRuns, historyMode);
    },
  });

  useEffect(() => {
    registerItemElement(item.id, editableRef.current);
    return () => registerItemElement(item.id, null);
  }, [item.id, editableRef, registerItemElement]);

  return (
    <div className="group/item flex items-center gap-3 rounded-[14px] bg-notebook-soft px-3.5 py-2.5">
      <button
        type="button"
        role="checkbox"
        aria-checked={item.checked}
        aria-label={item.text || 'To-do item'}
        onClick={() => onToggle(item.id)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') {
            e.preventDefault();
            onToggle(item.id);
          }
        }}
        className={`w-[22px] h-[22px] rounded-full border-[1.5px] flex items-center justify-center shrink-0 cursor-pointer transition-colors focus:outline-none focus:ring-2 focus:ring-[var(--accent)] ${
          item.checked
            ? 'bg-[var(--yellow)] border-[var(--yellow)]'
            : 'border-stone-600 dark:border-stone-400 bg-transparent'
        }`}
      >
        {item.checked && (
          <Check className="w-3 h-3 text-[#1c1c1e]" strokeWidth={3} />
        )}
      </button>

      <div
        ref={editableRef}
        {...editableProps}
        role="textbox"
        aria-label={item.text ? `To-do item: ${item.text}` : 'To-do item text'}
        data-value={item.text}
        data-checklist-item-id={item.id}
        onKeyDown={(e) => onKeyDown(e, index, item)}
        className={`flex-1 bg-transparent border-none focus:outline-none text-[16px] text-notebook-ink select-text whitespace-pre-wrap break-words min-h-[1.25rem] empty:before:content-[attr(placeholder)] empty:before:text-notebook-muted empty:before:pointer-events-none ${
          item.checked ? 'line-through text-stone-800 dark:text-stone-200' : ''
        }`}
      />

      <button
        type="button"
        onClick={() => onRemove(item.id)}
        title="Delete item"
        aria-label="Delete item"
        className="opacity-0 group-hover/item:opacity-100 p-1 rounded-lg text-notebook-muted hover:text-red-500 transition"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

export const ChecklistBlock: React.FC<ChecklistBlockProps> = ({
  content,
  onChange,
  autoFocusFirstItem = false,
}) => {
  const items = content?.items || [];
  const { isDark } = useTheme();
  const { notifySelectionChange } = useFormatting();
  const instanceId = useId();
  const [focusedItemId, setFocusedItemId] = useState<string | null>(null);
  const hasAutoFocusedRef = useRef(false);
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const itemsRef = useRef<ChecklistItem[]>(items);
  itemsRef.current = items;

  useEffect(() => {
    if (autoFocusFirstItem && !hasAutoFocusedRef.current && items.length > 0) {
      hasAutoFocusedRef.current = true;
      setFocusedItemId(items[0].id);
    }
  }, [autoFocusFirstItem, items]);

  const registerItemElement = useCallback((id: string, el: HTMLDivElement | null) => {
    if (el) {
      itemRefs.current[id] = el;
    } else {
      delete itemRefs.current[id];
    }
  }, []);

  useEffect(() => {
    if (focusedItemId && itemRefs.current[focusedItemId]) {
      const targetEl = itemRefs.current[focusedItemId]!;
      targetEl.focus();
      const targetItem = itemsRef.current.find((it) => it.id === focusedItemId);
      const len = targetItem?.text.length ?? 0;
      setEditableSelectionOffsets(targetEl, len, len);
      notifySelectionChange(`checklist-${instanceId}-${focusedItemId}`);
      setFocusedItemId(null);
    }
  }, [focusedItemId, items, notifySelectionChange, instanceId]);

  const toggleItem = useCallback(
    (id: string) => {
      const updated = itemsRef.current.map((it) =>
        it.id === id ? { ...it, checked: !it.checked } : it,
      );
      onChange({ items: updated });
    },
    [onChange],
  );

  const updateItemTextAndRuns = useCallback(
    (
      id: string,
      text: string,
      runs: StyleRun[] | undefined,
      historyMode?: HistoryCommitMode,
    ) => {
      const updated = itemsRef.current.map((it) => {
        if (it.id !== id) return it;
        const { runs: _prevRuns, ...rest } = it;
        return runs && runs.length > 0 ? { ...rest, text, runs } : { ...rest, text };
      });
      if (historyMode) {
        onChange({ items: updated }, historyMode);
      } else {
        onChange({ items: updated });
      }
    },
    [onChange],
  );

  const removeItem = useCallback(
    (id: string) => {
      const updated = itemsRef.current.filter((it) => it.id !== id);
      onChange({ items: updated });
    },
    [onChange],
  );

  const insertItemAfter = useCallback(
    (index: number) => {
      const newItem: ChecklistItem = {
        id: Math.random().toString(36).substring(2, 9),
        text: '',
        checked: false,
      };
      const updated = [...itemsRef.current];
      updated.splice(index + 1, 0, newItem);
      onChange({ items: updated });
      setFocusedItemId(newItem.id);
    },
    [onChange],
  );

  const addItem = useCallback(() => {
    const newItem: ChecklistItem = {
      id: Math.random().toString(36).substring(2, 9),
      text: '',
      checked: false,
    };
    onChange({ items: [...itemsRef.current, newItem] });
    setFocusedItemId(newItem.id);
  }, [onChange]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLDivElement>, index: number, item: ChecklistItem) => {
      if (e.nativeEvent.isComposing) {
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        insertItemAfter(index);
      } else if (
        e.key === 'Backspace' &&
        readPlainEditableText(e.currentTarget) === '' &&
        itemsRef.current.length > 1
      ) {
        e.preventDefault();
        const prevItem = itemsRef.current[index - 1];
        removeItem(item.id);
        if (prevItem) {
          setFocusedItemId(prevItem.id);
        }
      }
    },
    [insertItemAfter, removeItem],
  );

  return (
    <div className="pt-1.5 space-y-1.5 w-full">
      {items.map((it, idx) => (
        <ChecklistItemRow
          key={it.id}
          item={it}
          index={idx}
          targetId={`checklist-${instanceId}-${it.id}`}
          isDark={isDark}
          onToggle={toggleItem}
          onUpdateTextAndRuns={updateItemTextAndRuns}
          onRemove={removeItem}
          onKeyDown={handleKeyDown}
          registerItemElement={registerItemElement}
        />
      ))}

      <button
        type="button"
        onClick={addItem}
        aria-label="Add to-do item"
        className="flex items-center gap-1.5 text-xs text-stone-800 dark:text-stone-300 hover:text-stone-950 dark:hover:text-stone-100 pt-1 font-medium"
      >
        <Plus className="w-3.5 h-3.5" />
        <span>Add to-do item</span>
      </button>
    </div>
  );
};
