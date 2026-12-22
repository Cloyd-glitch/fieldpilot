import { BookingDraft } from '@fieldpilot/shared';
import type { AiProvider } from './ai-provider.js';
import { EVALUATION_NOW, EVALUATION_ZONE, evaluationCases } from './evaluation-cases.js';

export async function evaluateProvider(provider: AiProvider) {
  let intents = 0;
  let exact = 0;
  let invented = 0;
  let invalid = 0;
  const failures: { message: string; fields: string[] }[] = [];
  for (const example of evaluationCases) {
    let parsed: ReturnType<typeof BookingDraft.safeParse>;
    try {
      parsed = BookingDraft.safeParse(await provider.extract(example.message, {
        now: EVALUATION_NOW, timeZone: EVALUATION_ZONE,
      }));
    } catch {
      invalid++;
      failures.push({ message: example.message, fields: ['provider error'] });
      continue;
    }
    if (!parsed.success) {
      invalid++;
      failures.push({ message: example.message, fields: ['invalid schema'] });
      continue;
    }
    const actual = parsed.data;
    if (actual.intent === example.expected.intent) intents++;
    const fields: string[] = [];
    for (const key of ['intent', 'serviceType', 'units', 'preferredStart', 'address'] as const) {
      const expected = example.expected[key];
      const value = actual[key];
      const matches = key === 'preferredStart' && typeof expected === 'string' && typeof value === 'string'
        ? Date.parse(expected) === Date.parse(value) : expected === value;
      if (!matches) fields.push(key);
      if (value !== null && (expected === null ||
        ((key === 'address' || key === 'preferredStart') && !matches))) invented++;
    }
    if (fields.length === 0) exact++;
    else failures.push({ message: example.message, fields });
  }
  return { total: evaluationCases.length, intentCorrect: intents, exactMatches: exact,
    intentAccuracy: intents / evaluationCases.length, inventedFields: invented, invalidResponses: invalid, failures };
}
