import { expect, it } from 'vitest';
import { escapeRegex } from '../src/core/utils/escape-regex.js';

it('conserva cada signo y la barra inversa como texto literal', () => {
  const text = 'á.*+?^$' + '{}()|[]\\';
  const pattern = new RegExp(escapeRegex(text));
  expect(pattern.test('Antes ' + text + ' después')).toBe(true);
  for (let index = 0; index < text.length; index++) {
    expect(pattern.test(text.slice(0, index) + text.slice(index + 1))).toBe(false);
  }
  expect(escapeRegex('camión 12-A')).toBe('camión 12-A');
  expect(escapeRegex('\0')).toBe('\\x00');
});
