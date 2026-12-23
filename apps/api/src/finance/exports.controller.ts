import { Controller, Get, Header, UseGuards } from '@nestjs/common';
import { and, eq, ne } from 'drizzle-orm';
import { bookings, customers, financeDocuments, withTenant } from '@fieldpilot/db';
import { csvCell, icsText } from '@fieldpilot/shared';
import { CurrentSession, Roles } from '../auth/auth.decorators.js';
import { RolesGuard } from '../auth/roles.guard.js';
import { SessionGuard } from '../auth/session.guard.js';
import type { SessionContext } from '../auth/session.types.js';

function stamp(date: Date) { return date.toISOString().replace(/[-:]|\.\d{3}/g, ''); }

// Fold at UTF-8 character boundaries as required by iCalendar.
function fold(line: string) {
  const parts: string[] = [];
  let part = '';
  for (const char of line) {
    if (Buffer.byteLength(part + char, 'utf8') > 75) { parts.push(part); part = ' '; }
    part += char;
  }
  return [...parts, part].join('\r\n');
}

@Controller('exports')
@UseGuards(SessionGuard, RolesGuard)
@Roles('owner', 'dispatcher')
export class ExportsController {
  @Get('calendar.ics')
  @Header('Content-Type', 'text/calendar; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="fieldpilot.ics"')
  async calendar(@CurrentSession() session: SessionContext) {
    const jobs = await withTenant(session.businessId, (tx) => tx.select({
      id: bookings.id, startsAt: bookings.startsAt, endsAt: bookings.endsAt, name: customers.name,
    }).from(bookings).innerJoin(customers, and(eq(bookings.businessId, customers.businessId),
      eq(bookings.customerId, customers.id))).where(ne(bookings.status, 'cancelled')));
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//FieldPilot//Bookings//EN'];
    for (const job of jobs) lines.push('BEGIN:VEVENT', 'UID:' + job.id + '@fieldpilot.local',
      'DTSTAMP:' + stamp(new Date()), 'DTSTART:' + stamp(job.startsAt), 'DTEND:' + stamp(job.endsAt),
      'SUMMARY:' + icsText('Aircon service - ' + job.name), 'END:VEVENT');
    return [...lines, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
  }

  @Get('accounting.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="fieldpilot-accounting.csv"')
  async accounting(@CurrentSession() session: SessionContext) {
    const rows = await withTenant(session.businessId, (tx) => tx.select({
      id: financeDocuments.id, name: customers.name, status: financeDocuments.status,
      total: financeDocuments.totalCentavos, currency: financeDocuments.currency,
    }).from(financeDocuments).innerJoin(customers, and(eq(financeDocuments.businessId, customers.businessId),
      eq(financeDocuments.customerId, customers.id))).where(eq(financeDocuments.kind, 'invoice')));
    return [['Invoice ID', 'Customer', 'Status', 'Total PHP', 'Currency'].map(csvCell).join(','),
      ...rows.map((row) => [row.id, row.name, row.status, (row.total / 100).toFixed(2), row.currency]
        .map(csvCell).join(','))].join('\r\n') + '\r\n';
  }
}
