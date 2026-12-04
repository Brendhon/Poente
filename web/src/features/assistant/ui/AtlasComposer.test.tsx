// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AtlasComposer } from './AtlasComposer';

function renderComposer(coarsePointer: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(pointer: coarse)' && coarsePointer,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  const user = userEvent.setup();
  const onSend = vi.fn();
  render(<AtlasComposer disabled={false} placeholder="Pergunte ao Atlas…" onSend={onSend} />);
  const input = screen.getByRole('textbox', { name: 'Mensagem para o Atlas' });
  return { input, onSend, user };
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('AtlasComposer', () => {
  it('inserts a line break with Shift+Enter and sends with Enter on desktop', async () => {
    const { input, onSend, user } = renderComposer(false);

    await user.type(input, 'Primeira linha{Shift>}{Enter}{/Shift}Segunda linha');
    expect(input).toHaveValue('Primeira linha\nSegunda linha');
    expect(onSend).not.toHaveBeenCalled();

    await user.keyboard('{Enter}');
    expect(onSend).toHaveBeenCalledExactlyOnceWith('Primeira linha\nSegunda linha');
    expect(input).toHaveValue('');
  });

  it('inserts a line break with Enter and sends through the button on touch devices', async () => {
    const { input, onSend, user } = renderComposer(true);

    expect(input).toHaveAttribute('enterkeyhint', 'enter');
    await user.type(input, 'Primeira linha{Enter}Segunda linha');
    expect(input).toHaveValue('Primeira linha\nSegunda linha');
    expect(onSend).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Enviar mensagem' }));
    expect(onSend).toHaveBeenCalledExactlyOnceWith('Primeira linha\nSegunda linha');
    expect(input).toHaveValue('');
  });

  it('leaves Enter to the IME when composing on desktop', async () => {
    const { input, onSend, user } = renderComposer(false);
    await user.type(input, '旅行');

    expect(fireEvent.keyDown(input, { key: 'Enter', isComposing: true })).toBe(true);
    expect(input).toHaveValue('旅行');
    expect(onSend).not.toHaveBeenCalled();
  });
});
