import { CheckCircle2, Clock, FileEdit, MinusCircle, Send, XCircle, type LucideIcon } from 'lucide-react';
import { t, type TranslationKey } from '@fieldpilot/shared';

type Status = 'draft' | 'sent' | 'paid' | 'void' | 'pending' | 'sending' | 'skipped';
const meta: Record<Status, { icon: LucideIcon; label: TranslationKey; tone: 'draft' | 'booked' | 'done' | 'cancelled' | 'en_route' }> = {
  draft: { icon: FileEdit, label: 'finance.draft', tone: 'draft' },
  sent: { icon: Send, label: 'finance.statusSent', tone: 'booked' },
  paid: { icon: CheckCircle2, label: 'finance.statusPaid', tone: 'done' },
  void: { icon: XCircle, label: 'finance.statusVoid', tone: 'cancelled' },
  pending: { icon: Clock, label: 'finance.pending', tone: 'draft' },
  sending: { icon: Clock, label: 'finance.sending', tone: 'en_route' },
  skipped: { icon: MinusCircle, label: 'finance.skipped', tone: 'draft' },
};

export function FinanceStatus({ status }: { status: Status }) {
  const { icon: Icon, label, tone } = meta[status];
  const token = tone.replace('_', '-');
  return <span className="inline-flex w-fit items-center gap-1.5 rounded-[8px] border border-[var(--fp-line)] px-2.5 py-1 text-xs font-semibold"
    style={{ color: 'var(--fp-stage-' + token + ')', backgroundColor: 'var(--fp-stage-' + token + '-bg)' }}>
    <Icon className="h-3.5 w-3.5" aria-hidden="true" />{t(label)}
  </span>;
}
