import { t } from '@fieldpilot/shared';

interface FieldPilotLogoProps {
  compact?: boolean;
}

export function FieldPilotLogo({ compact = false }: FieldPilotLogoProps) {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="10" fill="var(--fp-brand-teal)" />
        <path
          d="M16 6.5C11.86 6.5 8.5 9.86 8.5 14C8.5 19.6 16 26.2 16 26.2C16 26.2 23.5 19.6 23.5 14C23.5 9.86 20.14 6.5 16 6.5Z"
          stroke="#FFFFFF"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M18.6 11.4L16.9 15.6L12.7 17.3L14.4 13.1L18.6 11.4Z"
          fill="#FFFFFF"
        />
      </svg>
      {!compact && (
        <span className="text-lg font-bold tracking-tight text-[var(--fp-ink)]">
          {t('app.name')}
        </span>
      )}
    </span>
  );
}
