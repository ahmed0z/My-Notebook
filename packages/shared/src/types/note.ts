import { BlockDto } from './block.js';

export type SharePermission = 'view' | 'edit';

export interface NoteShareDto {
  id: string;
  noteId: string;
  userId: string;
  email: string;
  name: string;
  permission: SharePermission;
  createdAt: string;
}

export interface NoteDto {
  id: string;
  title: string;
  color: string;
  position: number;
  isPinned: boolean;
  isArchived: boolean;
  isFullWidth?: boolean;
  createdAt: string;
  updatedAt: string;
  blocks?: BlockDto[];
  spaceId?: string | null;
  accessLevel?: 'owner' | 'edit' | 'view';
  ownerEmail?: string;
  ownerName?: string;
  shareCount?: number;
}
