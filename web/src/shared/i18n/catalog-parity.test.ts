import { describe, expect, it } from 'vitest';
import { resources } from './resources';

type Catalog = { readonly [key: string]: string | Catalog };

const PLURAL_SUFFIX = /_(zero|one|two|few|many|other)$/;

function flatten(catalog: Catalog, prefix = ''): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [key, value] of Object.entries(catalog)) {
    const path = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'string') {
      entries.set(path, value);
    } else {
      flatten(value, path).forEach((nested, nestedPath) => entries.set(nestedPath, nested));
    }
  }
  return entries;
}

function placeholders(value: string): string[] {
  return [...value.matchAll(/\{\{\s*([^},\s]+)[^}]*\}\}/g)].map((match) => match[1]).sort();
}

/** Plural forms of each base key; both languages must offer the same set. */
function pluralForms(keys: Iterable<string>): Map<string, string[]> {
  const forms = new Map<string, string[]>();
  for (const key of keys) {
    const match = PLURAL_SUFFIX.exec(key);
    if (!match) continue;
    const base = key.slice(0, match.index);
    forms.set(base, [...(forms.get(base) ?? []), match[1]].sort());
  }
  return forms;
}

/** Every difference between a translation and the source catalog, as readable messages. */
function findParityIssues(source: Catalog, target: Catalog): string[] {
  const sourceEntries = flatten(source);
  const targetEntries = flatten(target);
  const issues: string[] = [];

  for (const [key, value] of sourceEntries) {
    const translated = targetEntries.get(key);
    if (translated === undefined) {
      issues.push(`missing key ${key}`);
      continue;
    }
    if (placeholders(value).join() !== placeholders(translated).join()) {
      issues.push(`placeholder mismatch in ${key}`);
    }
  }
  for (const key of targetEntries.keys()) {
    if (!sourceEntries.has(key)) issues.push(`extra key ${key}`);
  }
  for (const [catalogName, entries] of [
    ['source', sourceEntries],
    ['target', targetEntries],
  ] as const) {
    for (const [key, value] of entries) {
      if (value.trim() === '') issues.push(`empty string in ${catalogName} ${key}`);
    }
  }
  const sourcePlurals = pluralForms(sourceEntries.keys());
  const targetPlurals = pluralForms(targetEntries.keys());
  for (const [base, forms] of sourcePlurals) {
    if ((targetPlurals.get(base) ?? []).join() !== forms.join()) {
      issues.push(`plural forms differ for ${base}`);
    }
  }
  return issues;
}

describe('catalog parity between pt-BR and en', () => {
  it('registers the same namespaces in both languages', () => {
    expect(Object.keys(resources.en).sort()).toEqual(Object.keys(resources['pt-BR']).sort());
  });

  it.each(Object.keys(resources['pt-BR']))('keeps namespace %s structurally identical', (ns) => {
    const source = resources['pt-BR'][ns as keyof (typeof resources)['pt-BR']];
    const target = resources.en[ns as keyof typeof resources.en];
    expect(findParityIssues(source, target)).toEqual([]);
  });
});

describe('findParityIssues', () => {
  it('reports missing, extra, placeholder, empty, and plural differences', () => {
    const source = {
      title: 'Viagem',
      greeting: 'Olá, {{name}}',
      days_one: '{{count}} dia',
      days_other: '{{count}} dias',
    };
    const target = {
      greeting: 'Hello, {{traveler}}',
      days_other: '{{count}} days',
      extra: '',
    };

    expect(findParityIssues(source, target)).toEqual([
      'missing key title',
      'placeholder mismatch in greeting',
      'missing key days_one',
      'extra key extra',
      'empty string in target extra',
      'plural forms differ for days',
    ]);
  });

  it('accepts placeholders with formatting options', () => {
    expect(findParityIssues({ total: '{{value, number}}' }, { total: '{{ value }}' })).toEqual([]);
  });
});
