import { z } from 'zod';

export const FinanceLine = z.object({
  description: z.string().trim().min(1).max(160),
  quantity: z.number().int().min(1).max(1000),
  unitCentavos: z.number().int().min(0).max(100_000_000),
});
export const CreateFinanceDocument = z.object({
  kind: z.enum(['quote', 'invoice']),
  customerId: z.uuid(),
  lines: z.array(FinanceLine).min(1).max(100),
  discountBps: z.number().int().min(0).max(10000).default(0),
  dueDate: z.iso.date().nullable().optional(),
});
export type CreateFinanceDocument = z.infer<typeof CreateFinanceDocument>;
export type FinanceLine = z.infer<typeof FinanceLine>;

/** Round the discount half up to the nearest centavo. */
export function financeTotal(lines: FinanceLine[], discountBps: number): number {
  if (!Number.isInteger(discountBps) || discountBps < 0 || discountBps > 10000 ||
      lines.some((line) => !FinanceLine.safeParse(line).success)) throw new RangeError('Invalid amounts');
  const subtotal = lines.reduce((sum, line) => sum + BigInt(line.quantity) * BigInt(line.unitCentavos), 0n);
  const discount = (subtotal * BigInt(discountBps) + 5000n) / 10000n;
  const total = subtotal - discount;
  if (total > 2_000_000_000n) throw new RangeError('Total exceeds the supported amount');
  return Number(total);
}

export function csvCell(value: string | number): string {
  const raw = String(value);
  const safe = /^[\s]*[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function icsText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r\n|\r|\n/g, '\\n').replace(/;/g, '\\;').replace(/,/g, '\\,');
}
