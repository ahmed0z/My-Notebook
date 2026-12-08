import React, { useState, useMemo, useEffect, useId, useCallback, useRef } from 'react';
import {
  TextBlockContent,
  NoteDto,
  BlockType,
  HistoryCommitMode,
  StyleRun,
  adjustRunsForTextChange,
} from '@notebook/shared';
import { ArrowUpRight } from 'lucide-react';
import { NoteAutocomplete } from '../NoteAutocomplete';
import { SlashCommandMenu, SlashCommandOption } from '../SlashCommandMenu';
import { useTheme } from '../../../context/ThemeContext';
import { getEditableSelectionOffsets } from '../formatting/formattingContext';
import { useRichEditable } from '../formatting/useRichEditable';
import { parseClipboardTableData } from '../utils/clipboardTableParser';

interface TextBlockProps {
  content: TextBlockContent;
  onChange: (updated: TextBlockContent, historyMode?: HistoryCommitMode) => void;
  onOpenNote?: (noteIdOrTitle: string) => void;
  onSlashCommand?: (option: SlashCommandOption, remainingText?: string) => void;
  excludeTypes?: BlockType[];
  notes?: NoteDto[];
  autoFocus?: boolean;
}

const LEVEL_CLASSES: Record<TextBlockContent['level'], string> = {
  paragraph: 'text-[16.5px] leading-[1.6] font-normal text-notebook-ink',
  h1: 'text-2xl font-bold tracking-tight text-notebook-ink',
  h2: 'text-[22px] font-bold tracking-tight leading-[1.3] text-notebook-ink',
  h3: 'text-lg font-semibold tracking-tight text-notebook-ink',
};

const LEVEL_BASE_FONT_PX: Record<TextBlockContent['level'], number> = {
  paragraph: 16,
  h1: 24,
  h2: 20,
  h3: 18,
};

