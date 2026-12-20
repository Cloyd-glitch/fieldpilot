'use client';

import { useState } from 'react';
import Link from 'next/link';
import { CalendarX2 } from 'lucide-react';
import {
  colors,
  borders,
  contrastRatio,
  formatCentavos,
  motion,
  radius,
  spacing,
  stageTokens,
  t,
  typography,
  type BookingStatus,
} from '@fieldpilot/shared';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  ErrorBanner,
  FieldPilotLogo,
  Input,
  JobCard,
  KpiCard,
  ListSkeleton,
  OfflineBanner,
  StatusChip,
  Stepper,
  TableCell,
  TableContainer,
  TableHeaderRow,
  TableRow,
  useToast,
} from '@/components/ui';

const ALL_STATUSES: BookingStatus[] = [
  'draft',
  'booked',
  'assigned',
  'en_route',
  'in_progress',
  'done',
  'cancelled',
];

const swatches = (mode: 'light' | 'dark') =>
  Object.entries(colors[mode]).map(([name, hex]) => ({
    name: `${mode}.${name}`,
    hex,
    contrast: contrastRatio(hex, colors[mode].surface).toFixed(2),
  }));
const LIGHT_SWATCHES = swatches('light');
const DARK_SWATCHES = swatches('dark');

const TYPE_SAMPLES = (['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl'] as const).map(
  (key) => ({
    key,
    px: typography.size[key],
    lh: typography.lineHeight[key],
  }),
);

