import { formatDateKey, zonedWallTimeToIso, type BookingDraft } from '@fieldpilot/shared';
import type { AiProvider, ExtractionContext } from './ai-provider.js';

const weekdays = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const filipinoWeekdays = ['linggo', 'lunes', 'martes', 'miyerkules', 'huwebes', 'biyernes', 'sabado'];
const words: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5 };

function preferredTime(message: string, { now, timeZone }: ExtractionContext): string | null {
  const today = formatDateKey(now, timeZone);
  const day = new Date(`${today}T12:00:00Z`);
  let offset: number | null = null;
  if (/\b(tomorrow|bukas)\b/i.test(message)) offset = 1;
  else if (/\b(today|ngayon)\b/i.test(message)) offset = 0;
  else {
    const target = weekdays.findIndex((name, index) =>
      new RegExp(`\\b(${name}|${filipinoWeekdays[index]})\\b`, 'i').test(message));
    if (target >= 0) offset = (target - day.getUTCDay() + 7) % 7 || 7;
  }
  const clock = message.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/i);
  if (offset === null || !clock) return null;
  const hour = Number(clock[1]);
  const minute = Number(clock[2] ?? 0);
  if (hour < 1 || hour > 12 || minute > 59) return null;
  const h24 = hour % 12 + (clock[3].toLowerCase() === 'pm' ? 12 : 0);
  day.setUTCDate(day.getUTCDate() + offset);
  const date = day.toISOString().slice(0, 10);
  return zonedWallTimeToIso(date, `${String(h24).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, timeZone);
}

export class MockAiProvider implements AiProvider {
  async extract(message: string, context: ExtractionContext): Promise<BookingDraft> {
    const intent: BookingDraft['intent'] = /\b(cancel|kansel|kanselahin)\b/i.test(message) ? 'cancel'
      : /\b(reschedule|ilipat|move)\b/i.test(message) ? 'reschedule'
      : /\b(magkano|how much|price|cost|presyo|what time)\b/i.test(message) ? 'question'
      : /\b(schedule|booking|book|pa-schedule|pa schedule|cleaning|repair|installation|linis|paayos|leaking)\b/i.test(message)
        ? 'new_booking' : 'other';
    const serviceType = /\b(cleaning|clean|linis)\b/i.test(message) ? 'cleaning'
      : /\b(repair|leaking|paayos|fix)\b/i.test(message) ? 'repair'
      : /\b(installation|install)\b/i.test(message) ? 'installation' : null;
    const unitMatch = message.match(/\b(\d+|one|two|three|four|five)\s+(?:aircon|aircons|units?|ac)\b/i);
    const rawUnits = unitMatch ? words[unitMatch[1].toLowerCase()] ?? Number(unitMatch[1]) : null;
    const units = rawUnits && rawUnits >= 1 && rawUnits <= 20 ? rawUnits : null;
    // Only capture a street address after an explicit marker or comma.
    const address = message.match(/(?:\baddress\s*:\s*|,\s*)(\d+\s+[^,\n]{3,200})/i)?.[1]
      ?.trim().replace(/[.!?]$/, '') ?? null;
    const preferredStart = intent === 'new_booking' || intent === 'reschedule'
      ? preferredTime(message, context) : null;
    if (intent !== 'new_booking' && intent !== 'reschedule') {
      return { intent, serviceType: null, units: null, preferredStart: null, address: null, missing: [] };
    }
    const missing: BookingDraft['missing'] = [];
    if (!serviceType) missing.push('service');
    if (!units) missing.push('units');
    if (!preferredStart) missing.push('time');
    if (!address) missing.push('address');
    return { intent, serviceType, units, preferredStart, address, missing };
  }
}
