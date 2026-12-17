import React from 'react';
import { ChecklistBlockContent, HistoryCommitMode } from '@notebook/shared';
import { ChecklistBlock } from '../../editor/blocks/ChecklistBlock';

export interface StickyChecklistCardProps {
  content: ChecklistBlockContent;
  onChange: (updated: ChecklistBlockContent, historyMode?: HistoryCommitMode) => void;
  autoFocusFirstItem?: boolean;
}

/**
 * Sticky-native checklist wrapper adding a subtle completion progress header when >= 2 items exist.
 */
export const StickyChecklistCard: React.FC<StickyChecklistCardProps> = ({
  content,
  onChange,
  autoFocusFirstItem,
}) => {
  const items = content?.items || [];
  const totalCount = items.length;
  const doneCount = items.filter((it) => it.checked).length;
  const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  return (
    <div data-testid="sticky-checklist-card" className="w-full space-y-1.5 my-0.5">
      {totalCount >= 2 && (
        <div className="flex items-center gap-2 px-1">
          <div className="flex-1 h-1 rounded-full bg-white/[0.08] overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pct}%`,
                backgroundColor: 'var(--sticky-accent, #38bdf8)',
              }}
            />
          </div>
          <span className="text-[10.5px] font-medium tabular-nums text-zinc-400">
            {doneCount}/{totalCount}
          </span>
        </div>
      )}
      <ChecklistBlock
        content={content}
        onChange={onChange}
        autoFocusFirstItem={autoFocusFirstItem}
      />
    </div>
  );
};
