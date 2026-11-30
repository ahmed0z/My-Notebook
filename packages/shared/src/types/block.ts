import { ImageBlockContent } from './imageBlock.js';

export type BlockType = 'text' | 'checklist' | 'table' | 'image' | 'toggle' | 'columns';

export type NestedBlockType = Exclude<BlockType, 'columns'>;

export interface TextBlockContent {
  text: string;
  level: 'paragraph' | 'h1' | 'h2' | 'h3';
}

export interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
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
