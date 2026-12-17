import type { ReactNode } from 'react';

export function TableContainer({
  children,
  caption,
}: {
  children: ReactNode;
  caption?: string;
}) {
  return (
    <div
      tabIndex={0}
      className="overflow-x-auto rounded-[12px] border border-[var(--fp-line)] bg-[var(--fp-surface)]"
    >
      <table className="w-full border-collapse text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export function TableHeaderRow({ children }: { children: ReactNode }) {
  return (
    <tr className="border-b border-[var(--fp-line)] bg-[var(--fp-canvas)] text-xs font-semibold uppercase tracking-wide text-[var(--fp-ink-muted)]">
      {children}
    </tr>
  );
}

export function TableRow({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <tr
      className={[
        'border-b border-[var(--fp-line)] last:border-b-0 transition-colors hover:bg-[var(--fp-canvas)]',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {children}
    </tr>
  );
}

export function TableCell({
  children,
  className = '',
  header = false,
}: {
  children: ReactNode;
  className?: string;
  header?: boolean;
}) {
  if (header) {
    return <th className={`px-4 py-3 font-semibold ${className}`}>{children}</th>;
  }
  return (
    <td className={`px-4 py-3.5 text-[var(--fp-ink)] tabular-nums ${className}`}>
      {children}
    </td>
  );
}
