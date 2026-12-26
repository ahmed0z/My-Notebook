import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { SideMenu } from '../src/components/SideMenu';
import { getSpaceDotColor } from '../src/components/SpaceSelector';
import { ThemeProvider } from '../src/context/ThemeContext';

const setViewportWidth = (width: number) => {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });
};

afterEach(() => {
  setViewportWidth(1024);
  localStorage.clear();
});

describe('SideMenu', () => {
  it('renders mobile-closed sidebar translated off-screen on small viewports without backdrop while staying visible on desktop', () => {
    render(
      <SideMenu
        isOpen={false}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        currentPage="home"
      />
    );

    const menu = screen.getByTestId('side-menu');
    expect(menu).toHaveClass('-translate-x-full');
    expect(menu).toHaveClass('md:translate-x-0');
    expect(menu).toHaveClass('w-[248px]');
    expect(screen.queryByTestId('side-menu-backdrop')).not.toBeInTheDocument();
  });

  it('renders open expanded sidebar with + New note CTA, primary nav items, counts, Collapse toggle, and footer profile with Settings and Sign out', () => {
    const handleCreateNote = vi.fn();
    const handleLogout = vi.fn();
    const handleToggleCollapse = vi.fn();

    render(
      <SideMenu
        isOpen={true}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        onCreateNote={handleCreateNote}
        onLogout={handleLogout}
        onToggleCollapse={handleToggleCollapse}
        currentPage="home"
        sharedCount={2}
        archivedCount={5}
        spaces={[{ id: 's1', name: 'Engineering', parentSpaceId: null, position: 0, createdAt: '' }]}
        notes={[
          { id: 'n1', title: 'Alpha', color: '#fff', position: 0, isPinned: false, isArchived: false, spaceId: 's1', createdAt: '', updatedAt: '' },
        ]}
      />
    );

    const menu = screen.getByTestId('side-menu');
    expect(menu).toHaveClass('translate-x-0');
    expect(menu).toHaveClass('w-[248px]');
    expect(screen.getByTestId('side-menu-backdrop')).toBeInTheDocument();

    const newNoteBtn = screen.getByRole('button', { name: /^new note$/i });
    expect(newNoteBtn).toBeInTheDocument();
    expect(newNoteBtn.className).toContain('bg-[var(--inverse)]');
    expect(newNoteBtn.className).toContain('text-[var(--on-inverse)]');
    fireEvent.click(newNoteBtn);
    expect(handleCreateNote).toHaveBeenCalledTimes(1);

    const primaryNav = menu.querySelector('[data-testid="side-menu-primary-nav"]') as HTMLElement;
    expect(primaryNav).not.toBeNull();
    expect(primaryNav).toHaveTextContent('Notes');
    expect(primaryNav).toHaveTextContent('Shared with me');
    expect(primaryNav).toHaveTextContent('Archive');
    expect(primaryNav).not.toHaveTextContent('Settings');
    expect(primaryNav).toHaveTextContent('1');
    expect(primaryNav).toHaveTextContent('2');
    expect(primaryNav).toHaveTextContent('5');

    const footer = menu.querySelector('[data-testid="side-menu-footer"]') as HTMLElement;
    expect(footer).not.toBeNull();
    expect(footer.querySelector('button[aria-label="Settings"]')).not.toBeNull();
    const signOutBtn = footer.querySelector('button[aria-label="Sign out"]') as HTMLButtonElement;
    expect(signOutBtn).not.toBeNull();
    fireEvent.click(signOutBtn);
    expect(handleLogout).toHaveBeenCalledTimes(1);

    const collapseBtn = screen.getByRole('button', { name: /collapse sidebar/i });
    fireEvent.click(collapseBtn);
    expect(handleToggleCollapse).toHaveBeenCalledTimes(1);
  });

  it('renders folded desktop icon rail (w-[64px]) with tooltips when isCollapsed is true', () => {
    const handleToggleCollapse = vi.fn();
    const handleNavigate = vi.fn();
    const handleCreateNote = vi.fn();
    const handleLogout = vi.fn();

    render(
      <SideMenu
        isOpen={true}
        isCollapsed={true}
        onToggleCollapse={handleToggleCollapse}
        onClose={vi.fn()}
        onNavigate={handleNavigate}
        onCreateNote={handleCreateNote}
        onLogout={handleLogout}
        currentPage="shared"
      />
    );

    const menu = screen.getByTestId('side-menu');
    expect(menu).toHaveClass('w-[64px]');

    expect(screen.getByRole('button', { name: 'New note' })).toHaveAttribute('title', 'New note');
    expect(screen.getByRole('button', { name: 'Notes' })).toHaveAttribute('title', 'Notes');
    const sharedBtn = screen.getByRole('button', { name: 'Shared with me' });
    expect(sharedBtn).toHaveAttribute('title', 'Shared with me');
    expect(sharedBtn).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Archive' })).toHaveAttribute('title', 'Archive');
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('title', 'Settings');
    expect(screen.getByRole('button', { name: 'Sign out' })).toHaveAttribute('title', 'Sign out');
    const expandBtn = screen.getByRole('button', { name: 'Expand sidebar' });
    expect(expandBtn).toHaveAttribute('title', 'Expand sidebar');

    fireEvent.click(expandBtn);
    expect(handleToggleCollapse).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'New note' }));
    expect(handleCreateNote).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    expect(handleNavigate).toHaveBeenCalledWith('settings');
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }));
    expect(handleLogout).toHaveBeenCalledTimes(1);
  });

  it('calls onClose when backdrop overlay is clicked', () => {
    const handleClose = vi.fn();
    render(
      <SideMenu
        isOpen={true}
        onClose={handleClose}
        onNavigate={vi.fn()}
        currentPage="home"
      />
    );

    const backdrop = screen.getByTestId('side-menu-backdrop');
    fireEvent.click(backdrop);
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('calls onNavigate and only closes drawer on mobile viewports', () => {
    const handleNavigate = vi.fn();
    const handleClose = vi.fn();
    const { rerender } = render(
      <SideMenu
        isOpen={true}
        onClose={handleClose}
        onNavigate={handleNavigate}
        currentPage="home"
      />
    );

    // Desktop (>= 768px): keeps permanent sidebar open
    setViewportWidth(1280);
    fireEvent.click(screen.getByRole('button', { name: /^archive/i }));
    expect(handleNavigate).toHaveBeenCalledWith('archive');
    expect(handleClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^settings$/i }));
    expect(handleNavigate).toHaveBeenCalledWith('settings');
    expect(handleClose).not.toHaveBeenCalled();

    // Mobile (< 768px): closes overlay drawer on navigation
    setViewportWidth(390);
    rerender(
      <SideMenu
        isOpen={true}
        onClose={handleClose}
        onNavigate={handleNavigate}
        currentPage="archive"
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /^notes/i }));
    expect(handleNavigate).toHaveBeenCalledWith('home');
    expect(handleClose).toHaveBeenCalledTimes(1);
  });

  it('highlights active item with raised matte surface styling', () => {
    render(
      <SideMenu
        isOpen={true}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        currentPage="archive"
      />
    );

    const archiveBtn = screen.getByRole('button', { name: /^archive/i });
    expect(archiveBtn).toHaveClass('font-semibold');
    expect(archiveBtn.className).toContain('bg-[var(--surface)]');
    expect(archiveBtn.className).toContain('shadow-[var(--sh-xs)');
  });

  it('renders collapsible Spaces section with counts and nested notes', () => {
    const handleSelectNote = vi.fn();
    const spaces = [
      { id: 's1', name: 'Engineering', parentSpaceId: null, position: 0, createdAt: '' }
    ];
    const notes = [
      { id: 'n1', title: 'Architecture RFC', color: '#fff', position: 0, isPinned: false, isArchived: false, spaceId: 's1', createdAt: '', updatedAt: '' },
      { id: 'n2', title: 'Quick Memo', color: '#fff', position: 0, isPinned: false, isArchived: false, spaceId: null, createdAt: '', updatedAt: '' }
    ];

    render(
      <SideMenu
        isOpen={true}
        onClose={vi.fn()}
        onNavigate={vi.fn()}
        currentPage="home"
        spaces={spaces}
        notes={notes}
        selectedNoteId="n1"
        onSelectNote={handleSelectNote}
      />
    );

    expect(screen.getByText('Engineering')).toBeInTheDocument();
    expect(screen.getByText('Architecture RFC')).toBeInTheDocument();
    expect(screen.getByText('Quick Memo')).toBeInTheDocument();

    const activeNoteBtn = screen.getByText('Architecture RFC').closest('button');
    expect(activeNoteBtn).toHaveClass('font-semibold');

    fireEvent.click(screen.getByText('Quick Memo'));
    expect(handleSelectNote).toHaveBeenCalledWith(expect.objectContaining({ id: 'n2' }));

    // Collapse Spaces section
    fireEvent.click(screen.getByRole('button', { name: /collapse spaces section/i }));
    expect(screen.queryByText('Engineering')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /expand spaces section/i }));
    expect(screen.getByText('Engineering')).toBeInTheDocument();
  });

  it('renders app logo, colored .dot indicators for spaces, and keeps accent swatches in Settings', () => {
    localStorage.clear();
    const spaces = [
      { id: 's1', name: 'Engineering', parentSpaceId: null, position: 0, createdAt: '' }
    ];

    render(
      <ThemeProvider>
        <SideMenu
          isOpen={true}
          onClose={vi.fn()}
          onNavigate={vi.fn()}
          currentPage="home"
          spaces={spaces}
        />
      </ThemeProvider>
    );

    const menu = screen.getByTestId('side-menu');
    expect(screen.getByAltText('NoteBook')).toHaveAttribute('src', '/logo.png');
    const dot = menu.querySelector('.dot') as HTMLElement | null;
    expect(dot).not.toBeNull();
    expect(dot).toHaveStyle({ backgroundColor: getSpaceDotColor('s1') });
    expect(screen.queryByRole('button', { name: 'violet accent' })).not.toBeInTheDocument();
  });
});
