import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card } from './Card';

export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center justify-center px-6 py-10 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--fp-teal-tint)] text-[var(--fp-brand-teal)]">
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h2 className="mt-4 text-lg font-semibold text-[var(--fp-ink)]">{title}</h2>
      <p className="mt-1.5 max-w-md text-sm text-[var(--fp-ink-muted)]">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </Card>
  );
}