export const TextBlock: React.FC<TextBlockProps> = ({
  content,
  onChange,
  onOpenNote,
  onSlashCommand,
  excludeTypes,
  notes,
  autoFocus,
}) => {
  const currentText = content?.text || '';
  const currentLevel = content?.level || 'paragraph';
  const currentRuns = content?.runs;

  const { isDark } = useTheme();
  const instanceId = useId();
  const targetId = `text-${instanceId}`;

  const [showAutocomplete, setShowAutocomplete] = useState(false);
  const [autocompleteQuery, setAutocompleteQuery] = useState('');
  const [showSlashMenu, setShowSlashMenu] = useState(false);
  const [slashQuery, setSlashQuery] = useState('');
  const lastAutocompleteCursorRef = useRef<number | null>(null);

  const checkTriggers = useCallback((text: string, cursorPos: number) => {
    const before = text.slice(0, cursorPos);

    // 1. Check [[ autocomplete
    const linkMatch = before.match(/\[\[([^\]\n]*)$/);
    if (linkMatch) {
      lastAutocompleteCursorRef.current = cursorPos;
      setShowAutocomplete(true);
      setAutocompleteQuery(linkMatch[1]);
      setShowSlashMenu(false);
      return;
    } else {
      lastAutocompleteCursorRef.current = null;
      setShowAutocomplete(false);
    }

    // 2. Check / slash command
    const slashMatch = before.match(/(?:^|\n)\/([a-zA-Z0-9]*)$/);
    if (slashMatch) {
      setShowSlashMenu(true);
      setSlashQuery(slashMatch[1]);
    } else {
      setShowSlashMenu(false);
    }
  }, []);

  const emitContentChange = useCallback(
    (
      nextText: string,
      nextRuns: StyleRun[] | undefined,
      nextLevel = currentLevel,
      historyMode?: HistoryCommitMode,
    ) => {
      const { runs: _prevRuns, ...rest } = content || { text: '', level: currentLevel };
      const updatedContent =
        nextRuns && nextRuns.length > 0
          ? { ...rest, level: nextLevel, text: nextText, runs: nextRuns }
          : { ...rest, level: nextLevel, text: nextText };
      if (historyMode) {
        onChange(updatedContent, historyMode);
      } else {
        onChange(updatedContent);
      }
    },
    [content, currentLevel, onChange],
  );

  const shouldSkipPaste = useCallback(
    (e: React.ClipboardEvent<HTMLDivElement>, textVal: string) => {
      if (textVal.trim().length > 0) return false;
      const textPlain = e.clipboardData?.getData('text/plain') || '';
      const textHtml = e.clipboardData?.getData('text/html') || '';
      return Boolean(parseClipboardTableData(textPlain, textHtml)?.isTable);
    },
    [],
  );

  const placeholderText =
    currentLevel === 'paragraph'
      ? 'Type something or type "/" for commands...'
      : 'Heading...';

  const {
    editableRef,
    getCurrentText,
    getCurrentRuns,
    getSelectionOffsets,
    setPendingRestoreSelection,
    focusAtOffset,
    editableProps,
  } = useRichEditable({
    targetId,
    text: currentText,
    runs: currentRuns,
    placeholder: placeholderText,
    isDark,
    baseFontPx: LEVEL_BASE_FONT_PX[currentLevel],
    onTextAndRunsChange: (nextText, nextRuns, historyMode) => {
      emitContentChange(nextText, nextRuns, currentLevel, historyMode);
    },
    onAfterTextChange: checkTriggers,
    onSelectionCheck: checkTriggers,
    shouldSkipPaste,
  });

  useEffect(() => {
    if (autoFocus) {
      focusAtOffset(getCurrentText().length);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Detect completed [[Note Title]] links
  const detectedLinks = useMemo(() => {
    if (!currentText) return [];
    const matches = currentText.match(/\[\[(.*?)\]\]/g) || [];
    const titles = matches
      .map((m) => m.slice(2, -2).trim())
      .filter(Boolean);
    return Array.from(new Set(titles));
  }, [currentText]);

  const handleSelectNote = (selectedTitle: string) => {
    const textVal = getCurrentText();
    const runsVal = getCurrentRuns();
    const el = editableRef.current;
    const liveCursor = el ? getEditableSelectionOffsets(el)?.start : undefined;
    const savedTriggerCursor = lastAutocompleteCursorRef.current;
    const rawCursor =
      liveCursor !== undefined
        ? liveCursor
        : savedTriggerCursor !== null
          ? Math.min(savedTriggerCursor, textVal.length)
          : getSelectionOffsets().start;
    const cursor = rawCursor > 0 ? rawCursor : textVal.length;
    let before = textVal.slice(0, cursor);
    let after = textVal.slice(cursor);

    let linkIndex = before.lastIndexOf('[[');
    if (linkIndex === -1) {
      linkIndex = textVal.lastIndexOf('[[');
      if (linkIndex !== -1) {
        before = textVal.slice(0, linkIndex);
        after = textVal.slice(linkIndex + 2 + autocompleteQuery.length);
      }
    }

    if (linkIndex !== -1) {
      const newBefore = before.slice(0, linkIndex) + `[[${selectedTitle}]]`;
      const newAfter = after.startsWith(']]')
        ? after.slice(2)
        : after.startsWith(']')
          ? after.slice(1)
          : after;
      const newText = newBefore + newAfter;
      const nextRuns = adjustRunsForTextChange(runsVal, textVal, newText);
      lastAutocompleteCursorRef.current = null;
      setPendingRestoreSelection({ start: newBefore.length, end: newBefore.length });
      emitContentChange(newText, nextRuns.length > 0 ? nextRuns : undefined);
      setShowAutocomplete(false);
      setTimeout(() => {
        focusAtOffset(newBefore.length);
      }, 0);
    }
  };

  const handleSelectSlashCommand = (option: SlashCommandOption) => {
    setShowSlashMenu(false);
    const textVal = getCurrentText();
    const runsVal = getCurrentRuns();
    // Remove the slash command text (e.g. "/todo" or "/")
    const cleanedText = textVal.replace(/(?:^|\n)\/([a-zA-Z0-9]*)$/, '').trim();

    if (option.type === 'text') {
      const nextRuns = adjustRunsForTextChange(runsVal, textVal, cleanedText);
      setPendingRestoreSelection({ start: cleanedText.length, end: cleanedText.length });
      emitContentChange(
        cleanedText,
        nextRuns.length > 0 ? nextRuns : undefined,
        option.level || 'paragraph',
      );
      setTimeout(() => focusAtOffset(cleanedText.length), 0);
      return;
    }

    if (onSlashCommand) {
      if (cleanedText) {
        const nextRuns = adjustRunsForTextChange(runsVal, textVal, cleanedText);
        emitContentChange(cleanedText, nextRuns.length > 0 ? nextRuns : undefined);
      }
      onSlashCommand(option, cleanedText);
    }
  };

  const handleLinkClick = (title: string) => {
    if (!onOpenNote) return;
    if (notes && notes.length > 0) {
      const found = notes.find((n) => n.title.toLowerCase() === title.toLowerCase());
      if (found) {
        onOpenNote(found.id);
        return;
      }
    }
    onOpenNote(title);
  };

  return (
    <div className="group/block relative w-full">
      {/* Rich ContentEditable Area */}
      <div
        ref={editableRef}
        {...editableProps}
        role="textbox"
        aria-multiline="true"
        aria-label="Text block content"
        data-value={currentText}
        data-level={currentLevel}
        className={`w-full bg-transparent border-none focus:outline-none select-text whitespace-pre-wrap break-words min-h-[1.5em] empty:before:content-[attr(placeholder)] empty:before:text-notebook-muted empty:before:pointer-events-none ${LEVEL_CLASSES[currentLevel]}`}
      />

      {/* Slash Command Menu */}
      {showSlashMenu && (
        <div
          className="absolute top-8 left-0 z-50"
          onMouseDown={(e) => e.preventDefault()}
        >
          <SlashCommandMenu
            filterText={slashQuery}
            onSelect={handleSelectSlashCommand}
            onClose={() => setShowSlashMenu(false)}
            excludeTypes={excludeTypes}
          />
        </div>
      )}

      {/* [[ Autocomplete Popup */}
      {showAutocomplete && (
        <div onMouseDown={(e) => e.preventDefault()}>
          <NoteAutocomplete
            query={autocompleteQuery}
            notes={notes}
            onSelect={handleSelectNote}
            onClose={() => {
              lastAutocompleteCursorRef.current = null;
              setShowAutocomplete(false);
            }}
            position={{ top: 32, left: 0 }}
          />
        </div>
      )}

      {/* Rendered Note Link Badges */}
      {detectedLinks.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 mt-1" data-testid="text-block-links">
          {detectedLinks.map((title) => (
            <button
              key={title}
              type="button"
              data-testid={`note-link-${title}`}
              onClick={(e) => {
                e.stopPropagation();
                handleLinkClick(title);
              }}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-sm font-medium text-notebook-accent underline decoration-[color-mix(in_srgb,var(--accent)_40%,transparent)] underline-offset-[3px] hover:decoration-notebook-accent transition cursor-pointer"
              title={`Open note "${title}"`}
            >
              <span>[[{title}]]</span>
              <ArrowUpRight className="w-3 h-3 opacity-60" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
