import { expect, it } from 'vitest';
import { parsePesoAmount } from './money.js';

it('parses exact centavos and rejects invalid or excessive amounts', () => {
  expect(parsePesoAmount('125.05')).toBe(12505);
  expect(parsePesoAmount('0')).toBe(0);
  expect(parsePesoAmount('12.5')).toBe(1250);
  for (const value of ['', '-1', '1.234', '1e3', '1000000.01']) {
    expect(parsePesoAmount(value)).toBeNull();
  }
});
