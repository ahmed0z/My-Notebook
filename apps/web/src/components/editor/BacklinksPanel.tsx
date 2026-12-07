import React, { useEffect, useState } from 'react';
import { NoteDto, BlockDto } from '@notebook/shared';
import { ApiClient } from '../../api/client';
import { Link2, Loader2, ArrowRight, ChevronDown, ChevronRight } from 'lucide-react';

export function extractBacklinkSnippet(blocks?: BlockDto[] | any[]): string {
  if (!blocks || blocks.length === 0) return '';

  const parsedBlocks = blocks.map(block => {
    let content: any = block.content;
    if (typeof content === 'string') {
      try {
        content = JSON.parse(content);
      } catch {
        content = {};
      }
    }
    if (!content) return '';

    if (content.text && typeof content.text === 'string' && content.text.trim()) {
      return content.text.trim();
    }
    if (Array.isArray(content.items) && content.items.length > 0) {
      return content.items
        .map((i: any) => i.text)
        .filter(Boolean)
        .join(', ');
    }
    if (content.caption && typeof content.caption === 'string' && content.caption.trim()) {
      return content.caption.trim();
    }
    return '';
  }).filter(Boolean);

  if (parsedBlocks.length === 0) return '';

  // Prioritize blocks containing "[["
  const linkBlock = parsedBlocks.find(txt => txt.includes('[['));
  if (linkBlock) return linkBlock;

  return parsedBlocks[0];
}

export interface BacklinksPanelProps {
  noteId: string;
  onOpenNote: (noteId: string) => void;
  className?: string;
  defaultExpanded?: boolean;
  rightContent?: React.ReactNode;
  variant?: 'collapsible' | 'rail';
}

export const BacklinksPanel: React.FC<BacklinksPanelProps> = ({
  noteId,
  onOpenNote,
  className = '',
  defaultExpanded = false,
  rightContent,
  variant = 'collapsible'
}) => {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const [backlinks, setBacklinks] = useState<NoteDto[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;
    const fetchBacklinks = async () => {
      try {
        setLoading(true);
        if (typeof ApiClient.getBacklinks === 'function') {
          const data = await ApiClient.getBacklinks(noteId);
          if (isMounted) {
            setBacklinks(data || []);
          }
        } else {
          if (isMounted) {
            setBacklinks([]);
          }
        }
      } catch (err) {
        console.error('Failed to load backlinks', err);
        if (isMounted) {
          setBacklinks([]);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };

    if (noteId) {
      fetchBacklinks();
    }
    return () => {
      isMounted = false;
    };
  }, [noteId]);

  if (variant === 'rail') {
    return (
      <div className={`bl glass rounded-[18px] border border-notebook-line bg-notebook-panel p-3.5 ${className}`}>
        <h4 className="mb-2 text-xs font-semibold text-notebook-muted">
          Linked from
        </h4>
        {loading ? (
          <div className="flex items-center gap-2 py-2 text-xs text-notebook-muted">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>Loading backlinks...</span>
          </div>
        ) : backlinks.length === 0 ? (
          <div className="py-1.5 text-xs text-notebook-muted italic">
            No backlinks yet.
          </div>
        ) : (
          <div className="space-y-1">
            {backlinks.map((note) => {
              const snippet = extractBacklinkSnippet(note.blocks);
              return (
                <button
                  key={note.id}
                  type="button"
                  data-testid={`rail-backlink-item-${note.id}`}
                  onClick={() => onOpenNote(note.id)}
                  className="block w-full text-left px-2.5 py-2 rounded-[9px] text-sm text-notebook-ink hover:bg-notebook-soft transition cursor-pointer"
                >
                  <span className="block font-medium truncate">
                    {note.title || 'Untitled Note'}
                  </span>
                  <small className="block text-xs text-notebook-muted truncate">
                    {snippet || 'Mentions this note'}
                  </small>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`glass mt-2 rounded-[18px] border border-notebook-line bg-notebook-panel p-3 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          data-testid="backlinks-toggle"
          onClick={() => setIsExpanded((prev) => !prev)}
          aria-expanded={isExpanded}
          className="flex items-center gap-2 cursor-pointer py-1 px-2 rounded-lg hover:bg-notebook-soft transition text-notebook-ink text-xs font-medium select-none"
        >
          <Link2 className="w-3.5 h-3.5 text-notebook-muted" />
          <span className="font-semibold uppercase tracking-wider text-[11px] text-notebook-muted">
            Backlinks
          </span>
          <span className="text-[10px] bg-notebook-soft text-notebook-ink px-1.5 py-0.5 rounded-full font-semibold">
            {backlinks.length}
          </span>
          {isExpanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-notebook-muted" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-notebook-muted" />
          )}
        </button>

        {rightContent}
      </div>

      {isExpanded && (
        <div className={`mt-2 ${backlinks.length > 0 ? 'pb-2' : ''}`}>
          {loading ? (
            <div className="flex items-center gap-2 py-3 text-xs text-notebook-muted">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Loading backlinks...</span>
            </div>
          ) : backlinks.length === 0 ? (
            <div className="py-3 text-xs text-notebook-muted italic">
              No backlinks yet. Notes that mention this note will appear here.
            </div>
          ) : (
            <div className="space-y-2">
              {backlinks.map((note) => {
                const snippet = extractBacklinkSnippet(note.blocks);
                return (
                  <button
                    key={note.id}
                    type="button"
                    data-testid={`backlink-item-${note.id}`}
                    onClick={() => onOpenNote(note.id)}
                    className="w-full text-left p-3 rounded-xl border border-notebook-line dark:border-stone-700 bg-notebook-soft/40 dark:bg-stone-800 hover:bg-notebook-soft dark:hover:bg-stone-700/70 transition group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-notebook-ink transition-colors">
                        {note.title || 'Untitled Note'}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5 text-notebook-muted group-hover:text-notebook-ink transition-transform group-hover:translate-x-0.5" />
                    </div>
                    {snippet && (
                      <p className="text-xs text-notebook-muted mt-1 line-clamp-2">
                        {snippet}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
