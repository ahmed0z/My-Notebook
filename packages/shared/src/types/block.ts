import { ImageBlockContent } from './imageBlock.js';

export type TextSizeToken = 'sm' | 'md' | 'lg';

export type TextColorToken =
  | 'default'
  | 'gray'
  | 'red'
  | 'orange'
  | 'green'
  | 'blue'
  | 'purple';

export type BgColorToken =
  | 'none'
  | 'gray'
  | 'red'
  | 'yellow'
  | 'green'
  | 'blue'
  | 'purple';

export interface InlineStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  size?: TextSizeToken;
  color?: TextColorToken;
  bg?: BgColorToken;
}

export interface StyleRun extends InlineStyle {
  start: number;
  end: number;
}

export type BlockType = 'text' | 'checklist' | 'table' | 'task_table' | 'image' | 'toggle' | 'columns';

export type NestedBlockType = Exclude<BlockType, 'columns'>;

export interface TextBlockContent {
  text: string;
  level: 'paragraph' | 'h1' | 'h2' | 'h3';
  runs?: StyleRun[];
}

export interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
  runs?: StyleRun[];
}

export interface ChecklistBlockContent {
  items: ChecklistItem[];
}

export interface TableBlockContent {
  columns: string[];
  rows: string[][];
  columnWidths?: number[];
  rowHeights?: number[];
  hasHeaderRow?: boolean;
  hasHeaderColumn?: boolean;
  fitToWidth?: boolean;
  columnRuns?: (StyleRun[] | undefined)[];
  cellRuns?: (StyleRun[] | undefined)[][];
  cellBackgrounds?: Record<string, BgColorToken>;
}

export interface TaskTableRow {
  id: string;
  checked: boolean;
  cells: string[];
  dueDate: string;
  cellRuns?: (StyleRun[] | undefined)[];
}

export interface TaskTableBlockContent {
  columns: string[];
  rows: TaskTableRow[];
  columnWidths?: number[];
  hasHeaderRow?: boolean;
  fitToWidth?: boolean;
  columnRuns?: (StyleRun[] | undefined)[];
  cellBackgrounds?: Record<string, BgColorToken>;
}

export interface ToggleBlockContent {
  title: string;
  isOpen: boolean;
  children: NestedBlock[];
}

export type NestedBlockContent =
  | TextBlockContent
  | ChecklistBlockContent
  | TableBlockContent
  | TaskTableBlockContent
  | ImageBlockContent
  | ToggleBlockContent;

export interface NestedBlock {
  id: string;
  type: NestedBlockType;
  content: NestedBlockContent;
}

export interface ColumnsBlockContent {
  leftRatio: number;
  left: NestedBlock[];
  right: NestedBlock[];
}

export type BlockContent = NestedBlockContent | ColumnsBlockContent;

export interface BlockDto {
  id: string;
  noteId: string;
  type: BlockType;
  content: BlockContent;
  position: number;
  createdAt: string;
  updatedAt: string;
}
