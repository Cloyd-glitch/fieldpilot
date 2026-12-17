import { AlertTriangle, WifiOff } from 'lucide-react';
import { t } from '@fieldpilot/shared';
import { Button } from './Button';

export function ErrorBanner({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-[12px] border border-[var(--fp-danger)] bg-[var(--fp-danger-tint)] p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-2.5 text-sm font-medium text-[var(--fp-danger)]">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          {t('common.retry')}
        </Button>
      )}
    </div>
  );
}

export function OfflineBanner() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex items-center gap-2.5 rounded-[12px] border border-[var(--fp-warning)] bg-[var(--fp-warning-tint)] px-4 py-2.5 text-sm font-medium text-[var(--fp-warning)]"
    >
      <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{t('common.offline')}</span>
    </div>
  );
}
