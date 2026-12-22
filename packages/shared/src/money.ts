/** Parse a peso amount without floating-point multiplication. */
export function parsePesoAmount(input: string): number | null {
  const match = input.trim().match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const centavos = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return centavos <= 100_000_000 ? centavos : null;
}
