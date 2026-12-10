// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { applyLocale, DEFAULT_LOCALE } from '@/shared/i18n';
import { AtlasMarkdown } from './AtlasMarkdown';

afterEach(() => {
  cleanup();
  applyLocale(DEFAULT_LOCALE);
});

describe('AtlasMarkdown', () => {
  it('renders headings, rules and bold list items without stray markers', () => {
    const { container } = render(
      <AtlasMarkdown
        text={'### 📅 Roteiro\n\n---\n\n* **Natal (RN):** mar calmo\n* **Pipa:** golfinhos'}
      />,
    );
    expect(screen.getByRole('heading', { level: 3, name: '📅 Roteiro' })).toBeInTheDocument();
    expect(container.querySelector('hr')).not.toBeNull();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(items[0].querySelector('strong')).toHaveTextContent('Natal (RN):');
    expect(container).not.toHaveTextContent('*');
    expect(container).not.toHaveTextContent('#');
  });

  it('keeps single line breaks', () => {
    const { container } = render(<AtlasMarkdown text={'Manhã: praia\nTarde: feirinha'} />);
    expect(container.querySelector('br')).not.toBeNull();
  });

  it('opens links in a new tab without opener access', () => {
    applyLocale('en');
    render(<AtlasMarkdown text="Veja [o site](https://example.com)." />);
    const link = screen.getByRole('link', { name: 'o site' });
    expect(link).toHaveAccessibleDescription('(opens in a new tab)');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('drops raw HTML and images', () => {
    const { container } = render(
      <AtlasMarkdown text={'<b>oi</b> texto\n\n![foto](https://example.com/x.png)'} />,
    );
    expect(container.querySelector('b')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container).toHaveTextContent('texto');
  });
});
