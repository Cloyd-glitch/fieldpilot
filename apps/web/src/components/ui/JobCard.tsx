import type { ReactNode } from 'react';
import { Clock, MapPin, User } from 'lucide-react';
import { formatDateTime, formatTime, t, type BookingStatus } from '@fieldpilot/shared';
import { Card } from './Card';
import { StatusChip } from './StatusChip';

export interface JobCardProps {
  customerName: string;
  address?: string | null;
  technicianLabel?: string | null;
  startsAt: string;
  endsAt: string;
  timezone: string;
  status: BookingStatus;
  headingLevel?: 'h2' | 'h3';
  actions?: ReactNode;
}

export function JobCard({
  customerName,
  address,
  technicianLabel,
  startsAt,
  endsAt,
  timezone,
  status,
  headingLevel = 'h3',
  actions,
}: JobCardProps) {
  const timeRange = `${formatDateTime(startsAt, timezone)} – ${formatTime(endsAt, timezone)}`;
  const Heading = headingLevel;

  return (
    <Card className="flex flex-col gap-3 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <Heading className="truncate text-base font-semibold text-[var(--fp-ink)]">
            {customerName}
          </Heading>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--fp-ink-muted)] tabular-nums">
            <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{timeRange}</span>
          </p>
        </div>
        <StatusChip status={status} />
      </div>

      <div className="flex flex-col gap-1 text-sm text-[var(--fp-ink-muted)]">
        {address && (
          <p className="flex items-start gap-1.5">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{address}</span>
          </p>
        )}
        <p className="flex items-center gap-1.5">
          <User className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{technicianLabel ?? t('bookings.field.unassigned')}</span>
        </p>
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--fp-line)] pt-3">
          {actions}
        </div>
      )}
    </Card>
  );
}
