import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('merges conditional classes and ignores falsy values', () => {
    const isActive = true;
    const isDisabled = false;

    expect(cn('px-4', isActive && 'font-medium', isDisabled && 'opacity-50', undefined, null)).toBe(
      'px-4 font-medium',
    );
  });

  it('resolves conflicting Tailwind utility classes keeping the latest value', () => {
    expect(cn('px-2 py-1 text-sm', 'px-4 text-base')).toBe('py-1 px-4 text-base');
  });
});