export default function StyleguidePage() {
  const { showToast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sampleAddress, setSampleAddress] = useState('');

  return (
    <div className="min-h-screen bg-[var(--fp-canvas)]">
      <header className="border-b border-[var(--fp-line)] bg-[var(--fp-surface)]">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <FieldPilotLogo />
          <nav aria-label={t('nav.menu')} className="flex items-center gap-2">
            <Link
              href="/bookings"
              className="rounded-[12px] px-3 py-2 text-sm font-medium text-[var(--fp-ink)] hover:bg-[var(--fp-teal-tint)]"
            >
              {t('nav.bookings')}
            </Link>
            <Link
              href="/customers"
              className="rounded-[12px] px-3 py-2 text-sm font-medium text-[var(--fp-ink)] hover:bg-[var(--fp-teal-tint)]"
            >
              {t('nav.customers')}
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-8 sm:px-6">
        <section>
          <h1 className="text-2xl font-bold text-[var(--fp-ink)]">
            {t('styleguide.title')}
          </h1>
          <p className="mt-1 text-base text-[var(--fp-ink-muted)]">
            {t('styleguide.subtitle')}
          </p>
        </section>

        <section aria-labelledby="sg-brand">
          <h2 id="sg-brand" className="mb-3 text-lg font-semibold text-[var(--fp-ink)]">
            {t('styleguide.section.brand')}
          </h2>
          <Card className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-6">
              <FieldPilotLogo />
              <FieldPilotLogo compact />
            </div>
            <p className="text-sm text-[var(--fp-ink-muted)]">
              {t('styleguide.brand.voiceNote')}
            </p>
            <OfflineBanner />
          </Card>
        </section>

        <section aria-labelledby="sg-colors">
          <h2 id="sg-colors" className="mb-3 text-lg font-semibold text-[var(--fp-ink)]">
            {t('styleguide.section.colors')}
          </h2>
          <div className="flex flex-col gap-4">
            <Card>
              <h3 className="mb-3 text-sm font-semibold text-[var(--fp-ink)]">
                {t('styleguide.colors.lightHeading')}
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-6">
                {LIGHT_SWATCHES.map((s) => (
                  <div
                    key={s.name}
                    className="overflow-hidden rounded-[12px] border border-[var(--fp-line)]"
                  >
                    <div className="h-12 w-full" style={{ backgroundColor: s.hex }} />
                    <div className="bg-[var(--fp-surface)] p-2">
                      <p className="truncate text-xs font-semibold text-[var(--fp-ink)]">
                        {s.name}
                      </p>
                      <p className="font-mono text-xs text-[var(--fp-ink-muted)]">
                        {s.hex}
                      </p>
                      <p className="text-xs text-[var(--fp-ink-muted)]">
                        {t('styleguide.tokens.contrast')}: {s.contrast}:1
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card>
              <h3 className="mb-3 text-sm font-semibold text-[var(--fp-ink)]">
                {t('styleguide.colors.darkHeading')}
              </h3>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-6">
                {DARK_SWATCHES.map((s) => (
                  <div
                    key={s.name}
                    className="overflow-hidden rounded-[12px] border border-[var(--fp-line)]"
                  >
                    <div className="h-12 w-full" style={{ backgroundColor: s.hex }} />
                    <div className="bg-[var(--fp-surface)] p-2">
                      <p className="truncate text-xs font-semibold text-[var(--fp-ink)]">
                        {s.name}
                      </p>
                      <p className="font-mono text-xs text-[var(--fp-ink-muted)]">
                        {s.hex}
                      </p>
                      <p className="text-xs text-[var(--fp-ink-muted)]">
                        {t('styleguide.tokens.contrast')}: {s.contrast}:1
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </section>

        <section aria-labelledby="sg-type">
          <h2 id="sg-type" className="mb-3 text-lg font-semibold text-[var(--fp-ink)]">
            {t('styleguide.section.typography')}
          </h2>
          <Card className="flex flex-col gap-5">
            <div className="flex flex-col gap-2">
              {TYPE_SAMPLES.map((item) => (
                <div
                  key={item.key}
                  className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[var(--fp-line)] pb-2 last:border-b-0"
                >
                  <span
                    className="font-semibold text-[var(--fp-ink)]"
                    style={{ fontSize: `${item.px}px`, lineHeight: `${item.lh}px` }}
                  >
                    {t('app.name')} · {item.key}
                  </span>
                  <span className="font-mono text-xs text-[var(--fp-ink-muted)]">
                    {item.px}px / {item.lh}px
                  </span>
                </div>
              ))}
            </div>
            <p className="text-base font-semibold text-[var(--fp-ink)] tabular-nums">
              {t('styleguide.typography.sampleMoney', {
                amount: formatCentavos(145000),
              })}
            </p>
            <div>
              <p className="mb-2 text-sm font-medium text-[var(--fp-ink)]">
                {t('styleguide.typography.spacingLabel')}
              </p>
              <div className="flex flex-wrap items-end gap-3">
                {([0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 16] as const).map((step) => (
                  <div key={step} className="flex flex-col items-center gap-1">
                    <div
                      className="rounded-[4px] bg-[var(--fp-brand-teal)]"
                      style={{ width: `${spacing[step]}px`, height: '16px' }}
                    />
                    <span className="font-mono text-xs text-[var(--fp-ink-muted)]">
                      {spacing[step]}px
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-[var(--fp-ink)]">
                {t('styleguide.tokens.details')}
              </h3>
              <dl className="grid gap-2 font-mono text-xs text-[var(--fp-ink-muted)] sm:grid-cols-2">
                {Object.entries({ ...typography.fontFamily, ...typography.weight, ...radius, ...borders, ...motion }).map(([key, value]) => (
                  <div key={key} className="flex flex-wrap gap-2 break-all">
                    <dt className="font-semibold">{key}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </Card>
        </section>

        <section aria-labelledby="sg-statuses">
          <h2 id="sg-statuses" className="mb-3 text-lg font-semibold text-[var(--fp-ink)]">
            {t('styleguide.section.statuses')}
          </h2>
          <Card className="flex flex-col gap-5">
            <div className="flex flex-wrap gap-2">
              {ALL_STATUSES.map((status) => (
                <StatusChip key={status} status={status} />
              ))}
            </div>
            <Stepper status="en_route" />
            <Stepper status="cancelled" />
            <dl className="grid gap-3 sm:grid-cols-2">
              {Object.entries(stageTokens).map(([name, stage]) => (
                <div key={name} className="rounded-[12px] border border-[var(--fp-line)] p-3">
                  <dt className="font-mono text-sm font-semibold text-[var(--fp-ink)]">{name}</dt>
                  <dd className="mt-1 font-mono text-xs text-[var(--fp-ink-muted)]">
                    Light {stage.color} / {stage.bg} · {contrastRatio(stage.color, stage.bg).toFixed(2)}:1
                  </dd>
                  <dd className="mt-1 font-mono text-xs text-[var(--fp-ink-muted)]">
                    Dark {stage.darkColor} / {stage.darkBg} · {contrastRatio(stage.darkColor, stage.darkBg).toFixed(2)}:1
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
        </section>

        <section aria-labelledby="sg-components">
          <h2 id="sg-components" className="mb-3 text-lg font-semibold text-[var(--fp-ink)]">
            {t('styleguide.section.components')}
          </h2>
          <div className="flex flex-col gap-5">
            <Card className="flex flex-wrap items-center gap-3">
              <Button variant="primary">{t('styleguide.sample.buttonPrimary')}</Button>
              <Button variant="secondary">{t('styleguide.sample.buttonSecondary')}</Button>
              <Button variant="ghost">{t('common.retry')}</Button>
              <Button variant="danger">{t('styleguide.sample.buttonDanger')}</Button>
              <Button variant="primary" loading>
                {t('bookings.action.saving')}
              </Button>
              <Button
                variant="secondary"
                onClick={() => showToast(t('styleguide.sample.toastMessage'), 'success')}
              >
                {t('styleguide.sample.toastTrigger')}
              </Button>
              <Button variant="secondary" onClick={() => setDialogOpen(true)}>
                {t('styleguide.sample.dialogTrigger')}
              </Button>
            </Card>

            <Card className="grid gap-4 sm:grid-cols-2">
              <Input
                label={t('styleguide.sample.inputLabel')}
                placeholder={t('styleguide.sample.inputPlaceholder')}
                value={sampleAddress}
                onChange={(e) => setSampleAddress(e.target.value)}
              />
              <Input
                label={t('styleguide.sample.inputLabel')}
                placeholder={t('styleguide.sample.inputPlaceholder')}
                error={t('styleguide.sample.inputError')}
                defaultValue=""
              />
            </Card>

            <div className="grid gap-4 sm:grid-cols-3">
              <KpiCard label={t('bookings.kpi.total')} value={8} />
              <KpiCard label={t('bookings.kpi.active')} value={3} />
              <KpiCard label={t('bookings.kpi.unassigned')} value={2} />
            </div>

            <JobCard
              customerName={t('styleguide.sample.customerName')}
              address={t('styleguide.sample.address')}
              technicianLabel={t('styleguide.sample.techName')}
              startsAt="2026-12-17T02:00:00.000Z"
              endsAt="2026-12-17T04:00:00.000Z"
              timezone="Asia/Manila"
              status="assigned"
              actions={
                <Button size="sm" variant="primary">
                  {t('bookings.action.markEnRoute')}
                </Button>
              }
            />

            <TableContainer caption={t('styleguide.sample.tableCaption')}>
              <thead>
                <TableHeaderRow>
                  <TableCell header>{t('bookings.table.customer')}</TableCell>
                  <TableCell header>{t('bookings.table.time')}</TableCell>
                  <TableCell header>{t('bookings.table.technician')}</TableCell>
                  <TableCell header>{t('bookings.table.status')}</TableCell>
                </TableHeaderRow>
              </thead>
              <tbody>
                <TableRow>
                  <TableCell>{t('styleguide.sample.customerName')}</TableCell>
                  <TableCell>{t('styleguide.sample.timeLabel')}</TableCell>
                  <TableCell>{t('styleguide.sample.techName')}</TableCell>
                  <TableCell>
                    <StatusChip status="booked" />
                  </TableCell>
                </TableRow>
              </tbody>
            </TableContainer>

            <ErrorBanner message={t('bookings.error.load')} onRetry={() => {}} />

            <EmptyState
              icon={CalendarX2}
              title={t('styleguide.sample.emptyTitle')}
              body={t('styleguide.sample.emptyBody')}
              action={<Button variant="primary">{t('bookings.empty.cta')}</Button>}
            />

            <div aria-label={t('styleguide.sample.skeletonLabel')}>
              <ListSkeleton rows={2} />
            </div>
          </div>
        </section>
      </main>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={t('styleguide.sample.dialogTitle')}
        description={t('styleguide.sample.dialogBody')}
      >
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setDialogOpen(false)}>
            {t('common.cancel')}
          </Button>
          <Button variant="danger" onClick={() => setDialogOpen(false)}>
            {t('common.confirm')}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
