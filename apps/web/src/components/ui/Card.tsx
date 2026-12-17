import type { HTMLAttributes, ReactNode } from 'react';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
}

export function Card({ className = '', children, ...rest }: CardProps) {
  return (
    <div
      className={[
        'rounded-[12px] border border-[var(--fp-line)] bg-[var(--fp-surface)] p-4 sm:p-5',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
}

export function KpiCard({
  label,
  value,
}: {
  label: string;
  value: number | string;
}) {
  return (
    <Card className="flex flex-col gap-1 p-4">
      <span className="text-sm font-medium text-[var(--fp-ink-muted)]">{label}</span>
      <span className="text-3xl font-bold tracking-tight text-[var(--fp-ink)] tabular-nums">
        {value}
      </span>
    </Card>
  );
}
