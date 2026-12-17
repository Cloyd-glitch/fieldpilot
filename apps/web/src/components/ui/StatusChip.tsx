import {
  CalendarCheck,
  CheckCircle2,
  FileEdit,
  Navigation,
  UserCheck,
  Wrench,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import { t, type BookingStatus, type TranslationKey } from '@fieldpilot/shared';

interface StatusMeta {
  icon: LucideIcon;
  labelKey: TranslationKey;
  colorVar: string;
  bgVar: string;
}

const STATUS_META: Record<BookingStatus, StatusMeta> = {
  draft: {
    icon: FileEdit,
    labelKey: 'status.draft',
    colorVar: 'var(--fp-stage-draft)',
    bgVar: 'var(--fp-stage-draft-bg)',
  },
  booked: {
    icon: CalendarCheck,
    labelKey: 'status.booked',
    colorVar: 'var(--fp-stage-booked)',
    bgVar: 'var(--fp-stage-booked-bg)',
  },
  assigned: {
    icon: UserCheck,
    labelKey: 'status.assigned',
    colorVar: 'var(--fp-stage-assigned)',
    bgVar: 'var(--fp-stage-assigned-bg)',
  },
  en_route: {
    icon: Navigation,
    labelKey: 'status.en_route',
    colorVar: 'var(--fp-stage-en-route)',
    bgVar: 'var(--fp-stage-en-route-bg)',
  },
  in_progress: {
    icon: Wrench,
    labelKey: 'status.in_progress',
    colorVar: 'var(--fp-stage-in-progress)',
    bgVar: 'var(--fp-stage-in-progress-bg)',
  },
  done: {
    icon: CheckCircle2,
    labelKey: 'status.done',
    colorVar: 'var(--fp-stage-done)',
    bgVar: 'var(--fp-stage-done-bg)',
  },
  cancelled: {
    icon: XCircle,
    labelKey: 'status.cancelled',
    colorVar: 'var(--fp-stage-cancelled)',
    bgVar: 'var(--fp-stage-cancelled-bg)',
  },
};

export function StatusChip({ status }: { status: BookingStatus }) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;

  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1 text-xs font-semibold whitespace-nowrap"
      style={{
        color: meta.colorVar,
        backgroundColor: meta.bgVar,
        borderColor: 'var(--fp-line)',
      }}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{t(meta.labelKey)}</span>
    </span>
  );
}
