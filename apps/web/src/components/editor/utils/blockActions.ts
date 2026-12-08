import {
  BlockType,
  NestedBlock,
  NestedBlockType,
  NestedBlockContent,
  getTodayIsoDate,
} from '@notebook/shared';

export function generateBlockId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return Math.random().toString(36).substring(2, 11);
}

export function parseBlockContent(raw: unknown): any {
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }
  return raw && typeof raw === 'object' ? raw : {};
}

export function extractBlockText(type: BlockType | NestedBlockType, rawContent: unknown): string {
  const parsed = parseBlockContent(rawContent);
  if (type === 'text') {
    return parsed?.text || '';
  }
  if (type === 'checklist') {
    return (parsed?.items || []).map((i: any) => i.text).join('\n');
  }
  if (type === 'table') {
    const cols = parsed?.columns || [];
    const rows = parsed?.rows || [];
    return [cols.join(' | '), ...rows.map((r: any[]) => r.join(' | '))].join('\n');
  }
  if (type === 'task_table') {
    const cols = parsed?.columns || [];
    const rows = parsed?.rows || [];
    return [
      cols.join(' | '),
      ...rows.map((r: any) => (Array.isArray(r?.cells) ? r.cells.join(' | ') : '')),
    ]
      .filter(Boolean)
      .join('\n');
  }
  if (type === 'image') {
    return parsed?.caption || '';
  }
  if (type === 'toggle') {
    const title = parsed?.title || '';
    const childTexts = Array.isArray(parsed?.children)
      ? parsed.children
          .map((child: NestedBlock) => extractBlockText(child.type, child.content))
          .filter(Boolean)
      : [];
    return [title, ...childTexts].filter(Boolean).join('\n');
  }
  if (type === 'columns') {
    const leftTexts = Array.isArray(parsed?.left)
      ? parsed.left
          .map((child: NestedBlock) => extractBlockText(child.type, child.content))
          .filter(Boolean)
      : [];
    const rightTexts = Array.isArray(parsed?.right)
      ? parsed.right
          .map((child: NestedBlock) => extractBlockText(child.type, child.content))
          .filter(Boolean)
      : [];
    return [...leftTexts, ...rightTexts].filter(Boolean).join('\n');
  }
  return '';
}

export function convertBlockContent(
  currentType: BlockType | NestedBlockType,
  rawContent: unknown,
  targetType: NestedBlockType,
  targetLevel?: 'paragraph' | 'h1' | 'h2' | 'h3'
): NestedBlockContent {
  const parsed = parseBlockContent(rawContent);
  const extractedText = extractBlockText(currentType, parsed);

  if (targetType === 'text') {
    return { text: extractedText, level: targetLevel || 'paragraph' };
  }
  if (targetType === 'checklist') {
    const lines = extractedText.split('\n').filter((l: string) => l.trim().length > 0);
    const items =
      lines.length > 0
        ? lines.map((line: string) => ({
            id: generateBlockId(),
            text: line,
            checked: false,
          }))
        : [{ id: generateBlockId(), text: '', checked: false }];
    return { items };
  }
  if (targetType === 'table') {
    const lines = extractedText.split('\n').filter((l: string) => l.trim().length > 0);
    const rows = lines.length > 0 ? lines.map((l: string) => [l, '']) : [['', '']];
    return {
      columns: ['', ''],
      rows,
      hasHeaderRow: true,
      hasHeaderColumn: false,
      fitToWidth: false,
    };
  }
  if (targetType === 'task_table') {
    const lines = extractedText.split('\n').filter((l: string) => l.trim().length > 0);
    const dueDate = getTodayIsoDate();
    const rows =
      lines.length > 0
        ? lines.map((l: string) => ({
            id: generateBlockId(),
            checked: false,
            cells: [l],
            dueDate,
          }))
        : [
            {
              id: generateBlockId(),
              checked: false,
              cells: [''],
              dueDate,
            },
          ];
    return {
      columns: ['Task'],
      rows,
      hasHeaderRow: true,
      fitToWidth: false,
    };
  }
  if (targetType === 'image') {
    return { url: '', caption: extractedText };
  }
  // toggle
  return {
    title: extractedText,
    isOpen: true,
    children: currentType === 'toggle' && Array.isArray(parsed?.children) ? parsed.children : [],
  };
}

