'use client';

import { useCallback, useMemo, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Users } from 'lucide-react';
import { formatDateKey, t, zonedWallTimeToIso } from '@fieldpilot/shared';
import {
  ApiError,
  authApi,
  bookingsApi,
  customersApi,
  staffApi,
  type CustomerRecord,
  type SessionInfo,
  type StaffMember,
} from '@/lib/api';
import { useRemoteResource } from '@/lib/useRemoteResource';
import { AppShell } from '@/components/AppShell';
import {
  Button,
  Card,
  EmptyState,
  ErrorBanner,
  Input,
  ListSkeleton,
  Select,
  useToast,
} from '@/components/ui';

interface NewBookingBundle {
  session: SessionInfo;
  customers: CustomerRecord[];
  staff: StaffMember[];
}

export default function NewBookingPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const fetchFormDeps = useCallback(async (): Promise<NewBookingBundle> => {
    const me = await authApi.me();
    const [customers, staff] = await Promise.all([
      customersApi.list(),
      staffApi.list(),
    ]);
    return { session: me, customers, staff };
  }, []);

  const { data, loading, error: loadError, retry } = useRemoteResource(
    fetchFormDeps,
    t('bookings.error.load'),
  );

  const session = data?.session ?? null;
  const customers = useMemo(() => data?.customers ?? [], [data?.customers]);
  const staff = useMemo(() => data?.staff ?? [], [data?.staff]);
  const timezone = session?.business.timezone ?? 'Asia/Manila';

  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [technicianId, setTechnicianId] = useState('');
  const [customDate, setCustomDate] = useState<string | null>(null);
  const [startClock, setStartClock] = useState('09:00');
  const [endClock, setEndClock] = useState('11:00');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);

  const customerId = selectedCustomerId || customers[0]?.id || '';
  const dateStr = customDate ?? formatDateKey(new Date(), timezone);

  const technicians = useMemo(
    () => staff.filter((s) => s.role === 'technician'),
    [staff],
  );

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;

    if (!customerId) {
      setFormError(t('bookings.error.selectCustomer'));
      return;
    }

    const startsAt = zonedWallTimeToIso(dateStr, startClock, timezone);
    const endsAt = zonedWallTimeToIso(dateStr, endClock, timezone);

    if (Date.parse(endsAt) <= Date.parse(startsAt)) {
      setFormError(t('bookings.error.timeOrder'));
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFormError(null);

    try {
      await bookingsApi.create({
        customerId,
        ...(technicianId ? { technicianId } : {}),
        startsAt,
        endsAt,
      });
      showToast(t('bookings.toast.created'));
      router.push('/bookings');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace('/login');
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        setFormError(t('bookings.error.overlap'));
      } else if (err instanceof ApiError) {
        setFormError(err.message || t('bookings.error.save'));
      } else {
        setFormError(t('bookings.error.save'));
      }
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <AppShell session={session}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--fp-ink)]">
            {t('bookings.new.title')}
          </h1>
          <p className="mt-1 text-sm text-[var(--fp-ink-muted)]">
            {t('bookings.new.subtitle', { timezone })}
          </p>
        </div>

        <Link href="/bookings">
          <Button variant="secondary" size="sm">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>{t('bookings.action.backToBookings')}</span>
          </Button>
        </Link>
      </div>

      {loading ? (
        <ListSkeleton rows={3} />
      ) : loadError ? (
        <ErrorBanner message={loadError} onRetry={retry} />
      ) : customers.length === 0 ? (
        <EmptyState
          icon={Users}
          title={t('bookings.new.noCustomersTitle')}
          body={t('bookings.new.noCustomersBody')}
          action={
            <Link href="/customers">
              <Button variant="primary">{t('bookings.new.addCustomerCta')}</Button>
            </Link>
          }
        />
      ) : (
        <Card className="max-w-xl">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
            {formError && <ErrorBanner message={formError} />}

            <Select
              label={t('bookings.field.customer')}
              value={customerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
              required
            >
              <option value="">{t('bookings.field.customerPlaceholder')}</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>

            <Select
              label={t('bookings.field.technician')}
              value={technicianId}
              onChange={(e) => setTechnicianId(e.target.value)}
            >
              <option value="">{t('bookings.field.unassigned')}</option>
              {technicians.map((tech) => (
                <option key={tech.userId} value={tech.userId}>
                  {tech.email}
                </option>
              ))}
            </Select>

            <Input
              label={t('bookings.field.date')}
              type="date"
              value={dateStr}
              onChange={(e) => setCustomDate(e.target.value)}
              hint={t('common.timezoneNote', { timezone })}
              required
            />

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={t('bookings.field.startClock')}
                type="time"
                value={startClock}
                onChange={(e) => setStartClock(e.target.value)}
                required
              />
              <Input
                label={t('bookings.field.endClock')}
                type="time"
                value={endClock}
                onChange={(e) => setEndClock(e.target.value)}
                required
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit" variant="primary" loading={submitting}>
                {submitting ? t('bookings.action.saving') : t('bookings.action.save')}
              </Button>
              <Link href="/bookings">
                <Button variant="secondary">{t('common.cancel')}</Button>
              </Link>
            </div>
          </form>
        </Card>
      )}
    </AppShell>
  );
}
