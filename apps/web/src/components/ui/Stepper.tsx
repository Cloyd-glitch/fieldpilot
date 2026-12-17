import { Check, XCircle } from 'lucide-react';
import { t, type BookingStatus, type TranslationKey } from '@fieldpilot/shared';

const LIFECYCLE_STEPS: { status: BookingStatus; labelKey: TranslationKey }[] = [
  { status: 'draft', labelKey: 'status.draft' },
  { status: 'booked', labelKey: 'status.booked' },
  { status: 'assigned', labelKey: 'status.assigned' },
  { status: 'en_route', labelKey: 'status.en_route' },
  { status: 'in_progress', labelKey: 'status.in_progress' },
  { status: 'done', labelKey: 'status.done' },
];

export function Stepper({ status }: { status: BookingStatus }) {
  if (status === 'cancelled') {
    return (
      <div className="inline-flex items-center gap-2 rounded-[12px] border border-[var(--fp-line)] bg-[var(--fp-stage-cancelled-bg)] px-3 py-2 text-sm font-semibold text-[var(--fp-stage-cancelled)]">
        <XCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t('status.cancelled')}</span>
      </div>
    );
  }

  const activeIndex = LIFECYCLE_STEPS.findIndex((s) => s.status === status);

  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      {LIFECYCLE_STEPS.map((step, index) => {
        const isDone = index < activeIndex || status === 'done';
        const isCurrent = index === activeIndex && status !== 'done';

        return (
          <li
            key={step.status}
            aria-current={isCurrent ? 'step' : undefined}
            className={[
              'flex items-center gap-2 rounded-[12px] border px-3 py-2 text-xs font-semibold',
              isCurrent
                ? 'border-[var(--fp-brand-teal)] bg-[var(--fp-teal-tint)] text-[var(--fp-brand-teal)]'
                : isDone
                  ? 'border-[var(--fp-line)] bg-[var(--fp-surface)] text-[var(--fp-ink)]'
                  : 'border-[var(--fp-line)] bg-[var(--fp-canvas)] text-[var(--fp-ink-muted)]',
            ].join(' ')}
          >
            <span
              className={[
                'flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] tabular-nums',
                isCurrent
                  ? 'bg-[var(--fp-brand-teal)] text-[var(--fp-on-brand)]'
                  : isDone
                    ? 'bg-[var(--fp-success)] text-[var(--fp-on-brand)]'
                    : 'border border-[var(--fp-line-control)] text-[var(--fp-ink-muted)]',
              ].join(' ')}
              aria-hidden="true"
            >
              {isDone ? <Check className="h-3 w-3" /> : index + 1}
            </span>
            <span className="truncate">{t(step.labelKey)}</span>
          </li>
        );
      })}
    </ol>
  );
}
