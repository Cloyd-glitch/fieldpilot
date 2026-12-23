import { describe, expect, it } from 'vitest';
import { csvCell, financeTotal, icsText } from './finance.js';

describe('P7-5 exact finance totals', () => {
  it('calculates many lines, discounts and zero amounts in centavos', () => {
    const line = { description: 'Cleaning', quantity: 3, unitCentavos: 101 };
    expect(financeTotal(Array(100).fill(line), 1250)).toBe(26512);
    expect(financeTotal([line], 10000)).toBe(0);
    expect(financeTotal([{ ...line, unitCentavos: 0 }], 0)).toBe(0);
    expect(financeTotal([{ ...line, quantity: 1, unitCentavos: 1 }], 5000)).toBe(0);
    expect(() => financeTotal([{ ...line, quantity: 1000, unitCentavos: 100_000_000 }], 0)).toThrow();
  });
  it('neutralizes spreadsheet formulas and escapes calendar text', () => {
    expect(csvCell('=1+1')).toBe('"' + "'=1+1" + '"');
    for (const prefix of ['+', '-', '@', '  =', '\t']) expect(csvCell(prefix + 'test')).toContain("'");
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(icsText('A,B;C\r\nD')).toBe('A\\,B\\;C\\nD');
  });
});