export function formatBlockContentForClipboard(
  type: BlockType | NestedBlockType,
  rawContent: unknown
): string {
  const parsed = parseBlockContent(rawContent);
  if (type === 'text') {
    return parsed?.text || '';
  }
  if (type === 'checklist') {
    return (parsed?.items || [])
      .map((i: any) => `${i.checked ? '[x]' : '[ ]'} ${i.text}`)
      .join('\n');
  }
  if (type === 'table') {
    const cols = parsed?.columns || [];
    const rows = parsed?.rows || [];
    return [cols.join('\t'), ...rows.map((r: any[]) => r.join('\t'))].join('\n');
  }
  if (type === 'task_table') {
    const cols = parsed?.columns || [];
    const rows = parsed?.rows || [];
    return [
      [...cols, 'Due Date'].join('\t'),
      ...rows.map((r: any) =>
        `${r?.checked ? '[x]' : '[ ]'} ${(Array.isArray(r?.cells) ? r.cells : []).join('\t')}\t${r?.dueDate || ''}`
      ),
    ].join('\n');
  }
  if (type === 'image') {
    return parsed?.url || parsed?.caption || '';
  }
  if (type === 'toggle') {
    const title = parsed?.title || '';
    const childLines = Array.isArray(parsed?.children)
      ? parsed.children
          .map((child: NestedBlock) => formatBlockContentForClipboard(child.type, child.content))
          .filter(Boolean)
      : [];
    return [title, ...childLines].filter(Boolean).join('\n');
  }
  if (type === 'columns') {
    const leftLines = Array.isArray(parsed?.left)
      ? parsed.left
          .map((child: NestedBlock) => formatBlockContentForClipboard(child.type, child.content))
          .filter(Boolean)
      : [];
    const rightLines = Array.isArray(parsed?.right)
      ? parsed.right
          .map((child: NestedBlock) => formatBlockContentForClipboard(child.type, child.content))
          .filter(Boolean)
      : [];
    return [...leftLines, ...rightLines].filter(Boolean).join('\n');
  }
  return '';
}

export async function copyBlockContentToClipboard(
  type: BlockType | NestedBlockType,
  rawContent: unknown
): Promise<void> {
  const str = formatBlockContentForClipboard(type, rawContent);
  if (str && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(str);
    } catch (err) {
      console.error('Failed to copy to clipboard', err);
    }
  }
}

export function cloneBlockContentWithFreshIds(
  type: BlockType | NestedBlockType,
  rawContent: unknown
): any {
  const parsed = parseBlockContent(rawContent);

  if (type === 'checklist') {
    const items = Array.isArray(parsed.items)
      ? parsed.items.map((item: any) => ({ ...item, id: generateBlockId() }))
      : [];
    return { items };
  }

  if (type === 'table') {
    return {
      ...parsed,
      columns: Array.isArray(parsed.columns) ? [...parsed.columns] : ['', ''],
      rows: Array.isArray(parsed.rows) ? parsed.rows.map((r: any[]) => [...r]) : [['', '']],
    };
  }

  if (type === 'task_table') {
    const rows = Array.isArray(parsed.rows)
      ? parsed.rows.map((r: any) => ({
          ...r,
          id: generateBlockId(),
          cells: Array.isArray(r.cells) ? [...r.cells] : [''],
        }))
      : [
          {
            id: generateBlockId(),
            checked: false,
            cells: [''],
            dueDate: getTodayIsoDate(),
          },
        ];
    return {
      ...parsed,
      columns: Array.isArray(parsed.columns) && parsed.columns.length ? [...parsed.columns] : ['Task'],
      rows,
    };
  }

  if (type === 'toggle') {
    const children = Array.isArray(parsed.children)
      ? parsed.children.map((child: NestedBlock) => cloneNestedBlockWithFreshIds(child))
      : [];
    return {
      title: parsed.title ?? '',
      isOpen: parsed.isOpen ?? true,
      children,
    };
  }

  if (type === 'columns') {
    const left = Array.isArray(parsed.left)
      ? parsed.left.map((child: NestedBlock) => cloneNestedBlockWithFreshIds(child))
      : [];
    const right = Array.isArray(parsed.right)
      ? parsed.right.map((child: NestedBlock) => cloneNestedBlockWithFreshIds(child))
      : [];
    return {
      leftRatio: typeof parsed.leftRatio === 'number' ? parsed.leftRatio : 0.5,
      left,
      right,
    };
  }

  return { ...parsed };
}

export function cloneNestedBlockWithFreshIds(block: NestedBlock): NestedBlock {
  return {
    id: generateBlockId(),
    type: block.type,
    content: cloneBlockContentWithFreshIds(block.type, block.content),
  } as NestedBlock;
}
