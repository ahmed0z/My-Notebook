import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { ShareNoteModal } from '../ShareNoteModal';
import { NoteActionsMenu } from '../NoteActionsMenu';
import { ApiClient } from '../../../api/client';

vi.mock('../../../api/client', () => ({
  ApiClient: {
    getNoteShares: vi.fn(),
    shareNote: vi.fn(),
    updateNoteShare: vi.fn(),
    revokeNoteShare: vi.fn(),
  },
}));

describe('ShareNoteModal', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(ApiClient.getNoteShares).mockResolvedValue([]);
  });

  it('submits email + permission to ApiClient.shareNote and adds the new collaborator to the list', async () => {
    const onShareCountChange = vi.fn();
    vi.mocked(ApiClient.shareNote).mockResolvedValue({
      id: 'share-1',
      noteId: 'note-1',
      userId: 'user-2',
      email: 'alice@example.com',
      name: 'Alice',
      permission: 'edit',
      createdAt: '2026-12-13T00:00:00Z',
    });

    render(
      <ShareNoteModal
        isOpen={true}
        onClose={vi.fn()}
        noteId="note-1"
        noteTitle="Project Plan"
        onShareCountChange={onShareCountChange}
      />
    );

    await waitFor(() => {
      expect(ApiClient.getNoteShares).toHaveBeenCalledWith('note-1');
    });

    const emailInput = screen.getByLabelText('Collaborator email');
    const permSelect = screen.getByLabelText('Permission');
    const submitButton = screen.getByRole('button', { name: 'Share' });

    fireEvent.change(emailInput, { target: { value: 'alice@example.com' } });
    fireEvent.change(permSelect, { target: { value: 'edit' } });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(ApiClient.shareNote).toHaveBeenCalledWith('note-1', 'alice@example.com', 'edit');
    });

    expect(await screen.findByText('alice@example.com')).toBeInTheDocument();
    expect(screen.getByText('Alice')).toBeInTheDocument();
    expect(onShareCountChange).toHaveBeenCalledWith(1);
  });

  it('displays the server error message inline when the email does not belong to an existing user', async () => {
    vi.mocked(ApiClient.shareNote).mockRejectedValue(
      new Error('No user found with email missing@example.com')
    );

    render(
      <ShareNoteModal
        isOpen={true}
        onClose={vi.fn()}
        noteId="note-1"
        noteTitle="Project Plan"
      />
    );

    await waitFor(() => {
      expect(ApiClient.getNoteShares).toHaveBeenCalledWith('note-1');
    });

    fireEvent.change(screen.getByLabelText('Collaborator email'), {
      target: { value: 'missing@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Share' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No user found with email missing@example.com');
  });

  it('allows changing a collaborator permission and revoking access', async () => {
    const onShareCountChange = vi.fn();
    vi.mocked(ApiClient.getNoteShares).mockResolvedValue([
      {
        id: 'share-1',
        noteId: 'note-1',
        userId: 'user-2',
        email: 'bob@example.com',
        name: 'Bob',
        permission: 'view',
        createdAt: '2026-12-13T00:00:00Z',
      },
    ]);
    vi.mocked(ApiClient.updateNoteShare).mockResolvedValue({
      id: 'share-1',
      noteId: 'note-1',
      userId: 'user-2',
      email: 'bob@example.com',
      name: 'Bob',
      permission: 'edit',
      createdAt: '2026-12-13T00:00:00Z',
    });
    vi.mocked(ApiClient.revokeNoteShare).mockResolvedValue(undefined);

    render(
      <ShareNoteModal
        isOpen={true}
        onClose={vi.fn()}
        noteId="note-1"
        noteTitle="Project Plan"
        onShareCountChange={onShareCountChange}
      />
    );

    expect(await screen.findByText('bob@example.com')).toBeInTheDocument();

    const rowPermSelect = screen.getByLabelText('Permission for bob@example.com');
    fireEvent.change(rowPermSelect, { target: { value: 'edit' } });

    await waitFor(() => {
      expect(ApiClient.updateNoteShare).toHaveBeenCalledWith('note-1', 'share-1', 'edit');
    });
    expect(rowPermSelect).toHaveValue('edit');

    const removeButton = screen.getByLabelText('Remove bob@example.com');
    fireEvent.click(removeButton);

    await waitFor(() => {
      expect(ApiClient.revokeNoteShare).toHaveBeenCalledWith('note-1', 'share-1');
    });

    await waitFor(() => {
      expect(screen.queryByText('bob@example.com')).not.toBeInTheDocument();
    });
    expect(onShareCountChange).toHaveBeenCalledWith(0);
  });
});

describe('Shared note archive confirmation', () => {
  it('shows confirmation dialog before archiving a shared note and only archives on confirm', async () => {
    const onArchiveToggle = vi.fn();
    render(
      <NoteActionsMenu
        note={{
          id: 'note-shared-1',
          title: 'Shared Plan',
          color: '#ffffff',
          position: 0,
          isPinned: false,
          isArchived: false,
          createdAt: '2026-12-13T00:00:00Z',
          updatedAt: '2026-12-13T00:00:00Z',
          accessLevel: 'owner',
          shareCount: 2,
        }}
        spaces={[]}
        onArchiveToggle={onArchiveToggle}
        onDelete={vi.fn()}
        onMoveToSpace={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Note options' }));
    fireEvent.click(screen.getByRole('button', { name: 'Archive note' }));

    expect(await screen.findByText('Archive shared note')).toBeInTheDocument();
    expect(screen.getByText(/Archiving it will remove all shares/i)).toBeInTheDocument();
    expect(onArchiveToggle).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Archive' }));

    await waitFor(() => {
      expect(onArchiveToggle).toHaveBeenCalledTimes(1);
    });
  });

  it('hides owner-only actions when accessLevel is view or edit', () => {
    render(
      <NoteActionsMenu
        note={{
          id: 'note-collab-1',
          title: 'Collab Note',
          color: '#ffffff',
          position: 0,
          isPinned: false,
          isArchived: false,
          createdAt: '2026-12-13T00:00:00Z',
          updatedAt: '2026-12-13T00:00:00Z',
          accessLevel: 'view',
        }}
        spaces={[]}
        onArchiveToggle={vi.fn()}
        onDelete={vi.fn()}
        onMoveToSpace={vi.fn()}
        onShare={vi.fn()}
        onToggleFullWidth={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Note options' }));
    expect(screen.queryByRole('button', { name: 'Share note' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Archive note' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete note' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Change folder' })).not.toBeInTheDocument();
  });
});
