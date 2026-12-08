import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SLASH_COMMANDS, SlashCommandMenu } from '../SlashCommandMenu';

describe('SlashCommandMenu', () => {
  beforeEach(() => {
    HTMLElement.prototype.scrollIntoView = vi.fn();
  });
  it('includes Task Table in SLASH_COMMANDS alongside To-do list and Table', () => {
    const types = SLASH_COMMANDS.map((cmd) => cmd.type);
    expect(types).toContain('checklist');
    expect(types).toContain('table');
    expect(types).toContain('task_table');

    const taskTableCmd = SLASH_COMMANDS.find((cmd) => cmd.type === 'task_table');
    expect(taskTableCmd).toBeDefined();
    expect(taskTableCmd?.title).toBe('Task Table');
    expect(taskTableCmd?.description).toBe('Checklist table with due dates');
    expect(taskTableCmd?.keywords).toEqual(
      expect.arrayContaining(['task', 'todo', 'table', 'due'])
    );
  });

  it('filters commands when typing "task" and calls onSelect with Task Table', () => {
    const onSelect = vi.fn();
    render(
      <SlashCommandMenu
        filterText="task"
        onSelect={onSelect}
        onClose={vi.fn()}
      />
    );

    const taskTableBtn = screen.getByRole('button', { name: /Task Table/i });
    expect(taskTableBtn).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Table/i })).not.toBeInTheDocument();

    fireEvent.click(taskTableBtn);
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'task_table', title: 'Task Table' })
    );
  });
});
