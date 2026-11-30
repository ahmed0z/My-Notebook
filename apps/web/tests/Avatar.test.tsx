import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect } from 'vitest';
import { Avatar, GEOMETRIC_AVATAR_PRESETS } from '../src/components/Avatar';

describe('Avatar', () => {
  it('exports 12 geometric avatar presets with shape:<id> values', () => {
    expect(GEOMETRIC_AVATAR_PRESETS).toHaveLength(12);
    const ids = GEOMETRIC_AVATAR_PRESETS.map((p) => p.id);
    expect(ids).toEqual([
      'orb',
      'prism',
      'wave',
      'hex',
      'arch',
      'grid',
      'ring',
      'kite',
      'aurora',
      'cube',
      'bloom',
      'crest',
    ]);
    for (const preset of GEOMETRIC_AVATAR_PRESETS) {
      expect(preset.value).toBe(`shape:${preset.id}`);
      expect(preset.label.length).toBeGreaterThan(0);
    }
  });

  it('renders an svg with data-testid="avatar-shape-orb" when avatarUrl="shape:orb"', () => {
    render(<Avatar avatarUrl="shape:orb" username="alice" />);
    const svg = screen.getByTestId('avatar-shape-orb');
    expect(svg.tagName.toLowerCase()).toBe('svg');
  });

  it('renders distinct svg elements for all 12 geometric shape presets', () => {
    for (const preset of GEOMETRIC_AVATAR_PRESETS) {
      const { unmount } = render(<Avatar avatarUrl={preset.value} username="alice" />);
      const svg = screen.getByTestId(`avatar-shape-${preset.id}`);
      expect(svg.tagName.toLowerCase()).toBe('svg');
      unmount();
    }
  });

  it('renders an img when avatarUrl is an uploaded image path or URL', () => {
    render(<Avatar avatarUrl="/api/uploads/me.png" username="alice" />);
    const img = screen.getByRole('img', { name: 'alice' });
    expect(img).toHaveAttribute('src', '/api/uploads/me.png');
  });

  it('renders uppercase initial when avatarUrl is null or empty', () => {
    const { rerender } = render(<Avatar avatarUrl={null} username="alice" />);
    expect(screen.getByText('A')).toBeInTheDocument();

    rerender(<Avatar avatarUrl="" username="bob" />);
    expect(screen.getByText('B')).toBeInTheDocument();

    rerender(<Avatar avatarUrl={undefined} username={null} />);
    expect(screen.getByText('U')).toBeInTheDocument();
  });

  it('falls back to uppercase initial for unrecognized legacy avatar values', () => {
    render(<Avatar avatarUrl="🦊" username="charlie" />);
    expect(screen.getByText('C')).toBeInTheDocument();
    expect(screen.queryByText('🦊')).not.toBeInTheDocument();
  });
});
