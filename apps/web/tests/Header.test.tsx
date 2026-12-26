import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi } from 'vitest';
import { Header } from '../src/components/Header';

describe('Header', () => {
  it('renders flat workspace bar with section title, note count, search pill, and theme toggle without duplicating username or sign out', () => {
    render(
      <Header
        onSearch={vi.fn()}
        username="alice"
        avatarUrl="shape:person"
        onLogout={vi.fn()}
        noteCount={19}
      />
    );

    expect(screen.getByRole('heading', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByTestId('header-note-count')).toHaveTextContent('19');
    expect(screen.getByRole('textbox', { name: 'Search notes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /switch to dark mode/i })).toBeInTheDocument();
    expect(screen.queryByText('alice')).not.toBeInTheDocument();
    expect(screen.queryByTestId('avatar-shape-person')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /open menu/i })).not.toBeInTheDocument();
  });

  it('renders mobile menu button (md:hidden) when onToggleSideMenu is provided', () => {
    const handleToggle = vi.fn();
    render(
      <Header
        onSearch={vi.fn()}
        onToggleSideMenu={handleToggle}
      />
    );

    const menuBtn = screen.getByRole('button', { name: /open menu/i });
    expect(menuBtn).toBeInTheDocument();
    expect(menuBtn).toHaveClass('md:hidden');
    fireEvent.click(menuBtn);
    expect(handleToggle).toHaveBeenCalledTimes(1);
  });

  it('renders active space name, note count, and back button when activeSpace is provided', () => {
    const handleBack = vi.fn();
    render(
      <Header
        onSearch={vi.fn()}
        activeSpace={{ id: 's1', name: 'Work Project', parentSpaceId: null, position: 0, createdAt: '' }}
        noteCount={4}
        onBackToAllNotes={handleBack}
      />
    );

    expect(screen.getByRole('heading', { name: 'Work Project' })).toBeInTheDocument();
    expect(screen.getByTestId('header-note-count')).toHaveTextContent('4');
    expect(screen.queryByRole('heading', { name: 'Notes' })).not.toBeInTheDocument();

    const backBtn = screen.getByRole('button', { name: /back to all notes/i });
    expect(backBtn).toBeInTheDocument();
    fireEvent.click(backBtn);
    expect(handleBack).toHaveBeenCalledTimes(1);
  });

  it('renders section label when sectionLabel is provided', () => {
    render(
      <Header
        onSearch={vi.fn()}
        sectionLabel="Shared with me"
        noteCount={3}
      />
    );

    expect(screen.getByRole('heading', { name: 'Shared with me' })).toBeInTheDocument();
    expect(screen.getByTestId('header-note-count')).toHaveTextContent('3');
  });

  it('renders sync button beside theme toggle when onRefresh is provided and triggers refresh', () => {
    const handleRefresh = vi.fn();
    const { rerender } = render(
      <Header
        onSearch={vi.fn()}
        onRefresh={handleRefresh}
        isRefreshing={false}
      />
    );

    const syncBtn = screen.getByRole('button', { name: /sync notes/i });
    expect(syncBtn).toBeInTheDocument();
    expect(syncBtn).not.toBeDisabled();
    fireEvent.click(syncBtn);
    expect(handleRefresh).toHaveBeenCalledTimes(1);

    rerender(
      <Header
        onSearch={vi.fn()}
        onRefresh={handleRefresh}
        isRefreshing={true}
      />
    );
    expect(screen.getByRole('button', { name: /sync notes/i })).toBeDisabled();
  });
});
