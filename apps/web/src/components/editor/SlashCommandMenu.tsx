import React, { useEffect, useState, useRef } from 'react';
import { Type, Heading1, Heading2, Heading3, CheckSquare, Table, ListTodo, Image as ImageIcon, ChevronRight, Columns2 } from 'lucide-react';
import { BlockType } from '@notebook/shared';

export interface SlashCommandOption {
  id: string;
  type: BlockType;
  title: string;
  description: string;
  icon: React.ReactNode;
  level?: 'paragraph' | 'h1' | 'h2' | 'h3';
  keywords: string[];
}

export const SLASH_COMMANDS: SlashCommandOption[] = [
  {
    id: 'text',
    type: 'text',
    level: 'paragraph',
    title: 'Text',
    description: 'Just start writing with plain text.',
    icon: <Type className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['text', 'paragraph', 'plain']
  },
  {
    id: 'h1',
    type: 'text',
    level: 'h1',
    title: 'Heading 1',
    description: 'Large section heading.',
    icon: <Heading1 className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['heading1', 'h1', 'title', 'large']
  },
  {
    id: 'h2',
    type: 'text',
    level: 'h2',
    title: 'Heading 2',
    description: 'Medium section heading.',
    icon: <Heading2 className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['heading2', 'h2', 'subtitle', 'medium']
  },
  {
    id: 'h3',
    type: 'text',
    level: 'h3',
    title: 'Heading 3',
    description: 'Small section heading.',
    icon: <Heading3 className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['heading3', 'h3', 'subheading', 'small']
  },
  {
    id: 'checklist',
    type: 'checklist',
    title: 'To-do list',
    description: 'Track tasks with a checklist.',
    icon: <CheckSquare className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['todo', 'task', 'check', 'checklist']
  },
  {
    id: 'table',
    type: 'table',
    title: 'Table',
    description: 'Add a simple structured table.',
    icon: <Table className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['table', 'grid', 'columns', 'rows']
  },
  {
    id: 'task_table',
    type: 'task_table',
    title: 'Task Table',
    description: 'Checklist table with due dates',
    icon: <ListTodo className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['task', 'todo', 'table', 'due', 'task table']
  },
  {
    id: 'image',
    type: 'image',
    title: 'Image',
    description: 'Upload or embed with a link.',
    icon: <ImageIcon className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['image', 'photo', 'picture', 'upload']
  },
  {
    id: 'toggle',
    type: 'toggle',
    title: 'Toggle list',
    description: 'Collapsible section for nested blocks.',
    icon: <ChevronRight className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['toggle', 'collapse', 'accordion', 'dropdown', 'fold']
  },
  {
    id: 'columns',
    type: 'columns',
    title: '2 Columns',
    description: 'Side-by-side two-column layout.',
    icon: <Columns2 className="w-4 h-4 text-[var(--accent)]" />,
    keywords: ['columns', 'column', 'split', 'layout', 'two']
  }
];

interface SlashCommandMenuProps {
  filterText: string;
  onSelect: (option: SlashCommandOption) => void;
  onClose: () => void;
  excludeTypes?: BlockType[];
  className?: string;
}

export const SlashCommandMenu: React.FC<SlashCommandMenuProps> = ({
  filterText,
  onSelect,
  onClose,
  excludeTypes,
  className = ''
}) => {
  const query = filterText.toLowerCase().trim();
  const filtered = SLASH_COMMANDS.filter(cmd => {
    if (excludeTypes && excludeTypes.includes(cmd.type)) {
      return false;
    }
    return (
      cmd.title.toLowerCase().includes(query) ||
      cmd.keywords.some(k => k.toLowerCase().includes(query))
    );
  });

  const [selectedIndex, setSelectedIndex] = useState(0);
  const menuRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [filterText]);

  useEffect(() => {
    if (itemRefs.current[selectedIndex]) {
      itemRefs.current[selectedIndex]?.scrollIntoView({ block: 'nearest' });
    }
  }, [selectedIndex]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (filtered.length === 0) {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
        return;
      }

      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex(prev => (prev + 1) % filtered.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        setSelectedIndex(prev => (prev - 1 + filtered.length) % filtered.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        if (filtered[selectedIndex]) {
          onSelect(filtered[selectedIndex]);
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [filtered, selectedIndex, onSelect, onClose]);

  if (filtered.length === 0) {
    return null;
  }

  return (
    <div
      ref={menuRef}
      className={`w-[250px] rounded-[16px] border border-[var(--border)] bg-[var(--surface)] shadow-[var(--shadow-menu)] p-1.5 z-50 overflow-hidden ${className}`}
    >
      <div className="px-2.5 py-1 text-[10px] font-semibold tracking-[0.08em] uppercase text-[var(--muted)]">
        Basic blocks
      </div>
      <div className="max-h-60 overflow-y-auto custom-scrollbar space-y-0.5">
        {filtered.map((item, idx) => {
          const isSelected = idx === selectedIndex;
          return (
            <button
              key={item.id}
              ref={el => { itemRefs.current[idx] = el; }}
              type="button"
              onClick={() => onSelect(item)}
              onMouseEnter={() => setSelectedIndex(idx)}
              className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-[10px] text-left transition-colors ${
                isSelected
                  ? 'bg-[color-mix(in_srgb,var(--accent)_14%,transparent)] ring-1 ring-[color-mix(in_srgb,var(--accent)_35%,transparent)] text-[var(--ink)]'
                  : 'text-[var(--ink)] hover:bg-[var(--subtle)]'
              }`}
            >
              <div className="w-7 h-7 rounded-[8px] bg-[var(--subtle)] flex items-center justify-center flex-shrink-0 text-[var(--accent)]">
                {item.icon}
              </div>
              <div className="flex-1 min-w-0">
                <div className="text-xs font-semibold leading-tight">{item.title}</div>
                <div className="text-[11px] text-[var(--muted)] truncate">{item.description}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
