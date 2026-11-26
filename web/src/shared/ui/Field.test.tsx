// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { Field, Input, Select, Textarea } from './Field';

afterEach(() => {
  cleanup();
});

describe('Field controls', () => {
  it('wires label, hint, error alert, and aria attributes automatically for Input', () => {
    render(
      <Field
        label="Nome da viagem"
        hint="Ex.: Japão em outubro"
        error="Informe um nome para a viagem."
        required
      >
        <Input placeholder="Digite o nome" />
      </Field>,
    );

    const input = screen.getByRole('textbox', { name: 'Nome da viagem' });
    expect(input).toBeRequired();
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription(
      'Ex.: Japão em outubro Informe um nome para a viagem.',
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Informe um nome para a viagem.');
  });

  it('associates labels cleanly with Textarea and Select controls', () => {
    render(
      <>
        <Field label="Observações">
          <Textarea />
        </Field>
        <Field label="Categoria">
          <Select defaultValue="leisure">
            <option value="leisure">Lazer</option>
            <option value="food">Alimentação</option>
          </Select>
        </Field>
      </>,
    );

    expect(screen.getByLabelText('Observações').tagName).toBe('TEXTAREA');
    expect(screen.getByLabelText('Categoria')).toHaveValue('leisure');
  });

  it('merges explicit aria-describedby with Field hint and error descriptions', () => {
    render(
      <>
        <p id="extra-note">Informação adicional</p>
        <Field label="Destino" hint="Cidade ou região">
          <Input aria-describedby="extra-note" />
        </Field>
      </>,
    );

    const input = screen.getByRole('textbox', { name: 'Destino' });
    expect(input).toHaveAccessibleDescription('Cidade ou região Informação adicional');
  });

  it('supports standalone Input with hasError outside Field', () => {
    render(<Input aria-label="Busca rápida" hasError />);

    expect(screen.getByLabelText('Busca rápida')).toHaveAttribute('aria-invalid', 'true');
  });
});
