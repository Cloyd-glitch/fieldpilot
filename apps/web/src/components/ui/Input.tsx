'use client';

import { useId, type InputHTMLAttributes, type SelectHTMLAttributes } from 'react';

interface BaseFieldProps {
  label: string;
  error?: string;
  hint?: string;
}

export type InputProps = BaseFieldProps & InputHTMLAttributes<HTMLInputElement>;

export function Input({
  label,
  error,
  hint,
  id,
  className = '',
  ...rest
}: InputProps) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={inputId}
        className="text-sm font-medium text-[var(--fp-ink)]"
      >
        {label}
      </label>
      <input
        id={inputId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={[
          'min-h-11 w-full rounded-[12px] bg-[var(--fp-surface)] px-3 py-2 text-base text-[var(--fp-ink)]',
          'placeholder:text-[var(--fp-ink-muted)] border transition-colors',
          error
            ? 'border-[var(--fp-danger)]'
            : 'border-[var(--fp-line-control)] focus:border-[var(--fp-brand-teal)]',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...rest}
      />
      {hint && !error && (
        <p id={hintId} className="text-xs text-[var(--fp-ink-muted)]">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm font-medium text-[var(--fp-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}

export type SelectProps = BaseFieldProps & SelectHTMLAttributes<HTMLSelectElement>;

export function Select({
  label,
  error,
  hint,
  id,
  className = '',
  children,
  ...rest
}: SelectProps) {
  const generatedId = useId();
  const selectId = id ?? generatedId;
  const errorId = `${selectId}-error`;
  const hintId = `${selectId}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null]
    .filter(Boolean)
    .join(' ');

  return (
    <div className="flex flex-col gap-1.5">
      <label
        htmlFor={selectId}
        className="text-sm font-medium text-[var(--fp-ink)]"
      >
        {label}
      </label>
      <select
        id={selectId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        className={[
          'min-h-11 w-full rounded-[12px] bg-[var(--fp-surface)] px-3 py-2 text-base text-[var(--fp-ink)]',
          'border transition-colors',
          error
            ? 'border-[var(--fp-danger)]'
            : 'border-[var(--fp-line-control)] focus:border-[var(--fp-brand-teal)]',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
        {...rest}
      >
        {children}
      </select>
      {hint && !error && (
        <p id={hintId} className="text-xs text-[var(--fp-ink-muted)]">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-sm font-medium text-[var(--fp-danger)]">
          {error}
        </p>
      )}
    </div>
  );
}
